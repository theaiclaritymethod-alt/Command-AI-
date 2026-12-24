# Command AI: Production Pipeline Audit & Implementation Report (Updated 24 December 2026)

## 1. Existing Component Reuse & Extension Matrix
| Capability | Existing Module Reused | How It Was Extended |
|---|---|---|
| Content Calendar | `ContentCalendarPage`, `contentCalendarService`, `contentCalendarRepository`, `content_calendar_items` | Added `approvalState` (`PLANNED`/`APPROVED`), `orchestrationStatus` lifecycle tags, `productionProjectId` link, brief metadata (audience, platform, format, campaign, publish date, creative direction, messaging, CTA, brand guidelines, output formats, visual style), and `Run Autonomous Production` trigger. |
| Agent Roster | 12 canonical roles in `src/packages/agents/roster.ts` (`Executive Director`, `Project Manager`, `Copy Chief`, `Brand Strategist`, `Graphic Designer`, `Video Producer`, `QA Director`, etc.) | Reused directly across all departmental work orders without creating duplicate agents. Departmental briefings added for `/production`. |
| Video Studio | `videoStudioRepository`, `videoStudioService`, `mediaStore.ts` (IndexedDB), `videoStitcher.ts` | Reused for browser media assembly, timeline/shot state synchronization (`syncDeliverablesToVideoStudio`), and persistent local asset binary refs (`mediaStore://`). |
| AI Router & Media APIs | `server/aiRouterService.ts`, `server/visualGeneratorService.ts`, `server/aiTwinService.ts`, `server/paidMedia.ts` | Preserved all existing endpoints and `ALLOW_PAID_MEDIA` safety gates. Wrapped generation calls with `server/apiJobTracker.ts` idempotency keys (`SUBMITTED -> ACCEPTED -> GENERATED -> RETRIEVED -> QC_PASSED | FAILED`). |
| Quality Control | `server/qaGateService.ts` | Preserved text `runQaGateReview` and added `runProductionWorkOrderQc` inspecting structural fields, 18-field shotlist integrity, asset completeness, visual style lock, caption timing, and deliverable readiness (`PASS`, `PASS WITH WARNINGS`, `FAIL`). |
| Security & Auth | Firebase Auth, `firebase-blueprint.json`, `firestore.rules` | Added owner-scoped rules (`request.auth.uid == resource.data.ownerId`) for `production_projects`, `production_work_orders`, `production_api_jobs`, and `production_settings`. |

## 2. Implemented Autonomous Production Subsystems
1. **Persistent Production Orchestrator (`src/packages/production/orchestrator.ts`)**:
   - Retrieves approved calendar entries, prevents duplicate runs per project/day, creates persisted `production_projects` & `production_work_orders`, runs dependency-aware parallel DAG execution, manages QC revisions (`previousVersions` preserved), generates timed SRT/VTT captions & deliverable bundles, writes Executive Director reports, and updates the source Content Calendar status.
2. **Modular Filmmaking Skills Library (`src/packages/production/skills.ts`)**:
   - Includes all 11 built-in modular skills (`story_architect`, `character_bible_continuity`, `scriptwriting`, `shotlist_director`, `visual_composition_director`, `cinematography`, `animation_direction`, `audio_direction`, `directors_cut`, `post_production`, `production_qa`) plus an extensible `SkillRegistry`.
   - Enforces configurable visual styles (`Photorealistic human actors`, `Anime`, `2D cartoon`, `3D animated characters`, `Clay animation`, `Graphic novel`, plus custom descriptors) across shotlist, visual, and video prompts.
3. **Structured Creative Brief, Script, Character Bible & 18-Field Shotlist (`server/productionService.ts`)**:
   - Generates structured Creative Briefs, Scripts, conditional Character Bibles, and 18-field Shotlists with unique `shotId`s via Executive Director planning (`POST /api/v1/production/plan`) with deterministic structured fallback when an LLM provider is offline or unavailable.
4. **Work Order DAG & Human Autonomy Checkpoints (`src/packages/production/engine.ts`)**:
   - Supports concurrent independent execution (`audio` alongside visual/video where dependencies allow), crash-resilient state persistence, single-order selective retry/unblock (`requeueFailedAndBlocked`), `AWAITING CHECKPOINT` holds across 5 configurable autonomy gates (Calendar Launch, Creative Brief & Script, Asset Generation, Quality Control, Final Delivery), and manual external publish hold (`READY_FOR_MANUAL_PUBLISH`).
5. **Idempotent API Job Ledger (`server/apiJobTracker.ts`)**:
   - Tracks paid/async external calls (`POST /api/v1/visual-generator/generate-scene`, `POST /api/v1/ai-twin/generate-speech`, HeyGen status/calls) by `idempotencyKey` so retries never fire duplicate paid requests. Preserves real errors when paid media is disabled or external calls fail; falls back to Ken Burns motion manifests (`motion://`) with `PASS WITH WARNINGS` when `ALLOW_PAID_MEDIA=false` blocks paid Veo generation.

## 3. Infrastructure & Starter-Tier Constraints
- **Browser-Driven Persistent Execution**: Because the starter hosting tier does not provision a Firebase Admin SDK service account for headless server background workers, active orchestration executes inside the authenticated browser session while continuously persisting every project, work order, API job, and calendar status transition to Firestore. Reloading the app restores full state and resumes queued/in-progress orders cleanly.
- **Asset Storage**: Large generated images/audio stay inside browser IndexedDB (`mediaStore.ts`) referenced by compact `mediaStore://`, `caption://`, and `manifest://` URIs in Firestore. Cross-device media binary sync requires enabling Cloud Storage (Blaze plan).

## 4. Verification Commands
- Unit & Orchestration Tests: `npx tsx --test tests/*.test.ts`
- Firestore Rules Lint: `npx eslint firestore.rules`
- Build & Type/Lint Verification: `npm run build` & `npm run lint`
