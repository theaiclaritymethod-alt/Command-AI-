import { GoogleGenAI } from '@google/genai';
import { extractSpokenTtsScript } from '../src/packages/domains/ttsSanitizer.ts';
import {
  FreeImageError,
  generateFreeTextToImage,
  isFreeImageModelId,
} from './freeImageService.ts';
import { animateShotsWithJuba } from './jubaAnimationService.ts';
import { paidMediaBlockReason } from './paidMedia.ts';

export const GEMINI_TWIN_VOICES = ['Zephyr', 'Kore', 'Fenrir', 'Puck', 'Charon'] as const;
export type GeminiTwinVoice = (typeof GEMINI_TWIN_VOICES)[number];

export const GEMINI_TWIN_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
] as const;
export type GeminiTwinTtsModel = (typeof GEMINI_TWIN_TTS_MODELS)[number];

export const GEMINI_TWIN_IMAGE_MODELS = [
  'free-auto',
  '@cf/black-forest-labs/flux-1-schnell',
  'pollinations-sana',
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
] as const;
export type GeminiTwinImageModel = (typeof GEMINI_TWIN_IMAGE_MODELS)[number];

export const GEMINI_TWIN_ASPECT_RATIOS = ['1:1', '9:16', '16:9'] as const;
export type GeminiTwinAspectRatio = (typeof GEMINI_TWIN_ASPECT_RATIOS)[number];

export const GEMINI_TWIN_VIDEO_ASPECTS = ['9:16', '16:9'] as const;
export type GeminiTwinVideoAspect = (typeof GEMINI_TWIN_VIDEO_ASPECTS)[number];

export class AiTwinServiceError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'AI_TWIN_ERROR') {
    super(message);
    this.name = 'AiTwinServiceError';
    this.status = status;
    this.code = code;
  }
}

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new AiTwinServiceError(
      'GEMINI_API_KEY is not configured in Settings > Secrets.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  return key;
}

// Dedicated module-scope clients so v1beta calls never mutate the default client.
let cachedApiKey = '';
let cachedDefaultAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;
let cachedMediaBetaAi: GoogleGenAI | null = null;

