import { GoogleGenAI } from '@google/genai';
import {
  AI_PROVIDERS,
  BUILTIN_AI_MODELS,
  type AiCostTier,
  type AiModality,
  type AiProviderId,
} from '../src/packages/domains/aiRouter.ts';
import { extractSpokenTtsScript } from '../src/packages/domains/ttsSanitizer.ts';
import {
  FreeImageError,
  generateFreeTextToImage,
  getCloudflareCredentials,
} from './freeImageService.ts';
import { paidMediaBlockReason } from './paidMedia.ts';
import { SecretKey, readSecretValue } from './secretKeys.ts';

export interface ProviderStatusEntry {
  id: AiProviderId;
  label: string;
  envVarName: string;
  optionalUrlEnvVar?: string;
  configured: boolean;
  modality: 'llm' | 'audio';
  supportsLiveSync: boolean;
  summary: string;
  customDisplayName?: string;
  customDefaultModel?: string;
}

export interface RouterExecuteInput {
  providerId: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  modality?: AiModality;
  systemInstruction?: string;
  prompt: string;
  allowFreeFallback?: boolean;
  dailyPaidCap?: number;
  paidCallsToday?: number;
  workspaceKey?: string;
  jsonSchema?: Record<string, unknown>;
}

export interface RouterExecuteOutput {
  providerId: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  modality: AiModality;
  text: string;
  imageDataUrl?: string;
  latencyMs: number;
  fallbackUsed: boolean;
  attemptedProviders: string[];
}

export class AiRouterError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'AI_ROUTER_ERROR') {
    super(message);
    this.name = 'AiRouterError';
    this.status = status;
    this.code = code;
  }
}

// Server-side daily paid usage tracking keyed by date + workspace key
const serverPaidUsageByDay = new Map<string, number>();

function getTodayBucketKey(workspaceKey = 'default'): string {
  const day = new Date().toISOString().slice(0, 10);
  return `${day}::${workspaceKey.slice(0, 64)}`;
}

function getEffectivePaidCount(workspaceKey: string, clientPaidCount = 0): number {
  const key = getTodayBucketKey(workspaceKey);
  const serverCount = serverPaidUsageByDay.get(key) ?? 0;
  return Math.max(serverCount, Math.max(0, Number(clientPaidCount) || 0));
}

function incrementPaidCount(workspaceKey: string, currentBase: number): number {
  const key = getTodayBucketKey(workspaceKey);
  const next = currentBase + 1;
  serverPaidUsageByDay.set(key, next);
  return next;
}

function cleanEnvValue(raw: string | undefined): string {
  const v = raw?.trim() ?? '';
  if (!v || v === 'MY_GEMINI_API_KEY' || v === 'MY_APP_URL') return '';
  return v;
}

function validateSafeHttpsBaseUrl(raw: string | undefined, fallback: string): string {
  const candidate = cleanEnvValue(raw) || fallback;
  if (!candidate) return '';
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:') return '';
    const host = url.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return '';
    }
    return url.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

interface ResolvedProviderConfig {
  apiKey: string;
  baseUrl: string;
  label: string;
  customDefaultModel?: string;
}

