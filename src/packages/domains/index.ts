import type {
  ActivityLogRecord,
  ApprovalRecord,
  MissionRecord,
  ProjectRecord,
  TaskRecord,
} from '../shared/types.ts';

// Knowledge & Memory Contracts (packages/knowledge, packages/memory)
export interface KnowledgeSourceSlot {
  id: string;
  title: string;
  category: 'Brand Identity' | 'Offer & Pricing' | 'Audience Insights' | 'SOP';
  status: 'Indexed' | 'Awaiting Input';
  description: string;
}

export const KNOWLEDGE_FOUNDATION_SLOTS: KnowledgeSourceSlot[] = [
  {
    id: 'kb-brand',
    title: 'Business Profile & Brand Voice',
    category: 'Brand Identity',
    status: 'Indexed',
    description: 'Synced directly from Settings to guide Copy Chief and Brand Strategist outputs.',
  },
  {
    id: 'kb-offer',
    title: 'Core Offer & Program Architecture',
    category: 'Offer & Pricing',
    status: 'Awaiting Input',
    description: 'Structured repository for flagship services, pricing tiers, and positioning proof.',
  },
  {
    id: 'kb-audience',
    title: 'Customer Research & Objections',
    category: 'Audience Insights',
    status: 'Awaiting Input',
    description: 'Shared intelligence maintained by Knowledge Manager for Research and Email specialists.',
  },
  {
    id: 'kb-sop',
    title: 'Executive Approval Guardrails',
    category: 'SOP',
    status: 'Indexed',
    description: 'QA Director verification standards required before items reach Approval Center.',
  },
];

// Permissions Contract (packages/permissions)
export type WorkspacePermission =
  | 'mission:issue'
  | 'project:manage'
  | 'approval:decide'
  | 'settings:write';

export function hasWorkspacePermission(
  role: 'owner' | 'member',
  _permission: WorkspacePermission
): boolean {
  return role === 'owner' || role === 'member';
}

// Notifications Contract (packages/notifications)
export interface WorkspaceNotification {
  id: string;
  title: string;
  detail: string;
  createdAt: Date | null;
}

export function deriveNotifications(
  missions: MissionRecord[],
  approvals: ApprovalRecord[]
): WorkspaceNotification[] {
  const items: WorkspaceNotification[] = [];
  for (const approval of approvals) {
    if (approval.status === 'Pending') {
      items.push({
        id: `notif-app-${approval.id}`,
        title: `Approval pending: ${approval.title}`,
        detail: `Submitted by ${approval.submittedBy}`,
        createdAt: approval.createdAt,
      });
    }
  }
  for (const mission of missions.slice(0, 3)) {
    items.push({
      id: `notif-mis-${mission.id}`,
      title: `Mission in ${mission.status}: ${mission.title}`,
      detail: 'Executive Director queue updated.',
      createdAt: mission.createdAt,
    });
  }
  return items.slice(0, 5);
}

// Analytics Computation (packages/analytics)
export interface AnalyticsSnapshot {
  totalMissions: number;
  planningMissions: number;
  activeProjects: number;
  averageProgress: number;
  totalTasks: number;
  pendingApprovals: number;
  approvedDeliverables: number;
  recentEventsCount: number;
}

export function computeAnalyticsSnapshot(params: {
  missions: MissionRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  approvals: ApprovalRecord[];
  activityLogs: ActivityLogRecord[];
}): AnalyticsSnapshot {
  const { missions, projects, tasks, approvals, activityLogs } = params;
  const averageProgress =
    projects.length === 0
      ? 0
      : Math.round(projects.reduce((sum, p) => sum + p.progress, 0) / projects.length);

  return {
    totalMissions: missions.length,
    planningMissions: missions.filter((m) => m.status === 'Planning').length,
    activeProjects: projects.filter((p) => p.status !== 'Completed').length,
    averageProgress,
    totalTasks: tasks.length,
    pendingApprovals: approvals.filter((a) => a.status === 'Pending').length,
    approvedDeliverables: approvals.filter((a) => a.status === 'Approved').length,
    recentEventsCount: activityLogs.length,
  };
}

// Storage Reference Contract (packages/storage)
export interface DeliverableArtifactRef {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  storageBucketPath: string;
}

export interface KnowledgeAuditResult {
  usefulHighlights: string;
  improvementNotes: string;
  suggestedStatus: 'Indexed' | 'Needs Review';
}