function getClients(): {
  ai: GoogleGenAI;
  audioAi: GoogleGenAI;
  mediaBetaAi: GoogleGenAI;
} {
  const apiKey = getGeminiApiKey();
  if (apiKey !== cachedApiKey || !cachedDefaultAi || !cachedAudioAi || !cachedMediaBetaAi) {
    cachedApiKey = apiKey;
    cachedDefaultAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedMediaBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { timeout: 300_000, headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return {
    ai: cachedDefaultAi,
    audioAi: cachedAudioAi,
    mediaBetaAi: cachedMediaBetaAi,
  };
}

function mapGeminiUpstreamError(err: unknown, modelId: string, paidNote = false): AiTwinServiceError {
  if (err instanceof AiTwinServiceError) return err;
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return new AiTwinServiceError(
      paidNote
        ? `Access denied for ${modelId}. This model requires a billing-enabled Gemini API key in Settings > Secrets (you can also upload your own portrait or use 7. Stitch & Export).`
        : `Gemini API key was rejected for ${modelId}. Please verify it in Settings > Secrets.`,
      403,
      'PERMISSION_DENIED'
    );
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return new AiTwinServiceError(
      paidNote
        ? `Quota limit reached for ${modelId}. This model requires a billing-enabled Gemini API key in Settings > Secrets, or you can upload your own media and stitch inside Video Studio.`
        : `Rate limit reached for ${modelId}. Please wait a moment and try again.`,
      429,
      'RESOURCE_EXHAUSTED'
    );
  }
  return new AiTwinServiceError(`Gemini (${modelId}) error: ${raw.slice(0, 280)}`, 502, 'UPSTREAM_ERROR');
}

export async function generateTwinPortrait(params: {
  description: string;
  aspectRatio?: GeminiTwinAspectRatio;
  modelId?: GeminiTwinImageModel;
  imageSize?: '1K' | '2K' | '4K';
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  modelUsed: GeminiTwinImageModel;
  aspectRatio: GeminiTwinAspectRatio;
  latencyMs: number;
}> {
  const description = params.description.trim();
  if (description.length < 5 || description.length > 2000) {
    throw new AiTwinServiceError('Persona description must be 5–2,000 characters.', 400, 'VALIDATION_ERROR');
  }
  const aspectRatio: GeminiTwinAspectRatio = GEMINI_TWIN_ASPECT_RATIOS.includes(
    params.aspectRatio as GeminiTwinAspectRatio
  )
    ? (params.aspectRatio as GeminiTwinAspectRatio)
    : '1:1';
  const modelUsed: GeminiTwinImageModel = GEMINI_TWIN_IMAGE_MODELS.includes(
    params.modelId as GeminiTwinImageModel
  )
    ? (params.modelId as GeminiTwinImageModel)
    : 'free-auto';

  const prompt = `A high-quality, professional studio portrait of an AI twin character. Description: ${description}. Cinematic soft lighting, realistic features, looking directly at camera, clean uncluttered background, no text, no logos, no watermarks.`;

  if (isFreeImageModelId(modelUsed)) {
    const preferredProvider =
      modelUsed === '@cf/black-forest-labs/flux-1-schnell'
        ? 'cloudflare'
        : modelUsed === 'pollinations-sana'
          ? 'pollinations'
          : 'auto';
    try {
      const freeOut = await generateFreeTextToImage({
        prompt,
        aspectRatio,
        preferredProvider,
      });
      return {
        imageDataUrl: freeOut.imageDataUrl,
        mimeType: freeOut.mimeType,
        modelUsed: freeOut.model as GeminiTwinImageModel,
        aspectRatio,
        latencyMs: freeOut.latencyMs,
      };
    } catch (err) {
      if (err instanceof FreeImageError) {
        throw new AiTwinServiceError(err.message, err.status, err.code);
      }
      throw new AiTwinServiceError(
        err instanceof Error ? err.message : 'Free portrait generation failed.',
        502,
        'FREE_IMAGE_ERROR'
      );
    }
  }

  const blocked = paidMediaBlockReason();
  if (blocked) {
    throw new AiTwinServiceError(blocked, 403, 'PAID_MEDIA_OFF');
  }

  const { ai } = getClients();
  const started = Date.now();

  try {
    const responseFormat =
      modelUsed === 'gemini-nano-banana-3'
        ? {
            type: 'image',
            aspect_ratio: aspectRatio,
            image_size: params.imageSize ?? '1K',
          }
        : {
            type: 'image',
            aspect_ratio: aspectRatio,
          };

    const interaction = await ai.interactions.create({
      model: modelUsed,
      input: prompt,
      response_format: responseFormat as never,
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      throw new AiTwinServiceError(
        `No portrait image returned (status: ${interaction.status ?? 'unknown'}).`,
        502,
        'NO_IMAGE_OUTPUT'
      );
    }

    const mimeType =
      img.mime_type === 'image/jpeg' || img.mime_type === 'image/webp' || img.mime_type === 'image/png'
        ? img.mime_type
        : 'image/png';

    return {
      imageDataUrl: `data:${mimeType};base64,${img.data}`,
      mimeType,
      modelUsed,
      aspectRatio,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapGeminiUpstreamError(err, modelUsed, true);
  }
}

export async function generateTwinSpeech(params: {
  text: string;
  voice?: GeminiTwinVoice;
  style?: string;
  language?: string;
  modelId?: GeminiTwinTtsModel;
}): Promise<{
  audioDataUrl: string;
  mimeType: string;
  voice: GeminiTwinVoice;
  modelUsed: GeminiTwinTtsModel;
  latencyMs: number;
}> {
  const text = extractSpokenTtsScript(params.text).slice(0, 4000);
  if (!text) {
    throw new AiTwinServiceError(
      'No spoken words found after removing stage directions and instructions. Provide spoken narration text only.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const voice: GeminiTwinVoice = GEMINI_TWIN_VOICES.includes(params.voice as GeminiTwinVoice)
    ? (params.voice as GeminiTwinVoice)
    : 'Zephyr';
  const modelUsed: GeminiTwinTtsModel = GEMINI_TWIN_TTS_MODELS.includes(
    params.modelId as GeminiTwinTtsModel
  )
    ? (params.modelId as GeminiTwinTtsModel)
    : 'gemini-3.8-flash-lite-tts';
  const style = (params.style ?? 'Warm, clear, natural presenter tone').trim().slice(0, 200);
  const language = /^[a-z]{2}-[A-Z]{2}$/.test(params.language ?? '')
    ? (params.language as string)
    : 'en-US';

  const { audioAi } = getClients();
  const started = Date.now();

  try {
    const interaction = await audioAi.interactions.create({
      model: modelUsed,
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ] as never,
      response_format: { type: 'audio' } as never,
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      } as never,
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new AiTwinServiceError(
        `No speech audio returned (status: ${interaction.status ?? 'unknown'}).`,
        502,
        'NO_AUDIO_OUTPUT'
      );
    }

    // Gemini 3.8 TTS unary output is a complete WAV file (RIFF header, 24kHz mono 16-bit).
    const mimeType = audio.mime_type && audio.mime_type.startsWith('audio/')
      ? audio.mime_type
      : 'audio/wav';

    return {
      audioDataUrl: `data:${mimeType};base64,${audio.data}`,
      mimeType,
      voice,
      modelUsed,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapGeminiUpstreamError(err, modelUsed, false);
  }
}

export async function animateTwinPortrait(params: {
  imageBase64: string;
  imageMimeType: string;
  prompt: string;
  aspectRatio?: GeminiTwinVideoAspect;
  durationSeconds?: number;
  resolution?: '720p' | '1080p';
}): Promise<{
  videoBuffer: Buffer;
  mimeType: string;
  modelUsed: string;
  aspectRatio: GeminiTwinVideoAspect;
  resolution: '720p' | '1080p';
  durationLabel: string;
  latencyMs: number;
}> {
  const prompt = params.prompt.trim();
  if (prompt.length < 3 || prompt.length > 2000) {
    throw new AiTwinServiceError('Animation prompt must be 3–2,000 characters.', 400, 'VALIDATION_ERROR');
  }

  const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const mimeType = allowedMimes.has(params.imageMimeType) ? params.imageMimeType : '';
  if (!mimeType) {
    throw new AiTwinServiceError('Portrait must be PNG, JPEG, or WebP.', 400, 'VALIDATION_ERROR');
  }

  const cleanBase64 = params.imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
  if (!cleanBase64 || cleanBase64.length > 8_500_000) {
    throw new AiTwinServiceError('Portrait image payload is missing or exceeds 6 MB.', 400, 'VALIDATION_ERROR');
  }

  const aspectRatio: GeminiTwinVideoAspect = GEMINI_TWIN_VIDEO_ASPECTS.includes(
    params.aspectRatio as GeminiTwinVideoAspect
  )
    ? (params.aspectRatio as GeminiTwinVideoAspect)
    : '9:16';
  const clampedDuration = Math.min(15, Math.max(3, Math.round(Number(params.durationSeconds) || 6)));
  const durationLabel = `${clampedDuration}s`;
  const resolution = params.resolution === '1080p' ? '1080p' : '720p';

  // Try zero-secret Juba Animation API (Wan 2.2 on HF ZeroGPU) first for $0 video animation
  try {
    const jubaRes = await animateShotsWithJuba({
      imageBase64: cleanBase64,
      imageMimeType: mimeType,
      prompts: [prompt],
      durationSec: clampedDuration,
      tier: 'generative',
    });
    return {
      videoBuffer: jubaRes.videoBuffer,
      mimeType: jubaRes.mimeType,
      modelUsed: jubaRes.modelUsed,
      aspectRatio,
      resolution,
      durationLabel,
      latencyMs: jubaRes.latencyMs,
    };
  } catch (jubaErr) {
    // If Juba is unreachable or quota reached, fall back to Gemini paid media check
    const blocked = paidMediaBlockReason();
    if (blocked) {
      throw new AiTwinServiceError(
        `Video animation failed via Juba (${jubaErr instanceof Error ? jubaErr.message : 'Unknown'}). ${blocked}`,
        403,
        'PAID_MEDIA_OFF'
      );
    }
    // Continue to Gemini paid fallback below
  }

  const modelUsed = 'gemini-omni-1.2-flash';
  const { mediaBetaAi } = getClients();
  const apiKey = getGeminiApiKey();
  const started = Date.now();

  try {
    const interaction = await mediaBetaAi.interactions.create(
      {
        model: modelUsed,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: `Animate this portrait speaking naturally with realistic subtle facial expressions, calm head motion, and eye contact. Direction: ${prompt}`,
          },
        ] as never,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration: durationLabel,
          resolution,
        } as never,
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;

    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      // Strict SSRF allowlist: only fetch HTTPS URIs from generativelanguage.googleapis.com
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        throw new AiTwinServiceError(
          `Unexpected video output origin: ${parsedUri.origin}`,
          502,
          'INVALID_VIDEO_ORIGIN'
        );
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': apiKey },
      });
      if (!upstream.ok) {
        throw new AiTwinServiceError(
          `Video download failed (HTTP ${upstream.status}).`,
          502,
          'VIDEO_DOWNLOAD_FAILED'
        );
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      throw new AiTwinServiceError(
        `No video output returned (status: ${interaction.status ?? 'unknown'}).`,
        502,
        'NO_VIDEO_OUTPUT'
      );
    }

    return {
      videoBuffer,
      mimeType: videoPart?.mime_type || 'video/mp4',
      modelUsed,
      aspectRatio,
      resolution,
      durationLabel,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapGeminiUpstreamError(err, modelUsed, true);
  }
}
