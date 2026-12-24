# CommandAI — Application & End-to-End Workflow Guide

> **Tagline:** *Your AI Company. One Command Away.*  
> **Architecture Summary:** React 19 + TypeScript + Vite SPA frontend, Express + WebSocket API backend (`server.ts`), Firebase Auth + tenant-isolated Cloud Firestore, browser IndexedDB for binary media & manuscript storage, Three.js 3D Command Deck, and a shared Free-first Multi-Provider AI Router.

---

## 1. End-to-End Workflow Map (Mission → QA Gate → Approval → Final Delivery)

Every piece of work enters through **Mission Control** (addressed to the **Executive Director** or routed to a specialist), passes through automated **QA Director** validation, requires your sign-off in the **Approval Center**, and finishes in **Final Delivery** (completed task, stitched video/audio MP4/WebM + captions, or exported pack).

```mermaid
flowchart TD
    A["1. MISSION INTAKE (/mission-control)<br/>Enter directive or load Master Prompt<br/>Optional: attach source images, audio, or notes<br/>Optional: choose worker & Free/Paid AI model"] --> B["2. AUTOMATIC CLASSIFICATION & RECORD CREATION<br/>Saves Mission, Project, and Workflow Task<br/>Auto-routes by intent (taskRouting.ts)"]

    B --> C1{"Video / Media Mission?<br/>(images/audio attached, 5x8s, storyboard, Video & Creative)"}
    B --> C2{"Text / Strategy / Copy / Code Mission?"}

    C1 -- Yes --> D1["Creates linked Video Project<br/>Parses scenes (e.g., 5 x 8s)<br/>Attaches uploaded images & audio to scenes"]
    D1 --> E1["Video Studio Production (/video-studio)<br/>Generates or lets you swap scene visuals,<br/>voiceover TTS, tool prompts, & AI Twin"]

    C2 -- Yes --> D2["AI Router Executes Worker (/api/v1/ai-router/execute)<br/>Grounded in Business Profile & Knowledge Base<br/>Drafts deliverable & logs AI Run"]

    E1 --> F["3. MANDATORY QA DIRECTOR GATE (/api/v1/qa/review)<br/>Checks prompt match, unfilled [PLACEHOLDERS],<br/>scene count (e.g. 5 scenes), generic filler,<br/>and clean narration/visual structure"]
    D2 --> F

    F -- "QA Blocked (Issues Found)" --> G["Held Before Approvals<br/>Task moved to 'QA' stage<br/>Shows exact issues & score<br/>Fix in Video Studio / Mission Control & retry"]
    G --> F

    F -- "QA Passed (Score >= 70)" --> H["4. APPROVAL CENTER (/approvals)<br/>Amber badge & notification banner<br/>Tagged with [task:...] & [video:...]"]

    H --> I{"Founder Review Decision"}
    I -- "Needs Redo / Request Changes" --> J["Task returns to 'QA' stage<br/>Regenerate single scene, swap image/audio,<br/>or rerun Prompt Doctor in Video Studio"]
    J --> F

    I -- "Approved<br/>(or all scenes + audio individually approved)" --> K["5. AUTOMATIC SYNC & COMPLETION"]

    K --> L1["Workflow Task -> 'Done'<br/>(/workflow)"]
    K --> L2["Video Project -> 'completed'<br/>(Auto-builds scenes if brief had none)"]
    K --> L3["Content Calendar Day -> 'Stitched & ready to post'<br/>(/content-calendar)"]

    L2 --> M["6. FINAL DELIVERY (/video-studio -> 7. Final Video)<br/>Stitch clips/images + Ken Burns motion<br/>Mix Voiceover + Ambient Audio + SRT/VTT Captions<br/>Export Final WebM/MP4 Video or ZIP Production Pack"]
```

### Plain-English Walkthrough of the 6 Stages

1. **Submit a Mission (`/mission-control`)**
   - Type a prompt (or load a **Master Prompt**, such as **Educational Painting Video (40s / 5×8s)**, from the saved prompts picker).
   - Attach reference files directly in Mission Control: **images** (`PNG/JPG/WebP`), **audio** (`MP3/WAV/M4A/OGG`), or **text notes** (`TXT/MD/CSV`).
   - Keep **Run worker immediately** and **Require QA & send to Approvals** enabled for hands-off execution.
   - Click **Issue Mission**. If you decide to cancel a bad mission later, **Abort & Shred** removes the mission, linked projects, tasks, and AI runs together with a department-themed shredder briefing.

2. **Automatic Department & Stage Routing (`/workflow`)**
   - Your directive is saved in Firestore (`missions`, `projects`, `tasks`) and automatically routed to the right specialist and starting Kanban stage:
     - **Planning** → `Executive Director` or `Project Manager`
     - **Research** → `Research Director` or `Knowledge Manager` / `Brand Strategist`
     - **Content** → `Copy Chief`, `Email Specialist`, or `SEO Specialist`
     - **Creative** → `Creative Director`, `Video Producer`, or `Graphic Designer`
     - **QA** → `QA Director` (also catches engineering, architecture, bug-fix, and database tasks even if words like "video" appear in the title)
     - **Approval** → Queued for your final sign-off