export function analyzeKnowledgeDocument(
  title: string,
  content: string
): KnowledgeAuditResult {
  const lower = `${title}\n${content}`.toLowerCase();
  const useful: string[] = [];
  const improvements: string[] = [];

  if (lower.includes('brand guide') || lower.includes('voice') || lower.includes('master copy')) {
    useful.push(
      'Defines master-copy governance and brand voice constraints that prevent drift across copy, video, and web deliverables.'
    );
  }
  if (lower.includes('hard limits') || lower.includes('popia') || lower.includes('never offer')) {
    useful.push(
      'Sets strict compliance guardrails (no CCMA/disciplinary or legal advice, no invented claims, and POPIA data minimisation: present/missing only).'
    );
  }
  if (lower.includes('approval') || lower.includes('reviewer')) {
    useful.push(
      'Separates automated QA/Reviewer checks from the human Approval gate, matching CommandAI governance.'
    );
  }
  if (lower.includes('fallback') || lower.includes('provider')) {
    useful.push(
      'Captures ordered LLM fallback routing and redacted provider-label diagnostics without exposing API keys.'
    );
  }
  if (
    lower.includes('hurts, habits') ||
    lower.includes('curriculum') ||
    lower.includes('i relapsed') ||
    lower.includes('ccma-proof')
  ) {
    useful.push(
      'Establishes clear product/curriculum boundaries (90-day 3-phase HHH program, parallel masterclass, standalone emergency workbook, and author-level titles vs. Ubuntu Addiction Recovery brand).'
    );
  }
  if (lower.includes('processproof') || lower.includes('compliance check')) {
    useful.push(
      'Defines exact 4-service offer naming (Compliance Check, Managed HR Support, Business Advisor, ProcessProof Platform), target industries, and approved colour/font tokens.'
    );
  }
  if (lower.includes('elevenlabs') || lower.includes('seo') || lower.includes('google drive')) {
    useful.push(
      'Documents concrete channel capabilities (SEO metadata generation, ElevenLabs video voiceover vs. human-recorded podcasts, Drive OAuth).'
    );
  }

  if (lower.includes('pre-launch') || lower.includes('master key') || lower.includes('penetration test')) {
    useful.push(
      'Separates confirmed security/deletion controls from remaining release blockers and distinguishes AI-assisted tasks from human/attorney sign-offs.'
    );
  }
  if (lower.includes('youtube api') || lower.includes('mbti_') || lower.includes('revenuecat')) {
    useful.push(
      'Flags concrete third-party IP, media copyright (memes, MBTI trademarks, MP3s), and Play Billing compliance items before public rollout.'
    );
  }

  if (lower.includes('superseded') || lower.includes('draft')) {
    improvements.push(
      'Resolve and retire superseded drafts or outdated 3-service brand files (e.g., update UI_DESIGN_BRIEF.md, tokens.json, and dashboard text for Business Advisor).'
    );
  }
  if (lower.includes('master key') || lower.includes('wellnessindexactivity')) {
    improvements.push(
      'P0 Security: Remove or move server-side the hardcoded Master Key in WellnessIndexActivity, fix the 13 npm audit issues, add rate limiting, and restrict CORS origins.'
    );
  }
  if (lower.includes('post /v1/check-ins') || lower.includes('stamp_days_sober')) {
    improvements.push(
      'P0 Reliability: Restore POST /v1/check-ins (404), fix the stamp_days_sober comment trigger, add report/hide/block safety tools on the community wall, and add health alerts + Neon staging branch.'
    );
  }
  if (lower.includes('popia') && (lower.includes('information officer') || lower.includes('data safety'))) {
    improvements.push(
      'Legal & Play Store: Register Information Officer, record in-app POPIA special-category consent, publish the web deletion page for Play Data Safety, and get South African attorney sign-off.'
    );
  }
  if (lower.includes('talkback') || lower.includes('mbti_')) {
    improvements.push(
      'Accessibility & IP: Run TalkBack + Accessibility Scanner contrast/48dp checks, audit meme/MBTI/MP3 media rights, and re-enable RevenueCat with Play Billing licence testing.'
    );
  }
  if (lower.includes('alembic') || lower.includes('0004') || lower.includes('0016')) {
    improvements.push(
      'Align Neon database schema (run alembic upgrade head from 0004 to 0016) before debugging login or adding multi-client switching.'
    );
  }
  if (lower.includes('401') || lower.includes('not yet been diagnosed')) {
    improvements.push(
      'Diagnose the unresolved HTTP 401 authentication failure and run end-to-end verification of provider labels and fallback behavior.'
    );
  }
  if (lower.includes('not yet tested in real excel') || lower.includes('site123')) {
    improvements.push(
      'Test the Excel tracker and macro in real Microsoft Excel, and migrate the Site123 frontend to a free static host on a .co.za domain with separate portal hosting.'
    );
  }
  if (lower.includes('closed testing') || lower.includes('ubuntuaddictionrecovery.com')) {
    improvements.push(
      'Update www.ubuntuaddictionrecovery.com Bookshop & App pages to clarify the standalone 7-day "I Relapsed, Now What?" framing, display the 3 HHH 30-day phases + parallel Masterclass, and bridge the Google Play closed-testing waitlist to the Amazon books and podcast.'
    );
  }
  if (lower.includes('not automatically loaded') || lower.includes('not implemented') || lower.includes('no ui trigger')) {
    improvements.push(
      'Replace single-file brand guide and missing calendar/SEO UI triggers with structured multi-doc Knowledge indexing, calendar context ingestion, and explicit UI workflow triggers.'
    );
  }
  if (lower.includes('archie') || lower.includes('migration is not complete')) {
    improvements.push(
      'Complete Archie prompt, role, brief, and voice-library migration into structured CommandAI Knowledge & Workforce entities so context is not split across tools.'
    );
  }
  if (lower.includes('images and video') || lower.includes('not yet supported')) {
    improvements.push(
      'Add image, video, and voiceover asset contracts to Workflow & Storage so Creative Producer and Video Producer deliverables flow through QA into Approval Center.'
    );
  }
  if (lower.includes('windows') && lower.includes('config.json')) {
    improvements.push(
      'Move secrets and operational state out of local desktop JSON files (%USERPROFILE%\\.pipeline-studio) into server-managed secrets and cloud-synced workspace storage.'
    );
  }

  if (lower.includes('prompt doctor') || lower.includes('shot deck') || lower.includes('export pack')) {
    useful.push(
      'Provides a proven 6-stage video workflow (Brief -> Shot Deck -> 4 Tool Variants -> Results Lab -> Prompt Doctor -> Export Pack) with standardized filenames and 3-tier offline fallback.'
    );
  }
  if (lower.includes('studio-store.json') || lower.includes('ai_video_asset_studio_state_v1')) {
    improvements.push(
      'Replace local disk JSON (data/studio-store.json) and localStorage state with CommandAI Firebase Firestore storage so projects, shots, and revisions persist per user across devices.'
    );
  }
  if (lower.includes('symphony') && lower.includes('vibes ai') && lower.includes('google flow')) {
    improvements.push(
      'Upgrade the Video Tool Profiles by adding HeyGen alongside Symphony for camera-shy presenter avatars, enforcing brand guardrails (Ubuntu/ProcessProof) before prompt generation, and merging only the 6 video tabs under CommandAI Video Producer instead of running a duplicate workspace shell.'
    );
  }
  if (lower.includes('gemini-3.7-flash')) {
    improvements.push(
      'Verify and update the Gemini model alias when wiring Phase 2 orchestration, and add unit/schema tests around server fallback generators.'
    );
  }

  if (useful.length === 0) {
    useful.push('Provides structured domain context for the Knowledge Manager and Executive Director.');
  }
  if (improvements.length === 0) {
    improvements.push('Tag target workforce roles and map document sections to specific workflow stages.');
  }

  return {
    usefulHighlights: useful.map((item, idx) => `${idx + 1}. ${item}`).join('\n').slice(0, 4000),
    improvementNotes: improvements.map((item, idx) => `${idx + 1}. ${item}`).join('\n').slice(0, 4000),
    suggestedStatus: improvements.length > 1 ? 'Needs Review' : 'Indexed',
  };
}

