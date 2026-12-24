import type {
  ActivityLogRecord,
  AiRunRecord,
  AppRoute,
  ApprovalRecord,
  AuthorBookRecord,
  BusinessSettingsRecord,
  ContentCalendarItemRecord,
  KnowledgeDocRecord,
  MissionRecord,
  ProjectRecord,
  SavedPromptRecord,
  TaskRecord,
  TradingBotRecord,
  VideoExportPackRecord,
  VideoProjectRecord,
  VideoShotRecord,
} from '../shared/types.ts';
import { computeCalendarStats } from './contentCalendar.ts';
import { parseCalendarTag } from './pipelineLinks.ts';
import { WORKFORCE_ROSTER } from '../agents/roster.ts';

export interface BriefingStat {
  label: string;
  value: string;
}

export type DirectorVoiceName = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir' | 'Charon';

export const DIRECTOR_VOICE_OPTIONS: ReadonlyArray<{
  value: DirectorVoiceName;
  label: string;
  tone: string;
}> = [
  { value: 'Charon', label: 'Charon', tone: 'Calm & authoritative' },
  { value: 'Fenrir', label: 'Fenrir', tone: 'Crisp & confident' },
  { value: 'Kore', label: 'Kore', tone: 'Warm & inspiring' },
  { value: 'Zephyr', label: 'Zephyr', tone: 'Measured & clear' },
  { value: 'Puck', label: 'Puck', tone: 'Upbeat & energetic' },
];

export const DIRECTOR_VOICE_ROSTER: ReadonlyArray<{
  directorName: string;
  department: string;
  avatarUrl: string;
  defaultVoice: DirectorVoiceName;
  speechPitch: number;
  speechRate: number;
}> = [
  {
    directorName: 'Executive Director',
    department: 'Executive Office & Command',
    avatarUrl: '/assets/avatars/executive_director.png',
    defaultVoice: 'Charon',
    speechPitch: 0.94,
    speechRate: 0.98,
  },
  {
    directorName: 'Project Manager',
    department: 'Operations & Pipeline',
    avatarUrl: '/assets/avatars/project_manager.png',
    defaultVoice: 'Fenrir',
    speechPitch: 0.98,
    speechRate: 1.03,
  },
  {
    directorName: 'Creative Director',
    department: 'Content Studio',
    avatarUrl: '/assets/avatars/graphic_designer.png',
    defaultVoice: 'Kore',
    speechPitch: 1.06,
    speechRate: 1.0,
  },
  {
    directorName: 'Knowledge Manager',
    department: 'Intelligence & Book Vault',
    avatarUrl: '/assets/avatars/knowledge_manager.png',
    defaultVoice: 'Zephyr',
    speechPitch: 1.02,
    speechRate: 0.97,
  },
  {
    directorName: 'Video Producer',
    department: 'Video Studio',
    avatarUrl: '/assets/avatars/video_producer.png',
    defaultVoice: 'Puck',
    speechPitch: 1.03,
    speechRate: 1.04,
  },
  {
    directorName: 'Brand Strategist',
    department: 'Brand & Workforce',
    avatarUrl: '/assets/avatars/brand_strategist.png',
    defaultVoice: 'Kore',
    speechPitch: 1.04,
    speechRate: 0.99,
  },
  {
    directorName: 'Research Director',
    department: '3D Floor & Model Routing',
    avatarUrl: '/assets/avatars/research_director.png',
    defaultVoice: 'Zephyr',
    speechPitch: 0.96,
    speechRate: 0.98,
  },
  {
    directorName: 'QA Director',
    department: 'Quality Assurance & Approvals',
    avatarUrl: '/assets/avatars/qa_director.png',
    defaultVoice: 'Charon',
    speechPitch: 0.92,
    speechRate: 0.96,
  },
  {
    directorName: 'SEO Specialist',
    department: 'Growth & Metrics',
    avatarUrl: '/assets/avatars/seo_specialist.png',
    defaultVoice: 'Puck',
    speechPitch: 1.05,
    speechRate: 1.03,
  },
];

export interface DepartmentBriefing {
  route: AppRoute;
  department: string;
  directorName: string;
  directorRole: string;
  avatarUrl: string;
  accentClass: string;
  ringClass: string;
  voiceName: DirectorVoiceName;
  speechStyle: string;
  speechPitch: number;
  speechRate: number;
  bubbleMessage: string;
  stats: BriefingStat[];
}

export const DIRECTOR_VOICE_PROFILES: Record<
  string,
  { voiceName: DirectorVoiceName; speechStyle: string; speechPitch: number; speechRate: number }