3. **Worker Production (`/video-studio` & `/content-calendar`)**
   - **For text, strategy, copy, research, and code tasks:** The assigned specialist runs through the **AI Router** using your Business Profile, Knowledge Base documents, and Book Vault excerpts.
   - **For video & painting missions:** CommandAI automatically creates a linked **Video Project**, parses your scenes cleanly (for example, 5 continuous 8-second scenes without template boilerplate), attaches any uploaded images/audio directly to the scenes, and lets workers generate missing scene images and voiceover narration.
   - **For multi-day campaigns:** The **Creative Director** generates structured 9-column Content Calendar packs (`Day`, `Theme`, `Scene`, `Scene purpose`, `Image prompt`, `Animation prompt`, `Voiceover`, `On-screen text`, `Production status`) that can be pushed straight into Video Studio.

4. **QA Director Gate (`/api/v1/qa/review`)**
   - Before any deliverable is allowed to clutter your **Approval Center**, the **QA Director** runs two layers of checks:
     1. **Deterministic checks:** Rejects empty outputs, unreplaced bracketed placeholders (`[PAINTING TITLE]`, `[ARTIST NAME]`, etc.), raw template markdown headings inside scene cards, wrong scene counts (e.g., not 5 scenes for a `5 × 8s` painting video), and generic filler leaks (such as unrelated coffee cups/notebooks in a painting brief).
     2. **AI QA inspection:** Verifies that the output actually answers the original prompt, honors constraints (like *no music — ambient + voiceover only*), and makes coherent sense.
   - If blocked, the task moves to **QA** and shows the exact reasons so you can fix and re-run without looping blindly. (An explicit manual override option is available only if you intentionally want to force a draft through.)

5. **Approval Center (`/approvals`)**
   - Only deliverables that pass QA appear with a notification badge in **Approvals**.
   - Inside the **Deliverable Preview Drawer**, you can:
     - Review text outputs, prompts, and QA scores.
     - Listen to generated or uploaded **voiceover audio** and approve or reject (`Needs Redo`) the audio track.
     - Inspect every individual **video scene/visual** and click **Approve** or **Needs Redo** per scene.
     - Approving all scenes and audio (or clicking **Approve Deliverable**) automatically marks the deliverable `Approved`.
     - If an approved deliverable is a video brief that did not yet have a Video Studio project, approving it automatically builds the Video Studio project and scenes (or you can click **Send to Video Studio & Build Scenes** directly).
     - Clicking **Request Changes** sends the linked task back to the **QA** stage so it can be regenerated.

6. **Final Delivery (`/video-studio` → `7. Final Video` & `6. Export Pack`)**
   - Approving a deliverable syncs everything downstream:
     - Linked Workflow task → **Done**
     - Linked Video Project → **completed**
     - Linked Content Calendar rows → **Stitched & ready to post**
   - Open **Video Studio → `7. Final Video`** to assemble the final product in your browser:
     - Arrange scene clips/images with Ken Burns motion and clean cuts or cross-dissolves.
     - Layer your **Voiceover**, optional **Ambient / Music** track, and synchronized **SRT/VTT Captions**.
     - Export the stitched video file (**WebM / MP4**) or download a complete **Export Pack** (Markdown production pack + prompts + assets).

---

## 2. AI Workforce Roster (12 Roles Across 7 Departments)

| Role | Department | Primary Mandate |
| :--- | :--- | :--- |
| **Executive Director** | Executive Office | Single intake leader for founder missions; creates initial scope and executive summary. |
| **Project Manager** | Operations | Structures launch timelines, milestones, checklists, and cross-team dependencies. |
| **Knowledge Manager** | Intelligence | Indexes business profiles, uploaded SOPs, and Book Vault manuscripts. |
| **Research Director** | Strategy & Insights | Conducts audience research, competitor analysis, and market validation. |
| **Brand Strategist** | Brand & Positioning | Guards positioning, value propositions, and brand voice consistency. |
| **Copy Chief** | Editorial | Writes funnels, landing pages, scripts, emails, and long-form messaging. |
| **SEO Specialist** | Growth | Builds search intent clusters, metadata, and organic discovery plans. |
| **Email Specialist** | Lifecycle & CRM | Designs onboarding, launch, and nurture email sequences. |
| **Creative Director** | Creative Studio | Trained on master prompts (including 40s `5×8s` painting videos) & 9-column Content Calendars. |
| **Graphic Designer** | Creative Studio | Directs campaign visuals, layout systems, and brand imagery. |
| **Video Producer** | Creative Studio | Directs Video Studio briefs, scene breakdowns, prompts, and final stitched videos. |
| **QA Director** | Quality Assurance | Audits technical/code tasks and runs the mandatory QA Gate before Approval Center. |

---

