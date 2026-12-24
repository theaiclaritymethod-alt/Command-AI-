import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../packages/ui/components.tsx';
import { computeAnalyticsSnapshot } from '../packages/domains/index.ts';
import { WORKFLOW_STAGES } from '../packages/workflow/stages.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';

export function AnalyticsPage() {
  const { missions, projects, tasks, approvals, activityLogs } = useWorkspace();

  const snapshot = computeAnalyticsSnapshot({
    missions,
    projects,
    tasks,
    approvals,
    activityLogs,
  });

  const kpis = [
    { label: 'Missions Issued', value: snapshot.totalMissions },
    { label: 'Active Projects', value: snapshot.activeProjects },
    { label: 'Average Progress', value: `${snapshot.averageProgress}%` },
    { label: 'Workflow Tasks', value: snapshot.totalTasks },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Analytics
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Operational metrics derived directly from your persisted missions, projects, and workflow tasks.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-6">
              <p className="text-xs text-slate-400">{kpi.label}</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
                {kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Stage Distribution</CardTitle>
            <CardDescription>Current task allocation across all six workflow stages</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {WORKFLOW_STAGES.map((stageMeta) => {
              const count = tasks.filter((t) => t.stage === stageMeta.stage).length;
              const pct = tasks.length === 0 ? 0 : Math.round((count / tasks.length) * 100);
              return (
                <div key={stageMeta.stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{stageMeta.stage}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {count} tasks ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Governance & Audit Summary</CardTitle>
            <CardDescription>Approval throughput and recorded system actions</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-slate-800 text-sm">
            <div className="flex items-center justify-between py-3 first:pt-0">
              <span className="text-slate-400">Missions in Planning</span>
              <span className="font-mono tabular-nums text-white">{snapshot.planningMissions}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-400">Pending Approvals</span>
              <span className="font-mono tabular-nums text-white">{snapshot.pendingApprovals}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-400">Approved Deliverables</span>
              <span className="font-mono tabular-nums text-white">{snapshot.approvedDeliverables}</span>
            </div>
            <div className="flex items-center justify-between py-3 last:pb-0">
              <span className="text-slate-400">Recorded Audit Events</span>
              <span className="font-mono tabular-nums text-white">{snapshot.recentEventsCount}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