> = {
  'Executive Director': {
    voiceName: 'Charon',
    speechStyle: 'Calm, authoritative executive briefing tone, clear and warm',
    speechPitch: 0.94,
    speechRate: 0.98,
  },
  'Project Manager': {
    voiceName: 'Fenrir',
    speechStyle: 'Crisp, organized, confident operations lead tone',
    speechPitch: 0.98,
    speechRate: 1.03,
  },
  'Creative Director': {
    voiceName: 'Kore',
    speechStyle: 'Warm, inspiring creative director tone, articulate and energetic',
    speechPitch: 1.06,
    speechRate: 1.0,
  },
  'Knowledge Manager': {
    voiceName: 'Zephyr',
    speechStyle: 'Measured, thoughtful, precise librarian-analyst tone',
    speechPitch: 1.02,
    speechRate: 0.97,
  },
  'Video Producer': {
    voiceName: 'Puck',
    speechStyle: 'Upbeat, practical studio producer tone, ready to roll',
    speechPitch: 1.03,
    speechRate: 1.04,
  },
  'Brand Strategist': {
    voiceName: 'Kore',
    speechStyle: 'Poised, strategic, encouraging brand lead tone',
    speechPitch: 1.04,
    speechRate: 0.99,
  },
  'Research Director': {
    voiceName: 'Zephyr',
    speechStyle: 'Analytical, clear, calm research lead tone',
    speechPitch: 0.96,
    speechRate: 0.98,
  },
  'QA Director': {
    voiceName: 'Charon',
    speechStyle: 'Steady, reassuring quality assurance tone, crisp diction',
    speechPitch: 0.92,
    speechRate: 0.96,
  },
  'SEO Specialist': {
    voiceName: 'Puck',
    speechStyle: 'Clear, upbeat metrics analyst tone',
    speechPitch: 1.05,
    speechRate: 1.03,
  },
};

function attachVoiceProfile(
  briefing: Omit<DepartmentBriefing, 'voiceName' | 'speechStyle' | 'speechPitch' | 'speechRate'>
): DepartmentBriefing {
  const profile =
    DIRECTOR_VOICE_PROFILES[briefing.directorName] ?? DIRECTOR_VOICE_PROFILES['Executive Director'];
  return { ...briefing, ...profile };
}

export interface BriefingWorkspaceSnapshot {
  missions: MissionRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  approvals: ApprovalRecord[];
  activityLogs: ActivityLogRecord[];
  knowledgeDocs: KnowledgeDocRecord[];
  authorBooks: AuthorBookRecord[];
  videoProjects: VideoProjectRecord[];
  videoShots: VideoShotRecord[];
  videoExportPacks: VideoExportPackRecord[];
  tradingBots: TradingBotRecord[];
  savedPrompts: SavedPromptRecord[];
  contentCalendarItems: ContentCalendarItemRecord[];
  aiRuns: AiRunRecord[];
  settings: BusinessSettingsRecord;
}

function plural(count: number, singular: string, pluralWord?: string): string {
  return `${count} ${count === 1 ? singular : pluralWord ?? `${singular}s`}`;
}

