export type FreeImageProviderId = 'cloudflare' | 'unorouter' | 'pollinations';

export const FREE_IMAGE_MODEL_IDS = [
  'free-auto',
  '@cf/black-forest-labs/flux-1-schnell',
  'pollinations-sana',
] as const;
export type FreeImageModelId = (typeof FREE_IMAGE_MODEL_IDS)[number];

export class FreeImageError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'FREE_IMAGE_ERROR') {
    super(message);
    this.name = 'FreeImageError';
    this.status = status;
    this.code = code;
  }
}

function cleanEnvValue(raw: string | undefined): string {
  const v = raw?.trim() ?? '';
  if (!v || v === 'MY_GEMINI_API_KEY' || v === 'MY_APP_URL') return '';
  return v;
}

export function getCloudflareCredentials(): { accountId: string; apiToken: string } | null {
  const accountId = cleanEnvValue(process.env.CLOUDFLARE_ACCOUNT_ID);
  const apiToken = cleanEnvValue(process.env.CLOUDFLARE_API_TOKEN);
  if (!accountId || !apiToken) return null;
  if (!/^[a-f0-9]{16,64}$/i.test(accountId)) {
    return null;
  }
  return { accountId, apiToken };
}

export function hasInvalidCloudflareAccountId(): boolean {
  const accountId = cleanEnvValue(process.env.CLOUDFLARE_ACCOUNT_ID);
  const apiToken = cleanEnvValue(process.env.CLOUDFLARE_API_TOKEN);
  return Boolean(apiToken && accountId && !/^[a-f0-9]{16,64}$/i.test(accountId));
}

export function isCloudflareImageConfigured(): boolean {
  return Boolean(getCloudflareCredentials());
}

export function isFreeImageModelId(modelId: string | undefined): modelId is FreeImageModelId {
  return Boolean(modelId && (FREE_IMAGE_MODEL_IDS as readonly string[]).includes(modelId.trim()));
}

function detectMimeFromBase64(b64: string, fallback = 'image/png'): string {
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('iVBOR')) return 'image/png';
  if (b64.startsWith('UklGR')) return 'image/webp';
  return fallback;
}

export function getPollinationsDimensions(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return { width: 768, height: 432 };
    case '9:16':
      return { width: 432, height: 768 };
    case '2:3':
      return { width: 512, height: 768 };
    case '3:2':
      return { width: 768, height: 512 };
    case '3:4':
      return { width: 576, height: 768 };
    case '4:3':
      return { width: 768, height: 576 };
    case '4:5':
      return { width: 616, height: 768 };
    case '5:4':
      return { width: 768, height: 616 };
    case '21:9':
      return { width: 768, height: 328 };
    case '1:1':
    default:
      return { width: 768, height: 768 };
  }
}

export function formatCloudflareFluxPrompt(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: string;
}): string {
  const base = params.prompt.replace(/\s+/g, ' ').trim();
  const ratio = params.aspectRatio?.trim();
  const framing =
    ratio === '16:9' || ratio === '21:9'
      ? 'Wide cinematic horizontal composition.'
      : ratio === '9:16' || ratio === '2:3' || ratio === '3:4' || ratio === '4:5'
        ? 'Vertical portrait framing.'
        : '';
  const avoid = params.negativePrompt?.replace(/\s+/g, ' ').trim();
  const parts = [base, framing, avoid ? `Avoid: ${avoid}.` : ''].filter(Boolean);
  return parts.join(' ').slice(0, 2000);
}

