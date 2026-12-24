# ZenChorus: Meditation Generator

**ZenChorus** is a React + TypeScript web application for generating stitched leader-and-group meditation audio tracks powered by **Gemini Text-to-Speech (`gemini-2.5-flash-preview-tts`)** and client-side **Web Audio API** processing. It synthesizes distinct leader and group voices, applies a configurable stereo chorus effect with dynamic compression, and exports the final ritual track in both **WAV** and **MP3** formats directly in the browser.

---

## Table of Contents

- [Features](#features)
- [Architecture & Audio Signal Flow](#architecture--audio-signal-flow)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [File-by-File Breakdown](#file-by-file-breakdown)
- [Acoustic Control Parameters](#acoustic-control-parameters)
- [Audio Processing Details](#audio-processing-details)
- [Built-In Meditation Catalog](#built-in-meditation-catalog)
- [TypeScript Interfaces](#typescript-interfaces)
- [Getting Started](#getting-started)
- [Customization Guide](#customization-guide)
- [Known Issues & Improvement Notes](#known-issues--improvement-notes)

---

## Features

- **Dual-Voice AI Synthesis**: Generates separate spoken tracks for the meditation leader (`Kore`) and group response (`Puck`) using the Gemini TTS model via `@google/genai`.
- **Simulated Stereo Chorus**: Turns a single synthesized group voice into a three-voice ensemble (center dry + left/right delayed and slightly detuned voices).
- **Real-Time Parameter Tuning**: Six per-card acoustic sliders control leader pitch, group pitch, chorus intensity, stereo width, voice variation (timing/detune spread), and chorus decay tail.
- **Built-In Dynamics Processing**: Passes the combined mix through a Web Audio `DynamicsCompressorNode` whose ratio and release adapt to chorus intensity.
- **Client-Side Audio Export**: Encodes the rendered stereo `AudioBuffer` into lossless **16-bit PCM WAV** and **128 kbps MP3** (via `lamejs`) with instant in-browser playback and download.
- **Searchable Ritual Library**: Includes 12 pre-authored paradoxical meditation scripts with instant title filtering across desktop and mobile layouts.
- **Zero Backend Required for DSP**: Decoding, stitching, spatial panning, compression, and encoding all execute in the browser using `AudioContext` and `OfflineAudioContext`.

---

## Architecture & Audio Signal Flow

When a user clicks **Generate Ritual Audio** on a meditation card, the following pipeline runs:

```text
User clicks "Generate Ritual Audio"
        │
        ▼
┌───────────────────────────────────────────────────────┐
│ 1. Leader Synthesis (progress: 20%)                   │
│    meditation.leader.join(' ')                        │
│    → Gemini API (gemini-2.5-flash-preview-tts, Kore)  │
│    → Base64 → Uint8Array (24 kHz 16-bit mono PCM)     │
└───────────────────────────────────────────────────────┘
        │
        ▼
┌───────────────────────────────────────────────────────┐
│ 2. Group Synthesis (progress: 50%)                    │
│    meditation.group.join(' ')                         │
│    → Gemini API (gemini-2.5-flash-preview-tts, Puck)  │
│    → Base64 → Uint8Array (24 kHz 16-bit mono PCM)     │
└───────────────────────────────────────────────────────┘
        │
        ▼
┌───────────────────────────────────────────────────────┐
│ 3. Offline Rendering & Stitching (progress: 80%)      │
│    Sample Rate: 24,000 Hz | Channels: 2 (Stereo)      │
│    Timeline: [Leader] → [1.0s Pause] → [Group + Tail] │
│                                                       │
│    Leader (t=0, detune=leaderPitch, pan=0) ──────┐    │
│    Group V1 (dry, detune=groupPitch, gain=1.0) ──┤    │
│    Group V2 (delayed d1, +detune, pan=-spread) ──┼──► │
│    Group V3 (delayed d2, -detune, pan=+spread) ──┘    │
│                                                  │    │
│                                       DynamicsCompressor
│                                                  │    │
│                                            Offline Output
└───────────────────────────────────────────────────────┘
        │
        ├──────────────────────────────┐
        ▼                              ▼
  WAV Encoder                    MP3 Encoder
  (16-bit PCM RIFF/WAVE)         (lamejs, 128 kbps CBR)
  Blob → Object URL              Blob → Object URL
        │                              │
        └──────────────┬───────────────┘
                       ▼
        In-card <audio> player + Download buttons (progress: 100%)
```

---

## Tech Stack

| Layer | Technology | Version / Source | Purpose |
| --- | --- | --- | --- |
| UI Framework | React | `^19.2.4` | Component tree and local state management |
| Language | TypeScript | `~5.8.2` | Static typing across UI, types, and audio service |
| Build Tool | Vite | `^6.2.0` | Dev server (port `3000`) and production bundling |
| AI / TTS SDK | `@google/genai` | `^1.40.0` | Calls `gemini-2.5-flash-preview-tts` for speech audio |
| Audio Engine | Web Audio API | Browser native | PCM buffer decoding, detuning, panning, compression, offline rendering |
| MP3 Encoding | `lamejs` | `1.2.1` (CDN) | Encodes stereo `AudioBuffer` to 128 kbps MP3 |
| Styling | Tailwind CSS | CDN (`cdn.tailwindcss.com`) | Utility-first responsive layout and styling |
| Icons | Font Awesome | `6.4.0` (CDN) | UI icons (`fa-om`, `fa-sliders`, `fa-file-audio`, etc.) |
| Typography | Google Fonts | `Inter`, `Playfair Display` | Body copy and serif display headings |

### NPM Dependencies

- **Runtime**: `react`, `react-dom`, `@google/genai`
- **Development**: `@types/node`, `@vitejs/plugin-react`, `typescript`, `vite`

---

## Project Structure

```text
/
├── App.tsx                      # Root page: sticky header, search bar, hero, card grid, footer
├── index.tsx                    # React 19 entry point mounting <App /> into #root
├── index.html                   # HTML shell, CDN scripts (Tailwind, Font Awesome, lamejs), fonts, import map
├── constants.ts                 # 12 meditation scripts + LEADER_VOICE ('Kore') and GROUP_VOICE ('Puck')
├── types.ts                     # Shared TypeScript interfaces (Meditation, GenerationState, AudioPart)
├── metadata.json                # App name, description, and platform metadata
├── package.json                 # Project scripts and dependency declarations
├── tsconfig.json                # TypeScript compiler configuration (ES2022, bundler resolution, @/* alias)
├── vite.config.ts               # Vite dev server (0.0.0.0:3000), React plugin, @ alias
├── .gitignore                   # Ignored files/directories
├── components/
│   └── MeditationCard.tsx       # Individual ritual card with preview, 6 audio sliders, player, and downloads
└── services/
    └── audioService.ts          # Gemini TTS client, PCM decoder, stereo chorus DSP, WAV/MP3 encoders
```

---

## File-by-File Breakdown

### `App.tsx`
- Renders the complete application layout:
  - **Sticky Header**: Brand mark (`ZenChorus — Meditation Generator`), desktop search input (`md:flex`), and `"Powered by Gemini"` link.
  - **Hero Section**: Value proposition heading and three feature badges (`High Fidelity TTS`, `Simulated Chorus`, `WAV Export`).
  - **Main Content**: Mobile search bar (`md:hidden`), responsive 1/2/3-column grid of `<MeditationCard />` components, and an empty-state view with a `"Clear search filter"` button when no titles match.
  - **Footer**: Branding, copyright notice, and placeholder GitHub/Twitter icon links.
- Filtering is case-insensitive and matches against `meditation.title`.

### `components/MeditationCard.tsx`
- Displays one `Meditation` entry:
  - Title rendered in `font-serif`.
  - Abbreviated preview of the first and last lines for both **Leader Lines** and **Group Response**.
  - **Acoustic Control** panel with 6 range sliders (disabled while generating).
  - Status/error display, progress percentage indicator during synthesis, HTML5 `<audio controls>` player, **WAV** and **MP3** download buttons, and a **Reset Settings** button (which clears generated URLs while keeping slider values).
- Download filenames are derived from the title by replacing whitespace runs with underscores (`meditation.title.replace(/\s+/g, '_')`).
- Generation progress transitions:
  - `10%` — Initialization
  - `20%` — Leader TTS synthesis
  - `50%` — Group TTS synthesis
  - `80%` — Stitching, chorus DSP, and encoding
  - `100%` — Playback & download ready

### `services/audioService.ts`
Contains helper utilities and the `AudioService` class:

- `decode(base64)` — Converts Base64-encoded PCM audio from the Gemini response into a `Uint8Array`.
- `decodeAudioData(data, ctx, sampleRate, numChannels)` — Reads raw signed 16-bit PCM (`Int16Array`), normalizes samples to `[-1.0, 1.0]`, and populates a Web Audio `AudioBuffer`.
- `audioBufferToWav(buffer)` — Manually constructs a standard 44-byte RIFF/WAVE header and writes interleaved 16-bit little-endian PCM samples (`audio/wav`).
- `audioBufferToMp3(buffer)` — Uses global `window.lamejs.Mp3Encoder` to encode mono or stereo `AudioBuffer` channels in 1152-sample frames at 128 kbps (`audio/mp3`).
- `writeString(view, offset, string)` — Writes ASCII chunk headers (`RIFF`, `WAVE`, `fmt `, `data`) into the WAV `DataView`.
- `AudioService.synthesize(text, voiceName)` — Calls `ai.models.generateContent` on `gemini-2.5-flash-preview-tts` with `responseModalities: [Modality.AUDIO]` and `prebuiltVoiceConfig.voiceName`.
- `AudioService.stitchAndProcess(...)` — Orchestrates decoding, duration calculation, `OfflineAudioContext` graph construction, rendering, and WAV/MP3 encoding, returning `{ wavUrl, mp3Url }` object URLs.

### `constants.ts`
- Exports `MEDITATIONS: Meditation[]` containing 12 themed call-and-response meditations.
- Exports voice constants:
  - `LEADER_VOICE = 'Kore'`
  - `GROUP_VOICE = 'Puck'`

### `types.ts`
Defines the core data structures used across the app (`Meditation`, `GenerationState`, and unused `AudioPart`).

### `index.html` & `index.tsx`
- `index.html` loads Tailwind CSS, Font Awesome 6.4.0, Google Fonts (`Inter` and `Playfair Display`), `lamejs@1.2.1`, and an ES module `importmap` for React 19 and `@google/genai`.
- `index.tsx` mounts `<App />` inside `<React.StrictMode>`.

### `vite.config.ts` & `tsconfig.json`
- Vite listens on `0.0.0.0:3000` with `@vitejs/plugin-react` and maps `@` to the project root.
- TypeScript targets `ES2022` with `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `isolatedModules: true`, `allowImportingTsExtensions: true`, and `noEmit: true`.

---

## Acoustic Control Parameters

Each `MeditationCard` maintains its own independent parameter state:

| Parameter | Prop Name | Min | Max | Step | Default | Display Unit | DSP Effect in `stitchAndProcess()` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Leader Pitch | `leaderPitch` | `-1200` | `1200` | `100` | `0` | Semitones (`val / 100 ST`) | Sets `leaderSource.detune.value` (cents); scales duration by $2^{-\text{pitch}/1200}$. |
| Group Pitch | `groupPitch` | `-1200` | `1200` | `100` | `0` | Semitones (`val / 100 ST`) | Sets base `detune.value` on all 3 group voices; scales group duration and chorus delays. |
| Chorus Intensity | `chorusIntensity` | `0` | `100` | `5` | `100` | `%` | Scales wet voice gains (`v2`, `v3`) and inversely adjusts compressor ratio and release time. |
| Stereo Width | `stereoSpread` | `0` | `100` | `5` | `80` | `%` | Pans `v2` to `-spreadScale` (left) and `v3` to `+spreadScale` (right). |
| Voice Variation | `voiceVariation` | `0` | `100` | `5` | `30` | `%` (`Tight` ↔ `Ensemble`) | Controls both micro-delay spread (`10 ms–80 ms`) and detune offset (`±5` to `±15` cents). |
| Chorus Decay | `chorusDecay` | `0.1` | `2.0` | `0.1` | `0.5` | `s` (`Short Tail` ↔ `Lush Tail`) | Sets exponential decay time constant (`chorusDecay / 3`) for `v2`/`v3` and adds tail padding. |

---

## Audio Processing Details

### Timing & Pitch Scaling
Because Web Audio's `AudioBufferSourceNode.detune` changes playback rate along with pitch, duration is recalculated as:

```ts
const leaderScale = Math.pow(2, -leaderPitch / 1200);
const groupScale = Math.pow(2, -groupPitch / 1200);

const leaderDuration = leaderBuffer.duration * leaderScale;
const groupDuration = groupBuffer.duration * groupScale;
const pauseDuration = 1.0; // seconds between leader and group
const totalDuration = leaderDuration + pauseDuration + groupDuration + Math.max(0.2, chorusDecayTime);
```

### Three-Voice Chorus Layout
All three group voices share the same decoded `groupBuffer`:

| Voice | Role | Pan | Start Time | Detune (cents) | Initial Gain | Envelope |
| --- | --- | --- | --- | --- | --- | --- |
| `v1` | Dry center anchor | Center (`0`) | `groupStartTime` | `groupPitch` | `1.0` (0 dB) | Constant |
| `v2` | Left chorus double | `-stereoSpread / 100` | `groupStartTime + d1 * groupScale` | `groupPitch + (5 + voiceVariation / 10)` | $10^{-4/20} \times \text{chorusScale}$ (~`-4 dB` at 100%) | Exponential decay to `0` from `v2Start` |
| `v3` | Right chorus double | `+stereoSpread / 100` | `groupStartTime + d2 * groupScale` | `groupPitch - (5 + voiceVariation / 10)` | $10^{-5/20} \times \text{chorusScale}$ (~`-5 dB` at 100%) | Exponential decay to `0` from `v3Start` |

Where micro-delays (`d1`, `d2`) are computed from `voiceVariation`:
- `d1 = 0.010 + (voiceVariation / 100) * 0.028` (`10 ms` to `38 ms`)
- `d2 = 0.010 + (voiceVariation / 100) * 0.070` (`10 ms` to `80 ms`)

### Master Dynamics Compressor
- **Threshold**: `-18 dB`
- **Knee**: `30 dB`
- **Ratio**: `8 + dryFactor * 10` (ranges from `8:1` at 100% chorus to `18:1` at 0% chorus)
- **Attack**: `0.005 s`
- **Release**: `0.25 - dryFactor * 0.15` (ranges from `0.25 s` at 100% chorus to `0.10 s` at 0% chorus)

### Output Formats
- **WAV**: Uncompressed, 24 kHz, stereo, 16-bit signed PCM.
- **MP3**: Compressed, 24 kHz, stereo, 128 kbps CBR via `lamejs` (1152-sample encoding chunks).

---

## Built-In Meditation Catalog

All 12 scripts explore paired spiritual/human paradoxes:

| # | Title | Leader Lines | Group Lines |
| --- | --- | --- | --- |
| 1 | Death and Life – Silent Whisper | 7 | 7 |
| 2 | Light and Darkness – Shared Flame | 6 | 6 |
| 3 | Strength and Weakness – Open Hands | 6 | 6 |
| 4 | Silence and Speech – Living Echo | 6 | 6 |
| 5 | Freedom and Discipline – Steady Path | 6 | 6 |
| 6 | Forgiveness and Justice – Restored Ground | 6 | 6 |
| 7 | Faith and Doubt – Steady Horizon | 6 | 6 |
| 8 | Hope and Despair – Rising Ashes | 6 | 6 |
| 9 | Presence and Absence – Empty Chair | 6 | 6 |
| 10 | Order and Chaos – Dancing Pattern | 6 | 6 |
| 11 | Mercy and Truth – Gentle Blade | 6 | 6 |
| 12 | Exile and Homecoming – Returning Song | 6 | 6 |

---

## TypeScript Interfaces

Defined in `types.ts`:

```ts
export interface Meditation {
  title: string;
  leader: string[];
  group: string[];
}

export interface GenerationState {
  isGenerating: boolean;
  progress: number;
  error?: string;
  wavUrl?: string;
  mp3Url?: string;
}

export interface AudioPart {
  buffer: AudioBuffer;
  startTime: number;
  volume: number;
}
```

---

## Getting Started

### Prerequisites
- **Node.js** (v18+ recommended)
- A **Gemini API key** with access to `gemini-2.5-flash-preview-tts`

### Installation & Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure your API key in .env.local
#    Note: AudioService reads process.env.API_KEY (see Known Issues below).

# 3. Start the dev server on http://localhost:3000
npm run dev
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite development server on port `3000` (`0.0.0.0`) |
| `npm run build` | Builds the production bundle with Vite |
| `npm run preview` | Serves the production build locally for inspection |

---

## Customization Guide

### Adding a New Meditation
Append a new object to `MEDITATIONS` in `constants.ts`:

```ts
{
  title: "Stillness and Motion – Turning Wheel",
  leader: [
    "Stillness centers us.",
    "Motion carries us forward."
  ],
  group: [
    "We rest in stillness.",
    "We move in grace."
  ]
}
```

### Changing the Leader or Group Voice
Update the constants at the bottom of `constants.ts`:

```ts
export const LEADER_VOICE = 'Kore';
export const GROUP_VOICE = 'Puck';
```

### Adjusting the Pause Between Leader and Group
Modify `pauseDuration` (in seconds) in `services/audioService.ts`:

```ts
const pauseDuration = 1.0;
```

---

## Known Issues & Improvement Notes

The following observations reflect the current codebase state and are useful context for future maintenance:

1. **API Key Handling (`services/audioService.ts`, `vite.config.ts`)**: `AudioService` instantiates `new GoogleGenAI({ apiKey: process.env.API_KEY })` directly in browser code, while `vite.config.ts` does not define `process.env.API_KEY` or proxy requests through a backend server. In standalone local Vite runs, you will need a server-side proxy route (recommended so keys are never exposed to clients) or an explicit runtime environment injection.
2. **Chorus Decay Envelope Behavior (`services/audioService.ts`)**: `g2.gain.setTargetAtTime(0, v2Start, timeConstant)` and `g3.gain.setTargetAtTime(0, v3Start, timeConstant)` begin fading the stereo chorus voices immediately when the group track starts speaking rather than at the end of the group track. With short decay values (e.g. `0.5s`), the chorus effect fades away within the first second of the group response.
3. **Resource Cleanup**:
   - Each call to `stitchAndProcess()` creates a new `AudioContext` without closing it afterward (`audioCtx.close()`).
   - Resetting a card clears `wavUrl` and `mp3Url` state without calling `URL.revokeObjectURL(...)`, leaving object URLs in memory until page unload.
4. **Font & Stylesheet Details (`index.html`)**:
   - `.font-serif` specifies `'Playfair+Display'` (with a `+` URL character) instead of `'Playfair Display'`, causing browsers to fall back to the default serif font.
   - `<link rel="stylesheet" href="/index.css">` points to a file that is not present in the repository.
5. **Minor Unused Code & Copy**:
   - `AudioPart` in `types.ts` and the `LEADER_VOICE`/`GROUP_VOICE` imports in `services/audioService.ts` are currently unused.
   - The hero badges list `WAV Export`, while cards support both **WAV** and **MP3** export.
   - The footer copyright reads `© 2024 ZenChorus` and social links point to `#`.
