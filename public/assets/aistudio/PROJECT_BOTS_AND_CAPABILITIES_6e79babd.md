# VeloGen AI — Autonomous Bots, Agents & Capabilities Architecture

This document provides a comprehensive breakdown of all specialized AI bots, neural agents, and processing engines operating inside **VeloGen AI**. Each bot is detailed with its underlying model, specific responsibilities, inputs, outputs, and operational capabilities across the video creation lifecycle.

---

## Architecture Overview

```
                      ┌───────────────────────────────────────────────┐
                      │              User Video Script                │
                      └──────────────────────┬────────────────────────┘
                                             │
                                             ▼
                      ┌───────────────────────────────────────────────┐
                      │   1. Script Breakdown & Storyboard Bot        │
                      │       [gemini-3-flash-preview]                │
                      └───────┬───────────────────────────────┬───────┘
                              │                               │
                              ▼                               ▼
    ┌─────────────────────────────────┐   ┌─────────────────────────────────┐
    │  2. Visual Stylist Bot          │   │  5. Voiceover & Speech Bot      │
    │     [gemini-3-flash-preview]    │   │     [gemini-2.5-flash-tts]      │
    └────────────────┬────────────────┘   └───────────────┬─────────────────┘
                     │                                    │
                     ▼                                    │
    ┌─────────────────────────────────┐                   │
    │  3. Concept Artist Bot          │                   │
    │     [gemini-3-pro-image]        │                   │
    └────────────────┬────────────────┘                   │
                     │                                    │
                     ▼                                    │
    ┌─────────────────────────────────┐                   │
    │  6. Motion & Video Bot (Veo)    │                   │
    │     [veo-3.1-fast-generate]     │                   │
    └────────────────┬────────────────┘                   │
                     │                                    │
                     └────────────────┬───────────────────┘
                                      │
                                      ▼
                      ┌───────────────────────────────────────────────┐
                      │   7. Audio-Video Master Mixer Engine          │
                      │       [WebAudio + Media Stream Pipeline]      │
                      └──────────────────────┬────────────────────────┘
                                             │
                                             ▼
                      ┌───────────────────────────────────────────────┐
                      │         Final Mastered Cinematic Video        │
                      └───────────────────────────────────────────────┘

Interactive Auxiliary Agents:
 ├─ 4. Precision Image Inpainter & Editor [gemini-2.5-flash-image]
 ├─ 8. Deep Thinking Script Doctor & Co-Pilot [gemini-3-pro-preview]
 └─ 9. Live Voice Director [gemini-2.5-flash-native-audio-preview]
```

---

## 1. Script Breakdown & Storyboard Bot (Script Analyzer)

* **Tab / Location**: Studio Tab (`handleImport` / `analyzeScript`)
* **Underlying Model**: `gemini-3-flash-preview`
* **Execution Mode**: Structured JSON Output with Strict Schema Enforcement

### Primary Duties
* **Script Ingestion & Parsing**: Ingests raw narrative text, scripts, dialogue sheets, screenplays, or voiceover transcripts.
* **Scene Boundary Detection**: Identifies narrative beats, setting transitions, and camera perspective changes to segment the script into logical scenes.
* **Scene Duration Calculation**: Estimates or parses timestamped durations (e.g., `00:00–00:15`) to establish target runtimes for each scene.
* **Entity & Cue Extraction**: Extracts character names, visual cues, locations/settings, and dialogue lines for each scene.
* **Human-Readable Storyboard Summaries**: Produces a comprehensive summary for directors to preview before generation begins.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Input Format** | Freeform text, dialogue transcripts, or structured JSON |
| **Output Schema** | `Title`, `Setting`, `Characters[]`, `Cues[]`, `Duration`, `Dialogue[]`, `StoryboardSummary` |
| **Pacing Constraints** | Automatically enforces minimum duration boundaries (default 3s, recommended 5–15s) |
| **Fallback Adaptation** | If dialogue is absent, automatically promotes visual cues to narration prompts |

---

## 2. Visual Stylist & Scene Renderer Bot (Style Engine)

* **Tab / Location**: Studio Tab (`stylizeProduction` / `renderSceneVisuals`)
* **Underlying Model**: `gemini-3-flash-preview`
* **Execution Mode**: Structured JSON Output with Style-Conditioned Prompts

### Primary Duties
* **Style Adaptation**: Transforms plain scene descriptions into rich, genre-faithful visual descriptions.
* **Genre Consistency**: Applies specific artistic constraints across all scenes according to the active style:
  * **Cartoon**: Vibrant saturated colors, playful lines, expressive exaggeration.
  * **Caricature**: Distinctive feature emphasis, editorial illustration flair.
  * **Photo-realistic**: Physically based rendering, optical depth-of-field, realistic lens flare.
  * **Cyberpunk**: Volumetric fog, neon lighting, chrome reflections, gritty tech dystopia.
  * **Anime**: Shinkai/Ghibli-inspired cel shading, dramatic sky backdrops, stylized lighting.
  * **Abstract**: Surreal shapes, symbolic color palettes, expressive forms.
  * **Cinematic**: 35mm anamorphic ratio cues, cinematic lighting, color graded palettes.
  * **Doodle**: Pen-and-ink hand-drawn minimalism, sketchbook aesthetic.
