import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Trash2 } from 'lucide-react';
import { AbortMissionDialog } from '../components/missions/AbortMissionDialog.tsx';
import { resolveMissionDepartment } from '../packages/domains/missionAbort.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Textarea,
} from '../packages/ui/components.tsx';
import {
  MISSION_GOAL_MAX_LENGTH,
  missionSubmissionSchema,
  type MissionSubmissionInput,
} from '../packages/shared/schemas.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { useRouter } from '../packages/shared/router.tsx';
import { WORKFORCE_ROSTER } from '../packages/agents/roster.ts';
import { deriveNotifications } from '../packages/domains/index.ts';
import { formatRelativeTime, formatShortDate } from '../packages/ui/utils.ts';

export function DashboardPage() {
  const { missions, projects, tasks, aiRuns, approvals, activityLogs, productionProjects, contentCalendarItems, loading, issueMission, abortMission } = useWorkspace();
  const { navigate } = useRouter();
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedNotice, setSubmittedNotice] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pendingAbortMissionId, setPendingAbortMissionId] = React.useState<string | null>(null);
  const [aborting, setAborting] = React.useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<MissionSubmissionInput>({
    resolver: zodResolver(missionSubmissionSchema),
  });

  const goalLength = (watch('goal') ?? '').length;

  const pendingAbortMission = React.useMemo(
    () => (pendingAbortMissionId ? missions.find((m) => m.id === pendingAbortMissionId) ?? null : null),
    [missions, pendingAbortMissionId]
  );

  const pendingAbortDept = React.useMemo(
    () =>
      pendingAbortMission
        ? resolveMissionDepartment({ mission: pendingAbortMission, tasks, aiRuns })
        : null,
    [pendingAbortMission, tasks, aiRuns]
  );

  const handleConfirmAbort = async () => {
    if (!pendingAbortMission) return;
    setAborting(true);
    setSubmittedNotice(null);
    setSubmitError(null);
    try {
      const event = await abortMission(pendingAbortMission.id);
      setPendingAbortMissionId(null);
      setSubmittedNotice(
        `Aborted and shredded "${event.missionTitle}" via ${event.workerName}.`
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to abort mission.');
    } finally {
      setAborting(false);
    }
  };

  const onSubmit = async (data: MissionSubmissionInput) => {
    setSubmitting(true);
    setSubmitError(null);
    setSubmittedNotice(null);
    try {
      const created = await issueMission(data.goal);
      reset();
      setSubmittedNotice(
        `Mission routed to ${created.assignedAgent} (${created.stage}).`
      );
    } catch {
      setSubmitError('Unable to submit mission. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const notifications = React.useMemo(
    () => deriveNotifications(missions, approvals),
    [missions, approvals]
  );

  return (
    <div className="space-y-8">
      {/* Top Greeting */}
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          Welcome back.
        </h2>
        <p className="mt-1 text-base text-slate-400">Your AI Company is ready.</p>
      </div>

      {/* Large Mission Input Box */}
      <Card>
        <CardHeader>
          <CardTitle>Executive Command</CardTitle>
          <CardDescription>
            Communicate directly with your Executive Director. Describe the outcome you want delivered.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Textarea
              rows={3}
              placeholder="What would you like us to accomplish today?"
              aria-label="What would you like us to accomplish today?"
              className="min-h-[112px] text-base"
              {...register('goal')}
            />
            {errors.goal ? (
              <p className="text-xs text-red-400">{errors.goal.message}</p>
            ) : null}
            {submitError ? (
              <p className="text-xs text-red-400">{submitError}</p>
            ) : null}
            {submittedNotice ? (
              <div className="flex items-center gap-2 text-xs text-blue-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{submittedNotice}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-slate-500">
                  Example: &ldquo;Launch my recovery coaching program.&rdquo;
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    goalLength > MISSION_GOAL_MAX_LENGTH
                      ? 'text-red-400'
                      : goalLength > MISSION_GOAL_MAX_LENGTH * 0.9
                        ? 'text-amber-300'
                        : 'text-slate-500'
                  }`}
                >
                  {goalLength.toLocaleString()} / {MISSION_GOAL_MAX_LENGTH.toLocaleString()} chars
                </span>
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting Mission...' : 'Submit Mission'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Autonomous Production Strip */}
      <Card>
        <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Autonomous Content Production
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-200">
              <span>
                <span className="font-mono font-semibold text-white">
                  {loading
                    ? '—'
                    : new Set(
                        contentCalendarItems
                          .filter((c) => c.approvalState === 'APPROVED')
                          .map((c) => `${c.projectId}_${c.day}`)
                      ).size}
                </span>{' '}
                <span className="text-slate-400">approved calendar days</span>
              </span>
              <span>
                <span className="font-mono font-semibold text-white">
                  {loading
                    ? '—'
                    : productionProjects.filter((p) =>
                        ['QUEUED FOR PRODUCTION', 'IN PRODUCTION', 'AWAITING QUALITY CONTROL', 'REVISION REQUIRED'].includes(
                          p.status
                        )
                      ).length}
                </span>{' '}
                <span className="text-slate-400">active runs</span>
              </span>
              <span>
                <span className="font-mono font-semibold text-white">
                  {loading ? '—' : productionProjects.filter((p) => p.status === 'COMPLETED' || p.status === 'APPROVED FOR DELIVERY').length}
                </span>{' '}
                <span className="text-slate-400">completed / ready</span>
              </span>
              <span>
                <span className="font-mono font-semibold text-white">
                  {loading ? '—' : productionProjects.length}
                </span>{' '}
                <span className="text-slate-400">total productions</span>
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/content-calendar')}>
              Content Calendar
            </Button>
            <Button size="sm" onClick={() => navigate('/production')}>
              Production Console
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Six Dashboard Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {/* 1. Active Missions */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Active Missions</CardTitle>
                <CardDescription className="mt-1">Executive Director intake queue</CardDescription>
              </div>
              <span className="font-mono text-xl font-semibold tabular-nums text-white">
                {loading ? '—' : missions.length}
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                <div className="space-y-2">
                  <div className="h-10 rounded-lg bg-slate-800/70" />
                  <div className="h-10 rounded-lg bg-slate-800/70" />
                </div>
              ) : missions.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No missions submitted yet. Enter a mission above to initialize your first plan.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800">
                  {missions.slice(0, 3).map((m) => (
                    <li key={m.id} className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-200">{m.title}</p>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          <span className="text-[#2563EB] font-medium">{m.status}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatShortDate(m.createdAt)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={aborting}
                        onClick={() => setPendingAbortMissionId(m.id)}
                        title="Abort mission"
                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-red-500/35 bg-red-950/30 px-2 py-1 text-[11px] font-medium text-red-300 transition hover:border-red-400 hover:bg-red-950/70 hover:text-red-200 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Abort</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </div>
          <div className="border-t border-slate-800 px-6 py-3">
            <button
              type="button"
              onClick={() => navigate('/mission-control')}
              className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
            >
              Open Mission Control
            </button>
          </div>
        </Card>

        {/* 2. Projects */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Projects</CardTitle>
                <CardDescription className="mt-1">Structured company initiatives</CardDescription>
              </div>
              <span className="font-mono text-xl font-semibold tabular-nums text-white">
                {loading ? '—' : projects.length}
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                <div className="space-y-2">
                  <div className="h-10 rounded-lg bg-slate-800/70" />
                  <div className="h-10 rounded-lg bg-slate-800/70" />
                </div>
              ) : projects.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Projects are automatically generated when you submit a mission.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800">
                  {projects.slice(0, 3).map((p) => (
                    <li key={p.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-slate-200">{p.title}</p>
                        <span className="font-mono text-xs tabular-nums text-slate-400">
                          {p.progress}%
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                        <span>{p.status}</span>
                        <span aria-hidden="true">·</span>
                        <span>{p.ownerName}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </div>
          <div className="border-t border-slate-800 px-6 py-3">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
            >
              View All Projects
            </button>
          </div>
        </Card>

        {/* 3. Approvals */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Approvals</CardTitle>
                <CardDescription className="mt-1">Deliverables awaiting sign-off</CardDescription>
              </div>
              <span className="font-mono text-xl font-semibold tabular-nums text-white">
                {loading ? '—' : approvals.length}
              </span>
            </CardHeader>
            <CardContent>
              {approvals.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Nothing approved yet. QA-verified deliverables will appear here for your decision.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800">
                  {approvals.slice(0, 3).map((a) => (
                    <li key={a.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="truncate text-sm font-medium text-slate-200">{a.title}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {a.deliverableType} · {a.status}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </div>
          <div className="border-t border-slate-800 px-6 py-3">
            <button
              type="button"
              onClick={() => navigate('/approvals')}
              className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
            >
              Open Approval Center
            </button>
          </div>
        </Card>

        {/* 4. AI Workforce */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>AI Workforce</CardTitle>
                <CardDescription className="mt-1">Executive & specialist roster</CardDescription>
              </div>
              <span className="font-mono text-xl font-semibold tabular-nums text-white">
                {WORKFORCE_ROSTER.length}
              </span>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-slate-800">
                {WORKFORCE_ROSTER.slice(0, 4).map((role) => (
                  <li key={role.roleKey} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-medium text-slate-200">{role.name}</p>
                      <p className="text-xs text-slate-500">{role.department}</p>
                    </div>
                    <span className="text-xs text-slate-400">{role.defaultAvailability}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </div>
          <div className="border-t border-slate-800 px-6 py-3">
            <button
              type="button"
              onClick={() => navigate('/workforce')}
              className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
            >
              View All 11 Roles
            </button>
          </div>
        </Card>

        {/* 5. Notifications */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Notifications</CardTitle>
                <CardDescription className="mt-1">Executive updates & alerts</CardDescription>
              </div>
              <span className="font-mono text-xl font-semibold tabular-nums text-white">
                {notifications.length}
              </span>
            </CardHeader>
            <CardContent>
              {notifications.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No new notifications. Executive updates appear here when missions progress.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800">
                  {notifications.slice(0, 3).map((n) => (
                    <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="truncate text-sm font-medium text-slate-200">{n.title}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {n.detail} · {formatRelativeTime(n.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </div>
          <div className="border-t border-slate-800 px-6 py-3">
            <button
              type="button"
              onClick={() => navigate('/workflow')}
              className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
            >
              Inspect Workflow
            </button>
          </div>
        </Card>

        {/* 6. Recent Activity */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Recent Activity</CardTitle>
                <CardDescription className="mt-1">Operational audit log</CardDescription>
              </div>
              <span className="font-mono text-xl font-semibold tabular-nums text-white">
                {loading ? '—' : activityLogs.length}
              </span>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-2">
                  <div className="h-10 rounded-lg bg-slate-800/70" />
                  <div className="h-10 rounded-lg bg-slate-800/70" />
                </div>
              ) : activityLogs.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Activity history will populate as missions, tasks, and settings are recorded.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800">
                  {activityLogs.slice(0, 3).map((log) => (
                    <li key={log.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="truncate text-sm font-medium text-slate-200">{log.action}</p>
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {log.description} · {formatRelativeTime(log.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </div>
          <div className="border-t border-slate-800 px-6 py-3">
            <button
              type="button"
              onClick={() => navigate('/analytics')}
              className="text-xs font-medium text-[#2563EB] hover:text-blue-400 transition-colors cursor-pointer"
            >
              View Analytics
            </button>
          </div>
        </Card>
      </div>

      {pendingAbortMission && pendingAbortDept ? (
        <AbortMissionDialog
          mission={pendingAbortMission}
          department={pendingAbortDept}
          linkedProjectsCount={projects.filter((p) => p.missionId === pendingAbortMission.id).length}
          linkedTasksCount={tasks.filter((t) => t.missionId === pendingAbortMission.id).length}
          linkedRunsCount={aiRuns.filter((r) => r.missionId === pendingAbortMission.id).length}
          busy={aborting}
          onCancel={() => setPendingAbortMissionId(null)}
          onConfirm={() => void handleConfirmAbort()}
        />
      ) : null}
    </div>
  );
}
