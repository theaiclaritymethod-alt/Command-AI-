import type http from 'node:http';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { verifyFirebaseIdToken } from './authMiddleware.ts';
import {
  FreeImageError,
  generateFreeTextToImage,
  isFreeImageModelId,
} from './freeImageService.ts';
import { paidMediaBlockReason } from './paidMedia.ts';

export const LAB_ASPECT_RATIOS = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
] as const;
export type LabAspectRatio = (typeof LAB_ASPECT_RATIOS)[number];

export const LAB_IMAGE_MODELS = [
  'free-auto',
  '@cf/black-forest-labs/flux-1-schnell',
  'pollinations-sana',
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
] as const;
export type LabImageModel = (typeof LAB_IMAGE_MODELS)[number];

export const VISUAL_STYLE_PRESETS = [
  'Cartoon',
  'Caricature',
  'Photo-realistic',
  'Cyberpunk',
  'Anime',
  'Doodle',
  'Abstract',
  'Cinematic',
] as const;
export type VisualStylePreset = (typeof VISUAL_STYLE_PRESETS)[number];

export const LIVE_DIRECTOR_VOICES = ['Zephyr', 'Kore', 'Fenrir', 'Puck', 'Charon'] as const;
export type LiveDirectorVoice = (typeof LIVE_DIRECTOR_VOICES)[number];

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BASE64_IMAGE_CHARS = 8_500_000; // ~6 MB decoded binary
const MAX_LIVE_SESSIONS_PER_USER = 2;
const AUTH_TIMEOUT_MS = 8000;

export class CreativeStudioError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'CREATIVE_STUDIO_ERROR') {
    super(message);
    this.name = 'CreativeStudioError';
    this.status = status;
    this.code = code;
  }
}

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new CreativeStudioError(
      'GEMINI_API_KEY is not configured in Settings > Secrets.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  return key;
}

function getAllowedOwnerEmail(): string {
  const configured = process.env.ALLOWED_OWNER_EMAIL?.trim().toLowerCase();
  return configured || 'theaiclaritymethod@gmail.com';
}

// Dedicated module-scope clients so Live API v1beta never mutates default client.
let cachedKey = '';
let cachedDefaultAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function getClients(): { ai: GoogleGenAI; liveAi: GoogleGenAI } {
  const apiKey = getGeminiApiKey();
  if (apiKey !== cachedKey || !cachedDefaultAi || !cachedLiveAi) {
    cachedKey = apiKey;
    cachedDefaultAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return { ai: cachedDefaultAi, liveAi: cachedLiveAi };
}

function mapUpstreamError(
  err: unknown,
  modelId: string,
  paidNote = false
): CreativeStudioError {
  if (err instanceof CreativeStudioError) return err;
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return new CreativeStudioError(
      paidNote
        ? `Access denied for ${modelId}. This model requires a billing-enabled Gemini API key in Settings > Secrets (you can also upload your own images directly).`
        : `Gemini API key was rejected for ${modelId}. Please verify it in Settings > Secrets.`,
      403,
      'PERMISSION_DENIED'
    );
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return new CreativeStudioError(
      paidNote
        ? `Quota limit reached for ${modelId}. Upgrading to a billing-enabled Gemini API key in Settings > Secrets unlocks higher limits.`
        : `Rate limit reached for ${modelId}. Please wait a moment and try again.`,
      429,
      'RESOURCE_EXHAUSTED'
    );
  }
  return new CreativeStudioError(
    `Gemini (${modelId}) error: ${raw.slice(0, 280)}`,
    502,
    'UPSTREAM_ERROR'
  );
}

function sanitizeImageInput(imageBase64: string, imageMimeType: string): {
  cleanBase64: string;
  mimeType: string;
} {
  // Derive MIME from data URL prefix when present so JPEG/WebP are never mis-tagged as PNG.
  let detectedMime = imageMimeType.trim().toLowerCase();
  const dataPrefixMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i);
  if (dataPrefixMatch?.[1]) {
    detectedMime = dataPrefixMatch[1].toLowerCase();
  }
  if (!ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    throw new CreativeStudioError('Image must be PNG, JPEG, or WebP.', 400, 'INVALID_IMAGE_TYPE');
  }
  const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
  if (!cleanBase64 || cleanBase64.length > MAX_BASE64_IMAGE_CHARS) {
    throw new CreativeStudioError(
      'Image payload is missing or exceeds the 6 MB limit.',
      400,
      'INVALID_IMAGE_SIZE'
    );
  }
  return { cleanBase64, mimeType: detectedMime };
}