* **Continuity Enforcement**: Carries forward character wardrobes, physical cues, and environments between sequential shots.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Input** | Scene array + Target `VisualStyle` |
| **Output** | Enriched `VisualDescription` with camera lighting, color palette, and character positioning |
| **Multi-Style Stacking** | Supports selecting multiple styles with prioritized primary style rendering |

---

## 3. Pro Concept Artist & Visual Anchor Bot (Image Lab Generator)

* **Tab / Location**: Image Lab Tab (`runImageGen` / `generateImagePro`) & Studio Auto-Seeder
* **Underlying Model**: `gemini-3-pro-image-preview`
* **Execution Mode**: Native High-Resolution Image Synthesis

### Primary Duties
* **Keyframe & Concept Creation**: Synthesizes reference art, character turnarounds, and visual anchor frames.
* **Scene Seeding**: Automatically generates the anchor image for Scene 1 if no custom user image is supplied, anchoring the visual continuity for video generation.
* **Composition & Aspect Control**: Generates images formatted precisely for mobile, widescreen cinema, or social aspect ratios.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Supported Resolutions** | `1K` (1024px), `2K` (2048px), `4K` (4096px) |
| **Supported Aspect Ratios**| `1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `9:16`, `16:9`, `21:9` |
| **Output Format** | Base64 PNG data URL directly assignable to scene cards or downloadable |

---

## 4. Precision Image Inpainter & Editor Bot (Image Lab Editor)

* **Tab / Location**: Image Lab Tab (`runImageEdit` / `editImage`)
* **Underlying Model**: `gemini-2.5-flash-image`
* **Execution Mode**: Multimodal Image-to-Image Transformation

### Primary Duties
* **Iterative Scene Refinement**: Modifies existing artwork or user-uploaded character images using plain English instructions.
* **Targeted Inpainting**: Modifies backgrounds, adjusts lighting conditions (e.g., "change daylight to sunset"), or updates props while preserving character identity.
* **Style Transfer & Correction**: Adjusts visual elements to match storyboard requirements.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Input** | Base64 source image + modification text prompt |
| **Speed** | Sub-second flash transformation pipeline |
| **Output** | Updated high-resolution Base64 PNG |

---

## 5. Voiceover & Speech Synthesis Bot (Voice Director / TTS)

* **Tab / Location**: Studio Tab (`generateSpeech`)
* **Underlying Model**: `gemini-2.5-flash-preview-tts`
* **Execution Mode**: Native Audio Generation with Speech Modality

### Primary Duties
* **Voiceover Generation**: Converts scene narration prompts or dialogue into realistic human speech.
* **Emotion & Style Modulation**: Controls vocal inflection and delivery based on narration styles:
  * `Neutral`, `Dramatic`, `Cheerful`, `Professional`, `Whispered`, `Energetic`, `Somber`.
* **Casting & Persona Selection**: Offers 5 distinct voice profiles:
  * **Kore**: Warm, versatile, ideal for storytelling and warm narration.
  * **Puck**: Expressive, youthful, energetic.
  * **Charon**: Deep, resonant, authoritative, cinematic.
  * **Fenrir**: Gritty, intense, grounded.
  * **Zephyr**: Smooth, polished, modern commercial tone.
* **Duration Pacing**: Calibrates speaking speed to fit within the scene duration without unnatural clipping.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Audio Format** | 24,000 Hz, 1-channel PCM converted to standard WAV format |
| **Timing Synchronization** | Computes audio start timestamps aligned with scene runtimes |
| **Independent Auditioning** | Scenes can be previewed independently before running the full video build |

---

## 6. Cinematic Motion & Video Generator Bot (Veo Video Engine)

* **Tab / Location**: Studio Tab (`generateFullVideo` / `generateVideo`)
* **Underlying Model**: `veo-3.1-fast-generate-preview`
* **Execution Mode**: Asynchronous Video Operation Polling (`ai.operations.getVideosOperation`)

### Primary Duties
* **Image-to-Video Animation**: Converts static anchor images and scene descriptions into dynamic video sequences.
* **Sequential Video Continuation**: Chains consecutive scenes by providing the previous scene's generated video buffer to maintain visual continuity.
* **Cinematic Transitions**: Incorporates user-defined visual transitions between cuts:
  * `cut`, `crossfade`, `dissolve`, `wipe`, `blur`, `fade` with configurable durations (e.g., 1.0s – 2.0s).
* **Motion & Pacing Execution**: Interprets scene prompt directions (camera pans, dolly movements, zooms, and character actions).

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Resolution & Ratio** | 720p HD at 16:9 widescreen |
| **Chaining Method** | Recursive video-to-video contextual extension |
| **Status Polling** | Real-time progress updates per scene index back to UI |
| **Output** | High-definition MP4/WebM video stream |

---

## 7. Audio-Video Master Mixer Engine (Production Assembler)

* **Tab / Location**: Studio Pipeline (`utils/videoMixer.ts` / `mixVideoAndAudio`)
* **Underlying Technology**: Client-Side HTML5 Canvas + Web Audio API + MediaRecorder
* **Execution Mode**: Real-Time In-Browser Compositing

### Primary Duties
* **Audio Track Alignment**: Lays out each scene's synthetic speech track at its precise second mark along the master timeline.
* **Background Music Layering**: Fetches, loops, and mixes background music tracks with volume balance controls (0.0 to 1.0).
* **Video Frame Rendering**: Synchronizes video playback with audio playback on a hidden high-performance rendering canvas.
* **Master Encoding & Export**: Encodes the combined video and audio streams into standard video formats according to user export settings.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Resolution Presets** | `480p`, `720p`, `1080p` |
| **Container Formats** | `video/webm`, `video/mp4` |
| **Bitrate Control** | Configurable from 1 Mbps up to 20 Mbps (Default: 8 Mbps) |
| **Delivery** | Instant browser-generated downloadable Blob URL |

---

## 8. Deep Thinking Script Doctor & Creative Co-Pilot

* **Tab / Location**: Assistant Tab (`handleChat` / `askGemini`)
* **Underlying Model**: `gemini-3-pro-preview`
* **Execution Mode**: Multi-turn Conversational AI with Optional 32k Thinking Budget

### Primary Duties
* **Scriptwriting & Editing**: Polishes scripts, writes punchy hooks, refines dialogue, and ensures pacing matches target video lengths.
* **Multimodal Asset Critique**: Ingests uploaded image files or storyboards and provides constructive feedback on visual appeal, character design, and composition.
* **Story Arc Structuring**: Helps creators map out acts, twists, calls-to-action, and educational takeaways (e.g., Kindness missions, product pitches).
* **Extended Thinking Mode**: Engages a 32,768-token thinking budget to solve narrative bottlenecks, continuity errors, and complex creative prompts.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Thinking Budget** | Toggleable 32,768 token budget for deliberate reasoning |
| **Multimodal Uploads** | Accepts image attachments alongside textual prompts |
| **Memory** | Maintains conversational history across user session |

---

## 9. Live Voice Director & Brainstorming Bot (Real-Time Live Agent)

* **Tab / Location**: Live Tab (`toggleLive` / `connectLive`)
* **Underlying Model**: `gemini-2.5-flash-native-audio-preview-12-2025`
* **Execution Mode**: Bidirectional WebSockets over Gemini Live API with Raw PCM Streaming

### Primary Duties
* **Hands-Free Creative Direction**: Allows creators to brainstorm concepts, workshop dialogue, and practice voiceover scripts via natural spoken conversation.
* **Immediate Feedback**: Responds with sub-second latency to spoken ideas, suggesting revisions or scene ideas on the fly.
* **Live Session Transcription**: Records spoken dialogue from both the user and the agent into a live transcript log for later reference.

### Capabilities & Specifications
| Parameter | Specification |
| :--- | :--- |
| **Audio Input** | 16,000 Hz, 16-bit PCM captured from the client microphone |
| **Audio Output** | 24,000 Hz native audio streamed directly to Web Audio API destination |
| **Prebuilt Voice** | `Zephyr` (Naturalistic conversational cadence) |
| **Modalities** | Simultaneous bi-directional audio + text transcription |

---

## Quick Reference: Bot Responsibility Matrix

| Bot / Engine | Primary Task | Model / Tech | Output |
| :--- | :--- | :--- | :--- |
| **1. Script Analyzer** | Segment scripts into structured scenes | `gemini-3-flash-preview` | Scene JSON (cues, dialogue, duration) |
| **2. Visual Stylist** | Apply artistic aesthetic & continuity | `gemini-3-flash-preview` | Stylized scene prompts |
| **3. Concept Artist** | High-res keyframes & anchor images | `gemini-3-pro-image-preview`| 1K/2K/4K PNG images |
| **4. Image Editor** | Inpainting & visual prompt edits | `gemini-2.5-flash-image` | Modified PNG images |
| **5. Voiceover / TTS** | Emotion-guided voice narration | `gemini-2.5-flash-preview-tts` | 24kHz WAV narration tracks |
| **6. Veo Motion Bot** | Animate scenes & handle transitions | `veo-3.1-fast-generate-preview`| 720p 16:9 chained video clips |
| **7. Master Mixer** | Composite video, music, and voiceover | Web Audio + Canvas API | Exported WebM/MP4 video file |
| **8. Script Doctor** | Story critique & deep reasoning | `gemini-3-pro-preview` | Advisory chat & script revisions |
| **9. Live Director** | Real-time conversational brainstorm | `gemini-2.5-flash-native-audio`| Spoken voice dialogue + transcript |