export function buildDepartmentBriefing(
  route: AppRoute,
  data: BriefingWorkspaceSnapshot
): DepartmentBriefing | null {
  const activeTasks = data.tasks.filter((t) => t.status !== 'Done');
  const pendingApprovals = data.approvals.filter((a) => a.status === 'Pending');
  const changesApprovals = data.approvals.filter((a) => a.status === 'Changes Requested');
  const approvedCount = data.approvals.filter((a) => a.status === 'Approved').length;
  const activeProjects = data.projects.filter((p) => p.status !== 'Completed');
  const calStats = computeCalendarStats(data.contentCalendarItems);
  const calendarDaysInStudio = new Set(
    data.videoProjects
      .map((vp) => parseCalendarTag(vp.creatorNotes))
      .filter((tag): tag is { projectId: string; day: number } => Boolean(tag))
      .map((t) => `${t.projectId}::${t.day}`)
  ).size;
  const approvedShots = data.videoShots.filter((s) => s.status === 'approved').length;

  let result: Omit<
    DepartmentBriefing,
    'voiceName' | 'speechStyle' | 'speechPitch' | 'speechRate'
  > | null = null;

  switch (route) {
    case '/dashboard':
      result = {
        route,
        department: 'Executive Office',
        directorName: 'Executive Director',
        directorRole: 'Chief of Operations',
        avatarUrl: '/assets/avatars/executive_director.png',
        accentClass: 'text-blue-400',
        ringClass: 'ring-blue-500/50 shadow-blue-500/20',
        bubbleMessage:
          pendingApprovals.length > 0
            ? `Good to see you. We have ${plural(activeProjects.length, 'active project')}, ${plural(activeTasks.length, 'open task')}, and ${plural(pendingApprovals.length, 'item')} waiting for your sign-off.`
            : `All desks are clear of sign-off blockers. Right now we're tracking ${plural(activeProjects.length, 'active project')} and ${plural(activeTasks.length, 'open task')}.`,
        stats: [
          { label: 'Active Projects', value: String(activeProjects.length) },
          { label: 'Open Tasks', value: String(activeTasks.length) },
          { label: 'Awaiting Approval', value: String(pendingApprovals.length) },
        ],
      };
      break;

    case '/mission-control': {
      const latestMission = data.missions[0];
      result = {
        route,
        department: 'Command Office',
        directorName: 'Executive Director',
        directorRole: 'Mission Intake & Strategy',
        avatarUrl: '/assets/avatars/executive_director.png',
        accentClass: 'text-blue-400',
        ringClass: 'ring-blue-500/50 shadow-blue-500/20',
        bubbleMessage: latestMission
          ? `Standing by for your next directive. Our latest mission on file is "${latestMission.title.slice(0, 65)}${latestMission.title.length > 65 ? '…' : ''}".`
          : `Command line is open. Submit a detailed brief whenever you're ready and I'll create a linked project and kick off a plan.`,
        stats: [
          { label: 'Missions Logged', value: String(data.missions.length) },
          { label: 'AI Runs Saved', value: String(data.aiRuns.length) },
          { label: 'Active Projects', value: String(activeProjects.length) },
        ],
      };
      break;
    }

    case '/projects': {
      const avgProgress =
        data.projects.length > 0
          ? Math.round(
              data.projects.reduce((sum, p) => sum + p.progress, 0) / data.projects.length
            )
          : 0;
      result = {
        route,
        department: 'Operations',
        directorName: 'Project Manager',
        directorRole: 'Portfolio & Delivery Lead',
        avatarUrl: '/assets/avatars/project_manager.png',
        accentClass: 'text-cyan-400',
        ringClass: 'ring-cyan-500/50 shadow-cyan-500/20',
        bubbleMessage:
          data.projects.length > 0
            ? `Portfolio is averaging ${avgProgress}% completion across ${plural(data.projects.length, 'project')}${data.tradingBots.length > 0 ? `, including ${plural(data.tradingBots.length, 'tracked trading bot')}` : ''}.`
            : `No projects registered yet. Import a starter bundle or create your first project to begin tracking progress.`,
        stats: [
          { label: 'Total Projects', value: String(data.projects.length) },
          { label: 'Avg Progress', value: `${avgProgress}%` },
          { label: 'Trading Bots', value: String(data.tradingBots.length) },
        ],
      };
      break;
    }

    case '/workflow': {
      const qaTasks = activeTasks.filter((t) => t.stage === 'QA').length;
      const approvalStageTasks = activeTasks.filter((t) => t.stage === 'Approval').length;
      result = {
        route,
        department: 'Production Pipeline',
        directorName: 'Project Manager',
        directorRole: 'Workflow & Stage Tracking',
        avatarUrl: '/assets/avatars/project_manager.png',
        accentClass: 'text-cyan-400',
        ringClass: 'ring-cyan-500/50 shadow-cyan-500/20',
        bubbleMessage:
          approvalStageTasks > 0
            ? `There are ${plural(activeTasks.length, 'active task')} on the map right now, with ${plural(approvalStageTasks, 'task')} parked in Approval waiting on your call.`
            : activeTasks.length > 0
              ? `We're moving ${plural(activeTasks.length, 'active task')} across the board—${plural(qaTasks, 'item')} currently in QA. Move any task to Approval to queue sign-off.`
              : `The workflow map is clear. Send a day from Content Calendar or add a task to get specialists moving.`,
        stats: [
          { label: 'Active Tasks', value: String(activeTasks.length) },
          { label: 'In QA', value: String(qaTasks) },
          { label: 'In Approval', value: String(approvalStageTasks) },
        ],
      };
      break;
    }

    case '/content-calendar':
      result = {
        route,
        department: 'Content Studio',
        directorName: 'Creative Director',
        directorRole: 'Multi-Day Calendar & Prompts',
        avatarUrl: '/assets/avatars/graphic_designer.png',
        accentClass: 'text-indigo-400',
        ringClass: 'ring-indigo-500/50 shadow-indigo-500/20',
        bubbleMessage:
          data.contentCalendarItems.length > 0
            ? `We have ${plural(calStats.totalScenes, 'scene')} in the database—${calStats.outstanding} still outstanding and ${plural(calendarDaysInStudio, 'day')} sent to Video Studio.`
            : `No calendar scenes loaded yet. Import your ProcessProof CSV or ask me to generate a fresh 9-column calendar for any project.`,
        stats: [
          { label: 'Total Scenes', value: String(calStats.totalScenes) },
          { label: 'Outstanding', value: String(calStats.outstanding) },
          { label: 'Days In Studio', value: String(calendarDaysInStudio) },
        ],
      };
      break;

    case '/production':
      result = {
        route,
        department: 'Production Orchestration',
        directorName: 'Executive Director',
        directorRole: 'Autonomous Pipeline & Quality Gate',
        avatarUrl: '/assets/avatars/executive_director.png',
        accentClass: 'text-blue-400',
        ringClass: 'ring-blue-500/50 shadow-blue-500/20',
        bubbleMessage: `Production Orchestrator converts approved calendar entries into Creative Briefs, Scripts, Character Bibles, 18-field Shotlists, departmental work orders, QC audits, and packaged deliverables.`,
        stats: [
          { label: 'Approved Scenes', value: String(data.contentCalendarItems.filter((c) => c.approvalState === 'APPROVED').length) },
          { label: 'Active Tasks', value: String(activeTasks.length) },
          { label: 'Video Projects', value: String(data.videoProjects.length) },
        ],
      };
      break;

    case '/knowledge':
      result = {
        route,
        department: 'Intelligence',
        directorName: 'Knowledge Manager',
        directorRole: 'Brand Memory & Prompt Vault',
        avatarUrl: '/assets/avatars/knowledge_manager.png',
        accentClass: 'text-emerald-400',
        ringClass: 'ring-emerald-500/50 shadow-emerald-500/20',
        bubbleMessage: `Our memory vault holds ${plural(data.knowledgeDocs.length, 'brand document')}, ${plural(data.authorBooks.length, 'book title')}, and ${plural(data.savedPrompts.length, 'saved prompt')} ready to reuse.`,
        stats: [
          { label: 'Brand Docs', value: String(data.knowledgeDocs.length) },
          { label: 'Books Indexed', value: String(data.authorBooks.length) },
          { label: 'Saved Prompts', value: String(data.savedPrompts.length) },
        ],
      };
      break;

    case '/video-studio':
      result = {
        route,
        department: 'Video Production',
        directorName: 'Video Producer',
        directorRole: 'Briefs, Scenes, Voiceover & Final Export',
        avatarUrl: '/assets/avatars/video_producer.png',
        accentClass: 'text-blue-400',
        ringClass: 'ring-blue-500/50 shadow-blue-500/20',
        bubbleMessage:
          data.videoProjects.length > 0
            ? `Studio is ready. We have ${plural(data.videoProjects.length, 'video project')} with ${approvedShots}/${data.videoShots.length} scenes approved and ${plural(data.videoExportPacks.length, 'export pack')} saved.`
            : `Studio is open. Start a new video project, or convert any video brief from your missions or approvals into scenes and visuals.`,
        stats: [
          { label: 'Video Projects', value: String(data.videoProjects.length) },
          { label: 'Approved Scenes', value: `${approvedShots}/${data.videoShots.length}` },
          { label: 'Export Packs', value: String(data.videoExportPacks.length) },
        ],
      };
      break;

    case '/workforce': {
      const doneTasks = data.tasks.filter((t) => t.status === 'Done').length;
      const busyAgents = new Set(activeTasks.map((t) => t.assignedAgent)).size;
      result = {
        route,
        department: 'Brand & People',
        directorName: 'Brand Strategist',
        directorRole: 'Specialist Roster Lead',
        avatarUrl: '/assets/avatars/brand_strategist.png',
        accentClass: 'text-violet-400',
        ringClass: 'ring-violet-500/50 shadow-violet-500/20',
        bubbleMessage:
          busyAgents > 0
            ? `All ${WORKFORCE_ROSTER.length} specialists are online—${plural(busyAgents, 'director')} currently assigned active tasks across your projects.`
            : `Your full team of ${WORKFORCE_ROSTER.length} specialists is on standby and ready for your next project or calendar launch.`,
        stats: [
          { label: 'Specialists', value: String(WORKFORCE_ROSTER.length) },
          { label: 'Assigned Now', value: String(busyAgents) },
          { label: 'Tasks Done', value: String(doneTasks) },
        ],
      };
      break;
    }

    case '/command-deck':
      result = {
        route,
        department: 'Strategy & Insights',
        directorName: 'Research Director',
        directorRole: '3D Floor Operations View',
        avatarUrl: '/assets/avatars/research_director.png',
        accentClass: 'text-sky-400',
        ringClass: 'ring-sky-500/50 shadow-sky-500/20',
        bubbleMessage: `Welcome to the 3D floor. We're tracking ${plural(data.missions.length, 'mission')} and ${plural(activeTasks.length, 'active task')} across the departments—drag to orbit or click any worker to inspect.`,
        stats: [
          { label: 'Specialists', value: String(WORKFORCE_ROSTER.length) },
          { label: 'Missions', value: String(data.missions.length) },
          { label: 'Active Tasks', value: String(activeTasks.length) },
        ],
      };
      break;

    case '/approvals':
      result = {
        route,
        department: 'Quality Assurance',
        directorName: 'QA Director',
        directorRole: 'Sign-Off & Governance Gate',
        avatarUrl: '/assets/avatars/qa_director.png',
        accentClass: 'text-amber-400',
        ringClass: 'ring-amber-500/50 shadow-amber-500/20',
        bubbleMessage:
          pendingApprovals.length > 0
            ? `I have ${plural(pendingApprovals.length, 'deliverable')} lined up for your review. Approving syncs straight back to Workflow, Video Studio, and your Content Calendar.`
            : changesApprovals.length > 0
              ? `No new pending items, though ${plural(changesApprovals.length, 'deliverable')} ${changesApprovals.length === 1 ? 'has' : 'have'} changes requested and ${approvedCount} already signed off.`
              : `Your approval desk is spotless right now—${plural(approvedCount, 'deliverable')} signed off and logged.`,
        stats: [
          { label: 'Pending', value: String(pendingApprovals.length) },
          { label: 'Changes Req.', value: String(changesApprovals.length) },
          { label: 'Approved', value: String(approvedCount) },
        ],
      };
      break;

    case '/analytics':
      result = {
        route,
        department: 'Growth & Metrics',
        directorName: 'SEO Specialist',
        directorRole: 'Throughput & Reporting',
        avatarUrl: '/assets/avatars/seo_specialist.png',
        accentClass: 'text-emerald-400',
        ringClass: 'ring-emerald-500/50 shadow-emerald-500/20',
        bubbleMessage: `Here's the pulse: ${plural(data.aiRuns.length, 'AI run')} logged and ${plural(data.activityLogs.length, 'workspace action')} tracked with ${approvedCount} approved deliverables so far.`,
        stats: [
          { label: 'AI Runs', value: String(data.aiRuns.length) },
          { label: 'Activity Events', value: String(data.activityLogs.length) },
          { label: 'Approved', value: String(approvedCount) },
        ],
      };
      break;

    case '/ai-router':
      result = {
        route,
        department: 'Model Routing',
        directorName: 'Research Director',
        directorRole: 'Provider & Cost Controls',
        avatarUrl: '/assets/avatars/research_director.png',
        accentClass: 'text-sky-400',
        ringClass: 'ring-sky-500/50 shadow-sky-500/20',
        bubbleMessage: `Routing console is live. We've logged ${plural(data.aiRuns.length, 'model run')} so you can compare free and premium providers side by side and manage daily caps.`,
        stats: [
          { label: 'Model Runs', value: String(data.aiRuns.length) },
          { label: 'Projects', value: String(data.projects.length) },
          { label: 'Prompts', value: String(data.savedPrompts.length) },
        ],
      };
      break;

    case '/settings':
      result = {
        route,
        department: 'Executive Office',
        directorName: 'Executive Director',
        directorRole: 'Workspace Profile & Brand Voice',
        avatarUrl: '/assets/avatars/executive_director.png',
        accentClass: 'text-blue-400',
        ringClass: 'ring-blue-500/50 shadow-blue-500/20',
        bubbleMessage: data.settings.businessName
          ? `Workspace is configured for "${data.settings.businessName}". Update your brand voice or primary goal here to steer every specialist.`
          : `Set your business name, brand voice, and primary goal here so every director speaks in the right tone.`,
        stats: [
          { label: 'Brand Set', value: data.settings.businessName ? 'Yes' : 'Pending' },
          { label: 'Voice Set', value: data.settings.brandVoice ? 'Yes' : 'Pending' },
          { label: 'Specialists', value: String(WORKFORCE_ROSTER.length) },
        ],
      };
      break;

    default:
      result = null;
  }

  return result ? attachVoiceProfile(result) : null;
}