export const PIPELINE_STUDIO_OVERVIEW_PRESET = {
  title: 'Pipeline Studio — Project Overview & Brand Governance',
  category: 'Architecture & Ops' as const,
  sourceType: 'Imported Brief' as const,
  content: `# Pipeline Studio — Project Overview

## Purpose
Pipeline Studio is a desktop workspace for creating and organising marketing content in one place, serving as the master copy for project content across copy, images, audio, and video.

## Content Pipeline
- Task belongs to a project with a Markdown brand guide.
- Sequential stages: Strategist -> Writer -> Automated Reviewer -> Human Approval Gate.
- Brand guide is read per run; edits take effect on the next run.

## Content & Brand Governance
- Master copy governs future website, YouTube, podcast, and book content.
- Hurts, Habits & Hangups (HHH): 90-day course in three 30-day phases — Awareness & Foundations (Days 1–30), Transformation & Healing (Days 31–60), Growth & Maintenance (Days 61–90). Masterclass teaches the same material in parallel (not a 4th phase).
- "I Relapsed, Now What?" is a standalone 7-day emergency workbook (not part of the app curriculum or a replacement for HHH).
- Terminology rule: "Recovery" names the process and is the search term; "restoration" names the outcome and belongs in the voice. Proper names retain "Recovery".
- Author-level separation: CCMA-Proof, Kindness Corner, and Fighting Over Wi-Fi belong at the author-level profile rather than under the Ubuntu Addiction Recovery brand guide.
- ubuntu-recovery-brand-guide-draft.md is marked superseded by the authoritative guide.

## Open Decisions & Improvements Needed
1. Map workbook volumes to the three 30-day HHH phases and finalize banned phrases / remaining voice descriptors.
2. Add a shared author-profile layer above project-level brand guides.
3. Complete Archie prompt, role, brief, and voice-library migration.
4. Support multi-document Markdown and per-project calendar context beyond a single brand guide file.
5. Expose SEO generation in the UI, complete image/video asset handling, and align ElevenLabs to video voiceovers (while keeping podcasts human-recorded).
6. Diagnose the unresolved HTTP 401 and verify ordered LLM fallback labels end-to-end.`,
};

export const PROCESS_PROOF_PROJECT_PRESET = {
  title: 'ProcessProof',
  description:
    'HR, payroll support, compliance and business advice for South African SMEs ("Every step recorded."). Covers Compliance Check, Managed HR Support, Business Advisor, and ProcessProof Platform.',
  status: 'In Progress' as const,
  progress: 55,
  ownerName: 'Mel Koen',
};

