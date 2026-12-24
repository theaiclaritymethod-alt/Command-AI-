import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { stripMarkdownDelimiters } from '../src/packages/domains/ttsSanitizer.ts';
import {
  FreeImageError,
  generateFreeTextToImage,
  isFreeImageModelId,
} from './freeImageService.ts';
import { animateShotsWithJuba } from './jubaAnimationService.ts';
import { paidMediaBlockReason } from './paidMedia.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCENES_MEDIA_DIR = path.resolve(__dirname, '../public/media/scenes');

// Ensure directory exists
if (!fs.existsSync(SCENES_MEDIA_DIR)) {
  fs.mkdirSync(SCENES_MEDIA_DIR, { recursive: true });
}

export class VisualGeneratorError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'VISUAL_GENERATOR_ERROR') {
    super(message);
    this.name = 'VisualGeneratorError';
    this.status = status;
    this.code = code;
  }
}

export interface VisualGenerationParams {
  projectId: string;
  sceneId: number;
  visualPrompt: string;
  negativePrompt?: string;
  referenceImageUrl?: string;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  durationSec?: number;
  mode?: 'image' | 'video';
  modelId?: string;
  useReferenceAsStill?: boolean;
}

export interface VisualGenerationResult {
  sceneId: number;
  status: 'READY' | 'FAILED';
  assetUrl?: string;
  stillAssetUrl?: string;
  filePath?: string;
  stillFilePath?: string;
  provider: string;
  model: string;
  generationMode: 'image' | 'video';
  durationSec: number;
  latencyMs: number;
  error?: string;
}

function getGeminiClient(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new VisualGeneratorError(
      'GEMINI_API_KEY is not configured in Settings > Secrets. Please add an API key to generate visuals.',
      503,
      'PROVIDER_NOT_CONFIGURED'
    );
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function cleanVisualPrompt(raw: string): string {
  // Strip out any leaked narration, audio directives, bracketed directions, or markdown
  let cleaned = stripMarkdownDelimiters(raw || '')
    .replace(/(?:^|\n)\s*(?:Voice[-\s]?Over|Narration|Spoken\s+Script)\s*:[\s\S]*$/i, '')
    .replace(/(?:^|\n)\s*(?:Audio\s+Cue|Ambient\s+Cue|Ambient\s+Sound)\s*:[\s\S]*$/i, '')
    .replace(/\[[^\]]*(?:ambient|sound|voice|music|tempo|bpm|sec|words)[^\]]*\]/gi, '')
    .replace(/\(\d+\s*words[^\)]*\)/gi, '')
    .replace(/^\s*(?:Scene\s*\d+|Beat\s*\d+|Visual\s*Prompt)\s*:?\s*/i, '')
    .trim();

  if (!cleaned) {
    throw new VisualGeneratorError(
      'visualPrompt is empty after sanitization. Provide visual scene description.',
      400,
      'EMPTY_PROMPT'
    );
  }
  return cleaned.slice(0, 2800);
}

function parseBase64Image(dataUrlOrPath: string): { mime: string; base64: string } | null {
  if (!dataUrlOrPath) return null;
  const match = dataUrlOrPath.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,(.+)$/s);
  if (match) {
    return { mime: match[1], base64: match[2] };
  }
  // If it's a relative path on the server
  if (dataUrlOrPath.startsWith('/') && !dataUrlOrPath.startsWith('//')) {
    const publicRoot = path.resolve(__dirname, '../public');
    const localPath = path.resolve(publicRoot, dataUrlOrPath.replace(/^\/+/, ''));
    if (localPath.startsWith(publicRoot + path.sep) && fs.existsSync(localPath)) {
      const ext = path.extname(localPath).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const base64 = fs.readFileSync(localPath).toString('base64');
      return { mime, base64 };
    }
  }
  return null;
}

