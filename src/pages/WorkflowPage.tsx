import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  Columns3,
  Download,
  Eye,
  EyeOff,
  GitBranch,
  List,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '../packages/ui/components.tsx';
import { WORKFLOW_STAGES } from '../packages/workflow/stages.ts';
import { getAgentAvatarUrl, WORKFORCE_ROSTER } from '../packages/agents/roster.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { createTaskSchema, type CreateTaskInput } from '../packages/shared/schemas.ts';
import type { TaskStatus, WorkflowStage } from '../packages/shared/types.ts';
import { cn } from '../packages/ui/utils.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { WorkflowMapView } from '../components/workflow/WorkflowMapView.tsx';

type WorkflowViewMode = 'map' | 'list' | 'board';

const STAGE_ORDER: WorkflowStage[] = [
  'Planning',
  'Research',
  'Content',
  'Creative',
  'QA',
  'Approval',
];

export function WorkflowPage() {
  const {
    tasks,
    projects,
    missions,
    approvals,
    videoProjects,
    aiRuns,
    addTask,
    moveTask,
    setTaskStatus,
    abortTask,
  } = useWorkspace();
  const { navigate, searchParams } = useRouter();
  const initialTaskId = searchParams.get('taskId');
  const [viewMode, setViewMode] = React.useState<WorkflowViewMode>('map');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [projectFilter, setProjectFilter] = React.useState<string>('ALL');
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [hideCompleted, setHideCompleted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [movingId, setMovingId] = React.useState<string | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [confirmAbortId, setConfirmAbortId] = React.useState<string | null>(null);
  const [abortingId, setAbortingId] = React.useState<string | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CreateTaskInput>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      stage: 'Planning',
      assignedAgent: 'Executive Director',
      priority: 'Medium',
    },
  });

  const selectedAgent = watch('assignedAgent') || 'Executive Director';

  const filteredTasks = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (projectFilter !== 'ALL' && t.projectId !== projectFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.assignedAgent.toLowerCase().includes(q) ||
        t.stage.toLowerCase().includes(q) ||
        (t.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [tasks, searchQuery, projectFilter]);

  const completedCount = React.useMemo(
    () => filteredTasks.filter((t) => t.status === 'Done').length,
    [filteredTasks]
  );

  const onSubmit = async (data: CreateTaskInput) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await addTask(data);
      reset({
        title: '',
        stage: 'Planning',
        assignedAgent: 'Executive Director',
        priority: 'Medium',
      });
      setShowCreateForm(false);
    } catch {
      setErrorMsg('Unable to create workflow task. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMoveToStage = async (taskId: string, stage: WorkflowStage) => {
    setMovingId(taskId);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await moveTask(taskId, stage);
      if (res.approvalCreated) {
        setStatusNotice(
          'Task moved to Approval and queued in the Approval Center for your sign-off.'
        );
      } else if (stage === 'Approval') {
        setStatusNotice('Task moved to Approval (linked request already in Approval Center).');
      }
    } catch {
      setErrorMsg('Unable to move task stage. Please try again.');
    } finally {
      setMovingId(null);
    }
  };

  const handleAdvanceStage = async (taskId: string, currentStage: WorkflowStage) => {
    const idx = STAGE_ORDER.indexOf(currentStage);
    if (idx < 0 || idx >= STAGE_ORDER.length - 1) return;
    await handleMoveToStage(taskId, STAGE_ORDER[idx + 1]);
  };

  const handleToggleDone = async (taskId: string, currentStatus: TaskStatus) => {
    const nextStatus: TaskStatus = currentStatus === 'Done' ? 'In Progress' : 'Done';
    setTogglingId(taskId);
    setErrorMsg(null);
    try {
      await setTaskStatus(taskId, nextStatus);
    } catch {
      setErrorMsg('Unable to update task status. Please try again.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleAbortTask = async (taskId: string) => {
    setAbortingId(taskId);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const event = await abortTask(taskId);
      setConfirmAbortId(null);
      setStatusNotice(
        `Aborted and shredded "${event.missionTitle}" via ${event.workerName} (${event.departmentName}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to abort and shred this task.'
      );
    } finally {
      setAbortingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Workflow
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Click any stage or task node on the live map to see who&apos;s working on it, move stages, or mark it done.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-300 font-mono tabular-nums">
            {completedCount} / {filteredTasks.length} done
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setHideCompleted((v) => !v)}
          >
            {hideCompleted ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{hideCompleted ? 'Show Completed' : 'Hide Completed'}</span>
          </Button>
          <a
            href="/COMMANDAI_GUIDE.md"
            download="COMMANDAI_GUIDE.md"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Guide (.md)</span>
          </a>
          <Button size="sm" onClick={() => setShowCreateForm((v) => !v)}>
            <Plus className="h-4 w-4" />
            <span>{showCreateForm ? 'Close Form' : 'Add Task'}</span>
          </Button>
        </div>
      </div>

      {statusNotice ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-300">
          <span>{statusNotice}</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/approvals')}
            >
              <span>Open Approval Center</span>
            </Button>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-emerald-200/80 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* View Switcher & Lightweight Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Workflow view mode"
          className="inline-flex w-fit items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1"
        >
          {(
            [
              { id: 'map', label: 'Map', icon: GitBranch },
              { id: 'list', label: 'List', icon: List },
              { id: 'board', label: 'Board', icon: Columns3 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setViewMode(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-slate-100'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:w-[240px] sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks or workers..."
              aria-label="Search workflow tasks"
              className="h-9 pl-8 text-xs"
            />
          </div>

          {projects.length > 0 ? (
            <select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-9 max-w-[220px] rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:border-[#2563EB]"
            >
              <option value="ALL">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {showCreateForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Create Workflow Task</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="task-title">Task Title</Label>
                <Input
                  id="task-title"
                  placeholder="Draft positioning brief for launch"
                  {...register('title')}
                />
                {errors.title ? (
                  <p className="text-xs text-red-400">{errors.title.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-stage">Stage</Label>
                <select
                  id="task-stage"
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                  {...register('stage')}
                >
                  {STAGE_ORDER.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-agent">Assigned Role</Label>
                <div className="flex items-center gap-2">
                  <img
                    src={getAgentAvatarUrl(selectedAgent)}
                    alt={selectedAgent}
                    className="h-9 w-9 shrink-0 rounded-full border border-slate-700 bg-slate-950 object-cover"
                  />
                  <select
                    id="task-agent"
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                    {...register('assignedAgent')}
                  >
                    {WORKFORCE_ROSTER.map((role) => (
                      <option key={role.roleKey} value={role.name}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 md:col-span-4">
                <Button type="button" variant="ghost" onClick={() => setShowCreateForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Adding...' : 'Create Task'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Default: Visual Pipeline Map */}
      {viewMode === 'map' ? (
        <WorkflowMapView
          tasks={filteredTasks}
          projects={projects}
          missions={missions}
          approvals={approvals}
          videoProjects={videoProjects}
          aiRuns={aiRuns}
          initialTaskId={initialTaskId}
          hideCompleted={hideCompleted}
          movingId={movingId}
          togglingId={togglingId}
          abortingId={abortingId}
          onToggleDone={handleToggleDone}
          onMoveToStage={handleMoveToStage}
          onAbortTask={handleAbortTask}
        />
      ) : null}

      {/* Flat List View */}
      {viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/70">
          {filteredTasks.filter((t) => (!hideCompleted ? true : t.status !== 'Done')).length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No workflow tasks match the current view.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/80 min-w-[680px]">
              {filteredTasks
                .filter((t) => (!hideCompleted ? true : t.status !== 'Done'))
                .map((task) => {
                  const isDone = task.status === 'Done';
                  const isLastStage = task.stage === 'Approval';
                  return (
                    <li
                      key={task.id}
                      className={cn(
                        'flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-slate-900/70',
                        isDone ? 'opacity-70' : ''
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <button
                          type="button"
                          aria-label={isDone ? 'Reopen task' : 'Mark task as done'}
                          disabled={togglingId === task.id}
                          onClick={() => void handleToggleDone(task.id, task.status)}
                          className="shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4 text-slate-500 hover:text-emerald-400" />
                          )}
                        </button>
                        <img
                          src={getAgentAvatarUrl(task.assignedAgent)}
                          alt={task.assignedAgent}
                          className="h-7 w-7 shrink-0 rounded-full border border-slate-700 bg-slate-900 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              'truncate text-sm font-medium',
                              isDone ? 'text-slate-400 line-through' : 'text-slate-100'
                            )}
                          >
                            {task.title}
                          </p>
                          <p className="truncate text-xs text-slate-500">{task.assignedAgent}</p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-4 text-xs">
                        <span className="w-20 text-slate-300">{task.stage}</span>
                        <span
                          className={cn(
                            'w-14 font-medium',
                            isDone
                              ? 'text-emerald-400'
                              : task.priority === 'High'
                                ? 'text-amber-400'
                                : 'text-slate-500'
                          )}
                        >
                          {isDone ? 'Done' : task.priority}
                        </span>
                        {!isLastStage && !isDone ? (
                          <button
                            type="button"
                            disabled={movingId === task.id || abortingId === task.id}
                            onClick={() => void handleAdvanceStage(task.id, task.stage)}
                            className="inline-flex items-center gap-0.5 font-medium text-[#2563EB] hover:text-blue-400 cursor-pointer disabled:opacity-50"
                          >
                            <span>{movingId === task.id ? 'Moving...' : 'Advance'}</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="w-[62px]" />
                        )}

                        {confirmAbortId === task.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={abortingId === task.id}
                              onClick={() => void handleAbortTask(task.id)}
                              className="inline-flex items-center gap-1 rounded border border-red-500/60 bg-red-950/60 px-2 py-1 font-medium text-red-200 hover:bg-red-900/60 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>{abortingId === task.id ? 'Shredding...' : 'Confirm'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={abortingId === task.id}
                              onClick={() => setConfirmAbortId(null)}
                              className="text-slate-400 hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={abortingId === task.id}
                            onClick={() => setConfirmAbortId(task.id)}
                            title="Abort & Shred Task"
                            className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/30 px-2 py-1 text-red-200 hover:border-red-400 hover:bg-red-950/60 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Abort</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </div>
      ) : null}

      {/* Optional 6-Column Kanban Board */}
      {viewMode === 'board' ? (
      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[1180px] grid-cols-6 gap-4">
          {WORKFLOW_STAGES.map((stageMeta) => {
            const allStageTasks = filteredTasks.filter((t) => t.stage === stageMeta.stage);
            const stageTasks = hideCompleted
              ? allStageTasks.filter((t) => t.status !== 'Done')
              : allStageTasks;
            const isLastStage = stageMeta.stage === 'Approval';

            return (
              <div
                key={stageMeta.stage}
                className="flex flex-col rounded-xl border border-slate-800 bg-slate-900 p-4"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-semibold text-white">{stageMeta.stage}</h3>
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {stageTasks.length}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                  {stageMeta.summary}
                </p>

                <div className="mt-4 flex-1 space-y-3">
                  {stageTasks.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/50 p-4 text-xs text-slate-500">
                      {hideCompleted && allStageTasks.length > 0
                        ? `All ${allStageTasks.length} completed.`
                        : `No tasks in ${stageMeta.stage} yet.`}
                    </div>
                  ) : (
                    stageTasks.map((task) => {
                      const isDone = task.status === 'Done';
                      const avatarUrl = getAgentAvatarUrl(task.assignedAgent);

                      return (
                        <div
                          key={task.id}
                          className={cn(
                            'rounded-lg border p-3.5 transition-colors',
                            isDone
                              ? 'border-emerald-500/35 bg-emerald-950/15'
                              : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                          )}
                        >
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              aria-label={isDone ? 'Reopen task' : 'Mark task as done'}
                              title={isDone ? 'Reopen task' : 'Mark as done'}
                              disabled={togglingId === task.id}
                              onClick={() => void handleToggleDone(task.id, task.status)}
                              className="mt-0.5 shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Circle className="h-4 w-4 text-slate-500 hover:text-emerald-400 transition-colors" />
                              )}
                            </button>
                            <p
                              className={cn(
                                'text-sm font-medium leading-snug',
                                isDone ? 'text-slate-400 line-through' : 'text-slate-100'
                              )}
                            >
                              {task.title}
                            </p>
                          </div>

                          {/* Assigned Specialist Avatar + Name */}
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <img
                                src={avatarUrl}
                                alt={task.assignedAgent}
                                className={cn(
                                  'h-7 w-7 shrink-0 rounded-full border object-cover bg-slate-900',
                                  isDone ? 'border-emerald-500/40 opacity-80' : 'border-slate-700'
                                )}
                              />
                              <span className="truncate text-xs text-slate-300">
                                {task.assignedAgent}
                              </span>
                            </div>
                            <span
                              className={cn(
                                'shrink-0 text-[11px] font-medium',
                                isDone
                                  ? 'text-emerald-400'
                                  : task.priority === 'High'
                                    ? 'text-amber-400'
                                    : 'text-slate-500'
                              )}
                            >
                              {isDone ? 'Done' : task.priority}
                            </span>
                          </div>

                          {/* Actions: Mark Done / Reopen + Advance Stage + Abort */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                            <button
                              type="button"
                              disabled={togglingId === task.id || abortingId === task.id}
                              onClick={() => void handleToggleDone(task.id, task.status)}
                              className={cn(
                                'inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50',
                                isDone
                                  ? 'text-slate-400 hover:text-white'
                                  : 'text-emerald-400 hover:text-emerald-300'
                              )}
                            >
                              {isDone ? (
                                <>
                                  <RotateCcw className="h-3 w-3" />
                                  <span>{togglingId === task.id ? 'Saving...' : 'Reopen'}</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{togglingId === task.id ? 'Saving...' : 'Mark Done'}</span>
                                </>
                              )}
                            </button>

                            <div className="flex items-center gap-2">
                              {!isLastStage && !isDone ? (
                                <button
                                  type="button"
                                  disabled={movingId === task.id || abortingId === task.id}
                                  onClick={() => void handleAdvanceStage(task.id, task.stage)}
                                  className="inline-flex items-center gap-0.5 text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <span>{movingId === task.id ? 'Moving...' : 'Advance'}</span>
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                              ) : null}

                              {confirmAbortId === task.id ? (
                                <button
                                  type="button"
                                  disabled={abortingId === task.id}
                                  onClick={() => void handleAbortTask(task.id)}
                                  className="inline-flex items-center gap-1 rounded border border-red-500/60 bg-red-950/60 px-1.5 py-0.5 text-[11px] font-medium text-red-200 hover:bg-red-900/60 cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>{abortingId === task.id ? 'Shredding...' : 'Shred'}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={abortingId === task.id}
                                  onClick={() => setConfirmAbortId(task.id)}
                                  title="Abort & Shred Task"
                                  className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/30 px-2 py-0.5 text-[11px] font-medium text-red-200 hover:border-red-400 hover:bg-red-950/60 cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Abort</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      ) : null}
    </div>
  );
}