export const PROCESS_PROOF_KNOWLEDGE_PRESET = {
  title: 'ProcessProof — Project Context & Brand Governance',
  category: 'Brand Identity' as const,
  sourceType: 'Imported Brief' as const,
  content: `# ProcessProof: Project Context (Updated 17 Dec 2026)

## Working Style & Constraints
- Owner: Mel Koen (Mel de Bruyn Inc.), solopreneur, non-developer on Windows.
- Communication: Plain South African English, short sentences, numbered step-by-step instructions, no jargon, always note free vs. paid costs.
- Security: Never ask for or paste keys/tokens/passwords. Secrets stay in local .env only.
- Video preference: Camera-shy — use voice-over with slides, photos, and stock footage.

## Business & Four Official Services
- Tagline: "Every step recorded."
- Descriptor: HR, payroll support, compliance and business advice for SMEs.
- Services (exact names):
  1. Compliance Check (Available) — One-time employee file review against checklist with written report, charts, gap list, and expiry list.
  2. Managed HR Support (Available) — Monthly HR administration and record-keeping support.
  3. Business Advisor (Available, details open) — Finding hidden costs and process gaps and agreeing what to fix first.
  4. ProcessProof Platform (Coming soon) — Digital HR and compliance SaaS platform.
- Initial industries: Construction first, then Security, Retail, and Hospitality (hostels & guest houses).

## Hard Limits (Never Offer or Imply)
- No disciplinary hearings or CCMA cases; no legal, tax, accounting, or investment advice.
- Payroll is recorded, not calculated.
- No guaranteed compliance, outcomes, savings, or CCMA protection.
- Warnings and disciplinary records stay out of tracker, dashboard, and reports.
- No invented testimonials, claims, statistics, or prices.

## Approved Brand (ProcessProof_Brand_Guide_v1.2.md)
- Colours: Navy #0F2E4A, Navy Light #143755, Teal #09B3B7 (fills/on navy only), Strong Teal #077A7F (buttons/links on light), Gold #D6B648 (small highlights only), Page #F5F7F8, Text #1E2933, Secondary #5E6E7A, Border #DCE3E8.
- Never use teal or gold as text on white.
- Fonts: Poppins (headings), Inter (body), monospace (small data labels).
- Voice: Precise, evidence-led, calmly confident, practical, honest about limits. Signature phrases used sparingly: "the mechanism", "handoff", "measurable cadence".

## Build Status & Technical Notes
- Portal (FastAPI + SQLAlchemy async + Neon Postgres + Streamlit) built locally at http://127.0.0.1:8000 (not hosted).
- Neon DB (ccma-hcm-prod): live DB at migration 0004 while code expects 0016 (run alembic upgrade head; never run destructive actions without permission).
- Excel compliance tracker (5 industry presets + macro text) checked in LibreOffice only — not yet tested in real Excel.
- Client Admin Pack v3 & Pricing worksheet built (supplier/bank details and real rates still blank).
- Site123 frontend live on free plan; candidate static site + free host + GoDaddy .co.za domain pending confirmation.
- POPIA: Register as Information Officer (free); record present/missing only, never sensitive contents.
- Brand drift to fix: UI_DESIGN_BRIEF.md, tokens.json, and dashboard text still list 3 services and need a one-line update for Business Advisor.`,
};

export const UBUNTU_RECOVERY_PROJECT_PRESET = {
  title: 'Ubuntu Addiction Recovery',
  description:
    'Ubuntu Addiction Recovery ecosystem: Google Play App (closed testing), www.ubuntuaddictionrecovery.com, Amazon books (Hurts, Habits & Hangups + I Relapsed, Now What? pulled from app content), Masterclass, YouTube & Podcast.',
  status: 'In Progress' as const,
  progress: 65,
  ownerName: 'Mel Koen',
};

export const UBUNTU_RECOVERY_KNOWLEDGE_PRESET = {
  title: 'Ubuntu Addiction Recovery — Ecosystem, App, Website & Books',
  category: 'Product & Curriculum' as const,
  sourceType: 'Imported Brief' as const,
  content: `# Ubuntu Addiction Recovery — Project Context

## Ecosystem & Master Copy
- Initiative: Ubuntu Addiction Recovery (Mel de Bruyn Inc. / Melanie Koen, info@ubuntuaddictionrecovery.com).
- Website: https://www.ubuntuaddictionrecovery.com (Home, About Us, The App, Bookshop, YouTube, Podcast, Contact, Privacy/POPIA, Terms, Recovery Disclaimer).
- Mobile App: Ubuntu Addiction Recovery App — currently in Google Play Store closed testing (features daily check-ins, private journaling, recovery indexing assessments, anchoring exercises for cravings, and impact cost calculator).
- Amazon Books (content pulled from the app):
  1. Hurts, Habits & Hangups (HHH) — 90-day course structured in three 30-day phases:
     - Phase 1: Awareness & Foundations (Days 1–30)
     - Phase 2: Transformation & Healing (Days 31–60)
     - Phase 3: Growth & Maintenance (Days 61–90)
     - Masterclass teaches the same HHH material in parallel (not a 4th phase).
  2. "I Relapsed, Now What?" — Standalone 7-day emergency workbook (listed in Bookshop/Amazon; not part of the HHH curriculum and not a relaunch/replacement for HHH).
- Media Channels: Spreaker Podcast (human-recorded by Mel) and YouTube (video voiceover via ElevenLabs + slides/stock footage).

## Brand, Terminology & Scope Rules
- Core values: Compassion (shame-free), Community ("I am because we are"), Restoration.
- Terminology: "Recovery" names the process and search term (retained in proper names); "restoration" names the outcome and belongs in the brand voice.
- Hard scope guardrails: Educational and personal reflection only — explicitly not a replacement for professional medical care, clinical treatment, or emergency crisis services.
- Author-level separation: CCMA-Proof, Kindness Corner, and Fighting Over Wi-Fi belong at the author-level profile, NOT under Ubuntu Addiction Recovery.
- Superseded draft notice: ubuntu-recovery-brand-guide-draft.md is superseded by the authoritative guide.

## Website & Ecosystem Improvements Needed
1. Clarify on www.ubuntuaddictionrecovery.com Bookshop (and Amazon listings if needed) that "I Relapsed, Now What?" is a standalone 7-day emergency workbook separate from the 90-day HHH curriculum.
2. Add the explicit three 30-day HHH phases and surface the parallel Masterclass on the website.
3. Optimize The App closed-testing waitlist flow to guide visitors into closed testing or immediate start via Amazon books and the daily podcast.
4. Keep App lessons, Amazon books, website, YouTube, and podcast synchronized against one master copy in CommandAI.`,
};

