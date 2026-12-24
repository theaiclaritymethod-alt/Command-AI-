import type { AiTaskCategory } from './aiRouter.ts';
import type { WorkflowStage } from '../shared/types.ts';

export type TaskRoutingDeptId =
  | 'executive'
  | 'research'
  | 'editorial'
  | 'creative'
  | 'operations'
  | 'development';

export interface TaskRoutingDecision {
  deptId: TaskRoutingDeptId;
  recommendedAgent: string;
  recommendedStage: WorkflowStage;
  recommendedCategory: AiTaskCategory;
  isEngineeringProject: boolean;
  badgeLabel: string;
  reason: string;
  confidence: 'high' | 'medium' | 'default';
}

interface PatternSpec {
  pattern: RegExp;
  weight: number;
  label: string;
}

const ENGINEERING_PATTERNS: PatternSpec[] = [
  {
    pattern:
      /\b(open improvements?|code ?fix(?:es)?|bug ?fix(?:es)?|architecture|feature audit|codebase|technical debt|refactor(?:ing)?|security audit|vulnerability|vulnerabilities)\b/i,
    weight: 6,
    label: 'architecture & code-fix work',
  },
  {
    pattern:
      /\b(resolve|fix(?:ing)?|patch(?:ing)?|debug(?:ging)?|audit(?:ing)?|migrate|migration|upgrade|implement|wire up|harden|remediate)\b/i,
    weight: 3,
    label: 'engineering remediation',
  },
  {
    pattern:
      /\b(firestore|firebase|localstorage|database|schema|rules?|endpoint|api|server|express|backend|frontend|typescript|react|vite|npm|sdk|webhook|trigger|cron|404|500|auth|oauth|persistence|sync|lint|compile|build|deploy|pipeline|bot|trading|qa|unit test|e2e|regression|error handling|offline|long polling|cors|env var|secrets?)\b/i,
    weight: 4,
    label: 'technical system changes',
  },
  {
    pattern: /\b(code|bug|app|website|software|repo|github|branch|pr|pull request|commit|console|logs?|ui fix|component|hook|state|route|router|modal|layout bug|mobile view|css|tailwind)\b/i,
    weight: 3,
    label: 'application code work',
  },
];

// Strong phrases that clearly denote video production and visual media rather than editorial content calendars
const CREATIVE_PATTERNS: PatternSpec[] = [
  {
    pattern:
      /\b(video topics?|reel topics?|storyboard|b-?roll|voice ?over|tts script|thumbnail|caption pack|promo video|launch video|faceless video|avatar video|heygen|scene prompts?|image prompts?|animation prompts?|shots?)\b/i,
    weight: 5,
    label: 'video/content production',
  },
  {
    pattern:
      /\b(reels?|tiktoks?|youtube shorts?|shorts?|posters?|banners?|graphics?|visuals?|creative brief|photo ?shoot|filming|video script|ad creative|marketing video|carousel|podcast)\b/i,
    weight: 3,
    label: 'creative media production',
  },
  {
    pattern: /\b(video|script|image|visual|design|creative)\b/i,
    weight: 1,
    label: 'creative keywords',
  },
];

const EDITORIAL_PATTERNS: PatternSpec[] = [
  {
    pattern:
      /\b(content calendar|social media calendar|content schedule|content plan|email sequence|newsletter|cold email|nurture sequence|sales page|landing page copy|blog post|article|seo|outreach|ad copy|headline|funnel copy|onboarding email|lead magnet)\b/i,
    weight: 5,
    label: 'content calendar & editorial copywriting',
  },
  {
    pattern:
      /\b(email sequence|newsletter|cold email|nurture sequence|sales page|landing page copy|blog post|article|seo|outreach|ad copy|headline|funnel copy|onboarding email|lead magnet)\b/i,
    weight: 4,
    label: 'editorial & copywriting',
  },
  {
    pattern: /\b(email|copy|blog|post|caption|headline|funnel|messaging)\b/i,
    weight: 2,
    label: 'copywriting',
  },
];

const RESEARCH_PATTERNS: PatternSpec[] = [
  {
    pattern:
      /\b(market research|competitor analysis|audience research|positioning|brand voice|knowledge base|knowledge audit|book summary|book vault|literature review|customer interview|survey)\b/i,
    weight: 4,
    label: 'research & knowledge strategy',
  },
  {
    pattern: /\b(research|market|audience|competitor|survey|analysis|book|knowledge|brand)\b/i,
    weight: 2,
    label: 'research',
  },
];

const OPERATIONS_PATTERNS: PatternSpec[] = [
  {
    pattern:
      /\b(launch plan|launch checklist|pre-?launch|milestone|timeline|sop|standard operating|onboarding checklist|operations|sprint plan|project plan|roadmap|handoff)\b/i,
    weight: 4,
    label: 'operations & milestones',
  },
  {
    pattern: /\b(schedule|checklist|ops|project plan|kpi|metrics)\b/i,
    weight: 2,
    label: 'operations',
  },
];

function scorePatterns(text: string, specs: PatternSpec[]): { score: number; labels: string[] } {
  let score = 0;
  const labels: string[] = [];
  for (const spec of specs) {
    if (spec.pattern.test(text)) {
      score += spec.weight;
      if (!labels.includes(spec.label)) {
        labels.push(spec.label);
      }
    }
  }
  return { score, labels };
}