export async function generateSceneVisual(
  params: VisualGenerationParams
): Promise<VisualGenerationResult> {
  const started = Date.now();
  const sceneId = Math.max(1, Number(params.sceneId) || 1);
  const cleanId = String(params.projectId || 'prj').replace(/[^a-zA-Z0-9_-]/g, '_');
  const aspectRatio = params.aspectRatio || '16:9';
  const durationSec = Math.min(30, Math.max(2, Math.round(params.durationSec || 8)));
  const mode = params.mode === 'video' ? 'video' : 'image';

  const visualPrompt = cleanVisualPrompt(params.visualPrompt);
  const ref = params.referenceImageUrl ? parseBase64Image(params.referenceImageUrl) : null;

  // Handle case where user provided a reference image to use as the base visual
  if (params.useReferenceAsStill && ref) {
    return {
      sceneId,
      status: 'READY',
      assetUrl: `data:${ref.mime};base64,${ref.base64}`,
      provider: 'user-reference',
      model: 'user-upload',
      generationMode: 'image',
      durationSec,
      latencyMs: Date.now() - started,
    };
  }

  const requestedModel = params.modelId?.trim();
  const isPaidGeminiModel = Boolean(requestedModel && requestedModel.startsWith('gemini-'));
  const paidMediaEnabled = !paidMediaBlockReason();

  // Route $0 free text-to-image providers first unless user explicitly requested a paid Gemini model
  // or passed a reference image while paid media is explicitly enabled.
  if (mode === 'image' && !isPaidGeminiModel && !(ref && paidMediaEnabled && !isFreeImageModelId(requestedModel))) {
    const preferredProvider =
      requestedModel === '@cf/black-forest-labs/flux-1-schnell'
        ? 'cloudflare'
        : requestedModel === 'pollinations-sana'
          ? 'pollinations'
          : 'auto';
    try {
      const freeOut = await generateFreeTextToImage({
        prompt: visualPrompt,
        negativePrompt: params.negativePrompt?.trim(),
        aspectRatio,
        preferredProvider,
      });
      return {
        sceneId,
        status: 'READY',
        assetUrl: freeOut.imageDataUrl,
        provider: freeOut.provider,
        model: freeOut.model,
        generationMode: 'image',
        durationSec,
        latencyMs: freeOut.latencyMs,
      };
    } catch (err) {
      if (err instanceof FreeImageError) {
        throw new VisualGeneratorError(err.message, err.status, err.code);
      }
      throw new VisualGeneratorError(
        err instanceof Error ? err.message : 'Free image generation failed.',
        502,
        'FREE_IMAGE_ERROR'
      );
    }
  }

  // Call real paid AI image or video generation API
  const blocked = paidMediaBlockReason();
  if (blocked) {
    throw new VisualGeneratorError(blocked, 403, 'PAID_MEDIA_OFF');
  }

  const ai = getGeminiClient();

  if (mode === 'image') {
    const modelUsed = params.modelId?.trim() || 'gemini-3.1-flash-lite-image';

    const inputBlocks: Array<{ type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }> = [];
    if (ref) {
      inputBlocks.push({
        type: 'image',
        mime_type: ref.mime,
        data: ref.base64,
      });
    }

    let finalPromptText = visualPrompt;
    if (params.negativePrompt?.trim()) {
      finalPromptText += `\nAvoid: ${params.negativePrompt.trim()}`;
    }
    inputBlocks.push({ type: 'text', text: finalPromptText });

    try {
      const interaction = await ai.interactions.create({
        model: modelUsed,
        input:
          inputBlocks.length === 1 && inputBlocks[0].type === 'text'
            ? inputBlocks[0].text
            : (inputBlocks as never),
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
        } as never,
        store: false,
      });

      const outputImg = interaction.output_image;
      if (!outputImg?.data) {
        throw new VisualGeneratorError(
          `Image generation API completed with status "${interaction.status ?? 'unknown'}" but returned no image data.`,
          502,
          'NO_IMAGE_DATA'
        );
      }

      const imageMime = (outputImg as { mime_type?: string }).mime_type || 'image/png';
      return {
        sceneId,
        status: 'READY',
        assetUrl: `data:${imageMime};base64,${outputImg.data}`,
        provider: 'gemini',
        model: modelUsed,
        generationMode: 'image',
        durationSec,
        latencyMs: Date.now() - started,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err ?? '');
      // Pass the real upstream error without mocking!
      const status = /429|resource_exhausted|rate limit/i.test(errMsg)
        ? 429
        : /403|permission_denied|api_key_invalid/i.test(errMsg)
          ? 403
          : 502;
      const code = status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'API_ERROR';
      const hint =
        status === 403 || status === 429
          ? 'Image generation needs a billing-enabled Gemini API key (image models have no free tier). You can upload your own images instead. Google said: '
          : '';
      throw new VisualGeneratorError(hint + errMsg, status, code);
    }
  }

  // Video mode: try zero-secret Juba Animation API (Wan 2.2 on HF ZeroGPU) first
  try {
    const imageUrl = ref ? `data:${ref.mime};base64,${ref.base64}` : undefined;
    const jubaRes = await animateShotsWithJuba({
      imageUrl,
      prompts: [visualPrompt],
      durationSec,
      tier: 'generative',
    });

    const timestamp = Date.now();
    const videoFileName = `video_${cleanId}_scene${sceneId}_${timestamp}.mp4`;
    const videoFilePath = path.join(SCENES_MEDIA_DIR, videoFileName);
    fs.writeFileSync(videoFilePath, jubaRes.videoBuffer);

    return {
      sceneId,
      status: 'READY',
      assetUrl: `/media/scenes/${videoFileName}`,
      filePath: videoFilePath,
      provider: 'juba',
      model: jubaRes.modelUsed,
      generationMode: 'video',
      durationSec,
      latencyMs: jubaRes.latencyMs,
    };
  } catch (jubaErr) {
    // Fall back to Gemini video or paid media block if Juba is unavailable
  }

  const videoModelUsed = params.modelId?.trim() || 'gemini-omni-1.2-flash';
  try {
    const interaction = await ai.interactions.create({
      model: videoModelUsed,
      input: ref
        ? ([
            { type: 'image', mime_type: ref.mime, data: ref.base64 },
            { type: 'text', text: visualPrompt },
          ] as never)
        : visualPrompt,
      response_format: {
        type: 'video',
      } as never,
      store: false,
    });

    const outputVid = interaction.output_video;
    if (!outputVid?.data && !outputVid?.uri) {
      throw new VisualGeneratorError(
        `Video generation API returned no video data for model ${videoModelUsed}.`,
        502,
        'NO_VIDEO_DATA'
      );
    }

    const timestamp = Date.now();
    const videoFileName = `video_${cleanId}_scene${sceneId}_${timestamp}.mp4`;
    const videoFilePath = path.join(SCENES_MEDIA_DIR, videoFileName);

    if (outputVid.data) {
      fs.writeFileSync(videoFilePath, Buffer.from(outputVid.data, 'base64'));
    }

    return {
      sceneId,
      status: 'READY',
      assetUrl: `/media/scenes/${videoFileName}`,
      filePath: videoFilePath,
      provider: 'gemini',
      model: videoModelUsed,
      generationMode: 'video',
      durationSec,
      latencyMs: Date.now() - started,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err ?? '');
    const status = /429|rate limit/i.test(errMsg) ? 429 : 502;
    throw new VisualGeneratorError(errMsg, status, 'VIDEO_API_ERROR');
  }
}
