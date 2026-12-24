export class JubaAnimationError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'JUBA_ANIMATION_ERROR') {
    super(message);
    this.name = 'JubaAnimationError';
    this.status = status;
    this.code = code;
  }
}

export interface JubaShotAnimationParams {
  imageUrl?: string;
  imageBase64?: string;
  imageMimeType?: string;
  prompts: string[];
  durationSec?: number;
  tier?: 'generative' | 'still2motion' | 'auto';
  seed?: number;
}

export interface JubaAnimationResult {
  videoBuffer: Buffer;
  videoUrl: string;
  mimeType: string;
  modelUsed: string;
  degraded: boolean;
  latencyMs: number;
}

interface JubaSubmitResponse {
  job_id?: string;
  status_url?: string;
  error?: string;
  message?: string;
}

interface JubaPollResponse {
  status?: string;
  progress?: number;
  waiting_for?: string;
  result?: {
    video_url?: string;
    degraded?: boolean;
  };
  error?: string | Record<string, unknown>;
}

const JUBA_BASE_URL = 'https://juba65555-animation-api.hf.space';

export async function animateShotsWithJuba(
  params: JubaShotAnimationParams
): Promise<JubaAnimationResult> {
  const started = Date.now();
  const prompts = Array.isArray(params.prompts)
    ? params.prompts.map((p) => String(p).trim()).filter(Boolean)
    : [];
  if (prompts.length === 0) {
    prompts.push('slow camera push-in, subtle motion, natural lighting');
  }

  let imageUrl = params.imageUrl?.trim() || '';
  if (!imageUrl && params.imageBase64) {
    const mime = params.imageMimeType || 'image/png';
    const cleanB64 = params.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    imageUrl = `data:${mime};base64,${cleanB64}`;
  }

  if (!imageUrl) {
    throw new JubaAnimationError(
      'Image URL or valid image base64 is required for Juba animation.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const payload = {
    image_url: imageUrl,
    prompts: prompts.slice(0, 8),
    duration_s: Math.min(10, Math.max(2, Math.round(params.durationSec || 3))),
    tier: params.tier || 'generative',
    seed:
      typeof params.seed === 'number' && Number.isFinite(params.seed) ? params.seed : 42,
  };

  let submitRes: Response;
  try {
    submitRes = await fetch(`${JUBA_BASE_URL}/v1/shots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new JubaAnimationError(
      `Juba Animation API network error: ${err instanceof Error ? err.message : 'Unknown'}`,
      502,
      'UPSTREAM_NETWORK_ERROR'
    );
  }

  const submitText = await submitRes.text().catch(() => '');
  let submitData: JubaSubmitResponse | null = null;
  try {
    submitData = JSON.parse(submitText) as JubaSubmitResponse;
  } catch {
    submitData = null;
  }

  if (!submitRes.ok || !submitData?.job_id) {
    const errDetail =
      submitData?.error ||
      submitData?.message ||
      submitText.slice(0, 220) ||
      `HTTP ${submitRes.status}`;
    throw new JubaAnimationError(
      `Juba Animation submission failed: ${errDetail}`,
      submitRes.status >= 400 && submitRes.status < 600 ? submitRes.status : 502,
      'SUBMISSION_FAILED'
    );
  }

  const jobId = submitData.job_id;
  const pollUrl = `${JUBA_BASE_URL}/v1/jobs/${jobId}`;

  // Poll for completion (up to 3 minutes, checking every 3 seconds)
  const maxPollAttempts = 60;
  let videoUrl = '';
  let degraded = false;

  for (let attempt = 0; attempt < maxPollAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 3000));

    let pollRes: Response;
    try {
      pollRes = await fetch(pollUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      continue; // transient poll network error
    }

    const pollText = await pollRes.text().catch(() => '');
    let pollData: JubaPollResponse | null = null;
    try {
      pollData = JSON.parse(pollText) as JubaPollResponse;
    } catch {
      pollData = null;
    }

    const status = (pollData?.status || '').toLowerCase();
    if (status === 'succeeded' || status === 'completed') {
      videoUrl = pollData?.result?.video_url?.trim() || '';
      degraded = Boolean(pollData?.result?.degraded);
      break;
    }
    if (status === 'failed' || status === 'error') {
      const failReason =
        typeof pollData?.error === 'string'
          ? pollData.error
          : JSON.stringify(pollData?.error || 'Unknown job failure');
      throw new JubaAnimationError(`Juba animation job failed: ${failReason}`, 502, 'JOB_FAILED');
    }
    if (pollData?.waiting_for === 'gpu_quota') {
      // Waiting for HF ZeroGPU quota reset — continue polling
      continue;
    }
  }

  if (!videoUrl) {
    throw new JubaAnimationError(
      'Juba animation job timed out waiting for completion.',
      504,
      'JOB_TIMEOUT'
    );
  }

  // Fetch resulting video buffer from Juba
  let vidRes: Response;
  try {
    vidRes = await fetch(videoUrl, {
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    throw new JubaAnimationError(
      `Failed to download rendered video from Juba: ${err instanceof Error ? err.message : 'Unknown'}`,
      502,
      'VIDEO_DOWNLOAD_FAILED'
    );
  }

  if (!vidRes.ok) {
    throw new JubaAnimationError(
      `Failed to download rendered video (HTTP ${vidRes.status}).`,
      502,
      'VIDEO_DOWNLOAD_FAILED'
    );
  }

  const mimeType = vidRes.headers.get('content-type')?.split(';')[0] || 'video/mp4';
  const videoBuffer = Buffer.from(await vidRes.arrayBuffer());

  return {
    videoBuffer,
    videoUrl,
    mimeType,
    modelUsed: degraded ? 'juba-wan2.2-degraded' : 'juba-wan2.2-generative',
    degraded,
    latencyMs: Date.now() - started,
  };
}