function resolveProviderConfig(providerId: AiProviderId): ResolvedProviderConfig | null {
  switch (providerId) {
    case 'gemini': {
      const apiKey = readSecretValue(SecretKey.GEMINI_API_KEY);
      return apiKey ? { apiKey, baseUrl: '', label: 'Google Gemini' } : null;
    }
    case 'unorouter': {
      const apiKey = readSecretValue(SecretKey.UNOROUTER_API_KEY);
      const baseUrl = validateSafeHttpsBaseUrl(
        readSecretValue(SecretKey.UNOROUTER_BASE_URL),
        'https://api.unorouter.com/v1'
      );
      return apiKey && baseUrl ? { apiKey, baseUrl, label: 'UnoRouter' } : null;
    }
    case 'cloudflare': {
      const creds = getCloudflareCredentials();
      return creds
        ? {
            apiKey: creds.apiToken,
            baseUrl: 'https://api.cloudflare.com/client/v4',
            label: 'Cloudflare Workers AI',
          }
        : null;
    }
    case 'pollinations': {
      return {
        apiKey: 'no-key-required',
        baseUrl: 'https://image.pollinations.ai',
        label: 'Pollinations Classic ($0)',
      };
    }
    case 'qwen': {
      const apiKey = readSecretValue(SecretKey.QWEN_API_KEY);
      const baseUrl = validateSafeHttpsBaseUrl(
        readSecretValue(SecretKey.QWEN_BASE_URL),
        'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
      );
      return apiKey && baseUrl ? { apiKey, baseUrl, label: 'Qwen (DashScope)' } : null;
    }
    case 'elevenlabs': {
      const apiKey = readSecretValue(SecretKey.ELEVENLABS_API_KEY);
      return apiKey
        ? { apiKey, baseUrl: 'https://api.elevenlabs.io/v1', label: 'ElevenLabs' }
        : null;
    }
    case 'openai': {
      const apiKey = readSecretValue(SecretKey.OPENAI_API_KEY);
      return apiKey
        ? { apiKey, baseUrl: 'https://api.openai.com/v1', label: 'OpenAI' }
        : null;
    }
    case 'openrouter': {
      const apiKey = readSecretValue(SecretKey.OPENROUTER_API_KEY);
      return apiKey
        ? { apiKey, baseUrl: 'https://openrouter.ai/api/v1', label: 'OpenRouter' }
        : null;
    }
    case 'custom-1': {
      const customKey = readSecretValue(SecretKey.CUSTOM_AI_API_KEY);
      const anyApiKey = readSecretValue(SecretKey.ANYAPI_API_KEY);
      const apiKey = customKey || anyApiKey;
      const fallbackUrl = anyApiKey && !customKey ? 'https://api.anyapi.ai/v1' : '';
      const baseUrl = validateSafeHttpsBaseUrl(
        readSecretValue(SecretKey.CUSTOM_AI_BASE_URL) || readSecretValue(SecretKey.ANYAPI_BASE_URL),
        fallbackUrl
      );
      const defaultLabel = anyApiKey && !customKey ? 'AnyAPI' : 'Custom Provider 1';
      const label = readSecretValue(SecretKey.CUSTOM_AI_NAME) || defaultLabel;
      const customDefaultModel = readSecretValue(SecretKey.CUSTOM_AI_DEFAULT_MODEL);
      return apiKey && baseUrl ? { apiKey, baseUrl, label, customDefaultModel } : null;
    }
    case 'custom-2': {
      const customKey = readSecretValue(SecretKey.CUSTOM_AI_2_API_KEY);
      const arenaApiKey = readSecretValue(SecretKey.ARENA_API_KEY);
      const apiKey = customKey || arenaApiKey;
      const fallbackUrl = arenaApiKey && !customKey ? 'https://api.arena.ai/v1' : '';
      const baseUrl = validateSafeHttpsBaseUrl(
        readSecretValue(SecretKey.CUSTOM_AI_2_BASE_URL) || readSecretValue(SecretKey.ARENA_BASE_URL),
        fallbackUrl
      );
      const defaultLabel = arenaApiKey && !customKey ? 'Command AI Arena' : 'Custom Provider 2';
      const label = readSecretValue(SecretKey.CUSTOM_AI_2_NAME) || defaultLabel;
      const customDefaultModel =
        readSecretValue(SecretKey.CUSTOM_AI_2_DEFAULT_MODEL) ||
        (arenaApiKey && !customKey ? 'arena-auto' : '');
      return apiKey && baseUrl ? { apiKey, baseUrl, label, customDefaultModel } : null;
    }
  }
}

export function getRouterProviderStatuses(workspaceKey = 'default'): {
  providers: ProviderStatusEntry[];
  serverPaidCallsToday: number;
} {
  const providers: ProviderStatusEntry[] = AI_PROVIDERS.map((descriptor) => {
    const resolved = resolveProviderConfig(descriptor.id);
    return {
      id: descriptor.id,
      label: resolved?.label || descriptor.label,
      envVarName: descriptor.envVarName,
      optionalUrlEnvVar: descriptor.optionalUrlEnvVar,
      configured: Boolean(resolved),
      modality: descriptor.modality,
      supportsLiveSync: descriptor.supportsLiveSync,
      summary: descriptor.summary,
      customDisplayName: resolved?.label,
      customDefaultModel: resolved?.customDefaultModel,
    };
  });

  return {
    providers,
    serverPaidCallsToday: serverPaidUsageByDay.get(getTodayBucketKey(workspaceKey)) ?? 0,
  };
}

