import type {
  ContentCalendarItemRecord,
  TaskPriority,
  WorkflowStage,
} from '../shared/types.ts';
import type { VideoLinkedBrand } from './videoStudio.ts';
import { extractSpokenTtsScript } from './ttsSanitizer.ts';

export interface CalendarLinkRef {
  projectId: string;
  day: number;
}

const CALENDAR_TAG_RE = /\[Calendar:([a-zA-Z0-9_-]+):Day(\d{1,3})\]/i;
const VIDEO_TAG_RE = /\[Video:([a-zA-Z0-9_-]+)\]/i;
const TASK_TAG_RE = /\[Task:([a-zA-Z0-9_-]+)\]/i;

export function formatCalendarTag(projectId: string, day: number): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeDay = Math.min(365, Math.max(1, Math.round(day)));
  return `[Calendar:${safeId}:Day${safeDay}]`;
}

export function parseCalendarTag(text: string | undefined): CalendarLinkRef | null {
  if (!text) return null;
  const match = CALENDAR_TAG_RE.exec(text);
  if (!match) return null;
  const day = Number(match[2]);
  if (!Number.isFinite(day) || day < 1 || day > 365) return null;
  return { projectId: match[1], day };
}

export function formatVideoProjectTag(videoProjectId: string): string {
  const safeId = videoProjectId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `[Video:${safeId}]`;
}

export function parseVideoProjectTag(text: string | undefined): string | null {
  if (!text) return null;
  const match = VIDEO_TAG_RE.exec(text);
  return match ? match[1] : null;
}

export function formatTaskTag(taskId: string): string {
  const safeId = taskId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `[Task:${safeId}]`;
}

export function parseTaskTag(text: string | undefined): string | null {
  if (!text) return null;
  const match = TASK_TAG_RE.exec(text);
  return match ? match[1] : null;
}

/** Strips machine link tags so user-facing summaries read cleanly. */
export function stripPipelineTags(text: string): string {
  return text
    .replace(/\[Calendar:[a-zA-Z0-9_-]+:Day\d{1,3}\]/gi, '')
    .replace(/\[Video:[a-zA-Z0-9_-]+\]/gi, '')
    .replace(/\[Task:[a-zA-Z0-9_-]+\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function inferVideoBrand(projectTitle: string): VideoLinkedBrand {
  const lower = projectTitle.toLowerCase();
  if (lower.includes('processproof') || lower.includes('process proof')) {
    return 'ProcessProof';
  }
  if (lower.includes('ubuntu') || lower.includes('recovery') || lower.includes('hhh')) {
    return 'Ubuntu Addiction Recovery';
  }
  if (lower.includes('author') || lower.includes('melanie') || lower.includes('book')) {
    return 'Author-Level';
  }
  if (lower.includes('pipeline')) {
    return 'Pipeline Studio';
  }
  return 'General';
}

export function getBrandVisualDefaults(brand: VideoLinkedBrand): {
  targetAudience: string;
  tone: string;
  visualStyle: string;
} {
  switch (brand) {
    case 'ProcessProof':
      return {
        targetAudience: 'South African SME business owners',
        tone: 'Plain South African English, practical',
        visualStyle: 'Navy #0F2E4A, Teal #09B3B7, clean office & site B-roll',
      };
    case 'Ubuntu Addiction Recovery':
      return {
        targetAudience: 'Individuals in daily recovery & restoration',
        tone: 'Warm, shame-free, steady',
        visualStyle: 'Warm natural morning light, grounded editorial visuals',
      };
    case 'Author-Level':
      return {
        targetAudience: 'Readers, founders, and personal growth learners',
        tone: 'Authentic, reflective, practical',
        visualStyle: 'Clean editorial lighting, calm natural settings',
      };
    case 'Pipeline Studio':
      return {
        targetAudience: 'Solo creators and digital operators',
        tone: 'Crisp, practical, transparent',
        visualStyle: 'Modern dark studio aesthetic with clean motion',
      };
    default:
      return {
        targetAudience: 'Short-form social & YouTube viewers',
        tone: 'Clear, grounded, practical',
        visualStyle: 'Clean cinematic editorial visuals',
      };
  }
}

export interface DayWorkflowTaskDraft {
  title: string;
  description: string;
  stage: WorkflowStage;
  assignedAgent: string;
  priority: TaskPriority;
  status: 'Pending' | 'In Progress';
}

export function buildDayWorkflowTaskDrafts(params: {
  projectId: string;
  day: number;
  theme: string;
  sceneCount: number;
  videoProjectId: string;
}): DayWorkflowTaskDraft[] {
  const calTag = formatCalendarTag(params.projectId, params.day);
  const vidTag = formatVideoProjectTag(params.videoProjectId);
  const shortTheme = params.theme.trim().slice(0, 90) || `Day ${params.day} Reel`;

  return [
    {
      title: `Day ${params.day} Visuals & Clips — ${shortTheme}`.slice(0, 200),
      description:
        `Generate ${params.sceneCount} scene images and motion clips for "${shortTheme}" in Video Studio. ${calTag} ${vidTag}`.slice(
          0,
          2000
        ),
      stage: 'Creative',
      assignedAgent: 'Graphic Designer',
      priority: 'High',
      status: 'In Progress',
    },
    {
      title: `Day ${params.day} Voiceover & Stitch — ${shortTheme}`.slice(0, 200),
      description:
        `Record narration, align captions, and stitch all ${params.sceneCount} scenes in Video Studio (7. Stitch & Export). ${calTag} ${vidTag}`.slice(
          0,
          2000
        ),
      stage: 'Content',
      assignedAgent: 'Video Producer',
      priority: 'Medium',
      status: 'Pending',
    },
    {
      title: `Day ${params.day} QA & Sign-Off — ${shortTheme}`.slice(0, 200),
      description:
        `Review brand accuracy, pacing, and captions for "${shortTheme}". Move to Approval when ready to send to Approval Center. ${calTag} ${vidTag}`.slice(
          0,
          2000
        ),
      stage: 'QA',
      assignedAgent: 'QA Director',
      priority: 'Medium',
      status: 'Pending',
    },
  ];
}

export function extractDayContinuousScript(items: ContentCalendarItemRecord[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const item of items) {
    const vo = extractSpokenTtsScript(item.voiceover);
    if (!vo) continue;
    const norm = vo.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    parts.push(vo);
  }
  return parts.join('\n\n').slice(0, 15000);
}