## 3. Application Pages & Navigation

| Sidebar Page | Route | What You Do Here |
| :--- | :--- | :--- |
| **Dashboard** | `/dashboard` | High-level workspace metrics, pending approvals count, active projects, and quick shortcuts. |
| **Mission Control** | `/mission-control` | Main command desk to submit prompts, load Master Prompts, attach source images/audio/notes, pick AI models, view live outputs, or abort/shred missions. |
| **Projects** | `/projects` | Manage business projects (including **Standalone Explorations** for one-off painting or random-topic videos, **Ubuntu Addiction Recovery**, **ProcessProof**, etc.). |
| **Workflow** | `/workflow` | View your pipeline in **Map**, **List**, or **Board** views across the 6 stages (`Planning` → `Research` → `Content` → `Creative` → `QA` → `Approval`), with direct **Open Video Project** and **In Approvals** links. |
| **Content Calendar** | `/content-calendar` | Generate and track multi-day 9-column video/social schedules with Creative Director blueprints and CSV import/export. |
| **Knowledge** | `/knowledge` | Store **Knowledge Docs**, **Master Prompts** (including the Painting Video template), and **Author Book Vault** PDFs with Gemini OCR chapter extraction. |
| **Video Studio** | `/video-studio` | Complete 11-step production suite from brief to stitched final video (see tabs below). |
| **AI Workforce** | `/workforce` | Inspect all 12 specialist agents, their departments, mandates, and current availability. |
| **3D Deck** | `/command-deck` | Interactive Three.js 3D HQ visualization showing active departments, personnel, and mission status. |
| **Approvals** | `/approvals` | Review QA-passed deliverables, approve/reject individual scenes and audio tracks, or auto-send briefs to Video Studio. |
| **Analytics** | `/analytics` | Track execution metrics, stage distribution, and model usage across your workspace. |
| **AI Router** | `/ai-router` | Manage API keys/providers, Free-first fallback rules, daily paid caps, and compare models side-by-side. |
| **Settings** | `/settings` | Set your Business Profile, brand voice, primary goals, and department voice briefing preferences. |

### Video Studio Tabs (`1` through `11`)
Inside **Video Studio (`/video-studio`)**, the numbered tabs guide you from idea to final file:
1. **`1. Brief & Script`** — Edit title, platform, aspect ratio (`16:9` / `9:16`), visual style, and script.
2. **`2. Scenes & Visuals`** — Inspect each parsed scene (`Beat 1..N`), upload or AI-generate scene images, and set scene approval status.
3. **`3. Tool Prompts`** — Generate tool-specific prompts (image, video animation, and avatar tools).
4. **`4. Results`** — Log and compare generated clip outputs per scene.
5. **`5. Fix Prompts`** (`Prompt Doctor`) — Diagnose weak or distorted prompts and get repaired versions.
6. **`6. Export Pack`** — Compile clean Markdown production packs and submit for QA / Approval.
7. **`7. Final Video`** (`Stitcher`) — Combine scene visuals, Ken Burns motion, voiceover audio, optional ambient sound, and SRT/VTT captions into a downloadable video.
8. **`8. Talking Avatar`** (`AI Twin Studio`) — Generate presenter portraits, TTS narration (`Gemini TTS` / `ElevenLabs`), and animated talking clips.
9. **`9. Image Generator`** (`Image Lab & Styles`) — Generate or edit custom reference images and stylize scenes.
10. **`10. Live Brainstorm`** (`Creative Co-Pilot`) — Real-time text/image brainstorming assistant (and WebSocket live director).
11. **`11. Music & Sound`** (`Zen Chorus`) — Generate custom ambient or music audio when a project permits music.

---

## 4. Technical Stack, Storage & Security

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, React Hook Form + Zod, Lucide icons, Three.js, `pdfjs-dist`, `jszip`, `@breezystack/lamejs`.
- **Backend (`server.ts`):** Express + `ws` on port `3000`, rate-limited and protected by Firebase ID token verification (`requireVerifiedUser`).
  - **Key API groups:** `/api/v1/ai-router/*`, `/api/v1/qa/review`, `/api/v1/video-studio/*`, `/api/v1/ai-twin/*`, `/api/v1/content-calendar/*`, `/api/v1/creative-studio/*`, `/api/v1/books/ocr-pages`.
- **Cloud Persistence (Firestore):** Tenant-isolated by `ownerId == request.auth.uid` across `users`, `profiles`, `organizations`, `missions`, `projects`, `agents`, `tasks`, `approvals`, `settings`, `activity_logs`, plus workspace domain collections (`knowledge_docs`, `video_projects`, `video_shots`, `video_prompts`, `video_results`, `video_export_packs`, `content_calendar_items`, `saved_prompts`, `ai_runs`, etc.).
- **Local Browser Storage (IndexedDB):** Stores large binary assets (`mediaStore.ts` for scene images & voiceovers; `bookVault.ts` for parsed book manuscripts & chapters) to keep Firestore fast and within document size limits.
