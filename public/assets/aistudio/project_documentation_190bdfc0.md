# AI Twin Studio

> A React + Vite web application that guides users through generating a custom AI persona portrait, synthesizing spoken audio from a script, and animating the portrait into a short talking-head video using Google's Gemini and Veo models via `@google/genai`.

---

## Table of Contents

1. [Overview](#overview)
2. [Current Features](#current-features)
3. [Tech Stack](#tech-stack)
4. [Project Structure](#project-structure)
5. [Application Workflow & State Machine](#application-workflow--state-machine)
6. [AI Service Layer (`GeminiService`)](#ai-service-layer-geminiservice)
7. [Environment Variables & Configuration](#environment-variables--configuration)
8. [Local Development & Scripts](#local-development--scripts)
9. [UI & Design Notes](#ui--design-notes)
10. [Known Limitations & Technical Debt](#known-limitations--technical-debt)
11. [Potential Enhancements](#potential-enhancements)
12. [License](#license)

---

## Overview

**AI Twin Studio** implements a three-step studio interface:

1. **Define Persona** — Enter a text description of a character/persona to generate a 1:1 studio portrait.
2. **Neural Speech** — Enter a script and select a voice profile to generate spoken audio via text-to-speech.
3. **Animate** — Send the generated portrait and script prompt to Veo to generate a 720p square talking video, then preview and download the MP4.

Metadata in `metadata.json`:

- **Name:** `AI Twin Studio`
- **Description:** *Create your AI twin, generate custom speech, and animate them with realistic lip-sync video generation.*
- **Requested Frame Permissions:** `camera`, `microphone` (declared in `metadata.json`; not yet actively used in the UI code).

---

## Current Features

- **Portrait Generation** (`gemini-2.5-flash-image`): Turns a natural-language persona description into a base64 PNG portrait (`1:1` aspect ratio).
- **Text-to-Speech Synthesis** (`gemini-2.5-flash-preview-tts`): Generates audio from a user-entered script using prebuilt neural voices (`Zephyr`, `Kore`, `Fenrir` selectable in the UI; `Puck` and `Charon` also listed in the `TwinConfig` TypeScript interface).
- **Audio Preview**: Inline play button overlaid on the twin portrait once audio is generated (renders the hidden `<audio>` element conditionally only when `audioUrl` is non-null to avoid empty `src` warnings and source errors).
- **Video Animation & Polling** (`veo-3.1-fast-generate-preview`): Starts an asynchronous image-to-video generation operation (`720p`, `1:1`, `numberOfVideos: 1`), polls every 10 seconds (up to 60 attempts / ~10 minutes), fetches the resulting video URI as a Blob using the `x-goog-api-key` header, and displays it in a looping `<video>` player with a download button (`ai-twin-animation.mp4`).
- **API Key Selector Integration**: Integrates with `window.aistudio.hasSelectedApiKey()` and `window.aistudio.openSelectKey()` to gate video generation behind a user-selected paid key inside AI Studio.
- **Reset Flow**: One-click reset (`CREATE NEW TWIN`) returns the app to its initial state and clears generated media state.
- **Animated UI Feedback**: Step transitions, error alerts, and loading indicators powered by `motion/react` and `lucide-react`.

---

## Tech Stack

### Core Runtime Dependencies

| Package | Version | Used In App? | Purpose |
| :--- | :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.0` | Yes | UI rendering (`StrictMode` root in `src/main.tsx`) |
| `@google/genai` | `^1.29.0` | Yes | Gemini image generation, TTS audio, and Veo video generation |
| `lucide-react` | `^0.546.0` | Yes | UI icons |
| `motion` | `^12.23.24` | Yes | Animations (`motion`, `AnimatePresence`) |
| `clsx` | `^2.1.1` | Yes | Conditional class helper (`cn`) |
| `tailwind-merge` | `^3.5.0` | Yes | Tailwind class deduplication (`cn`) |
| `@tailwindcss/vite` | `^4.1.14` | Yes | Tailwind CSS v4 Vite plugin |
| `@vitejs/plugin-react` | `^5.0.4` | Yes | React fast-refresh/JSX plugin for Vite |
| `vite` | `^6.2.0` | Yes | Dev server and bundler |
| `express` | `^4.21.2` | No (template) | Pre-installed in template; no backend server file exists yet |
| `better-sqlite3` | `^12.4.1` | No (template) | Pre-installed in template; no database code exists yet |
| `dotenv` | `^17.2.3` | No (template) | Pre-installed in template; Vite uses `loadEnv` |
| `react-markdown` | `^10.1.0` | No (installed) | Installed during initial setup; not currently imported |

### Dev Dependencies

- `typescript` (`~5.8.2`)
- `tsx` (`^4.21.0`)
- `tailwindcss` (`^4.1.14`)
- `autoprefixer` (`^10.4.21`)
- `@types/node` (`^22.14.0`)
- `@types/express` (`^4.17.21`)

---

## Project Structure

```text
/
├── .env.example              # Template env vars (GEMINI_API_KEY, APP_URL)
├── .gitignore                # Git ignore rules
├── index.html                # HTML entry point (loads /src/main.tsx)
├── metadata.json             # App name, description, frame permissions
├── package.json              # Dependencies and npm scripts
├── tsconfig.json             # TypeScript compiler configuration
├── vite.config.ts            # Vite config (React, Tailwind, env define, alias)
├── README.md                 # Repo copy of this documentation file
└── src/
    ├── main.tsx              # React DOM entry point
    ├── index.css             # Tailwind CSS v4 import (@import "tailwindcss";)
    ├── App.tsx               # Main UI, state machine, polling, and media preview
    └── services/
        └── geminiService.ts  # Wrapper class around @google/genai SDK
```

---

## Application Workflow & State Machine

`src/App.tsx` drives the UI via a single `Step` union type:

```ts
type Step =
  | 'INITIAL'
  | 'CREATING_TWIN'
  | 'TWIN_READY'
  | 'GENERATING_AUDIO'
  | 'AUDIO_READY'
  | 'GENERATING_VIDEO'
  | 'VIDEO_READY';
```

### State Transitions

```text
INITIAL
  │  (click "GENERATE TWIN")
  ▼
CREATING_TWIN ──(error)──► INITIAL
  │  (portrait returned)
  ▼
TWIN_READY
  │  (click "GENERATE SPEECH")
  ▼
GENERATING_AUDIO ──(error)──► TWIN_READY
  │  (audio returned)
  ▼
AUDIO_READY ◄──(click "REGENERATE SPEECH")──► GENERATING_AUDIO
  │  (click "ANIMATE TWIN" with API key selected)
  ▼
GENERATING_VIDEO ──(error / timeout)──► AUDIO_READY
  │  (video operation done + blob fetched)
  ▼
VIDEO_READY
  │  (click "CREATE NEW TWIN")
  ▼
INITIAL
```

### Key State Variables in `App.tsx`

| State / Ref | Type | Purpose |
| :--- | :--- | :--- |
| `step` | `Step` | Current stage in the generation workflow |
| `description` | `string` | Text prompt describing the AI twin |
| `speechText` | `string` | Spoken script for TTS and video prompting |
| `voice` | `'Puck' \| 'Charon' \| 'Kore' \| 'Fenrir' \| 'Zephyr'` | Selected TTS voice (defaults to `'Zephyr'`) |
| `twinImage` | `string \| null` | Data URL of the generated PNG portrait |
| `audioUrl` | `string \| null` | Data URL of the generated speech audio |
| `videoUrl` | `string \| null` | Object URL (`URL.createObjectURL(blob)`) of the MP4 video |
| `error` | `string \| null` | User-visible error banner text |
| `isApiKeySelected` | `boolean` | Tracks whether a paid API key was selected in `window.aistudio` |
| `loadingMessage` | `string` | Dynamic status text displayed during async operations |
| `geminiRef` | `MutableRefObject<GeminiService \| null>` | Cached service instance initialized on mount |
| `audioRef` | `MutableRefObject<HTMLAudioElement \| null>` | Ref to the conditionally rendered `<audio>` element |

---

## AI Service Layer (`GeminiService`)

Defined in `src/services/geminiService.ts`.

### Exported Types

```ts
export interface TwinConfig {
  description: string;
  imagePrompt: string;
  voiceName: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
}
```

### Methods

#### 1. `constructor(apiKey: string)`
Instantiates `new GoogleGenAI({ apiKey })`.

#### 2. `generateTwinImage(prompt: string): Promise<string>`
- **Model:** `gemini-2.5-flash-image`
- **Prompt Wrapper:**
  > `A high-quality, professional portrait of an AI twin character. Description: ${prompt}. Cinematic lighting, realistic features, looking directly at camera.`
- **Config:** `{ imageConfig: { aspectRatio: "1:1" } }`
- **Output:** First `inlineData` part formatted as `data:image/png;base64,<data>`.
- **Error:** Throws `"No image generated"` if no inline image data is found.

#### 3. `generateSpeech(text: string, voiceName: string = 'Zephyr'): Promise<string>`
- **Model:** `gemini-2.5-flash-preview-tts`
- **Config:**
  - `responseModalities: [Modality.AUDIO]`
  - `speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName`
- **Output:** `data:audio/mp3;base64,<data>` from `response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data`.
- **Error:** Throws `"No audio generated"` if missing.

#### 4. `generateLipSyncVideo(imageB64: string, prompt: string)`
- **Model:** `veo-3.1-fast-generate-preview`
- **Input Image:** Strips the `data:image/png;base64,` prefix and sends `{ imageBytes, mimeType: 'image/png' }`.
- **Prompt Wrapper:**
  > `A high-quality video of this person speaking naturally. ${prompt}. Realistic mouth movements, subtle facial expressions, maintaining eye contact.`
- **Config:** `{ numberOfVideos: 1, resolution: '720p', aspectRatio: '1:1' }`
- **Output:** Returns the long-running video operation object for polling.

#### 5. `pollVideoOperation(operationId: any)`
Calls `this.ai.operations.getVideosOperation({ operation: operationId })` and returns the updated operation status.

---

## Environment Variables & Configuration

### `.env.example`

```env
# GEMINI_API_KEY: Required for Gemini AI API calls.
# AI Studio automatically injects this at runtime from user secrets.
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# APP_URL: The URL where this applet is hosted.
# AI Studio automatically injects this at runtime with the Cloud Run service URL.
APP_URL="MY_APP_URL"
```

### `vite.config.ts`

- Injects `process.env.GEMINI_API_KEY` into the client bundle via `define`.
- Configures `@` path alias to the workspace root.
- Respects `DISABLE_HMR !== 'true'` to toggle HMR in AI Studio.
- Uses `@vitejs/plugin-react` and `@tailwindcss/vite`.

### `tsconfig.json`

- Target: `ES2022`
- Module / Resolution: `ESNext` / `bundler`
- JSX: `react-jsx`
- `noEmit: true`, `allowImportingTsExtensions: true`, `skipLibCheck: true`
- Path alias: `@/* -> ./*`

---

## Local Development & Scripts

Install dependencies:

```bash
npm install
```

Create a local environment file from `.env.example` and provide a valid `GEMINI_API_KEY`:

```bash
cp .env.example .env
```

Available npm scripts in `package.json`:

| Command | Action |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on `0.0.0.0:3000` |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes the `dist/` directory |

---

## UI & Design Notes

- **Theme:** Dark studio aesthetic (`#050505` background, `zinc-900`/`zinc-800` surfaces, `emerald-500` primary accent, subtle emerald/blue blurred atmosphere blobs).
- **Layout:** Responsive 12-column grid (`lg:grid-cols-12`):
  - **Left (5 cols):** Step-by-step controls (`01 Define Persona`, `02 Neural Speech`, `03 Animate`).
  - **Right (7 cols):** Sticky `1:1` preview frame with live step badge, loading spinner, portrait/audio preview, or looping video player with download icon button.
- **Technical Specs Footer:** Three static info cards under the preview (`Resolution: 1024x1024 PX`, `Latency: ~450ms / TOK`, `Engine: GEMINI 2.5`).
- **Audio Element Safety:** The hidden `<audio ref={audioRef} src={audioUrl} />` element is conditionally mounted only when `audioUrl` is truthy.

---

## Known Limitations & Technical Debt

1. **Prompt-driven video, not true audio-driven lip-sync:** `generateLipSyncVideo` sends the portrait image and script text as a prompt to Veo. It does **not** feed the synthesized TTS audio track into Veo or synchronize the generated video's mouth frames with `audioUrl`.
2. **Audio & Video are not synced on playback:** The `VIDEO_READY` view plays only the `<video>` element (`autoPlay loop playsInline`) and does not play or mux the separate TTS audio track (`audioUrl`) into the exported MP4.
3. **TTS audio MIME type handling:** `generateSpeech` prefixes the raw base64 payload with `data:audio/mp3;base64,`. Depending on the actual audio format returned by `gemini-2.5-flash-preview-tts` (which is often PCM/WAV rather than MP3), browsers may fail to decode playback unless the correct MIME type / WAV header is applied.
4. **Client-side API key exposure:** `vite.config.ts` injects `process.env.GEMINI_API_KEY` into the frontend bundle. Outside the AI Studio sandbox, API calls should be proxied through a backend route (`server.ts`) so secret keys are not exposed in browser code.
5. **Voice selector subset:** `App.tsx` renders buttons for `Zephyr`, `Kore`, and `Fenrir`, omitting `Puck` and `Charon` even though they are included in the voice union type.
6. **Progress bar animation on audio preview:** The emerald bar next to the audio play button animates from `0%` to `100%` over a fixed 3 seconds on mount rather than tracking actual `<audio>` playback progress.
7. **Object URL cleanup:** `URL.createObjectURL(blob)` in `handleAnimate` is not paired with `URL.revokeObjectURL(...)` on reset or unmount.
8. **Placeholder HTML title:** `index.html` still has `<title>My Google AI Studio App</title>` instead of `AI Twin Studio`.
9. **Static spec cards:** The footer cards (`1024x1024 PX`, `~450ms / TOK`, `GEMINI 2.5`) are hardcoded strings rather than live metrics (and Veo output is requested at `720p`).
10. **No polling cancellation on unmount/reset:** The recursive `setTimeout(poll, 10000)` loop inside `handleAnimate` does not cancel if the user resets or leaves the page mid-generation.
11. **Unused imports & dependencies:** `Loader2` and `ChevronRight` in `src/App.tsx`, `VideoGenerationReferenceType` in `src/services/geminiService.ts`, and template packages (`express`, `better-sqlite3`, `dotenv`, `react-markdown`) are currently unused.
12. **Window API key check outside AI Studio:** `isApiKeySelected` remains `false` if `window.aistudio` is undefined, which blocks `handleAnimate` when running outside AI Studio.
13. **Error handling on missing video URI:** If `result.done` is true without `result.error` and `downloadLink` is missing, the UI stays stuck in `GENERATING_VIDEO`.
14. **Polling passes original operation reference:** `poll` repeatedly calls `pollVideoOperation(currentOp)` without reassigning `currentOp = result`.

---

## Potential Enhancements

- **Upload a real photo / webcam capture** so users can create a twin from their own likeness (making use of the declared `camera` permission in `metadata.json`).
- **Voice cloning / microphone recording** using the declared `microphone` permission.
- **True audio-driven lip-sync & muxing** via a backend service or FFmpeg WASM to combine the TTS audio with the animated video into a single downloadable MP4.
- **Server-side API proxy** using the already-installed `express` package to keep `GEMINI_API_KEY` off the client.
- **Proper audio decoding & playback controls** (decode raw PCM to WAV if returned by TTS, add real play/pause state and live audio progress bar).
- **Expose all 5 voices** (`Puck`, `Charon`, `Kore`, `Fenrir`, `Zephyr`) and add sample previews.
- **Persist twin projects** (history of portraits, scripts, and generated videos) using a database such as Firestore or SQLite (`better-sqlite3` is already installed).
- **Update `index.html` metadata** (`<title>`, description, OpenGraph tags) to match `AI Twin Studio`.
- **Clean up polling & Blob URLs** with refs/abort flags and `URL.revokeObjectURL`.

---

## License

Source files carry the `SPDX-License-Identifier: Apache-2.0` header.