export const MELANIE_KOEN_AUTHOR_BOOKS_PRESET = [
  {
    authorName: 'Melanie Koen',
    title: 'Hurts, Habits & Hang-ups — Phase 1: Awareness & Foundations',
    seriesName: 'Hurts, Habits & Hang-ups',
    scopeLabel: 'Days 1–30',
    linkedProject: 'Ubuntu Addiction Recovery' as const,
    roleInEcosystem:
      'Phase 1 workbook of the 90-day recovery series (content pulled from the Ubuntu Addiction Recovery App).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title: 'Hurts, Habits & Hang-ups — Phase 2: Transformation & Healing',
    seriesName: 'Hurts, Habits & Hang-ups',
    scopeLabel: 'Days 31–60',
    linkedProject: 'Ubuntu Addiction Recovery' as const,
    roleInEcosystem:
      'Phase 2 workbook of the 90-day recovery series (content pulled from the Ubuntu Addiction Recovery App).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title: 'Hurts, Habits & Hang-ups — Phase 3: Growth & Maintenance',
    seriesName: 'Hurts, Habits & Hang-ups',
    scopeLabel: 'Days 61–90',
    linkedProject: 'Ubuntu Addiction Recovery' as const,
    roleInEcosystem:
      'Phase 3 workbook of the 90-day recovery series (content pulled from the Ubuntu Addiction Recovery App).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title: 'Hurts, Habits & Hang-ups — Masterclass (Full Course)',
    seriesName: 'Hurts, Habits & Hang-ups',
    scopeLabel: 'Days 1–90 (Full Course)',
    linkedProject: 'Ubuntu Addiction Recovery' as const,
    roleInEcosystem:
      'Parallel full-course edition teaching all 90 days alongside Phases 1–3 (not a 4th phase).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title: 'I Relapsed, Now What?',
    seriesName: 'Standalone Recovery Workbook',
    scopeLabel: '7-Day Emergency Workbook',
    linkedProject: 'Ubuntu Addiction Recovery' as const,
    roleInEcosystem:
      'Standalone 7-day emergency workbook pulled from the app and sold on Amazon/Bookshop; separate from the HHH curriculum.',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title: 'Kindness Corner',
    seriesName: 'Author Catalog',
    scopeLabel: 'Author-Level Title',
    linkedProject: 'Author-Level' as const,
    roleInEcosystem:
      'Standalone author-level book under Melanie Koen (kept separate from the Ubuntu Addiction Recovery brand guide).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title: 'Fighting Over Wi-Fi',
    seriesName: 'Author Catalog',
    scopeLabel: 'Author-Level Title',
    linkedProject: 'Author-Level' as const,
    roleInEcosystem:
      'Standalone author-level book under Melanie Koen (kept separate from the Ubuntu Addiction Recovery brand guide).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title:
      "The SME Owner's Guide to CCMA-Proof Discipline: How to Handle Employee Issues Fairly, Confidently & Correctly — A Practical Workplace Discipline Toolkit for Small & Medium Businesses",
    seriesName: 'SME Workplace Series',
    scopeLabel: 'ProcessProof Knowledge Base',
    linkedProject: 'ProcessProof' as const,
    roleInEcosystem:
      'Standalone author-level book by Melanie Koen serving as background knowledge for ProcessProof (ProcessProof services themselves never advise on disciplinary hearings or CCMA cases).',
    status: 'Published' as const,
  },
  {
    authorName: 'Melanie Koen',
    title:
      'AI-Powered 30-Day Content System: Turn Ideas into a Month of Consistent, Strategic Content',
    seriesName: 'Content Operations',
    scopeLabel: 'Pipeline Studio Blueprint',
    linkedProject: 'Pipeline Studio Assistant' as const,
    roleInEcosystem:
      'Core methodology and strategic content blueprint powering The Pipeline Studio Assistant.',
    status: 'Blueprint' as const,
  },
];