async function callGeminiProvider(params: {
  apiKey: string;
  modelId: string;
  modality: AiModality;
  systemInstruction?: string;
  prompt: string;
  jsonSchema?: Record<string, unknown>;
}): Promise<{ text: string; imageDataUrl?: string }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  if (params.modality === 'image') {
    const blocked = paidMediaBlockReason();
    if (blocked) {
      throw new AiRouterError(blocked, 403, 'PAID_MEDIA_OFF');
    }
    const interaction = await ai.interactions.create({
      model: params.modelId,
      input: params.prompt,
      store: false,
      response_format: { type: 'image' } as never,
    });

    const img = interaction.output_image;
    const text = interaction.output_text?.trim() || `Generated image with ${params.modelId}.`;
    if (img?.data) {
      const mime = img.mime_type || 'image/png';
      return {
        text,
        imageDataUrl: `data:${mime};base64,${img.data}`,
      };
    }
    return { text };
  }

  const isTransient503 = (err: unknown): boolean => {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    return /503|UNAVAILABLE|high demand|overloaded|temporar/i.test(msg);
  };

  const runTextCall = async () =>
    ai.interactions.create({
      model: params.modelId,
      input: params.prompt,
      system_instruction: params.systemInstruction || undefined,
      store: false,
      ...(params.jsonSchema
        ? {
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: params.jsonSchema,
            },
          }
        : {}),
    });

  let interaction;
  try {
    interaction = await runTextCall();
  } catch (err) {
    if (!isTransient503(err)) throw err;
    await new Promise((resolve) => setTimeout(resolve, 650));
    interaction = await runTextCall();
  }

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new AiRouterError(`Gemini (${params.modelId}) returned an empty response.`, 502);
  }
  return { text };
}