export function buildPollinationsClassicUrl(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: string;
  seed?: number;
}): { url: string; width: number; height: number; seed: number } {
  const { width, height } = getPollinationsDimensions(params.aspectRatio || '16:9');
  const rawPrompt = params.prompt.replace(/\s+/g, ' ').trim();
  const avoid = params.negativePrompt?.replace(/\s+/g, ' ').trim();
  const combined = avoid ? `${rawPrompt} (no ${avoid})` : rawPrompt;
  const shortPrompt = combined.slice(0, 460);
  const seed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.max(1, Math.floor(params.seed))
      : Math.floor(Math.random() * 1_000_000) + 1;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(shortPrompt)}?width=${width}&height=${height}&seed=${seed}`;
  return { url, width, height, seed };
}

export async function generateCloudflareFluxImage(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: string;
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  provider: 'cloudflare';
  model: '@cf/black-forest-labs/flux-1-schnell';
  latencyMs: number;
}> {
  if (hasInvalidCloudflareAccountId()) {
    throw new FreeImageError(
      'CLOUDFLARE_ACCOUNT_ID must be a 32-character hexadecimal Cloudflare Account ID (copy it from the Cloudflare Dashboard URL or Workers & Pages sidebar).',
      400,
      'INVALID_CLOUDFLARE_ACCOUNT_ID'
    );
  }
  const creds = getCloudflareCredentials();
  if (!creds) {
    throw new FreeImageError(
      'Cloudflare Workers AI is not configured yet. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in AI Studio Settings > Secrets (Free plan includes 10,000 Neurons/day with $0 billing).',
      503,
      'PROVIDER_NOT_CONFIGURED'
    );
  }

  const started = Date.now();
  const formattedPrompt = formatCloudflareFluxPrompt(params);
  // Hardcoded Cloudflare Workers AI endpoint with strictly validated hex account ID.
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.accountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt: formattedPrompt }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (err) {
    throw new FreeImageError(
      err instanceof Error && err.name === 'AbortError'
        ? 'Cloudflare Workers AI image request timed out after 90 seconds.'
        : `Cloudflare Workers AI network error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      502,
      'UPSTREAM_NETWORK_ERROR'
    );
  }

  const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
  if (res.ok && contentType.startsWith('image/')) {
    const mimeType = contentType.split(';')[0] || 'image/png';
    const b64 = Buffer.from(await res.arrayBuffer()).toString('base64');
    return {
      imageDataUrl: `data:${mimeType};base64,${b64}`,
      mimeType,
      provider: 'cloudflare',
      model: '@cf/black-forest-labs/flux-1-schnell',
      latencyMs: Date.now() - started,
    };
  }

  const rawText = await res.text().catch(() => '');
  interface CloudflareImageJsonResponse {
    success?: boolean;
    result?: { image?: string };
    errors?: Array<{ message?: string; code?: number }>;
  }
  let parsed: CloudflareImageJsonResponse | null = null;
  try {
    parsed = JSON.parse(rawText) as CloudflareImageJsonResponse;
  } catch {
    parsed = null;
  }

  if (!res.ok || parsed?.success === false) {
    const cfMsg =
      parsed?.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
      rawText.slice(0, 240) ||
      `HTTP ${res.status}`;
    if (res.status === 401 || res.status === 403) {
      throw new FreeImageError(
        `Cloudflare Workers AI authentication failed (${cfMsg}). Verify CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (needs Workers AI Read permission) in Settings > Secrets.`,
        res.status,
        'CLOUDFLARE_AUTH_ERROR'
      );
    }
    if (res.status === 429) {
      throw new FreeImageError(
        `Cloudflare Workers AI daily free limit (10,000 Neurons/day) or rate limit reached (${cfMsg}). Resets at 00:00 UTC with $0 overage billing.`,
        429,
        'CLOUDFLARE_RATE_LIMIT'
      );
    }
    throw new FreeImageError(
      `Cloudflare Workers AI error (HTTP ${res.status}): ${cfMsg}`,
      res.status >= 400 && res.status < 600 ? res.status : 502,
      'CLOUDFLARE_API_ERROR'
    );
  }

  const b64Image = parsed?.result?.image?.trim();
  if (!b64Image) {
    throw new FreeImageError(
      'Cloudflare Workers AI returned no image payload.',
      502,
      'NO_IMAGE_OUTPUT'
    );
  }

  const mimeType = detectMimeFromBase64(b64Image, 'image/jpeg');
  return {
    imageDataUrl: `data:${mimeType};base64,${b64Image}`,
    mimeType,
    provider: 'cloudflare',
    model: '@cf/black-forest-labs/flux-1-schnell',
    latencyMs: Date.now() - started,
  };
}

// Serialize Pollinations Classic fetches on the server so concurrent batch tasks don't collide on the single-IP rate limit.
let pollinationsQueue: Promise<void> = Promise.resolve();