export const AUTHOR_PROFILE_KNOWLEDGE_PRESET = {
  title: 'Author Profile — Melanie Koen & Complete Book Catalog',
  category: 'Brand Identity' as const,
  sourceType: 'Imported Brief' as const,
  content: `# Author Profile: Melanie Koen

## Author Layer Governance
- Shared author-level profile above individual brand projects (Mel de Bruyn Inc.).
- Keeps author-level titles cleanly separated from project-specific brand guides while mapping knowledge bases accurately.

## Complete Book Catalog (9 Titles)
1. Hurts, Habits & Hang-ups — Phase 1: Awareness & Foundations (Days 1–30) -> Ubuntu Addiction Recovery
2. Hurts, Habits & Hang-ups — Phase 2: Transformation & Healing (Days 31–60) -> Ubuntu Addiction Recovery
3. Hurts, Habits & Hang-ups — Phase 3: Growth & Maintenance (Days 61–90) -> Ubuntu Addiction Recovery
4. Hurts, Habits & Hang-ups — Masterclass (Days 1–90 Full Course) -> Ubuntu Addiction Recovery (parallel full course, not a 4th phase)
5. I Relapsed, Now What? (7-Day Emergency Workbook) -> Ubuntu Addiction Recovery (standalone store/Amazon title, separate from HHH)
6. Kindness Corner -> Author-Level (Melanie Koen)
7. Fighting Over Wi-Fi -> Author-Level (Melanie Koen)
8. The SME Owner's Guide to CCMA-Proof Discipline: How to Handle Employee Issues Fairly, Confidently & Correctly (A Practical Workplace Discipline Toolkit for Small & Medium Businesses) -> Author-Level book + Knowledge base for ProcessProof
9. AI-Powered 30-Day Content System: Turn Ideas into a Month of Consistent, Strategic Content -> Blueprint for The Pipeline Studio Assistant`,
};

export const UBUNTU_PRELAUNCH_CHECKLIST_PRESET = {
  title: 'Ubuntu Recovery — Pre-Launch Checklist & Audit (Dec 2026)',
  category: 'Governance & SOP' as const,
  sourceType: 'Imported Brief' as const,
  content: `# Ubuntu Recovery: Pre-Launch Checklist (Dec 3, 2026 · @Mel)

## Current Status Summary
- Good shape: restricted DB role, verified Firebase token auth, verified-login identity binding, and tested end-to-end account deletion (4 Dec) with anonymised audit ledger.
- Biggest gaps: hardcoded Master Key (WellnessIndexActivity), community wall safety tools (report/hide/block), high-severity npm vulnerability + rate limiting + CORS restriction, broken check-in route & comment trigger, POPIA attorney review & Information Officer registration, TalkBack/WCAG accessibility, media IP/licensing audit, and independent pentest.

## Launch Order (1–8)
1. Finish in-app account deletion + web deletion request page linked on Google Play (underway; trim spaces/case + add waking-server retry).
2. Remove or move server-side the hardcoded Master Key in WellnessIndexActivity.
3. Add report, hide, and block moderation tools to the community wall.
4. Fix the 13 npm audit vulnerabilities (1 high), add rate limiting, and restrict CORS origins.
5. Have a South African attorney review Privacy Policy, T&Cs, POPIA special-personal-information consent, breach plan, DPAs (Render Frankfurt, Neon, Google), and register Information Officer.
6. Run an accessibility pass (TalkBack end-to-end flows, contrast on purple/orange/yellow buttons, font scaling, spoken labels, 48 dp targets, Accessibility Scanner, WCAG 2.2 AA on website).
7. Audit licences and IP rights (license-checker, Gradle licences, Open-source licences screen, YouTube API terms, meme_1..3, mbti_* trademarks, MP3 recordings/compositions, taxi_vibes, infographics, fonts/icons, RevenueCat + Play Billing policy).
8. Add a server health check with alerts, Neon restore drill + staging branch, and independent penetration test.

## Critical Engineering & Reliability Open Items
- Restore missing POST /v1/check-ins (currently 404; mood & craving check-ins are lost).
- Fix broken comment trigger (stamp_days_sober references a column comments do not have).
- Move remaining profile data (name, sobriety date, avatar) off Firestore onto the new server; review Firestore rules & App Check.
- Re-enable RevenueCat key and test purchase/restore with a Play licence tester; verify Play App Signing SHA-1 and versionCode vs 210.
- Guide new members to Daily Journal and Daily Check-In first; run brand-new member test (profile -> calculator -> Sanctuary).
- Tidy Android repo (delete stray Get/Run/del/new*.sh/new.js and old Firebase folders post-migration) and push history to private GitHub.
- Disclose Neon backup retention in Privacy Policy, confirm no journal PII in server logs, verify regional SOS crisis contacts, keep Render plan upgrade decision tracked, and delete old suspended Render service.

## AI vs Human Sign-Off Boundary
- AI-assisted (requires Mel review): Master Key removal, npm audit fixes, rate limiting, CORS, licence list generation, accessibility scan fixes, health alerts, automated tests, checklist/policy drafts.
- Needs a person / specialist: Independent penetration test (security pro), POPIA/T&Cs/consent/insurance (South African attorney), TalkBack screen-reader usability & final accessibility/licence sign-off (real user / Mel).`,
};

export interface PrelaunchTaskSeed {
  title: string;
  description: string;
  stage: 'Planning' | 'Research' | 'Content' | 'Creative' | 'QA' | 'Approval';
  assignedAgent: string;
  priority: 'Low' | 'Medium' | 'High';
}

