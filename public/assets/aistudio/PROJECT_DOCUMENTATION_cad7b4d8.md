# VeloGen AI — Multi-Modal Creative Studio

Comprehensive technical and product documentation for **VeloGen AI**, a client-side React + TypeScript creative studio powered by the `@google/genai` SDK (Gemini and Veo models) and browser-native Web Audio / Canvas / MediaRecorder APIs.

> **Related Docs:** For a focused breakdown of every AI agent and processing engine's role and capability matrix, see [`PROJECT_BOTS_AND_CAPABILITIES.md`](./PROJECT_BOTS_AND_CAPABILITIES.md).

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack & Dependencies](#2-tech-stack--dependencies)
3. [Repository Structure](#3-repository-structure)
4. [Setup, Configuration & Scripts](#4-setup-configuration--scripts)
5. [High-Level Architecture](#5-high-level-architecture)
6. [User Interface & Workflows](#6-user-interface--workflows)
7. [AI Services & Model Reference (`services/geminiService.ts`)](#7-ai-services--model-reference-servicesgeminiservice.ts)
8. [Data Models & Type Definitions (`types.ts`)](#8-data-models--type-definitions-typests)
9. [Media Processing Utilities (`utils/`)](#9-media-processing-utilities-utils)
10. [Known Gaps, Caveats & Technical Debt](#10-known-gaps-caveats--technical-debt)
11. [Recommended Roadmap](#11-recommended-roadmap)

---

## 1. Project Overview

* **App Name:** `VeloGen AI - Multi-Modal Creative Studio` (`metadata.json`)
* **Package Name:** `velogen-ai---multi-modal-creative-studio` (`package.json`)
* **Version:** `0.0.0` (private ESM package)
* **Description:** An all-in-one browser-based studio featuring script-to-video production, AI image generation and editing, deep-reasoning creative chat, and real-time voice conversation.
* **Required Browser Permissions:** `microphone` (declared in `metadata.json`, used by the **Live** voice tab).
* **Persistence Model:** Purely in-memory React state (no backend server or database). Users can export storyboards (`storyboard.txt`), scene configurations (`production_config.json`), and mastered video files directly from the browser.

### Core Capabilities

| Workspace Tab | Purpose |
| :--- | :--- |
| **Studio** | Import or author scene-based scripts, assign visual styles, upload seed frames, configure narration/music/export options, run end-to-end video production, and download mastered output. |
| **Image Lab** | Generate images from text prompts or iteratively edit the current generated image via natural-language instructions. |
| **Assistant** | Multi-turn creative chat with optional extended reasoning ("Deep Thought" mode with a 32,768-token thinking budget). |
| **Live** | Real-time bidirectional voice session over the Gemini Live API using microphone capture (16 kHz PCM) and streaming audio playback (24 kHz PCM). |

---

## 2. Tech Stack & Dependencies

### Runtime Dependencies (`package.json`)

| Package | Version | Role |
| :--- | :--- | :--- |
| `react` | `^19.2.4` | UI framework (functional components and hooks) |
| `react-dom` | `^19.2.4` | DOM rendering (`ReactDOM.createRoot`) |
| `@google/genai` | `^1.41.0` | Official Google GenAI SDK for Gemini text, JSON, image, TTS, Veo video, and Live audio APIs |

### Development Dependencies (`package.json`)

| Package | Version | Role |
| :--- | :--- | :--- |
| `vite` | `^6.2.0` | Dev server and production bundler |
| `@vitejs/plugin-react` | `^5.0.0` | React Fast Refresh and JSX transformation |
| `typescript` | `~5.8.2` | Static typing (`ES2022`, `react-jsx`, bundler module resolution) |
| `@types/node` | `^22.14.0` | Node.js type definitions (`path`, `process.env`, `__dirname`) |

### Browser / External Assets (`index.html`)

* **Tailwind CSS:** Loaded via CDN (`https://cdn.tailwindcss.com`)
* **Typography:** Google Fonts `Inter` (`300`, `400`, `500`, `600`, `700`)
* **Import Map:** Maps `react`, `react-dom/`, `react/`, and `@google/genai` to `https://esm.sh/...`
* **Custom Utility Classes (inline `<style>`):**
  * `.glass` — translucent card surface with `backdrop-filter: blur(12px)` and subtle white border
  * `.gradient-text` / `.gradient-bg` — indigo-to-purple gradient (`#6366f1` → `#a855f7`)
* **Background Music Presets (`App.tsx`):**
  * Cyber Tech Atmos: `https://assets.mixkit.co/music/preview/mixkit-tech-house-vibes-130.mp3`
  * Lo-Fi Urban Beat: `https://assets.mixkit.co/music/preview/mixkit-hip-hop-02-738.mp3`
  * Cinematic Grandeur: `https://assets.mixkit.co/music/preview/mixkit-dreaming-big-31.mp3`

---

## 3. Repository Structure

The project uses a flat root layout (no `src/` directory):

```text
/
├── App.tsx                          # Main React application (Header, StyleTile, 4 tabs, Script modal, pipeline orchestration)
├── index.tsx                        # React 19 entry point mounting <App /> into #root
├── index.html                       # HTML shell, Tailwind CDN, Inter font, glass/gradient CSS, import map
├── metadata.json                    # App name, description, and requested frame permissions ("microphone")
├── package.json                     # Dependencies and npm scripts
├── bun.lock                         # Lockfile
├── tsconfig.json                    # TypeScript compiler configuration
├── vite.config.ts                   # Vite config (port 3000, host 0.0.0.0, '@' alias, env injection)
├── types.ts                         # Shared TypeScript interfaces, union types, and enums
├── services/
│   └── geminiService.ts             # Singleton GeminiService class wrapping all @google/genai calls
├── utils/
│   ├── audioUtils.ts                # Base64 encoding/decoding, PCM-to-AudioBuffer, AudioBuffer-to-WAV
│   └── videoMixer.ts                # Canvas + Web Audio API + MediaRecorder client-side video/audio mastering
├── PROJECT_BOTS_AND_CAPABILITIES.md # Detailed breakdown of each AI agent/bot and capability matrix
└── PROJECT_DOCUMENTATION.md         # This comprehensive project documentation
```

---

## 4. Setup, Configuration & Scripts

### Environment Variables

Defined and loaded via `vite.config.ts` using `loadEnv(mode, '.', '')`:

| Variable | Injected As | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | `process.env.API_KEY` and `process.env.GEMINI_API_KEY` | API key passed to `new GoogleGenAI({ apiKey: process.env.API_KEY })` in `services/geminiService.ts` and appended when fetching generated Veo video URIs. |

> **AI Studio Key Picker Integration:** `App.tsx` also calls `window.aistudio.openSelectKey()` (from the Header "API Key" button) and `window.aistudio.hasSelectedApiKey()` prior to running video/image generation workflows.

### npm Scripts (`package.json`)

| Command | Action |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on `0.0.0.0:3000` |
| `npm run build` | Builds the production bundle with Vite |
| `npm run preview` | Previews the production build locally |

### TypeScript Configuration (`tsconfig.json`)

* Target / Module: `ES2022` / `ESNext`
* Libs: `ES2022`, `DOM`, `DOM.Iterable`
* JSX: `react-jsx`
* Module Resolution: `bundler`, `allowImportingTsExtensions: true`, `noEmit: true`
* Path Alias: `@/*` → `./*` (mirrored in `vite.config.ts`)
* `skipLibCheck: true`, `isolatedModules: true`, `moduleDetection: "force"`

---

## 5. High-Level Architecture

```text
┌────────────────────────────────────────────────────────────────────────┐
│                            Browser (React 19)                          │
│  App.tsx                                                               │
│   ├── Header (Tab switcher + API Key trigger)                          │
│   ├── Studio Tab ──► Script Modal ─┐                                   │
│   │                  Style Engine ─┤                                   │
│   │                  Master Sync  ─┼──► services/geminiService.ts      │
│   ├── Image Lab Tab ───────────────┤     └── @google/genai SDK         │
│   ├── Assistant Tab ───────────────┤         ├── gemini-3-flash-preview│
│   └── Live Tab ────────────────────┘         ├── gemini-3-pro-preview  │
│                                              ├── gemini-3-pro-image-*  │
│                                              ├── gemini-2.5-flash-*    │
│                                              └── veo-3.1-fast-*        │
│                                                                        │
│   Client-Side Media Engine                                             │
│   ├── utils/audioUtils.ts  (Base64 ↔ PCM Int16 ↔ AudioBuffer ↔ WAV)    │
│   └── utils/videoMixer.ts  (HTMLVideo + Canvas 30fps + WebAudio        │
│                             + MediaRecorder → Blob URL)                │
└────────────────────────────────────────────────────────────────────────┘
```

### End-to-End Studio Production Pipeline (`generateFullVideo`)

When the user clicks **Master Sync Production** in the Studio tab, `App.tsx` executes the following sequence:

1. **Key Check:** Calls `window.aistudio.hasSelectedApiKey()`; if false, opens `openSelectKey()`.
2. **Visual Anchor Seeding:** If `scenes[0].imageBase64` is empty, calls `geminiService.generateImagePro(scenes[0].visualDescription || scenes[0].prompt, '1K', '16:9')` and stores the result on Scene 1.
3. **Voiceover Synthesis Loop:** For each scene `i`, calls `geminiService.generateSpeech(...)` using `narrationPrompt || prompt`, `duration`, `voiceName`, and `narrationStyle`. Stores each returned WAV `blob:` URL on the scene and records `{ url, startTime }` offsets computed by summing prior scene durations.
4. **Sequential Video Generation:** Calls `geminiService.generateVideo(updatedScenes, transitions, undefined, onProgress)`. Each scene is generated via Veo (`veo-3.1-fast-generate-preview`) with polling every 10 seconds. Scenes after index `0` pass the previous `currentVideo` reference and a transition instruction. The final scene's video URI is fetched with `&key=${process.env.API_KEY}` and turned into an object URL.
5. **Client-Side Mastering:** Calls `mixVideoAndAudio(vUrl, audioTracks, bgMusic, bgMusicVolume, exportSettings)` to render the video onto an offscreen canvas at 30 FPS, mix all scheduled narration tracks plus looped background music through Web Audio, and encode via `MediaRecorder`.
6. **Playback & Export:** Stores the mastered `blob:` URL in `media.videoUrl`, sets `status` to `GenerationStatus.SUCCESS`, displays it in the Production Monitor `<video>` element, and enables **Download Master**.

---

## 6. User Interface & Workflows

### Global Chrome

* **Header:** Sticky top bar (`VeloGen AI` badge + 4-tab navigation bar hidden below `md` breakpoint + `API Key` button).
* **Neural Stream Sync Overlay:** Floating bottom-right progress card rendered whenever `status` is neither `IDLE`, `SUCCESS`, nor `ERROR`. Displays accumulated `steps` with the latest step highlighted.
* **Global Error Banner:** Fixed top-center dismissible toast rendered when `error` is non-null.

### 6.1 Studio Tab (`tab === 'studio'`)

A 12-column responsive layout (left 5 columns: timeline & controls; right 7 columns: monitor, audio master, export matrix).

* **Studio Timeline Header:** Displays computed `totalDuration` (`useMemo` sum of `scene.duration`), **Import Video Script** button, and **Add Scene Manually** (`+`) button.
* **Default Initial Scene:** Pre-populated with `"Arrival"` (`7s`, `Kore`, `Dramatic`, `crossfade` `1.5s`, neon cyberpunk city prompt).
* **Atmospheric Styles Card:** 8 `StyleTile` buttons (`Cartoon`, `Caricature`, `Photo-realistic`, `Cyberpunk`, `Anime`, `Doodle`, `Abstract`, `Cinematic`). Multi-selection is allowed (minimum 1 active). **Render Visual Logic** calls `stylizeProduction()`.
* **View Mode Switcher:**
  * **Storyboard:** Displays editable scene title, `Split Valid / Invalid` feedback toggle, delete button (visible on hover), clickable seed frame image upload (`FileReader.readAsDataURL`), `Narrative Core` summary, optional `Render Context` visual description, duration input (`3–60s`), and narration style dropdown. Includes **Download Board** (`storyboard.txt`).
  * **Technical:** Replaces summary cards with editable `Visual Logic` (`scene.prompt`) and `Vocal Script` (`scene.narrationPrompt`) textareas.
  * **JSON Output:** Read-only pretty-printed `JSON.stringify(scenes, null, 2)` view with download button (`production_config.json`).
* **Script Orchestrator Modal (`showScriptModal`):**
  * **AI Extraction mode:** Sends pasted script text to `geminiService.analyzeScript(scriptInput)`.
  * **Raw Structure mode:** Parses pasted JSON directly via `JSON.parse(scriptInput)`.
  * **Normalization (`applyImportedData`):** Accepts an array or object values, parses `MM:SS–MM:SS` duration ranges (enforcing `>= 3s`, defaulting to `5s`), builds `prompt` from `Setting` + `Characters` + `Cues`, derives `narrationPrompt` from `Dialogue` (falling back to `Cues`), assigns defaults (`narrationStyle: 'Professional'`, `voiceName: 'Kore'`, `transition: { type: 'crossfade', duration: 1.0 }`), and replaces `scenes`.
* **Production Monitor:** 16:9 `<video controls autoPlay>` player displaying `media.videoUrl` once mastered.
* **Audio Master Card:** Background music selector (3 Mixkit presets), `Atmos Layer Gain` slider (`0–100%`, step `0.05`), and **Audition Audio Mix** button (plays a 5-second preview).
* **Export Matrix Card:** Resolution (`480p`, `720p`, `1080p`), Container (`video/webm`, `video/mp4`), and **Download Master** link once `media.videoUrl` exists.

### 6.2 Image Lab Tab (`tab === 'imagelab'`)

* Two-column layout: **Visual Forge** prompt panel on the left, preview canvas on the right.
* **Edit Logic Toggle (`isEditing`):** Switches **Process Vision** between:
  * `runImageGen()` → `geminiService.generateImagePro(labPrompt, imgSize, imgRatio)`
  * `runImageEdit()` → `geminiService.editImage(labResult, labPrompt)`

### 6.3 Assistant Tab (`tab === 'assistant'`)

* Full-height chat interface (`Neural Core`).
* Supports Enter-to-send (`onKeyDown`), **Deep Thought** toggle (`thinkingMode`, passes `thinkingBudget: 32768`), and visual badge on assistant messages generated with thinking enabled.
* Errors from `askGemini` are appended as model chat messages (`Error: ...`).

### 6.4 Live Tab (`tab === 'live'`)

* Centered voice interface (`Vocal Synthesis`) with animated glowing orb and **Initialize Voice Core / Terminate Interface** button.
* Opening a session:
  1. Creates input (`16000 Hz`) and output (`24000 Hz`) `AudioContext` instances.
  2. Requests microphone access via `navigator.mediaDevices.getUserMedia({ audio: true })`.
  3. Connects to Gemini Live API via `geminiService.connectLive(...)`.
  4. Schedules incoming base64 PCM audio chunks seamlessly using `nextStartTimeRef`.
  5. Captures microphone samples via `createScriptProcessor(4096, 1, 1)`, converts Float32 to Int16 PCM, Base64-encodes them, and sends `{ media: { data, mimeType: 'audio/pcm;rate=16000' } }`.
* Closing a session terminates `liveSessionRef` and closes both audio contexts.

---

## 7. AI Services & Model Reference (`services/geminiService.ts`)

`GeminiService` is exported as the singleton `geminiService`. Each call instantiates `new GoogleGenAI({ apiKey: process.env.API_KEY })` via `getAI()`.

| Method | Model | Purpose | Input | Output / Key Config |
| :--- | :--- | :--- | :--- | :--- |
| `renderSceneVisuals(scenes, style)` | `gemini-3-flash-preview` | Generates style-conditioned visual descriptions while retaining metadata | `scenes: any[]`, `style: VisualStyle` | JSON array matching schema: `{ SceneNumber, StyleApplied, VisualDescription, Metadata: { Characters[], Setting, Cues[] } }` |
| `analyzeScript(rawScript)` | `gemini-3-flash-preview` | Splits raw scripts into structured storyboard scenes | `rawScript: string` | JSON array matching schema: `{ Title, Setting, Characters[], Cues[], Duration, Dialogue[], StoryboardSummary }` |
| `generateVideo(scenes, transitions?, deprecatedStartImage?, onProgress?)` | `veo-3.1-fast-generate-preview` | Generates and sequentially chains per-scene videos using Veo | `Scene[]`, optional `Transition[]`, optional start image, optional callback | `Promise<string>` (`blob:` URL of final video). Fixed `numberOfVideos: 1`, `resolution: '720p'`, `aspectRatio: '16:9'`. Polls every `10000 ms`. |
| `generateImagePro(prompt, size, ratio)` | `gemini-3-pro-image-preview` | Text-to-image synthesis | `prompt: string`, `size: ImageSize`, `ratio: AspectRatio` | `Promise<string>` (`data:image/png;base64,...`) |
| `editImage(base64Image, editPrompt)` | `gemini-2.5-flash-image` | Image-to-image prompt editing | Base64 data URL, `editPrompt: string` | `Promise<string>` (`data:image/png;base64,...`) |
| `askGemini(prompt, useThinking?, media?)` | `gemini-3-pro-preview` | General/creative chat with optional media & extended reasoning | `prompt: string`, `useThinking = false`, optional `{ data, type }` | `Promise<string>`. Sets `thinkingConfig: { thinkingBudget: 32768 }` when `useThinking` is `true`. |
| `generateSpeech(text, targetDuration, voiceName?, style?)` | `gemini-2.5-flash-preview-tts` | Scene narration TTS | `text: string`, `targetDuration: number`, `voiceName = 'Kore'`, `style = 'Neutral'` | `Promise<string>` (`blob:` URL of 24 kHz mono WAV) via `responseModalities: [Modality.AUDIO]` |
| `connectLive(callbacks)` | `gemini-2.5-flash-native-audio-preview-12-2025` | Bidirectional real-time voice session | `{ onMessage, onAudio }` | Live session handle. `responseModalities: [Modality.AUDIO]`, voice `'Zephyr'`, `inputAudioTranscription: {}`, `outputAudioTranscription: {}`. |

---

## 8. Data Models & Type Definitions (`types.ts`)

### Core Interfaces

```ts
export interface Transition {
  type: 'cut' | 'crossfade' | 'dissolve' | 'wipe' | 'blur' | 'fade';
  duration: number; // In seconds
}

export interface Scene {
  id: string;
  title?: string;
  prompt: string;
  visualDescription?: string;
  summary?: string;
  narrationPrompt?: string;
  narrationStyle?: NarrationStyle;
  duration: number;
  transition?: Transition;
  audioUrl?: string;
  voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  imageBase64?: string;
  styleApplied?: VisualStyle;
  isSplitCorrect?: boolean;
}

export interface ExportSettings {
  resolution: '480p' | '720p' | '1080p';
  format: 'video/mp4' | 'video/webm';
  bitrate: number; // in Mbps (default: 8)
}

export interface GeneratedMedia {
  imageUrl?: string;
  audioUrl?: string;
  videoUrl?: string;
  sceneVideos?: string[];
}

export interface GenerationStep {
  status: GenerationStatus;
  message: string;
  sceneIndex?: number;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  isThinking?: boolean;
}
```

### Unions & Enums

* **`GenerationStatus`:** `IDLE` | `GENERATING_IMAGE` | `GENERATING_AUDIO` | `GENERATING_VIDEO` | `SUCCESS` | `ERROR`
* **`AppTab`:** `'studio' | 'imagelab' | 'assistant' | 'live'`
* **`NarrationStyle`:** `'Neutral' | 'Dramatic' | 'Cheerful' | 'Professional' | 'Whispered' | 'Energetic' | 'Somber'`
* **`VisualStyle`:** `'Cartoon' | 'Caricature' | 'Photo-realistic' | 'Cyberpunk' | 'Anime' | 'Abstract' | 'Cinematic' | 'Doodle'`
* **`ImageSize`:** `'1K' | '2K' | '4K'`
* **`AspectRatio`:** `'1:1' | '2:3' | '3:2' | '3:4' | '4:3' | '9:16' | '16:9' | '21:9'`

---

## 9. Media Processing Utilities (`utils/`)

### 9.1 `utils/audioUtils.ts`

| Function | Signature | Behavior |
| :--- | :--- | :--- |
| `decode` | `(base64: string) => Uint8Array` | Decodes Base64 string via `atob` into raw byte array. |
| `encode` | `(bytes: Uint8Array) => string` | Encodes raw bytes into Base64 string via `btoa`. |
| `decodeAudioData` | `(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number) => Promise<AudioBuffer>` | Interprets raw bytes as 16-bit signed linear PCM (`Int16Array`), normalizes samples to `[-1, 1]` by dividing by `32768.0`, and fills an `AudioBuffer`. |
| `audioBufferToWav` | `(buffer: AudioBuffer) => Blob` | Writes a 44-byte RIFF/WAVE header followed by interleaved 16-bit little-endian PCM samples and returns `new Blob([view], { type: 'audio/wav' })`. |

### 9.2 `utils/videoMixer.ts`

**`mixVideoAndAudio(videoUrl, audioTracks, bgMusicUrl?, bgMusicVolume = 0.3, exportSettings?) => Promise<Blob>`**

* **Resolution Mapping:**
  * `'480p'` → `854 × 480`
  * `'720p'` → `1280 × 720`
  * `'1080p'` → `1920 × 1080`
* **Video Rendering:** Plays the muted `<video>` element (`crossOrigin = 'anonymous'`), draws frames to an offscreen `<canvas>` via `requestAnimationFrame`, and captures the stream at `30 FPS` (`canvas.captureStream(30)`).
* **Audio Graph:** Fetches and decodes all voiceover tracks and optional `bgMusicUrl` into `AudioBuffer`s. Connects looped background music through a `GainNode` (`gain.value = bgMusicVolume`) and schedules each voiceover buffer at `audioCtx.currentTime + src.startTime` into a `MediaStreamDestination`.
* **Codec Selection & Recording:**
  * If `exportSettings.format === 'video/mp4'`, attempts `'video/mp4'`; otherwise attempts `'video/webm;codecs=vp9,opus'`.
  * Falls back to `'video/webm'` if `MediaRecorder.isTypeSupported(mimeType)` returns `false`.
  * Uses `videoBitsPerSecond: exportSettings.bitrate * 1000000` (default `8 Mbps`).
  * Stops recording when `video.onended` fires, resolves with the final `Blob`, and closes `audioCtx`.

---

## 10. Known Gaps, Caveats & Technical Debt

The following issues and unexposed capabilities were verified directly against the current source code:

1. **WAV Header Data Size Bug (`utils/audioUtils.ts:60`):** `setUint32(length - pos - 4)` runs while `pos` is `0`, writing `length - 4` instead of the PCM payload byte length `length - 44`. Some strict audio players/decoders may reject or misread the WAV duration.
2. **Hardcoded Download Extension (`App.tsx:589`):** The download link always uses `download="VeloGen_Master_${Date.now()}.mp4"` even when `exportSettings.format` is `'video/webm'` or when `MediaRecorder` falls back to `'video/webm'`.
3. **Hardcoded Image MIME Type (`services/geminiService.ts:121, 124, 184`):** Uploaded images passed to `generateVideo` and `editImage` are tagged `mimeType: 'image/png'` regardless of the actual uploaded format (e.g., JPEG or WebP).
4. **Unwired UI Controls for Existing State / Service Capabilities:**
   * `imgSize` (`1K`/`2K`/`4K`) and `imgRatio` (8 aspect ratios) have state in `App.tsx` but no selectors in the **Image Lab** UI.
   * `analyzingFile` and `analyzingPreview` exist for multimodal chat attachments in `handleChat`, but no file upload input is rendered in the **Assistant** tab.
   * `liveTranscript` collects output transcriptions in the **Live** tab, but is never rendered in the JSX.
   * `Scene.voiceName` (`Kore`/`Puck`/`Charon`/`Fenrir`/`Zephyr`) and `Scene.transition` (`type`, `duration`) are supported in types and services, but have no per-scene UI selectors.
   * `ExportSettings.bitrate` defaults to `8` Mbps with no slider/input in the Export Matrix card.
   * `stylizeProduction()` always passes `selectedStyles[0]` and `Characters: []`, even though the UI allows selecting multiple style tiles.
5. **No Dynamic Music Ducking (`utils/videoMixer.ts:98-108`):** Comments mention "with ducking", but the implementation applies a constant `bgGain.gain.value = bgMusicVolume`.
6. **Status Overlay Used for Chat (`App.tsx:316`):** `handleChat()` sets `status` to `GenerationStatus.GENERATING_IMAGE` while awaiting a response, causing the bottom-right **Neural Stream Sync** overlay to appear during chat requests.
7. **Missing `/index.css` (`index.html:40`):** `index.html` links `<link rel="stylesheet" href="/index.css">`, though no `index.css` file exists in the repository.
8. **Host-Coupled API Key Checks (`App.tsx:43, 247, 279, 299`):** Direct calls to `window.aistudio.hasSelectedApiKey()` / `openSelectKey()` assume the AI Studio host bridge is present and will throw in standalone browser deployments without guards.
9. **Deprecated Web Audio API (`App.tsx:344`):** Live microphone streaming uses `audioCtxIn.createScriptProcessor(4096, 1, 1)`, which is deprecated in favor of `AudioWorkletNode`.
10. **Mobile Navigation & External Asset CORS:** The header `<nav>` uses `hidden md:flex` with no mobile menu alternative; Mixkit background music URLs are fetched via `fetch()` in `videoMixer.ts` and depend on external availability and CORS headers.
11. **Heavy JSON Exports (`App.tsx:365-373`):** `exportJSON()` serializes full `Scene` objects, including raw `imageBase64` strings and ephemeral `blob:` `audioUrl` values.
12. **Script Analyzer Fallback Behavior & Duration Parsing (`App.tsx:201`):** Duration parsing splits strictly on the en-dash `'–'`, so hyphenated ranges like `'00:00-00:15'` fall back to `parseInt`.
13. **Video Output Only Keeps Final Clip Blob (`services/geminiService.ts:159-162`):** `generateVideo` relies on Veo's recursive `video: currentVideo` extension and fetches only the last iteration's `currentVideo.uri`; `mixVideoAndAudio` also has no `recorder.onerror` handler and uses `video.oncanplaythrough` without ensuring `audioCtx` is resumed after user gesture policies.
14. **Unused `types.ts` / `App.tsx` Fields:** `GeneratedMedia.imageUrl`, `GeneratedMedia.audioUrl`, `GeneratedMedia.sceneVideos` are never populated; `audioUtils.audioBufferToWav` is imported in `geminiService.ts` and works, while `audioContext` created per `generateSpeech` call is never closed.

---

## 11. Recommended Roadmap

1. **Bug & Reliability Fixes:** Fix the `audioBufferToWav` data-size offset (`length - 44`), guard `window.aistudio` calls, derive MIME type dynamically from base64 data URLs, match download file extension to actual `MediaRecorder` `mimeType`, close temporary `AudioContext` instances in `generateSpeech`, and add `recorder.onerror` + hyphen-tolerant duration parsing.
2. **Expose Existing Features in UI:** Wire selectors for `imgSize` / `imgRatio` in Image Lab, file upload preview in Assistant, live transcript panel in Live tab, per-scene `voiceName` and `transition` controls in Studio, and bitrate slider in Export Matrix.
3. **Production Quality Upgrades:** Implement real sidechain/envelope audio ducking during voiceover windows, migrate `ScriptProcessorNode` to `AudioWorklet`, add project persistence (e.g., IndexedDB or cloud database), support custom background music uploads, and add a responsive mobile navigation drawer.
4. **Backend Security & Multi-Provider Support:** Move API calls behind a server-side proxy so keys never ship to the browser, and optionally add adapters for third-party TTS, image, or video providers.