/**
 * Classifies a project or mission prompt into the right department, worker,
 * workflow stage, and AI task category.
 *
 * Crucially, engineering/architecture/audit/code-fix signals take priority over
 * incidental product nouns like "Video" or "Studio" (e.g., "Resolve open
 * improvements from AI Video Asset Studio — Architecture & Feature Audit"
 * routes to QA Director / Development instead of Creative Director / Content Calendar).
 */
export function classifyTaskRouting(text: string): TaskRoutingDecision {
  const normalized = (text || '').trim();
  if (!normalized) {
    return {
      deptId: 'executive',
      recommendedAgent: 'Executive Director',
      recommendedStage: 'Planning',
      recommendedCategory: 'Strategy & Mission',
      isEngineeringProject: false,
      badgeLabel: 'Executive Strategy',
      reason: 'Default executive intake.',
      confidence: 'default',
    };
  }

  const eng = scorePatterns(normalized, ENGINEERING_PATTERNS);
  const creative = scorePatterns(normalized, CREATIVE_PATTERNS);
  const editorial = scorePatterns(normalized, EDITORIAL_PATTERNS);
  const research = scorePatterns(normalized, RESEARCH_PATTERNS);
  const ops = scorePatterns(normalized, OPERATIONS_PATTERNS);

  // Explicit override guard: if the prompt describes fixing/auditing/building a software app
  // (e.g. "AI Video Asset Studio — Architecture & Feature Audit"), ignore incidental
  // single-word media nouns like "video", "image", "script", or "design".
  const hasStrongEngineeringIntent =
    eng.score >= 5 ||
    (/\b(resolve|fix|audit|refactor|architecture|improvement|bug|code|api|firestore|database|endpoint|server|deploy|persistence|migration)\b/i.test(
      normalized
    ) &&
      eng.score >= 3);

  const hasStrongContentCalendarIntent =
    /\b(generate|create|build|plan|write|produce|draft)\b[\s\S]{0,40}\b(content calendar|video topics?|reel topics?|storyboard|faceless video|scene prompts?|social media posts?|tiktoks?|reels?)\b/i.test(
      normalized
    ) ||
    /\b(content calendar|video topics?|reel topics?)\b/i.test(normalized.slice(0, 120));

  if (
    hasStrongEngineeringIntent &&
    !(hasStrongContentCalendarIntent && creative.score > eng.score)
  ) {
    return {
      deptId: 'development',
      recommendedAgent: 'QA Director',
      recommendedStage: 'QA',
      recommendedCategory: 'Code & Trading',
      isEngineeringProject: true,
      badgeLabel: 'Code & Architecture',
      reason: `Detected ${eng.labels.slice(0, 2).join(' and ')} — route to QA Director / Code & Trading instead of Creative Director.`,
      confidence: 'high',
    };
  }

  const candidates: Array<{
    deptId: TaskRoutingDeptId;
    score: number;
    agent: string;
    stage: WorkflowStage;
    category: AiTaskCategory;
    isEngineeringProject: boolean;
    badgeLabel: string;
    labels: string[];
  }> = [
    {
      deptId: 'development',
      score: eng.score,
      agent: 'QA Director',
      stage: 'QA',
      category: 'Code & Trading',
      isEngineeringProject: true,
      badgeLabel: 'Code & Architecture',
      labels: eng.labels,
    },
    {
      deptId: 'creative',
      score: creative.score,
      agent: 'Creative Director',
      stage: 'Creative',
      category: 'Video & Creative',
      isEngineeringProject: false,
      badgeLabel: 'Creative & Video',
      labels: creative.labels,
    },
    {
      deptId: 'editorial',
      score: editorial.score,
      agent: 'Copy Chief',
      stage: 'Content',
      category: 'Copy & Content',
      isEngineeringProject: false,
      badgeLabel: 'Editorial & Copy',
      labels: editorial.labels,
    },
    {
      deptId: 'research',
      score: research.score,
      agent: 'Research Director',
      stage: 'Research',
      category: 'Knowledge Audit',
      isEngineeringProject: false,
      badgeLabel: 'Research & Knowledge',
      labels: research.labels,
    },
    {
      deptId: 'operations',
      score: ops.score,
      agent: 'Project Manager',
      stage: 'Planning',
      category: 'Strategy & Mission',
      isEngineeringProject: false,
      badgeLabel: 'Operations & Launch',
      labels: ops.labels,
    },
  ];

  // Tie-break intentionally favors development > research > editorial > operations > creative
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];

  if (!top || top.score === 0) {
    return {
      deptId: 'executive',
      recommendedAgent: 'Executive Director',
      recommendedStage: 'Planning',
      recommendedCategory: 'Strategy & Mission',
      isEngineeringProject: false,
      badgeLabel: 'Executive Strategy',
      reason: 'General strategic directive routed to Executive Director.',
      confidence: 'default',
    };
  }

  return {
    deptId: top.deptId,
    recommendedAgent: top.agent,
    recommendedStage: top.stage,
    recommendedCategory: top.category,
    isEngineeringProject: top.isEngineeringProject,
    badgeLabel: top.badgeLabel,
    reason: `Detected ${top.labels.slice(0, 2).join(' and ')} — routed to ${top.agent} (${top.category}).`,
    confidence: top.score >= 4 ? 'high' : 'medium',
  };
}

export function buildMissionControlFixUrl(title: string, description?: string): string {
  const goalText = [
    `Resolve open engineering improvements for "${title}".`,
    description ? description.trim().slice(0, 900) : '',
    'Deliver concrete code fixes, root-cause notes, and QA verification steps.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const params = new URLSearchParams({
    goal: goalText,
    worker: 'QA Director',
    category: 'Code & Trading',
  });
  return `/mission-control?${params.toString()}`;
}