export const UBUNTU_PRELAUNCH_LAUNCH_TASKS_PRESET: PrelaunchTaskSeed[] = [
  {
    title: 'Ubuntu #1: Finalize in-app deletion retry & web deletion page',
    description:
      'Trim trailing spaces/case in delete-account confirmation, add "waking the server" auto-retry, and publish web deletion page linked in Google Play Data Safety.',
    stage: 'QA',
    assignedAgent: 'Project Manager',
    priority: 'High',
  },
  {
    title: 'Ubuntu #2: Remove hardcoded Master Key in WellnessIndexActivity',
    description:
      'Remove or move server-side the hardcoded Master Key unlock in WellnessIndexActivity and verify authenticated token gating.',
    stage: 'QA',
    assignedAgent: 'QA Director',
    priority: 'High',
  },
  {
    title: 'Ubuntu P0: Restore POST /v1/check-ins (404) & fix stamp_days_sober trigger',
    description:
      'Restore missing POST /v1/check-ins route so mood/craving check-ins persist, and fix broken stamp_days_sober database comment trigger.',
    stage: 'QA',
    assignedAgent: 'Project Manager',
    priority: 'High',
  },
  {
    title: 'Ubuntu #3: Add report, hide, and block safety tools to community wall',
    description:
      'Implement wall moderation controls (report, hide, block), document community house rules, and verify report-handling workflow.',
    stage: 'Planning',
    assignedAgent: 'Executive Director',
    priority: 'High',
  },
  {
    title: 'Ubuntu #4: Resolve 13 npm vulnerabilities, add rate limiting & CORS lock',
    description:
      'Patch npm audit issues (including 1 high severity), add login/API rate limiting, and restrict CORS origins to approved domains.',
    stage: 'QA',
    assignedAgent: 'QA Director',
    priority: 'High',
  },
  {
    title: 'Ubuntu #5: Prepare POPIA consent, DPA & attorney review pack',
    description:
      'Draft in-app POPIA special-personal-information consent log, breach-response plan, Neon backup retention disclosure, and Information Officer / SA attorney checklist.',
    stage: 'Content',
    assignedAgent: 'Knowledge Manager',
    priority: 'High',
  },
  {
    title: 'Ubuntu #6: Run TalkBack, 48dp & WCAG 2.2 AA accessibility pass',
    description:
      'Audit contrast on purple/orange/yellow buttons, font scaling, spoken labels, 48dp tap targets, Accessibility Scanner on app screens, and WCAG 2.2 AA on website.',
    stage: 'QA',
    assignedAgent: 'QA Director',
    priority: 'Medium',
  },
  {
    title: 'Ubuntu #7: Audit OSS licences & media IP (memes, MBTI, MP3s, RevenueCat)',
    description:
      'Run license-checker & Gradle licence audit, review YouTube API terms, clear rights for meme_1-3, mbti_* trademarks, MP3s, taxi_vibes, and test RevenueCat Play Billing.',
    stage: 'Research',
    assignedAgent: 'Research Director',
    priority: 'High',
  },
  {
    title: 'Ubuntu #8: Add health-check alert, Neon staging branch & pentest brief',
    description:
      'Configure uptime health check + alerts, keep Neon staging branch, run one backup restore drill, confirm server logs hold no PII, and scope independent pentest.',
    stage: 'Planning',
    assignedAgent: 'Project Manager',
    priority: 'Medium',
  },
  {
    title: 'Ubuntu Release Prep: Move Firestore profile to server & push private GitHub backup',
    description:
      'Migrate profile fields off Firestore, verify Play App Signing SHA-1 vs versionCode 210, remove stray Android scripts post-migration, and push to private GitHub.',
    stage: 'Approval',
    assignedAgent: 'Executive Director',
    priority: 'Medium',
  },
];

export const AI_VIDEO_ASSET_STUDIO_KNOWLEDGE_PRESET = {
  title: 'AI Video Asset Studio — Architecture & Feature Audit',
  category: 'Architecture & Ops' as const,
  sourceType: 'Imported Brief' as const,
  content: `# AI Video Asset Studio — CommandAI Import & Audit

## 1. What It Does
Full-stack AI video pre-production & QA studio turning a raw video script into beat-by-beat shots, tool-specific prompts, failure diagnostics, and an NLE Production Pack across 4 tools:
- Symphony (avatar narration) -> candidate to pair/replace with HeyGen avatar
- Vibes AI (16:9 B-roll, historical scenes, close-ups)
- Google Flow (character continuity across shots)
- Arena AI (hero shots & model benchmarking)

## 2. 6-Stage Video Pipeline & Features Worth Keeping in CommandAI
1. Brief -> Shot Deck: Splits script into 5–12 structured visual beats (aspect ratio, subject, environment, lighting, mood, camera movement, primary + backup tool).
2. 4 Tool Prompt Variants: Generates tailored prompts + negative prompts per engine with single-approved selection.
3. Results Lab: Logs external video URLs, screenshots, 1–5 star ratings, and standardized Failure Tags (26 tags including avatar looks unnatural, bad lip sync, hands looked wrong, style inconsistent).
4. Prompt Doctor: Diagnoses failed clips into 3 actionable fixes — Main Revised, Safer Simplified, and Cinematic Enhanced.
5. Export Production Pack: Compiles ordered Markdown brief with standardized filenames (01_BEAT01_Tool_ShotType_6s.mp4) + 10-step NLE checklist.
6. 3-Tier Resilience: Live Gemini structured JSON -> server deterministic fallback -> offline client fallback.

## 3. Overlaps & Improvements Required for CommandAI Integration
1. Replace local persistence (data/studio-store.json + localStorage) with CommandAI Firestore user-scoped collections so assets do not reset on redeploy.
2. Retire duplicate shell (Navbar, Dashboard, standalone Projects) and mount only the 6-tab Video Studio inside CommandAI Video Producer / Creative Studio.
3. Add HeyGen as a primary Avatar Presenter tool profile (supports camera-shy workflow via existing HeyGen avatar; API pay-as-you-go or MCP connector).
4. Enforce CommandAI Brand Guardrails before prompt generation (Ubuntu: no medical advice; ProcessProof: no CCMA/legal advice) and use current Gemini SDK aliases.`,
};

