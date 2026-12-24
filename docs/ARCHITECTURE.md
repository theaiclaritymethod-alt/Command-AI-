# CommandAI Architecture

## Overview
CommandAI is an AI Business Operating System designed around a strict single-command model: founders issue missions solely to the **Executive Director**, who scopes projects, coordinates eleven specialist roles across six workflow stages, and routes finished deliverables to the **Approval Center**.

## Modular Package Structure (`src/packages/`)
- `shared/` — Strict TypeScript domain models, Zod schemas, History API router, Workspace state context, and Pino structured logging + observability adapters.
- `ui/` — Reusable dark-slate shadcn-style primitives (`Button`, `Card`, `Input`, `Textarea`, `Label`, `Separator`, `EmptyState`).
- `auth/` — Firebase Authentication provider with session persistence, Google Sign-In, email/password flows, and password recovery.
- `database/` — Firebase Firestore client initialization, startup connection validation, structured error handling, and tenant-scoped repository queries.
- `ai-core/` — OpenAI Responses API contracts (`ResponsesClientConfig`, `ExecutivePlanRequest`, `ExecutivePlanResponse`, `ResponsesOrchestratorPort`) prepared for Phase 2 orchestration.
- `agents/` — Canonical 11-role workforce roster (`Executive Director`, `Project Manager`, `Knowledge Manager`, `Research Director`, `Copy Chief`, `Brand Strategist`, `Graphic Designer`, `Video Producer`, `SEO Specialist`, `Email Specialist`, `QA Director`).
- `workflow/` — Six-stage Kanban pipeline (`Planning`, `Research`, `Content`, `Creative`, `QA`, `Approval`).
- `domains/` — Knowledge, Memory, Notifications, Permissions, Analytics, and Storage domain contracts.

## Data Collections & Security (`firebase-blueprint.json` & `firestore.rules`)
All 10 domain collections (`users`, `profiles`, `organizations`, `missions`, `projects`, `agents`, `tasks`, `approvals`, `settings`, `activity_logs`) are strictly tenant-isolated using `ownerId == request.auth.uid`, schema validation helpers, server timestamp checks, and immutable audit logs.
