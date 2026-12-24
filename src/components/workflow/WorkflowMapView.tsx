import * as React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clapperboard,
  Clock,
  Eye,
  FolderKanban,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useRouter } from '../../packages/shared/router.tsx';
import {
  parseCalendarTag,
  parseTaskTag,
  parseVideoProjectTag,
  stripPipelineTags,
} from '../../packages/domains/pipelineLinks.ts';
import { WORKFLOW_STAGES } from '../../packages/workflow/stages.ts';
import { getAgentAvatarUrl, WORKFORCE_ROSTER } from '../../packages/agents/roster.ts';
import type {
  AiRunRecord,
  ApprovalRecord,
  MissionRecord,
  ProjectRecord,
  TaskRecord,
  TaskStatus,
  VideoProjectRecord,
  WorkflowStage,
} from '../../packages/shared/types.ts';
import { cn, formatShortDate } from '../../packages/ui/utils.ts';

const STAGE_ORDER: WorkflowStage[] = [
  'Planning',
  'Research',
  'Content',
  'Creative',
  'QA',
  'Approval',
];

const STAGE_ACCENTS: Record<
  WorkflowStage,
  { ring: string; dot: string; line: string; softBg: string; border: string; text: string }
> = {
  Planning: {
    ring: '#3b82f6',
    dot: 'bg-blue-500',
    line: 'from-blue-500/70 to-cyan-500/70',
    softBg: 'bg-blue-500/10',
    border: 'border-blue-500/50',
    text: 'text-blue-300',
  },
  Research: {
    ring: '#06b6d4',
    dot: 'bg-cyan-500',
    line: 'from-cyan-500/70 to-indigo-500/70',
    softBg: 'bg-cyan-500/10',
    border: 'border-cyan-500/50',
    text: 'text-cyan-300',
  },
  Content: {
    ring: '#6366f1',
    dot: 'bg-indigo-500',
    line: 'from-indigo-500/70 to-violet-500/70',
    softBg: 'bg-indigo-500/10',
    border: 'border-indigo-500/50',
    text: 'text-indigo-300',
  },
  Creative: {
    ring: '#a855f7',
    dot: 'bg-purple-500',
    line: 'from-purple-500/70 to-amber-500/70',
    softBg: 'bg-purple-500/10',
    border: 'border-purple-500/50',
    text: 'text-purple-300',
  },
  QA: {
    ring: '#f59e0b',
    dot: 'bg-amber-500',
    line: 'from-amber-500/70 to-emerald-500/70',
    softBg: 'bg-amber-500/10',
    border: 'border-amber-500/50',
    text: 'text-amber-300',
  },
  Approval: {
    ring: '#10b981',
    dot: 'bg-emerald-500',
    line: 'from-emerald-500/70 to-emerald-400/70',
    softBg: 'bg-emerald-500/10',
    border: 'border-emerald-500/50',
    text: 'text-emerald-300',
  },
};

