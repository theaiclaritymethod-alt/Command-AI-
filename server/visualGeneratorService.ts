import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { GoogleGenAI } from '@google/genai';
import { stripMarkdownDelimiters } from '../src/packages/domains/ttsSanitizer.ts';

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
    const localPath = path.resolve(__dirname, '../public', dataUrlOrPath.replace(/^\//, ''));
    if (fs.existsSync(localPath)) {
      const ext = path.extname(localPath).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const base64 = fs.readFileSync(localPath).toString('base64');
      return { mime, base64 };
    }
  }
  return null;
}

function getDimensions(aspectRatio: '16:9' | '9:16' | '1:1'): { width: number; height: number } {
  if (aspectRatio === '9:16') return { width: 720, height: 1280 };
  if (aspectRatio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1280, height: 720 };
}

function runFfmpegPanZoom(params: {
  inputImagePath: string;
  outputVideoPath: string;
  durationSec: number;
  width: number;
  height: number;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const fps = 30;
    const totalFrames = Math.max(30, Math.round(params.durationSec * fps));
    const vf = `zoompan=z='min(zoom+0.0012,1.2)':d=${totalFrames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${params.width}x${params.height}:fps=${fps}`;

    const args = [
      '-loop',
      '1',
      '-i',
      params.inputImagePath,
      '-vf',
      vf,
      '-t',
      String(params.durationSec),
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-y',
      params.outputVideoPath,
    ];

    const proc = spawn('ffmpeg', args);
    let stderr = '';

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(params.outputVideoPath)) {
        resolve();
      } else {
        reject(
          new VisualGeneratorError(
            `FFmpeg slow pan/zoom failed (exit code ${code}): ${stderr.slice(-300)}`,
            500,
            'FFMPEG_ERROR'
          )
        );
      }
    });

    proc.on('error', (err) => {
      reject(
        new VisualGeneratorError(
          `Unable to run FFmpeg: ${err.message}`,
          500,
          'FFMPEG_SPAWN_ERROR'
        )
      );
    });
  });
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
  const dims = getDimensions(aspectRatio);

  const visualPrompt = cleanVisualPrompt(params.visualPrompt);
  const ref = params.referenceImageUrl ? parseBase64Image(params.referenceImageUrl) : null;

  // Handle case where user provided a reference image to use as the base visual
  if (params.useReferenceAsStill && ref) {
    const timestamp = Date.now();
    const stillFileName = `still_${cleanId}_scene${sceneId}_${timestamp}.png`;
    const videoFileName = `video_${cleanId}_scene${sceneId}_${timestamp}.mp4`;
    const stillFilePath = path.join(SCENES_MEDIA_DIR, stillFileName);
    const videoFilePath = path.join(SCENES_MEDIA_DIR, videoFileName);

    fs.writeFileSync(stillFilePath, Buffer.from(ref.base64, 'base64'));

    await runFfmpegPanZoom({
      inputImagePath: stillFilePath,
      outputVideoPath: videoFilePath,
      durationSec,
      width: dims.width,
      height: dims.height,
    });

    return {
      sceneId,
      status: 'READY',
      assetUrl: `/media/scenes/${videoFileName}`,
      stillAssetUrl: `/media/scenes/${stillFileName}`,
      filePath: videoFilePath,
      stillFilePath,
      provider: 'user-reference',
      model: 'ffmpeg-kenburns',
      generationMode: 'image',
      durationSec,
      latencyMs: Date.now() - started,
    };
  }

  // Call real AI image or video generation API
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

      const timestamp = Date.now();
      const stillFileName = `still_${cleanId}_scene${sceneId}_${timestamp}.png`;
      const videoFileName = `video_${cleanId}_scene${sceneId}_${timestamp}.mp4`;
      const stillFilePath = path.join(SCENES_MEDIA_DIR, stillFileName);
      const videoFilePath = path.join(SCENES_MEDIA_DIR, videoFileName);

      // Save still image to disk
      fs.writeFileSync(stillFilePath, Buffer.from(outputImg.data, 'base64'));

      // Generate slow pan/zoom video with FFmpeg
      await runFfmpegPanZoom({
        inputImagePath: stillFilePath,
        outputVideoPath: videoFilePath,
        durationSec,
        width: dims.width,
        height: dims.height,
      });

      return {
        sceneId,
        status: 'READY',
        assetUrl: `/media/scenes/${videoFileName}`,
        stillAssetUrl: `/media/scenes/${stillFileName}`,
        filePath: videoFilePath,
        stillFilePath,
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
      throw new VisualGeneratorError(errMsg, status, code);
    }
  }

  // Video mode (Image-to-video API e.g. gemini-omni-1.2-flash)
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
