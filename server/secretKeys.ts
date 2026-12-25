/**
 * Non-secret manifest of all server environment / Doppler secret key names.
 * Keep this strictly limited to uppercase key names — NEVER store values here.
 *
 * Sync safely from Doppler with:
 *   doppler secrets --only-names
 */
export enum SecretKey {
  DOPPLER_TOKEN = 'DOPPLER_TOKEN',

  // AI provider API keys & endpoints
  GEMINI_API_KEY = 'GEMINI_API_KEY',
  UNOROUTER_API_KEY = 'UNOROUTER_API_KEY',
  UNOROUTER_BASE_URL = 'UNOROUTER_BASE_URL',
  UNOROUTER_IMAGE_MODEL = 'UNOROUTER_IMAGE_MODEL',
  CLOUDFLARE_ACCOUNT_ID = 'CLOUDFLARE_ACCOUNT_ID',
  CLOUDFLARE_API_TOKEN = 'CLOUDFLARE_API_TOKEN',
  QWEN_API_KEY = 'QWEN_API_KEY',
  QWEN_BASE_URL = 'QWEN_BASE_URL',
  ELEVENLABS_API_KEY = 'ELEVENLABS_API_KEY',
  ELEVENLABS_VOICE_ID = 'ELEVENLABS_VOICE_ID',
  OPENAI_API_KEY = 'OPENAI_API_KEY',
  OPENROUTER_API_KEY = 'OPENROUTER_API_KEY',
  ANYAPI_API_KEY = 'ANYAPI_API_KEY',
  ANYAPI_BASE_URL = 'ANYAPI_BASE_URL',
  ARENA_API_KEY = 'ARENA_API_KEY',
  ARENA_BASE_URL = 'ARENA_BASE_URL',
  CUSTOM_AI_NAME = 'CUSTOM_AI_NAME',
  CUSTOM_AI_BASE_URL = 'CUSTOM_AI_BASE_URL',
  CUSTOM_AI_API_KEY = 'CUSTOM_AI_API_KEY',
  CUSTOM_AI_DEFAULT_MODEL = 'CUSTOM_AI_DEFAULT_MODEL',
  CUSTOM_AI_2_NAME = 'CUSTOM_AI_2_NAME',
  CUSTOM_AI_2_BASE_URL = 'CUSTOM_AI_2_BASE_URL',
  CUSTOM_AI_2_API_KEY = 'CUSTOM_AI_2_API_KEY',
  CUSTOM_AI_2_DEFAULT_MODEL = 'CUSTOM_AI_2_DEFAULT_MODEL',
  HEYGEN_API_KEY = 'HEYGEN_API_KEY',

  // Runtime controls & deployment config
  ALLOW_PAID_MEDIA = 'ALLOW_PAID_MEDIA',
  APP_URL = 'APP_URL',
  ALLOWED_OWNER_EMAIL = 'ALLOWED_OWNER_EMAIL',
  FIREBASE_PROJECT_ID = 'FIREBASE_PROJECT_ID',
  GCLOUD_PROJECT = 'GCLOUD_PROJECT',
}

const PLACEHOLDER_VALUES = new Set(['MY_GEMINI_API_KEY', 'MY_APP_URL']);

export function getSecretKeyNames(): string[] {
  return Object.values(SecretKey);
}

/**
 * Centralized server-side secret lookup. Filters out blank values and template
 * placeholders without ever logging or returning secret contents to clients.
 */
export function readSecretValue(key: SecretKey): string {
  const raw = process.env[key];
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || PLACEHOLDER_VALUES.has(value)) return '';
  return value;
}

/**
 * Non-secret presence report safe to return to authenticated admin status endpoints.
 */
export function getSecretPresenceMap(): Record<SecretKey, boolean> {
  const out = {} as Record<SecretKey, boolean>;
  for (const key of Object.values(SecretKey)) {
    out[key] = readSecretValue(key).length > 0;
  }
  return out;
}