function ProgressRing({
  percent,
  color,
  size = 54,
  stroke = 4,
  children,
}: {
  percent: number;
  color: string;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(51,65,85,0.65)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function WorkflowMapView({
  tasks,
  projects,
  missions,
  approvals = [],
  videoProjects = [],
  aiRuns = [],
  initialTaskId = null,
  hideCompleted,
  movingId,
  togglingId,
  abortingId = null,
  onToggleDone,
  onMoveToStage,
  onAbortTask,
}: {
  tasks: TaskRecord[];
  projects: ProjectRecord[];
  missions: MissionRecord[];
  approvals?: ApprovalRecord[];
  videoProjects?: VideoProjectRecord[];
  aiRuns?: AiRunRecord[];
  initialTaskId?: string | null;
  hideCompleted: boolean;
  movingId: string | null;
  togglingId: string | null;
  abortingId?: string | null;
  onToggleDone: (taskId: string, currentStatus: TaskStatus) => Promise<void>;
  onMoveToStage: (taskId: string, stage: WorkflowStage) => Promise<void>;
  onAbortTask?: (taskId: string) => Promise<void>;
}) {
  const { navigate } = useRouter();
  const [selectedStage, setSelectedStage] = React.useState<WorkflowStage | 'ALL'>('ALL');
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(initialTaskId);
  const [confirmAbortId, setConfirmAbortId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (initialTaskId) {
      setSelectedTaskId(initialTaskId);
    }
  }, [initialTaskId]);

  const projectMap = React.useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.title));
    return map;
  }, [projects]);

  const missionMap = React.useMemo(() => {
    const map = new Map<string, string>();
    missions.forEach((m) => map.set(m.id, m.title));
    return map;
  }, [missions]);

  const rosterMap = React.useMemo(() => {
    const map = new Map<string, { department: string; roleTitle?: string }>();
    WORKFORCE_ROSTER.forEach((r) => {
      map.set(r.name, { department: r.department });
    });
    return map;
  }, []);

  const visibleTasks = React.useMemo(
    () => (hideCompleted ? tasks.filter((t) => t.status !== 'Done') : tasks),
    [tasks, hideCompleted]
  );

  // Auto-clear selectedTask if filtered out
  const selectedTask = React.useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [tasks, selectedTaskId]
  );

  const activeBranches = React.useMemo(() => {
    const stages = selectedStage === 'ALL' ? STAGE_ORDER : [selectedStage];
    return stages.map((stage) => {
      const meta = WORKFLOW_STAGES.find((s) => s.stage === stage);
      const stageTasks = visibleTasks.filter((t) => t.stage === stage);
      const allStageTasks = tasks.filter((t) => t.stage === stage);
      return {
        stage,
        summary: meta?.summary ?? '',
        tasks: stageTasks,
        totalCount: allStageTasks.length,
        doneCount: allStageTasks.filter((t) => t.status === 'Done').length,
      };
    });
  }, [selectedStage, visibleTasks, tasks]);

  const totalCount = tasks.length;
  const totalDone = tasks.filter((t) => t.status === 'Done').length;
  const overallPercent = totalCount > 0 ? Math.round((totalDone / totalCount) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Horizontal Connected Pipeline Flow Spine */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800/90 bg-gradient-to-b from-slate-900/95 to-slate-950 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Live Pipeline Map
            </span>
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              {overallPercent}% complete ({totalDone}/{totalCount})
            </span>
          </div>
          {selectedStage !== 'ALL' ? (
            <button
              type="button"
              onClick={() => setSelectedStage('ALL')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
            >
              Show all stages
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Click any stage or task node below to inspect progress
            </span>
          )}
        </div>

        <div className="flex min-w-[780px] items-start justify-between">
          {STAGE_ORDER.map((stage, idx) => {
            const accent = STAGE_ACCENTS[stage];
            const allInStage = tasks.filter((t) => t.stage === stage);
            const activeInStage = allInStage.filter((t) => t.status !== 'Done');
            const doneInStage = allInStage.length - activeInStage.length;
            const pct = allInStage.length > 0 ? Math.round((doneInStage / allInStage.length) * 100) : 0;
            const uniqueAgents = Array.from(new Set(allInStage.map((t) => t.assignedAgent)));
            const isSelected = selectedStage === stage;
            const hasActiveWork = activeInStage.length > 0;

            return (
              <React.Fragment key={stage}>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStage((prev) => (prev === stage ? 'ALL' : stage))
                  }
                  className={cn(
                    'group relative flex w-[124px] shrink-0 flex-col items-center rounded-xl px-2 py-2.5 text-center transition-all cursor-pointer',
                    isSelected
                      ? `${accent.softBg} ring-1 ring-inset ${accent.border}`
                      : 'hover:bg-slate-800/40'
                  )}
                >
                  {/* Progress Ring + Live Count */}
                  <div className="relative">
                    {hasActiveWork ? (
                      <span
                        className="absolute -inset-1 rounded-full opacity-35 animate-pulse"
                        style={{ boxShadow: `0 0 18px ${accent.ring}` }}
                      />
                    ) : null}
                    <ProgressRing percent={pct} color={accent.ring} size={56} stroke={4.5}>
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {activeInStage.length}
                      </span>
                    </ProgressRing>
                  </div>

                  {/* Stage Label */}
                  <span
                    className={cn(
                      'mt-2.5 text-xs font-semibold tracking-tight transition-colors',
                      isSelected ? 'text-white' : 'text-slate-200 group-hover:text-white'
                    )}
                  >
                    {stage}
                  </span>

                  <span className="mt-0.5 text-[10px] font-mono tabular-nums text-slate-400">
                    {allInStage.length === 0
                      ? 'empty'
                      : `${doneInStage}/${allInStage.length} done`}
                  </span>

                  {/* Stacked Avatars of Active Specialists */}
                  <div className="mt-2 flex h-6 items-center justify-center -space-x-2">
                    {uniqueAgents.length === 0 ? (
                      <span className="text-[10px] text-slate-600">—</span>
                    ) : (
                      <>
                        {uniqueAgents.slice(0, 3).map((agentName) => (
                          <img
                            key={agentName}
                            src={getAgentAvatarUrl(agentName)}
                            alt={agentName}
                            title={agentName}
                            className="h-6 w-6 rounded-full border border-slate-900 bg-slate-800 object-cover"
                          />
                        ))}
                        {uniqueAgents.length > 3 ? (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-900 bg-slate-800 text-[9px] font-semibold text-slate-300">
                            +{uniqueAgents.length - 3}
                          </span>
                        ) : null}
                      </>
                    )}
                  </div>
                </button>

                {/* Flowing Connector Track */}
                {idx < STAGE_ORDER.length - 1 ? (
                  <div className="relative mt-[36px] flex flex-1 items-center px-1 min-w-[20px]">
                    <div
                      className={cn(
                        'h-[2px] w-full rounded-full bg-gradient-to-r',
                        accent.line,
                        hasActiveWork ? 'opacity-90' : 'opacity-30'
                      )}
                    />
                    <ChevronRight className="absolute -right-1 h-3.5 w-3.5 text-slate-500" />
                  </div>
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Interactive Branch Map + Click-to-Inspect Panel */}
      <div
        className={cn(
          'grid gap-5',
          selectedTask ? 'lg:grid-cols-[minmax(0,1fr)_360px]' : 'grid-cols-1'
        )}
      >
        {/* Connected Task Branch Map */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-950/70 p-5 space-y-5">
          {activeBranches.map((branch) => {
            const accent = STAGE_ACCENTS[branch.stage];
            return (
              <div key={branch.stage} className="relative pl-6">
                {/* Vertical Spine Rail */}
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-[9px] top-6 w-[2px] rounded-full bg-slate-800"
                />

                {/* Branch Anchor Dot + Stage Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        'absolute left-1 top-1 h-3.5 w-3.5 rounded-full ring-4 ring-slate-950',
                        accent.dot
                      )}
                    />
                    <h3 className={cn('text-sm font-semibold', accent.text)}>
                      {branch.stage}
                    </h3>
                    <span className="text-xs text-slate-500 hidden sm:inline">
                      {branch.summary}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">
                    {branch.doneCount}/{branch.totalCount} done
                  </span>
                </div>

                {/* Task Nodes along the Branch */}
                {branch.tasks.length === 0 ? (
                  <p className="py-1.5 text-xs italic text-slate-600">
                    {hideCompleted && branch.totalCount > 0
                      ? `All ${branch.totalCount} items in ${branch.stage} are completed.`
                      : `No active items in ${branch.stage}.`}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2.5 pt-0.5">
                    {branch.tasks.map((task) => {
                      const isDone = task.status === 'Done';
                      const isSelected = selectedTask?.id === task.id;

                      return (
                        <div
                          key={task.id}
                          className={cn(
                            'group relative flex max-w-full items-center gap-2 rounded-full border py-1.5 pl-2 pr-3 transition-all',
                            isSelected
                              ? `${accent.border} ${accent.softBg} ring-1 ring-white/20`
                              : isDone
                                ? 'border-emerald-500/25 bg-emerald-950/15 hover:border-emerald-500/45'
                                : 'border-slate-800 bg-slate-900/90 hover:border-slate-600 hover:bg-slate-800/80'
                          )}
                        >
                          {/* Quick One-Click Done Check */}
                          <button
                            type="button"
                            aria-label={isDone ? 'Reopen task' : 'Mark task as done'}
                            title={isDone ? 'Reopen task' : 'Mark done'}
                            disabled={togglingId === task.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onToggleDone(task.id, task.status);
                            }}
                            className="shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <Circle className="h-4 w-4 text-slate-500 hover:text-emerald-400 transition-colors" />
                            )}
                          </button>

                          {/* Clickable Node Body to Inspect */}
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.id)}
                            className="flex min-w-0 items-center gap-2 text-left cursor-pointer"
                          >
                            <img
                              src={getAgentAvatarUrl(task.assignedAgent)}
                              alt={task.assignedAgent}
                              className={cn(
                                'h-6 w-6 shrink-0 rounded-full border object-cover bg-slate-950',
                                isDone ? 'border-emerald-500/40 opacity-75' : 'border-slate-600'
                              )}
                            />
                            <span
                              className={cn(
                                'max-w-[240px] truncate text-xs font-medium',
                                isDone ? 'text-slate-400 line-through' : 'text-slate-100'
                              )}
                            >
                              {task.title}
                            </span>
                            {!isDone && task.priority === 'High' ? (
                              <span
                                title="High priority"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
                              />
                            ) : null}
                          </button>

                          {onAbortTask ? (
                            confirmAbortId === task.id ? (
                              <span className="inline-flex items-center gap-1 pl-1">
                                <button
                                  type="button"
                                  disabled={abortingId === task.id}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    await onAbortTask(task.id);
                                    setConfirmAbortId(null);
                                  }}
                                  className="rounded-full border border-red-500/70 bg-red-950/80 px-2 py-0.5 text-[10px] font-semibold text-red-200 hover:bg-red-900 cursor-pointer disabled:opacity-50"
                                >
                                  {abortingId === task.id ? 'Shredding...' : 'Shred'}
                                </button>
                                <button
                                  type="button"
                                  disabled={abortingId === task.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmAbortId(null);
                                  }}
                                  aria-label="Cancel abort"
                                  className="rounded-full p-0.5 text-slate-400 hover:text-white cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                title="Abort & Shred task"
                                aria-label={`Abort and shred ${task.title}`}
                                disabled={abortingId === task.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTaskId(task.id);
                                  setConfirmAbortId(task.id);
                                }}
                                className="ml-0.5 shrink-0 rounded-full p-1 text-red-300/75 hover:bg-red-950/60 hover:text-red-200 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sticky Slide-In Detail Inspector */}
        {selectedTask ? (
          <aside className="rounded-2xl border border-slate-700/80 bg-slate-900 p-5 space-y-5 lg:sticky lg:top-6 lg:self-start">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={getAgentAvatarUrl(selectedTask.assignedAgent)}
                  alt={selectedTask.assignedAgent}
                  className="h-12 w-12 shrink-0 rounded-full border border-slate-600 bg-slate-950 object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">
                    {selectedTask.assignedAgent}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {rosterMap.get(selectedTask.assignedAgent)?.department ?? 'CommandAI Team'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onAbortTask ? (
                  confirmAbortId === selectedTask.id ? (
                    <button
                      type="button"
                      disabled={abortingId === selectedTask.id}
                      onClick={async () => {
                        await onAbortTask(selectedTask.id);
                        setConfirmAbortId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/70 bg-red-950/75 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-900 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{abortingId === selectedTask.id ? 'Shredding...' : 'Confirm Shred'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={abortingId === selectedTask.id}
                      onClick={() => setConfirmAbortId(selectedTask.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/45 bg-red-950/35 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:border-red-400 hover:bg-red-950/65 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Abort</span>
                    </button>
                  )
                ) : null}
                <button
                  type="button"
                  aria-label="Close inspector"
                  onClick={() => setSelectedTaskId(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Full Title & Description */}
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                <span
                  className={cn(
                    selectedTask.status === 'Done'
                      ? 'text-emerald-400'
                      : STAGE_ACCENTS[selectedTask.stage].text
                  )}
                >
                  {selectedTask.status}
                </span>
                <span className="text-slate-600">·</span>
                <span
                  className={cn(
                    selectedTask.priority === 'High'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                  )}
                >
                  {selectedTask.priority} priority
                </span>
                {selectedTask.updatedAt ? (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatShortDate(selectedTask.updatedAt)}
                    </span>
                  </>
                ) : null}
              </div>

              <h4
                className={cn(
                  'text-base font-semibold leading-snug',
                  selectedTask.status === 'Done' ? 'text-slate-300 line-through' : 'text-white'
                )}
              >
                {selectedTask.title}
              </h4>

              <p className="text-xs leading-relaxed text-slate-400 whitespace-pre-wrap">
                {stripPipelineTags(selectedTask.description ?? '') ||
                  'No additional notes attached to this task yet.'}
              </p>
            </div>

            {/* Linked Project / Mission / Video / Approval / Worker Output */}
            {(() => {
              const linkedApproval = approvals.find(
                (a) =>
                  parseTaskTag(a.summary) === selectedTask.id ||
                  (selectedTask.missionId && a.missionId === selectedTask.missionId) ||
                  a.title.trim().toLowerCase() === selectedTask.title.trim().toLowerCase()
              );
              const matchedVideoId =
                parseVideoProjectTag(selectedTask.description) ||
                parseVideoProjectTag(linkedApproval?.summary) ||
                videoProjects.find(
                  (vp) =>
                    vp.title.trim().toLowerCase() ===
                    selectedTask.title
                      .replace(/^Scope mission plan:\s*/i, '')
                      .replace(/\*\*/g, '')
                      .trim()
                      .toLowerCase()
                )?.id ||
                null;
              const cal = parseCalendarTag(selectedTask.description);
              const taskRuns = selectedTask.missionId
                ? aiRuns.filter((r) => r.missionId === selectedTask.missionId)
                : [];
              const taskMission = selectedTask.missionId
                ? missions.find((m) => m.id === selectedTask.missionId)
                : undefined;

              return (
                <div className="space-y-2.5 border-t border-slate-800 pt-4 text-xs">
                  {selectedTask.projectId && projectMap.has(selectedTask.projectId) ? (
                    <div className="flex items-center gap-2 text-slate-300">
                      <FolderKanban className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                      <span className="truncate">{projectMap.get(selectedTask.projectId)}</span>
                    </div>
                  ) : null}
                  {selectedTask.missionId && missionMap.has(selectedTask.missionId) ? (
                    <div className="flex items-center gap-2 text-slate-400">
                      <Target className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{missionMap.get(selectedTask.missionId)}</span>
                    </div>
                  ) : null}

                  {/* Deliverable / Worker Output Preview */}
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <Sparkles className="h-3 w-3 text-violet-400" />
                        <span>Deliverable Output</span>
                      </span>
                      {linkedApproval ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/approvals?previewId=${encodeURIComponent(linkedApproval.id)}`)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>View Deliverable</span>
                        </button>
                      ) : null}
                    </div>

                    {taskRuns.length > 0 ? (
                      <div className="space-y-1">
                        <p className="text-[11px] text-slate-500">
                          {taskRuns[0].workerRole} · {taskRuns[0].modelId}
                        </p>
                        <p className="max-h-36 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                          {taskRuns[0].outputText}
                        </p>
                      </div>
                    ) : taskMission?.executiveSummary ? (
                      <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                        {taskMission.executiveSummary}
                      </p>
                    ) : (
                      <p className="text-xs text-amber-300/90">
                        No worker output produced for this task yet. Produce it with a worker or abort it.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {linkedApproval ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/approvals?previewId=${encodeURIComponent(linkedApproval.id)}`)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-950/60 cursor-pointer"
                      >
                        <Eye className="h-3 w-3" />
                        <span>View Deliverable ({linkedApproval.status})</span>
                      </button>
                    ) : null}
                    {matchedVideoId ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/video-studio?tab=shots&projectId=${encodeURIComponent(matchedVideoId)}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/35 bg-blue-950/30 px-2.5 py-1.5 text-[11px] font-medium text-blue-200 hover:bg-blue-950/50 cursor-pointer"
                      >
                        <Clapperboard className="h-3 w-3" />
                        <span>Open Video Studio</span>
                      </button>
                    ) : taskRuns.length === 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/mission-control?goal=${encodeURIComponent(
                              taskMission?.goal || selectedTask.title
                            )}&worker=${encodeURIComponent(selectedTask.assignedAgent)}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/35 bg-blue-950/30 px-2.5 py-1.5 text-[11px] font-medium text-blue-200 hover:bg-blue-950/50 cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Produce with Worker</span>
                      </button>
                    ) : null}
                    {cal ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/content-calendar?projectId=${encodeURIComponent(cal.projectId)}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                      >
                        <span>Open Calendar (Day {cal.day})</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })()}

            {/* One-Click Stage Jump Strip */}
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Move Stage
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {STAGE_ORDER.map((st) => {
                  const active = selectedTask.stage === st;
                  const acc = STAGE_ACCENTS[st];
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={movingId === selectedTask.id || active}
                      onClick={() => void onMoveToStage(selectedTask.id, st)}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-default',
                        active
                          ? `${acc.softBg} ${acc.border} text-white`
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-600 hover:text-white'
                      )}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Actions */}
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={togglingId === selectedTask.id || abortingId === selectedTask.id}
                  onClick={() => void onToggleDone(selectedTask.id, selectedTask.status)}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50',
                    selectedTask.status === 'Done'
                      ? 'border border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                      : 'bg-emerald-600 text-white hover:bg-emerald-500'
                  )}
                >
                  {selectedTask.status === 'Done' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{togglingId === selectedTask.id ? 'Saving...' : 'Reopen Task'}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{togglingId === selectedTask.id ? 'Saving...' : 'Mark Done'}</span>
                    </>
                  )}
                </button>

                {selectedTask.stage !== 'Approval' && selectedTask.status !== 'Done' ? (
                  <button
                    type="button"
                    disabled={movingId === selectedTask.id || abortingId === selectedTask.id}
                    onClick={() => {
                      const nextIdx = STAGE_ORDER.indexOf(selectedTask.stage) + 1;
                      if (nextIdx > 0 && nextIdx < STAGE_ORDER.length) {
                        void onMoveToStage(selectedTask.id, STAGE_ORDER[nextIdx]);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>{movingId === selectedTask.id ? 'Moving...' : 'Next'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {onAbortTask ? (
                confirmAbortId === selectedTask.id ? (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={abortingId === selectedTask.id}
                      onClick={async () => {
                        await onAbortTask(selectedTask.id);
                        setConfirmAbortId(null);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-500/60 bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/70 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {abortingId === selectedTask.id ? 'Shredding...' : 'Confirm Abort & Shred'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={abortingId === selectedTask.id}
                      onClick={() => setConfirmAbortId(null)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={abortingId === selectedTask.id}
                    onClick={() => setConfirmAbortId(selectedTask.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/35 bg-red-950/25 px-3 py-1.5 text-xs font-medium text-red-300 hover:border-red-400/60 hover:bg-red-950/55 hover:text-red-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Abort &amp; Shred Task</span>
                  </button>
                )
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