async function callOpenAiCompatibleProvider(params: {
  providerId: AiProviderId;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  systemInstruction?: string;
  prompt: string;
  expectJson?: boolean;
}): Promise<{ text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    };
    if (params.providerId === 'openrouter' && process.env.APP_URL) {
      headers['HTTP-Referer'] = process.env.APP_URL;
      headers['X-Title'] = 'CommandAI';
    }

    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    if (params.systemInstruction?.trim()) {
      messages.push({
        role: 'system',
        content: params.expectJson
          ? `${params.systemInstruction.trim()}\n\nReturn strictly valid JSON only with no markdown fences.`
          : params.systemInstruction.trim(),
      });
    } else if (params.expectJson) {
      messages.push({
        role: 'system',
        content: 'Return strictly valid JSON only with no markdown fences.',
      });
    }
    messages.push({ role: 'user', content: params.prompt });

    const body: Record<string, unknown> = {
      model: params.modelId,
      messages,
      temperature: params.expectJson ? 0.2 : 0.6,
    };

    const res = await fetch(`${params.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const upstreamErr =
        (parsed?.error as { message?: string } | undefined)?.message ||
        (parsed?.message as string | undefined) ||
        rawText.slice(0, 260) ||
        `HTTP ${res.status}`;
      throw new AiRouterError(
        `${params.providerId} (${params.modelId}) error: ${upstreamErr}`,
        res.status >= 400 && res.status < 600 ? res.status : 502,
        res.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR'
      );
    }

    const choices = parsed?.choices as Array<{
      message?: { content?: string | Array<{ type?: string; text?: string }> };
    }>;
    const rawContent = choices?.[0]?.message?.content;
    let text = '';
    if (typeof rawContent === 'string') {
      text = rawContent.trim();
    } else if (Array.isArray(rawContent)) {
      text = rawContent
        .map((c) => (typeof c?.text === 'string' ? c.text : ''))
        .join('')
        .trim();
    }

    if (!text) {
      throw new AiRouterError(
        `${params.providerId} (${params.modelId}) returned an empty completion.`,
        502
      );
    }

    return { text };
  } catch (err) {
    if (err instanceof AiRouterError) throw err;
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? `${params.providerId} request timed out after 55 seconds.`
        : err instanceof Error
          ? err.message
          : 'Network error calling upstream provider.';
    throw new AiRouterError(message, 502, 'UPSTREAM_NETWORK_ERROR');
  } finally {
    clearTimeout(timeout);
  }
}

function getFreeFallbackCandidates(
  excludeProvider: AiProviderId,
  excludeModel: string
): Array<{ providerId: AiProviderId; modelId: string }> {
  const preferred = BUILTIN_AI_MODELS.filter(
    (m) =>
      m.tier === 'Free' &&
      m.modality === 'text' &&
      !(m.providerId === excludeProvider && m.modelId === excludeModel)
  );
  // Prioritize alternative healthy Gemini Free models first when Gemini is configured
  const sorted = [...preferred].sort((a, b) => {
    const score = (m: typeof a) => {
      if (m.providerId === 'gemini' && m.modelId === 'gemini-helium') return 0;
      if (m.providerId === 'gemini' && m.modelId === 'gemini-3.5-flash-lite') return 1;
      if (m.providerId === excludeProvider) return 2;
      return 3;
    };
    return score(a) - score(b);
  });
  const out: Array<{ providerId: AiProviderId; modelId: string }> = [];
  const seenKeys = new Set<string>();
  for (const candidate of sorted) {
    const key = `${candidate.providerId}::${candidate.modelId}`;
    if (seenKeys.has(key)) continue;
    if (!resolveProviderConfig(candidate.providerId)) continue;
    seenKeys.add(key);
    out.push({ providerId: candidate.providerId, modelId: candidate.modelId });
  }
  return out;
}

export async function executeAiThroughRouter(
  input: RouterExecuteInput
): Promise<RouterExecuteOutput> {
  const modality: AiModality = input.modality ?? 'text';
  if (modality === 'audio' || input.providerId === 'elevenlabs') {
    throw new AiRouterError(
      'Audio requests should use the ElevenLabs voiceover endpoint.',
      400,
      'USE_AUDIO_ENDPOINT'
    );
  }

  const workspaceKey = input.workspaceKey || 'default';
  const paidCap = typeof input.dailyPaidCap === 'number' ? input.dailyPaidCap : 20;
  const currentPaidCount = getEffectivePaidCount(workspaceKey, input.paidCallsToday);

  if (input.tier === 'Paid' && currentPaidCount >= paidCap) {
    throw new AiRouterError(
      `Shared daily Paid API cap reached (${currentPaidCount}/${paidCap}). Switch to a Free model or raise the daily cap in AI Router.`,
      429,
      'DAILY_PAID_CAP_REACHED'
    );
  }

  const attempts: Array<{ providerId: AiProviderId; modelId: string; isFallback: boolean }> = [
    { providerId: input.providerId, modelId: input.modelId, isFallback: false },
  ];

  if (input.tier === 'Free' && input.allowFreeFallback !== false && modality === 'text') {
    for (const fb of getFreeFallbackCandidates(input.providerId, input.modelId)) {
      attempts.push({ ...fb, isFallback: true });
    }
  }

  const attemptedLabels: string[] = [];
  let lastError: AiRouterError | null = null;

  for (const attempt of attempts) {
    const config = resolveProviderConfig(attempt.providerId);
    if (!config) {
      attemptedLabels.push(`${attempt.providerId}:${attempt.modelId} (key not set)`);
      if (!attempt.isFallback && attempts.length === 1) {
        const descriptor = AI_PROVIDERS.find((p) => p.id === attempt.providerId);
        throw new AiRouterError(
          `${descriptor?.label ?? attempt.providerId} key (${descriptor?.envVarName ?? 'API key'}) is not configured in AI Studio Settings > Secrets.`,
          503,
          'PROVIDER_NOT_CONFIGURED'
        );
      }
      continue;
    }

    const started = Date.now();
    attemptedLabels.push(`${attempt.providerId}:${attempt.modelId}`);

    try {
      if (attempt.providerId === 'cloudflare' || attempt.providerId === 'pollinations') {
        if (modality !== 'image') {
          throw new AiRouterError(
            `${config.label} only supports image generation. Select an Image Gen model or set Output modality to image.`,
            400,
            'IMAGE_MODALITY_REQUIRED'
          );
        }
        try {
          const imgOut = await generateFreeTextToImage({
            prompt: input.prompt,
            preferredProvider: attempt.providerId,
          });
          return {
            providerId: attempt.providerId,
            modelId: imgOut.model,
            tier: 'Free',
            modality: 'image',
            text: `Generated $0 image via ${config.label} (${imgOut.model}).`,
            imageDataUrl: imgOut.imageDataUrl,
            latencyMs: imgOut.latencyMs,
            fallbackUsed: attempt.isFallback,
            attemptedProviders: attemptedLabels,
          };
        } catch (err) {
          if (err instanceof FreeImageError) {
            throw new AiRouterError(err.message, err.status, err.code);
          }
          throw err;
        }
      }

      if (attempt.providerId === 'gemini') {
        const res = await callGeminiProvider({
          apiKey: config.apiKey,
          modelId: attempt.modelId,
          modality,
          systemInstruction: input.systemInstruction,
          prompt: input.prompt,
          jsonSchema: input.jsonSchema,
        });
        if (input.tier === 'Paid') {
          incrementPaidCount(workspaceKey, currentPaidCount);
        }
        return {
          providerId: attempt.providerId,
          modelId: attempt.modelId,
          tier: input.tier,
          modality,
          text: res.text,
          imageDataUrl: res.imageDataUrl,
          latencyMs: Date.now() - started,
          fallbackUsed: attempt.isFallback,
          attemptedProviders: attemptedLabels,
        };
      }

      const res = await callOpenAiCompatibleProvider({
        providerId: attempt.providerId,
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        modelId: attempt.modelId,
        systemInstruction: input.systemInstruction,
        prompt: input.prompt,
        expectJson: Boolean(input.jsonSchema),
      });

      if (input.tier === 'Paid') {
        incrementPaidCount(workspaceKey, currentPaidCount);
      }

      return {
        providerId: attempt.providerId,
        modelId: attempt.modelId,
        tier: input.tier,
        modality,
        text: res.text,
        latencyMs: Date.now() - started,
        fallbackUsed: attempt.isFallback,
        attemptedProviders: attemptedLabels,
      };
    } catch (err) {
      lastError =
        err instanceof AiRouterError
          ? err
          : new AiRouterError(
              err instanceof Error ? err.message : 'Upstream execution failed.',
              502
            );
      if (input.tier === 'Paid') {
        // Never silently retry a paid model on a different paid provider
        throw lastError;
      }
    }
  }

  if (lastError) {
    throw lastError;
  }

  const descriptor = AI_PROVIDERS.find((p) => p.id === input.providerId);
  throw new AiRouterError(
    `No configured Free API key found. Add ${descriptor?.envVarName ?? 'UNOROUTER_API_KEY / GEMINI_API_KEY / QWEN_API_KEY'} in AI Studio Settings > Secrets.`,
    503,
    'NO_PROVIDER_CONFIGURED'
  );
}

export async function fetchLiveProviderModels(providerId: AiProviderId): Promise<
  Array<{ id: string; ownedBy?: string }>
> {
  const config = resolveProviderConfig(providerId);
  if (!config) {
    const descriptor = AI_PROVIDERS.find((p) => p.id === providerId);
    throw new AiRouterError(
      `${descriptor?.label ?? providerId} key (${descriptor?.envVarName}) is not configured in Secrets.`,
      503,
      'PROVIDER_NOT_CONFIGURED'
    );
  }

  if (providerId === 'gemini') {
    return BUILTIN_AI_MODELS.filter((m) => m.providerId === 'gemini').map((m) => ({
      id: m.modelId,
      ownedBy: 'google',
    }));
  }

  if (providerId === 'cloudflare' || providerId === 'pollinations') {
    return BUILTIN_AI_MODELS.filter((m) => m.providerId === providerId).map((m) => ({
      id: m.modelId,
      ownedBy: providerId,
    }));
  }

  if (providerId === 'elevenlabs') {
    return [
      { id: 'eleven_flash_v2_5', ownedBy: 'elevenlabs' },
      { id: 'eleven_multilingual_v2', ownedBy: 'elevenlabs' },
      { id: 'eleven_turbo_v2_5', ownedBy: 'elevenlabs' },
    ];
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${config.baseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AiRouterError(
        `Unable to list models from ${config.label} (HTTP ${res.status}).`,
        res.status
      );
    }
    const payload = (await res.json()) as {
      data?: Array<{ id?: string; owned_by?: string }>;
    };
    const items = Array.isArray(payload?.data) ? payload.data : [];
    return items
      .filter((m) => typeof m?.id === 'string' && m.id.trim().length > 0)
      .slice(0, 120)
      .map((m) => ({
        id: String(m.id),
        ownedBy: m.owned_by ? String(m.owned_by) : undefined,
      }));
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchElevenLabsVoices(): Promise<
  Array<{ voiceId: string; name: string; category?: string }>
> {
  const config = resolveProviderConfig('elevenlabs');
  if (!config) {
    throw new AiRouterError(
      'ELEVENLABS_API_KEY is not configured in AI Studio Settings > Secrets.',
      503,
      'PROVIDER_NOT_CONFIGURED'
    );
  }

  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': config.apiKey },
  });
  if (!res.ok) {
    throw new AiRouterError(`ElevenLabs voices error (HTTP ${res.status}).`, res.status);
  }
  const data = (await res.json()) as {
    voices?: Array<{ voice_id?: string; name?: string; category?: string }>;
  };
  return (data.voices ?? [])
    .filter((v) => v.voice_id && v.name)
    .slice(0, 40)
    .map((v) => ({
      voiceId: String(v.voice_id),
      name: String(v.name),
      category: v.category ? String(v.category) : undefined,
    }));
}

export async function synthesizeElevenLabsSpeech(params: {
  text: string;
  voiceId?: string;
  modelId?: string;
  tier?: AiCostTier;
  dailyPaidCap?: number;
  paidCallsToday?: number;
  workspaceKey?: string;
}): Promise<{ audioDataUrl: string; voiceId: string; modelId: string; latencyMs: number }> {
  const config = resolveProviderConfig('elevenlabs');
  if (!config) {
    throw new AiRouterError(
      'ELEVENLABS_API_KEY is not configured in AI Studio Settings > Secrets.',
      503,
      'PROVIDER_NOT_CONFIGURED'
    );
  }

  const cleanText = extractSpokenTtsScript(params.text).slice(0, 2500);
  if (!cleanText) {
    throw new AiRouterError(
      'No spoken words found after removing stage directions and instructions. Provide spoken narration text only.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const workspaceKey = params.workspaceKey || 'default';
  const tier: AiCostTier = params.tier ?? 'Free';
  const paidCap = typeof params.dailyPaidCap === 'number' ? params.dailyPaidCap : 20;
  const currentPaidCount = getEffectivePaidCount(workspaceKey, params.paidCallsToday);

  if (tier === 'Paid' && currentPaidCount >= paidCap) {
    throw new AiRouterError(
      `Shared daily Paid API cap reached (${currentPaidCount}/${paidCap}).`,
      429,
      'DAILY_PAID_CAP_REACHED'
    );
  }

  // Default to Rachel public preset voice if no voice ID env or input supplied
  const voiceId =
    params.voiceId?.trim() ||
    cleanEnvValue(process.env.ELEVENLABS_VOICE_ID) ||
    '21m00Tcm4TlvDq8ikWAM';
  if (!/^[a-zA-Z0-9_-]{4,80}$/.test(voiceId)) {
    throw new AiRouterError('Invalid ElevenLabs voiceId.', 400, 'VALIDATION_ERROR');
  }

  const modelId = params.modelId?.trim() || 'eleven_flash_v2_5';
  const started = Date.now();

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': config.apiKey,
    },
    body: JSON.stringify({
      text: cleanText,
      model_id: modelId,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new AiRouterError(
      `ElevenLabs TTS error (HTTP ${res.status}): ${errText.slice(0, 220)}`,
      res.status >= 400 && res.status < 600 ? res.status : 502
    );
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (tier === 'Paid') {
    incrementPaidCount(workspaceKey, currentPaidCount);
  }

  return {
    audioDataUrl: `data:audio/mpeg;base64,${buf.toString('base64')}`,
    voiceId,
    modelId,
    latencyMs: Date.now() - started,
  };
}
