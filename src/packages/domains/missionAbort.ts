import { WORKFORCE_ROSTER, getAgentAvatarUrl } from '../agents/roster.ts';
import type { AiRunRecord, MissionRecord, TaskRecord } from '../shared/types.ts';
import { classifyTaskRouting } from './taskRouting.ts';

export type DeckDepartmentId =
  | 'executive'
  | 'research'
  | 'editorial'
  | 'creative'
  | 'operations'
  | 'development';

export interface MissionDepartmentMeta {
  deptId: DeckDepartmentId;
  departmentName: string;
  accentHex: string;
  workerName: string;
  workerRoleKey: string;
  avatarUrl: string;
}

export interface MissionShredEvent extends MissionDepartmentMeta {
  eventId: string;
  missionId: string;
  missionTitle: string;
  itemLabel?: string;
  quip: string;
  deletedProjects: number;
  deletedTasks: number;
  deletedRuns: number;
  deletedApprovals?: number;
  deletedVideos?: number;
  startedAt: number;
  expiresAt: number;
}

const DEPARTMENT_META: Record<
  DeckDepartmentId,
  { departmentName: string; accentHex: string; defaultRoleKey: string; defaultWorkerName: string }
> = {
  executive: {
    departmentName: 'Executive Command',
    accentHex: '#E6B85C',
    defaultRoleKey: 'executive_director',
    defaultWorkerName: 'Executive Director',
  },
  research: {
    departmentName: 'Research & Strategy',
    accentHex: '#3B9EFF',
    defaultRoleKey: 'research_director',
    defaultWorkerName: 'Research Director',
  },
  editorial: {
    departmentName: 'Editorial & Outreach',
    accentHex: '#19D5C5',
    defaultRoleKey: 'copy_chief',
    defaultWorkerName: 'Copy Chief',
  },
  creative: {
    departmentName: 'Creative & QA',
    accentHex: '#7A8BFF',
    defaultRoleKey: 'creative_director',
    defaultWorkerName: 'Creative Director',
  },
  operations: {
    departmentName: 'Operations',
    accentHex: '#28C7B7',
    defaultRoleKey: 'project_manager',
    defaultWorkerName: 'Project Manager',
  },
  development: {
    departmentName: 'Development',
    accentHex: '#19D5F4',
    defaultRoleKey: 'qa_director',
    defaultWorkerName: 'QA Director',
  },
};

const SHRED_QUIPS: string[] = [
  'Say goodbye to that typo. Straight into confetti!',
  'Feeding the shredder at 400 sheets per minute.',
  'Evidence destroyed. We never saw that mission, boss.',
  'Consider it officially un-happened. Ready for take two!',
  'Making expensive snow for the office floor.',
  'Oops! Turning that bad brief into artisanal hamster bedding.',
];

function mapRoleOrAgentToDeptId(agentName: string): DeckDepartmentId | null {
  const lower = agentName.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('executive') || lower.includes('founder') || lower.includes('ceo')) {
    return 'executive';
  }
  if (
    lower.includes('research') ||
    lower.includes('knowledge') ||
    lower.includes('brand') ||
    lower.includes('strateg')
  ) {
    return 'research';
  }
  if (lower.includes('copy') || lower.includes('email') || lower.includes('editorial') || lower.includes('seo')) {
    return 'editorial';
  }
  if (lower.includes('creative') || lower.includes('video') || lower.includes('graphic') || lower.includes('design')) {
    return 'creative';
  }
  if (lower.includes('qa') || lower.includes('dev') || lower.includes('engineer') || lower.includes('code')) {
    return 'development';
  }
  if (lower.includes('project') || lower.includes('operation')) {
    return 'operations';
  }
  return null;
}

function inferDeptFromMissionText(text: string): DeckDepartmentId | null {
  const decision = classifyTaskRouting(text);
  return decision.confidence === 'default' ? null : decision.deptId;
}

export function resolveWorkerDepartment(params: {
  workerName?: string;
  textHint?: string;
  fallbackDept?: DeckDepartmentId;
}): MissionDepartmentMeta {
  const rawWorker = (params.workerName || '').trim();
  let deptId = rawWorker ? mapRoleOrAgentToDeptId(rawWorker) : null;
  if (!deptId && params.textHint) {
    deptId = inferDeptFromMissionText(params.textHint);
  }
  if (!deptId) {
    deptId = params.fallbackDept ?? 'executive';
  }

  const meta = DEPARTMENT_META[deptId];
  const matchedRoster = rawWorker
    ? WORKFORCE_ROSTER.find(
        (w) =>
          w.name.toLowerCase() === rawWorker.toLowerCase() ||
          w.roleKey.toLowerCase() === rawWorker.toLowerCase()
      )
    : undefined;

  const workerName = matchedRoster?.name || rawWorker || meta.defaultWorkerName;
  const workerRoleKey = matchedRoster?.roleKey || meta.defaultRoleKey;

  return {
    deptId,
    departmentName: meta.departmentName,
    accentHex: meta.accentHex,
    workerName,
    workerRoleKey,
    avatarUrl: getAgentAvatarUrl(workerRoleKey),
  };
}

export function resolveMissionDepartment(params: {
  mission: MissionRecord;
  tasks: TaskRecord[];
  aiRuns: AiRunRecord[];
}): MissionDepartmentMeta {
  const { mission, tasks, aiRuns } = params;
  const missionRuns = aiRuns.filter((r) => r.missionId === mission.id);
  const missionTasks = tasks.filter((t) => t.missionId === mission.id);

  // Prefer the actual worker who executed the latest AI run on this mission
  const latestWorker =
    missionRuns[0]?.workerRole ||
    missionTasks.find((t) => t.assignedAgent && t.assignedAgent !== 'Executive Director')
      ?.assignedAgent ||
    '';

  return resolveWorkerDepartment({
    workerName: latestWorker,
    textHint: `${mission.title} ${mission.goal}`,
    fallbackDept: 'executive',
  });
}

export function pickShredQuip(missionId: string): string {
  let hash = 0;
  for (let i = 0; i < missionId.length; i++) {
    hash = (hash * 31 + missionId.charCodeAt(i)) >>> 0;
  }
  return SHRED_QUIPS[hash % SHRED_QUIPS.length];
}
