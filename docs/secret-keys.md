# Secret Keys Manifest (Non-Secret Names Only)

This manifest mirrors `server/secretKeys.ts` (`SecretKey` enum) so coding agents and developers can discover expected Doppler and environment variable names safely without exposing any secret values.

To verify your active Doppler keys without printing values:

```bash
doppler secrets --only-names
```

To run scripts or builds with runtime secret injection (no `.env` file written to disk):

```bash
doppler run -- npm run dev
```

## Vault Bootstrap

| Key Name | Purpose | Required |
| --- | --- | --- |
| `DOPPLER_TOKEN` | Fetches configured secrets into server memory at startup | Optional (local env fallback) |

## AI Provider Keys & Endpoints

| Key Name | Provider / Purpose | Required |
| --- | --- | --- |
| `GEMINI_API_KEY` | Google Gemini text, captioning, OCR, and image services | Optional |
| `UNOROUTER_API_KEY` | UnoRouter multi-model gateway | Optional |
| `UNOROUTER_BASE_URL` | Optional UnoRouter HTTPS base URL override | Optional |
| `UNOROUTER_IMAGE_MODEL` | Optional UnoRouter free image model override | Optional |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Workers AI account identifier | Optional |
| `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI token (`FLUX.1-schnell`) | Optional |
| `QWEN_API_KEY` | Alibaba DashScope / Qwen compatible API key | Optional |
| `QWEN_BASE_URL` | Optional Qwen HTTPS base URL override | Optional |
| `ELEVENLABS_API_KEY` | ElevenLabs TTS voiceover synthesis | Optional |
| `ELEVENLABS_VOICE_ID` | Default ElevenLabs voice ID | Optional |
| `OPENAI_API_KEY` | Optional OpenAI provider slot | Optional |
| `OPENROUTER_API_KEY` | Optional OpenRouter provider slot | Optional |
| `ANYAPI_API_KEY` | Optional AnyAPI gateway key (Custom Slot 1 fallback) | Optional |
| `ANYAPI_BASE_URL` | Optional AnyAPI HTTPS base URL | Optional |
| `ARENA_API_KEY` | Optional Arena AI gateway key (Custom Slot 2 fallback) | Optional |
| `ARENA_BASE_URL` | Optional Arena AI HTTPS base URL | Optional |
| `CUSTOM_AI_NAME` | Display label for Custom Provider Slot 1 | Optional |
| `CUSTOM_AI_BASE_URL` | HTTPS base URL for Custom Provider Slot 1 | Optional |
| `CUSTOM_AI_API_KEY` | API key for Custom Provider Slot 1 | Optional |
| `CUSTOM_AI_DEFAULT_MODEL` | Default model ID for Custom Provider Slot 1 | Optional |
| `CUSTOM_AI_2_NAME` | Display label for Custom Provider Slot 2 | Optional |
| `CUSTOM_AI_2_BASE_URL` | HTTPS base URL for Custom Provider Slot 2 | Optional |
| `CUSTOM_AI_2_API_KEY` | API key for Custom Provider Slot 2 | Optional |
| `CUSTOM_AI_2_DEFAULT_MODEL` | Default model ID for Custom Provider Slot 2 | Optional |
| `HEYGEN_API_KEY` | Optional HeyGen avatar video generation key | Optional |

## Runtime Controls & Access

| Key Name | Purpose | Required |
| --- | --- | --- |
| `ALLOW_PAID_MEDIA` | Set to `"true"` to unlock paid media endpoints | Optional |
| `APP_URL` | Hosted application URL (used for OpenRouter referer header) | Optional |
| `ALLOWED_OWNER_EMAIL` | Optional override for authorized owner email | Optional |
| `FIREBASE_PROJECT_ID` | Server-side Firebase token verification project ID | Optional |
| `GCLOUD_PROJECT` | Fallback GCP project ID for token verification | Optional |