export async function generateLabImage(params: {
  prompt: string;
  aspectRatio?: string;
  modelId?: string;
  imageSize?: '1K' | '2K' | '4K';
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  modelUsed: LabImageModel;
  aspectRatio: LabAspectRatio;
  latencyMs: number;
}> {
  const prompt = params.prompt.trim();
  if (prompt.length < 3 || prompt.length > 3000) {
    throw new CreativeStudioError('Prompt must be 3–3,000 characters.', 400, 'VALIDATION_ERROR');
  }
  const aspectRatio: LabAspectRatio = LAB_ASPECT_RATIOS.includes(
    params.aspectRatio as LabAspectRatio
  )
    ? (params.aspectRatio as LabAspectRatio)
    : '16:9';
  const modelUsed: LabImageModel = LAB_IMAGE_MODELS.includes(params.modelId as LabImageModel)
    ? (params.modelId as LabImageModel)
    : 'free-auto';
  const imageSize =
    params.imageSize === '2K' || params.imageSize === '4K' ? params.imageSize : '1K';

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
        modelUsed: freeOut.model as LabImageModel,
        aspectRatio,
        latencyMs: freeOut.latencyMs,
      };
    } catch (err) {
      if (err instanceof FreeImageError) {
        throw new CreativeStudioError(err.message, err.status, err.code);
      }
      throw new CreativeStudioError(
        err instanceof Error ? err.message : 'Free image generation failed.',
        502,
        'FREE_IMAGE_ERROR'
      );
    }
  }

  const blocked = paidMediaBlockReason();
  if (blocked) {
    throw new CreativeStudioError(blocked, 403, 'PAID_MEDIA_OFF');
  }

  const { ai } = getClients();
  const started = Date.now();

  try {
    const responseFormat =
      modelUsed === 'gemini-nano-banana-3'
        ? { type: 'image', aspect_ratio: aspectRatio, image_size: imageSize }
        : { type: 'image', aspect_ratio: aspectRatio };

    const interaction = await ai.interactions.create({
      model: modelUsed,
      input: prompt,
      response_format: responseFormat as never,
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      throw new CreativeStudioError(
        `No image returned (status: ${interaction.status ?? 'unknown'}).`,
        502,
        'NO_IMAGE_OUTPUT'
      );
    }
    const mimeType = ALLOWED_IMAGE_MIMES.has(img.mime_type ?? '')
      ? (img.mime_type as string)
      : 'image/png';

    return {
      imageDataUrl: `data:${mimeType};base64,${img.data}`,
      mimeType,
      modelUsed,
      aspectRatio,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapUpstreamError(err, modelUsed, true);
  }
}

export async function editLabImage(params: {
  imageBase64: string;
  imageMimeType: string;
  editPrompt: string;
  modelId?: string;
  aspectRatio?: string;
  imageSize?: '1K' | '2K' | '4K';
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  modelUsed: LabImageModel;
  latencyMs: number;
}> {
  const editPrompt = params.editPrompt.trim();
  if (editPrompt.length < 3 || editPrompt.length > 2000) {
    throw new CreativeStudioError(
      'Edit instruction must be 3–2,000 characters.',
      400,
      'VALIDATION_ERROR'
    );
  }
  const { cleanBase64, mimeType } = sanitizeImageInput(params.imageBase64, params.imageMimeType);
  const modelUsed: LabImageModel =
    params.modelId === 'gemini-nano-banana-3' || params.modelId === 'gemini-3.1-flash-lite-image'
      ? params.modelId
      : 'gemini-3.1-flash-lite-image';

  const blocked = paidMediaBlockReason();
  if (blocked) {
    throw new CreativeStudioError(blocked, 403, 'PAID_MEDIA_OFF');
  }

  const { ai } = getClients();
  const started = Date.now();

  try {
    const responseFormat: Record<string, string> = { type: 'image' };
    if (LAB_ASPECT_RATIOS.includes(params.aspectRatio as LabAspectRatio)) {
      responseFormat.aspect_ratio = params.aspectRatio as string;
    }
    if (
      modelUsed === 'gemini-nano-banana-3' &&
      (params.imageSize === '1K' || params.imageSize === '2K' || params.imageSize === '4K')
    ) {
      responseFormat.image_size = params.imageSize;
    }

    const interaction = await ai.interactions.create({
      model: modelUsed,
      input: [
        { type: 'image', data: cleanBase64, mime_type: mimeType },
        { type: 'text', text: editPrompt },
      ] as never,
      response_format: responseFormat as never,
      store: false,
    });

    const edited = interaction.output_image;
    if (!edited?.data) {
      throw new CreativeStudioError(
        `No edited image returned (status: ${interaction.status ?? 'unknown'}).`,
        502,
        'NO_IMAGE_OUTPUT'
      );
    }
    const outMime = ALLOWED_IMAGE_MIMES.has(edited.mime_type ?? '')
      ? (edited.mime_type as string)
      : 'image/png';

    return {
      imageDataUrl: `data:${outMime};base64,${edited.data}`,
      mimeType: outMime,
      modelUsed,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapUpstreamError(err, modelUsed, true);
  }
}

export interface StylizeSceneInput {
  id: string;
  sceneNumber: number;
  title: string;
  setting: string;
  characters: string[];
  cues: string[];
}

export interface StylizedSceneOutput {
  id: string;
  sceneNumber: number;
  stylesApplied: string[];
  visualDescription: string;
  continuityNote: string;
}

export async function stylizeScenesWithAi(params: {
  scenes: StylizeSceneInput[];
  styles: string[];
}): Promise<{
  stylized: StylizedSceneOutput[];
  modelUsed: string;
  latencyMs: number;
}> {
  if (!Array.isArray(params.scenes) || params.scenes.length === 0) {
    throw new CreativeStudioError('Provide at least one scene to stylize.', 400, 'VALIDATION_ERROR');
  }
  const boundedScenes = params.scenes.slice(0, 30).map((s, idx) => ({
    id: String(s.id || `scene-${idx + 1}`).slice(0, 80),
    sceneNumber: Number(s.sceneNumber) || idx + 1,
    title: String(s.title || `Scene ${idx + 1}`).slice(0, 140),
    setting: String(s.setting || '').slice(0, 600),
    characters: Array.isArray(s.characters)
      ? s.characters.slice(0, 10).map((c) => String(c).slice(0, 80))
      : [],
    cues: Array.isArray(s.cues)
      ? s.cues.slice(0, 12).map((c) => String(c).slice(0, 400))
      : [],
  }));

  const selectedStyles = (Array.isArray(params.styles) ? params.styles : [])
    .filter((s): s is VisualStylePreset => VISUAL_STYLE_PRESETS.includes(s as VisualStylePreset))
    .slice(0, 4);
  if (selectedStyles.length === 0) {
    selectedStyles.push('Cinematic');
  }

  const { ai } = getClients();
  const modelUsed = 'gemini-helium';
  const started = Date.now();

  try {
    const interaction = await ai.interactions.create({
      model: modelUsed,
      system_instruction:
        'You are a Visual Stylist & Continuity Director. Transform each scene into a rich, ready-to-render visual prompt blending ALL requested styles cleanly (with the first style dominant). Preserve exact characters, wardrobe, lighting mood, and setting continuity across consecutive scenes. Return strictly valid JSON matching the schema.',
      input: JSON.stringify({
        requestedStyles: selectedStyles,
        scenes: boundedScenes,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              sceneNumber: { type: 'integer' },
              stylesApplied: { type: 'array', items: { type: 'string' } },
              visualDescription: { type: 'string' },
              continuityNote: { type: 'string' },
            },
            required: ['id', 'sceneNumber', 'stylesApplied', 'visualDescription', 'continuityNote'],
          },
        },
      } as never,
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '[]';
    const parsed = JSON.parse(rawText) as StylizedSceneOutput[];
    const stylized = (Array.isArray(parsed) ? parsed : []).map((row, idx) => ({
      id: typeof row.id === 'string' && row.id ? row.id : boundedScenes[idx]?.id ?? `scene-${idx + 1}`,
      sceneNumber: Number(row.sceneNumber) || boundedScenes[idx]?.sceneNumber || idx + 1,
      stylesApplied:
        Array.isArray(row.stylesApplied) && row.stylesApplied.length > 0
          ? row.stylesApplied.slice(0, 4).map((x) => String(x).slice(0, 40))
          : selectedStyles,
      visualDescription: String(row.visualDescription ?? '').slice(0, 2000),
      continuityNote: String(row.continuityNote ?? '').slice(0, 500),
    }));

    return {
      stylized,
      modelUsed,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapUpstreamError(err, modelUsed, false);
  }
}

export interface AssistantTurnInput {
  role: 'user' | 'model';
  text: string;
}

export async function runCreativeAssistantTurn(params: {
  history: AssistantTurnInput[];
  prompt: string;
  deepThinking?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{
  reply: string;
  thoughtSummary: string;
  modelUsed: string;
  thinkingLevel: 'high' | 'low';
  latencyMs: number;
}> {
  const prompt = params.prompt.trim();
  if (!prompt || prompt.length > 16000) {
    throw new CreativeStudioError(
      'Message must be between 1 and 16,000 characters.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const safeHistory = (Array.isArray(params.history) ? params.history : [])
    .slice(-16)
    .filter((m) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 6000),
    }));

  const userContent: Array<Record<string, unknown>> = [];
  if (params.imageBase64) {
    const img = sanitizeImageInput(params.imageBase64, params.imageMimeType ?? 'image/png');
    userContent.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.cleanBase64,
    });
  }
  userContent.push({ type: 'text', text: prompt });

  // Build stateless turn input (store: false) so private scripts are never retained server-side
  // and untrusted client interaction IDs are never forwarded across users.
  const inputSteps: Array<Record<string, unknown>> = [];
  for (const msg of safeHistory) {
    if (msg.role === 'user') {
      inputSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: msg.text }],
      });
    } else {
      inputSteps.push({
        type: 'model_output',
        content: [{ type: 'text', text: msg.text }],
      });
    }
  }
  inputSteps.push({
    type: 'user_input',
    content: userContent,
  });

  const modelUsed = 'gemini-helium';
  const thinkingLevel = params.deepThinking ? 'high' : 'low';
  const { ai } = getClients();
  const started = Date.now();

  try {
    const interaction = await ai.interactions.create({
      model: modelUsed,
      system_instruction:
        'You are CommandAI\'s Script Doctor & Creative Co-Pilot. Help directors sharpen hooks, tighten pacing, refine visual prompts, fix continuity gaps, and critique uploaded storyboard frames or images with clear, practical, actionable notes.',
      input: inputSteps as never,
      generation_config: {
        thinking_level: thinkingLevel,
      } as never,
      store: false,
    });

    const thoughtSummary = (interaction.steps ?? [])
      .filter((s) => s.type === 'thought')
      .map((s) => {
        const sum = (s as { summary?: Array<{ type?: string; text?: string }> }).summary;
        return Array.isArray(sum)
          ? sum
              .filter((c) => c.type === 'text' && typeof c.text === 'string')
              .map((c) => c.text)
              .join('')
          : '';
      })
      .filter(Boolean)
      .join('\n')
      .slice(0, 2000);

    return {
      reply: interaction.output_text?.trim() || 'No response text returned.',
      thoughtSummary,
      modelUsed,
      thinkingLevel,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw mapUpstreamError(err, modelUsed, false);
  }
}

