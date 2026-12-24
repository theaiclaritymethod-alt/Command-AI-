# CommandAI Architecture

## Overview
CommandAI is an AI Business Operating System built around a unified command model: founders issue missions to the **Executive Director**, who coordinates specialist roles across departments, runs an integrated **Autonomous Content Production Pipeline** directly from approved **Content Calendar** entries, and routes deliverables through **Quality Control** and the **Approval Center** with configurable human autonomy checkpoints.

## Modular Package Structure (`src/packages/`)
- `shared/` — Strict TypeScript domain models, Zod schemas, History API router, Workspace state context (`WorkspaceContext.tsx`), and structured Pino logging + observability adapters.
- `ui/` — Reusable dark-slate design-system primitives (`Button`, `Card`, `Input`, `Textarea`, `Label`, `Separator`, `EmptyState`).
- `auth/` — Firebase Authentication provider with session persistence, Google Sign-In, email/password flows, and password recovery.
- `database/` — Firebase Firestore client initialization, startup verification, structured error handling, and tenant-scoped repositories (`contentCalendarRepository`, `productionRepository`, `videoStudioRepository`, etc.).
- `production/` — Autonomous production subsystems:
  - `skills.ts` — 11 modular filmmaking skills, configurable visual style lock presets, and extensible `SkillRegistry`.
  - `engine.ts` — Dependency-aware work-order DAG execution, concurrent execution, checkpoint holds, selective failed-order retry, QC revision tracking, and crash-resilient state transitions.
  - `planFromCalendar.ts` — Maps approved calendar days into structured work-order graphs across Creative, Visual, Video Studio, Audio, Post-Production, and QA.
  - `orchestrator.ts` — End-to-end orchestration controller linking Content Calendar -> Executive Director planning -> Departmental API execution -> QA Gate -> Final Assembly & Video Studio sync -> Executive Report -> Calendar status updates.
- `agents/` — Canonical 12-role workforce roster (`Executive Director`, `Project Manager`, `Knowledge Manager`, `Research Director`, `Copy Chief`, `Brand Strategist`, `Graphic Designer`, `Video Producer`, `SEO Specialist`, `Email Specialist`, `QA Director`, `Visual Director` mappings) reused without duplication across missions and production work orders.
- `workflow/` — Six-stage Kanban pipeline (`Planning`, `Research`, `Content`, `Creative`, `QA`, `Approval`).
- `domains/` — Knowledge, Memory, Notifications, Permissions, Analytics, Storage (`mediaStore.ts` IndexedDB), and Department Briefings.

## Backend API & Services (`server/` & `server.ts`)
- `server/aiRouterService.ts` — Multi-provider LLM router (OpenAI, Gemini, Anthropic) with fallback handling.
- `server/productionService.ts` — Executive Director structured production planner (Creative Brief, Script, Character Bible, 18-field Shotlist with unique `shotId`s) and Executive Production Report generator.
- `server/qaGateService.ts` — Text QA Gate plus structured deliverable QC (`runProductionWorkOrderQc`) returning `PASS`, `PASS WITH WARNINGS`, or `FAIL`.
- `server/apiJobTracker.ts` — Idempotent API job tracking (`SUBMITTED -> ACCEPTED -> GENERATED -> RETRIEVED -> QC_PASSED | FAILED`) preventing duplicate paid generation calls across retries.
- `server/paidMedia.ts` — Explicit cost/safety gate (`ALLOW_PAID_MEDIA`) guarding paid Gemini Veo/Imagen endpoints.

## Data Collections & Security (`firebase-blueprint.json` & `firestore.rules`)
All tenant collections (`users`, `profiles`, `organizations`, `missions`, `projects`, `agents`, `tasks`, `approvals`, `settings`, `activity_logs`, `content_calendar_items`, `production_projects`, `production_work_orders`, `production_api_jobs`, `production_settings`, `video_projects`, etc.) enforce strict owner isolation (`ownerId == request.auth.uid`), schema `hasOnly` allowlists, valid ID formats, and server timestamp integrity.