export const AI_TWIN_STUDIO_KNOWLEDGE_PRESET = {
  title: 'AI Twin Studio — Architecture, Audit & Integration Plan',
  category: 'Architecture & Ops' as const,
  sourceType: 'Uploaded File' as const,
  content: `# AI Twin Studio — CommandAI Review & Integration Audit

Source file attached: /assets/aistudio/project_documentation_190bdfc0.md

## 1. Overview
A standalone React 19 + Vite web app implementing a 3-step studio workflow for creating a custom talking-head AI persona:
1. Define Persona -> Generates a 1:1 portrait using gemini-2.5-flash-image
2. Neural Speech -> Synthesizes voice audio from a script using gemini-2.5-flash-preview-tts (voices: Zephyr, Kore, Fenrir in UI; Puck & Charon typed only)
3. Animate -> Sends the portrait + script prompt to veo-3.1-fast-generate-preview (720p, 1:1, polls every 10s up to ~10 minutes) and downloads ai-twin-animation.mp4

## 2. State Machine & Tech Stack
- Single Step union in src/App.tsx: INITIAL -> CREATING_TWIN -> TWIN_READY -> GENERATING_AUDIO -> AUDIO_READY -> GENERATING_VIDEO -> VIDEO_READY
- Runtime packages: react/react-dom 19, @google/genai ^1.29.0, lucide-react, motion ^12.23.24, clsx, tailwind-merge, tailwindcss v4, vite ^6.2.0
- Unused template packages: express, better-sqlite3, dotenv, react-markdown
- Permissions declared in metadata.json: camera, microphone (not yet wired into UI)

## 3. Known Limitations & Technical Debt (14 Documented Items)
1. Prompt-driven video, NOT true audio-driven lip-sync (TTS audio is never sent into Veo)
2. Audio & video are not synced or muxed during playback or MP4 download
3. TTS audio MIME mismatch: prefixes raw payload with data:audio/mp3;base64, even when API returns PCM/WAV
4. Client-side API key injection in vite.config.ts (process.env.GEMINI_API_KEY exposed in browser bundle)
5. Only 3 of 5 voice names rendered in UI (Puck & Charon omitted)
6. Fake 3-second progress bar instead of real <audio> playback tracking
7. Blob URLs created with URL.createObjectURL are never revoked on reset/unmount
8. Placeholder HTML title ("My Google AI Studio App")
9. Static spec footer cards (1024x1024 PX, ~450ms/TOK, GEMINI 2.5) instead of live metrics
10. Recursive setTimeout polling loop does not cancel on reset/unmount
11. Unused imports/dependencies (Loader2, ChevronRight, VideoGenerationReferenceType, template deps)
12. window.aistudio key check blocks generation outside AI Studio
13. Missing downloadLink after result.done leaves UI stuck in GENERATING_VIDEO
14. Polling repeatedly sends original currentOp instead of reassigning currentOp = result

## 4. How It Fits Into CommandAI
- Pair the 3-step persona -> speech -> clip flow with CommandAI Video Studio rather than running a separate standalone app.
- Use CommandAI's existing server-side ElevenLabs TTS route and 7. Stitch & Export tab to handle audio+video muxing, background tracks, captions, and clean Blob URL lifecycle.
- Move all @google/genai calls onto CommandAI's Express server routes (with current SDK & model IDs) instead of browser-side keys.
- Use HeyGen (or a dedicated audio-driven lip-sync service) when true lip-sync talking-head delivery is required.
- Persist persona profiles, scripts, and project history in CommandAI Firestore collections (no raw video blobs in Firestore).`,
  usefulHighlights:
    '1. Clean 3-step persona creation flow (Define Persona -> Neural Speech -> Animate) maps cleanly onto CommandAI Video Studio.\n2. Conditional <audio> mounting avoids empty src errors.\n3. Strong portrait framing prompt and 5-voice persona catalog (Zephyr, Kore, Fenrir, Puck, Charon).\n4. Clear documentation of all 14 bugs and limits saves rework before integrating any code.\n5. Pairs naturally with CommandAI\'s new 7. Stitch & Export tab for combining clips, voiceover, music, and captions.',
  improvementNotes:
    '1. Critical: Move Gemini calls server-side via Express (never expose GEMINI_API_KEY in vite.config.ts).\n2. Critical: Video generation is prompt-driven, not true audio-driven lip-sync; audio is also not muxed into the downloaded MP4 (use HeyGen for lip-sync or Stitch & Export for muxing).\n3. Fix TTS MIME handling (detect/wrap PCM-WAV properly instead of hardcoding audio/mp3) and track real <audio> playback progress.\n4. Upgrade @google/genai SDK/models off legacy client patterns and update stale polling (assign currentOp = result, add cancellation + missing-URI guard).\n5. Revoke Blob URLs on reset/unmount, expose all 5 voices, and persist twin profiles/scripts in Firestore.',
};