// Authenticated, origin-checked WebSocket bridge for Gemini 4 Live Voice Director
const activeLiveSessionsByUser = new Map<string, number>();

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const directHost = String(req.headers.host || '').trim().toLowerCase();
    return (
      (Boolean(forwardedHost) && originHost === forwardedHost) ||
      (Boolean(directHost) && originHost === directHost)
    );
  } catch {
    return false;
  }
}

export function attachLiveDirectorWebSocket(server: http.Server): void {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });

  server.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== '/api/v1/live-director') {
      return;
    }
    if (!isOriginAllowed(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let authedUid: string | null = null;
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearTimeout(authTimer);
      if (authedUid) {
        const current = activeLiveSessionsByUser.get(authedUid) ?? 1;
        if (current <= 1) {
          activeLiveSessionsByUser.delete(authedUid);
        } else {
          activeLiveSessionsByUser.set(authedUid, current - 1);
        }
      }
      try {
        session?.close();
      } catch {
        // Ignore close races
      }
      session = null;
    };

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const authTimer = setTimeout(() => {
      if (!authedUid) {
        sendSafe({ type: 'error', message: 'Authentication timeout.' });
        clientWs.close(4401, 'Auth timeout');
      }
    }, AUTH_TIMEOUT_MS);

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (raw) => {
      if (closed) return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendSafe({ type: 'error', message: 'Invalid JSON message.' });
        return;
      }

      // First message must authenticate using Firebase ID token (never in URL query string)
      if (!authedUid) {
        if (parsed.type !== 'auth' || typeof parsed.idToken !== 'string') {
          sendSafe({ type: 'error', message: 'Authentication message required.' });
          clientWs.close(4401, 'Auth required');
          return;
        }
        try {
          const user = await verifyFirebaseIdToken(parsed.idToken.slice(0, 8192));
          if (!user.emailVerified) {
            sendSafe({ type: 'error', message: 'Please verify your email first.' });
            clientWs.close(4403, 'Email not verified');
            return;
          }
          if (user.email.trim().toLowerCase() !== getAllowedOwnerEmail()) {
            sendSafe({ type: 'error', message: 'Workspace owner access required.' });
            clientWs.close(4403, 'Owner only');
            return;
          }
          const activeCount = activeLiveSessionsByUser.get(user.uid) ?? 0;
          if (activeCount >= MAX_LIVE_SESSIONS_PER_USER) {
            sendSafe({
              type: 'error',
              message: 'Maximum live voice sessions reached. Close another tab first.',
            });
            clientWs.close(4429, 'Too many sessions');
            return;
          }
          clearTimeout(authTimer);
          authedUid = user.uid;
          activeLiveSessionsByUser.set(user.uid, activeCount + 1);

          const voiceName: LiveDirectorVoice = LIVE_DIRECTOR_VOICES.includes(
            parsed.voiceName as LiveDirectorVoice
          )
            ? (parsed.voiceName as LiveDirectorVoice)
            : 'Zephyr';

          const customBrief =
            typeof parsed.systemInstruction === 'string'
              ? parsed.systemInstruction.trim().slice(0, 2000)
              : '';
          const focusRule =
            'Listen strictly to the primary speaker addressing you closely. Ignore faint background chatter, side conversations, TV audio, or room noise.';
          const systemInstruction = customBrief
            ? `You are CommandAI's Live Voice Director. ${focusRule} Help the creator brainstorm hooks, pacing, visual direction, and voiceover lines concisely by voice. Creative context: ${customBrief}`
            : `You are CommandAI's Live Voice Director. ${focusRule} Help the creator brainstorm hooks, pacing, visual direction, and voiceover lines concisely in natural spoken conversation.`;

          const { liveAi } = getClients();
          session = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                sendSafe({ type: 'ready', model: 'gemini-4-live', voiceName });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendSafe({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  sendSafe({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }
                if (content?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendSafe({ type: 'turnComplete' });
                }
              },
              onerror: (ev: { message?: string }) => {
                sendSafe({
                  type: 'error',
                  message: ev?.message || 'Live voice connection encountered an error.',
                });
              },
              onclose: () => {
                sendSafe({ type: 'closed' });
                cleanup();
                if (clientWs.readyState === 1) clientWs.close(1000, 'Live session closed');
              },
            },
          });
        } catch (err) {
          const msg =
            err instanceof CreativeStudioError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Unable to start Live Voice Director.';
          sendSafe({ type: 'error', message: msg });
          cleanup();
          if (clientWs.readyState === 1) clientWs.close(4500, 'Startup error');
        }
        return;
      }

      if (!session) return;

      if (parsed.type === 'audio' && typeof parsed.data === 'string' && parsed.data.length <= 200_000) {
        session.sendRealtimeInput({
          audio: {
            data: parsed.data,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } else if (parsed.type === 'text' && typeof parsed.text === 'string' && parsed.text.trim()) {
        session.sendRealtimeInput({
          text: parsed.text.trim().slice(0, 2000),
        });
      } else if (parsed.type === 'close') {
        cleanup();
        clientWs.close(1000, 'Client requested close');
      }
    });
  });
}