export async function generatePollinationsClassicImage(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: string;
  seed?: number;
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  provider: 'pollinations';
  model: 'pollinations-sana';
  latencyMs: number;
}> {
  const run = async () => {
    const started = Date.now();
    const { url } = buildPollinationsClassicUrl(params);

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'image/*',
          'User-Agent': 'CommandAI/1.0',
        },
        signal: AbortSignal.timeout(65_000),
      });
    } catch (err) {
      throw new FreeImageError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Pollinations Classic image request timed out after 65 seconds.'
          : `Pollinations Classic network error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        502,
        'UPSTREAM_NETWORK_ERROR'
      );
    }

    if (res.status === 429) {
      throw new FreeImageError(
        'Pollinations Classic free no-key cooldown reached (1 image per 45 seconds per IP). Wait ~45s before retrying this beat, or add free Cloudflare Workers AI keys (10,000 Neurons/day, $0 billing) in Settings > Secrets.',
        429,
        'POLLINATIONS_RATE_LIMIT'
      );
    }

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 220);
      throw new FreeImageError(
        `Pollinations Classic error (HTTP ${res.status}): ${detail || 'Upstream image unavailable.'}`,
        res.status >= 400 && res.status < 600 ? res.status : 502,
        'POLLINATIONS_API_ERROR'
      );
    }

    const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.startsWith('image/')) {
      const textPreview = (await res.text().catch(() => '')).slice(0, 200);
      throw new FreeImageError(
        `Pollinations Classic returned non-image response (${contentType || 'unknown'}): ${textPreview}`,
        502,
        'NO_IMAGE_OUTPUT'
      );
    }

    const mimeType = contentType.split(';')[0] || 'image/jpeg';
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 128) {
      throw new FreeImageError('Pollinations Classic returned an empty image.', 502, 'NO_IMAGE_OUTPUT');
    }

    return {
      imageDataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
      mimeType,
      provider: 'pollinations' as const,
      model: 'pollinations-sana' as const,
      latencyMs: Date.now() - started,
    };
  };

  const task = pollinationsQueue.then(run, run);
  pollinationsQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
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

async function generateUnoRouterFreeImage(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: string;
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  provider: 'unorouter';
  model: string;
  latencyMs: number;
}> {
  const apiKey = cleanEnvValue(process.env.UNOROUTER_API_KEY);
  const baseUrl = validateSafeHttpsBaseUrl(
    process.env.UNOROUTER_BASE_URL,
    'https://api.unorouter.com/v1'
  );
  if (!apiKey || !baseUrl) {
    throw new FreeImageError('UNOROUTER_API_KEY is not configured.', 503, 'PROVIDER_NOT_CONFIGURED');
  }
  const started = Date.now();
  const model = cleanEnvValue(process.env.UNOROUTER_IMAGE_MODEL) || 'flux-2-dev:free';
  const ratio = params.aspectRatio || '16:9';
  const size = ratio === '16:9' ? '1792x1024' : ratio === '9:16' ? '1024x1792' : '1024x1024';
  const prompt = params.negativePrompt?.trim()
    ? `${params.prompt.trim()}\nAvoid: ${params.negativePrompt.trim()}`
    : params.prompt.trim();

  const res = await fetch(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, n: 1, size }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 220);
    throw new FreeImageError(`UnoRouter image error (HTTP ${res.status}): ${detail}`, res.status, 'UNOROUTER_ERROR');
  }
  const body = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const image = body.data?.[0];
  if (image?.b64_json) {
    const mimeType = detectMimeFromBase64(image.b64_json, 'image/png');
    return {
      imageDataUrl: `data:${mimeType};base64,${image.b64_json}`,
      mimeType,
      provider: 'unorouter',
      model,
      latencyMs: Date.now() - started,
    };
  }
  if (image?.url?.startsWith('data:image/')) {
    const mimeType = /^data:([^;]+);/.exec(image.url)?.[1] ?? 'image/png';
    return {
      imageDataUrl: image.url,
      mimeType,
      provider: 'unorouter',
      model,
      latencyMs: Date.now() - started,
    };
  }
  if (image?.url?.startsWith('https://')) {
    const file = await fetch(image.url, { signal: AbortSignal.timeout(60_000) });
    const mime = file.headers.get('content-type')?.split(';')[0] ?? '';
    if (file.ok && mime.startsWith('image/')) {
      const base64 = Buffer.from(await file.arrayBuffer()).toString('base64');
      return {
        imageDataUrl: `data:${mime};base64,${base64}`,
        mimeType: mime,
        provider: 'unorouter',
        model,
        latencyMs: Date.now() - started,
      };
    }
  }
  throw new FreeImageError('UnoRouter returned no image data.', 502, 'NO_IMAGE_OUTPUT');
}

export async function generateFreeTextToImage(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: string;
  preferredProvider?: 'auto' | FreeImageProviderId;
}): Promise<{
  imageDataUrl: string;
  mimeType: string;
  provider: FreeImageProviderId;
  model: string;
  latencyMs: number;
}> {
  const mode = params.preferredProvider ?? 'auto';
  if (mode === 'cloudflare') {
    return generateCloudflareFluxImage(params);
  }
  if (mode === 'pollinations') {
    return generatePollinationsClassicImage(params);
  }
  if (mode === 'unorouter') {
    return generateUnoRouterFreeImage(params);
  }

  // Auto order ($0 billing): Cloudflare Workers AI Free -> UnoRouter Free -> Pollinations Classic ($0 no-key)
  const errors: string[] = [];

  if (isCloudflareImageConfigured()) {
    try {
      return await generateCloudflareFluxImage(params);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Cloudflare failed');
    }
  }

  if (cleanEnvValue(process.env.UNOROUTER_API_KEY)) {
    try {
      return await generateUnoRouterFreeImage(params);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'UnoRouter failed');
    }
  }

  try {
    return await generatePollinationsClassicImage(params);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Pollinations Classic failed';
    if (errors.length > 0 && err instanceof FreeImageError) {
      throw new FreeImageError(`${errors[0]} · Fallback (${msg})`, err.status, err.code);
    }
    throw err;
  }
}
