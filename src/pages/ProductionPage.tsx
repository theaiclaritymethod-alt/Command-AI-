import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  Cpu,
  Download,
  FileText,
  Film,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  getProjectBeatImages,
  getProjectVoiceover,
  subscribeMediaUpdates,
  type StoredBeatImage,
  type StoredProjectVoiceover,
} from '../packages/database/mediaStore.ts';
import { sanitizeFirestoreId } from '../packages/database/productionRepository.ts';
import { downloadTextFile } from '../components/video-studio/stitcherUtils.ts';
import {
  BUILTIN_PRODUCTION_SKILLS,
  buildSkillRegistry,
  VISUAL_STYLE_PRESETS,
} from '../packages/production/skills.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import type {
  AutonomyCheckpointSettings,
  ProductionSkillDefinition,
  ProductionWorkOrderRecord,
} from '../packages/shared/types.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Textarea,
} from '../packages/ui/components.tsx';
import { cn } from '../packages/ui/utils.ts';

type ProductionTab = 'orders' | 'creative' | 'deliverables' | 'qc' | 'report' | 'settings';

function statusTone(status: string): string {
  switch (status) {
    case 'COMPLETED':
    case 'APPROVED':
    case 'DELIVERED':
    case 'PASS':
    case 'RETRIEVED':
    case 'QC_PASSED':
      return 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300';
    case 'IN PRODUCTION':
    case 'IN PROGRESS':
    case 'ASSIGNED':
    case 'QC REVIEW':
    case 'SUBMITTED':
    case 'ACCEPTED':
    case 'GENERATED':
      return 'border-blue-500/40 bg-blue-950/35 text-blue-300';
    case 'APPROVED FOR DELIVERY':
    case 'PASS WITH WARNINGS':
    case 'AWAITING CHECKPOINT':
    case 'AWAITING QUALITY CONTROL':
    case 'REVISION REQUIRED':
      return 'border-amber-500/40 bg-amber-950/35 text-amber-300';
    case 'FAILED':
    case 'REJECTED':
    case 'BLOCKED':
    case 'FAIL':
      return 'border-red-500/40 bg-red-950/35 text-red-300';
    default:
      return 'border-slate-700 bg-slate-900 text-slate-300';
  }
}

export function ProductionPage() {
  const { navigate, searchParams } = useRouter();
  const {
    projects,
    contentCalendarItems,
    productionProjects,
    productionWorkOrders,
    productionApiJobs,
    autonomySettings,
    runningProductionIds,
    createAndStartProduction,
    runOrResumeProduction,
    pauseProductionRun,
    overrideWorkOrderQc,
    removeProductionProject,
    saveAutonomySettings,
    loading,
  } = useWorkspace();

  const initialProjParam = searchParams.get('projectId') || '';
  const [selectedId, setSelectedId] = React.useState<string>(initialProjParam);
  const [activeTab, setActiveTab] = React.useState<ProductionTab>('orders');
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [selectedDayKey, setSelectedDayKey] = React.useState<string>('');
  const [launchVisualStyle, setLaunchVisualStyle] = React.useState<string>(
    autonomySettings.defaultVisualStyle || 'Photorealistic human actors'
  );

  const [overrideOrder, setOverrideOrder] = React.useState<ProductionWorkOrderRecord | null>(null);
  const [overrideReason, setOverrideReason] = React.useState('');

  const [settingsDraft, setSettingsDraft] = React.useState<
    Omit<AutonomyCheckpointSettings, 'ownerId' | 'updatedAt'>
  >({
    requireInitialCreativeDirection: autonomySettings.requireInitialCreativeDirection,
    requireBriefChangesApproval: autonomySettings.requireBriefChangesApproval,
    requireExpensiveApiApproval: autonomySettings.requireExpensiveApiApproval,
    requireFinalPublicationApproval: autonomySettings.requireFinalPublicationApproval,
    requireCriticalQcOverride: autonomySettings.requireCriticalQcOverride,
    defaultVisualStyle: autonomySettings.defaultVisualStyle,
    maxConcurrentTasks: autonomySettings.maxConcurrentTasks,
    maxRevisionsPerOrder: autonomySettings.maxRevisionsPerOrder,
    customSkillsJson: autonomySettings.customSkillsJson,
  });

  const [newSkillName, setNewSkillName] = React.useState('');
  const [newSkillDept, setNewSkillDept] = React.useState('Visual');
  const [newSkillGuide, setNewSkillGuide] = React.useState('');

  const [beatImages, setBeatImages] = React.useState<Record<string, StoredBeatImage>>({});
  const [voiceover, setVoiceover] = React.useState<StoredProjectVoiceover | null>(null);

  React.useEffect(() => {
    setSettingsDraft({
      requireInitialCreativeDirection: autonomySettings.requireInitialCreativeDirection,
      requireBriefChangesApproval: autonomySettings.requireBriefChangesApproval,
      requireExpensiveApiApproval: autonomySettings.requireExpensiveApiApproval,
      requireFinalPublicationApproval: autonomySettings.requireFinalPublicationApproval,
      requireCriticalQcOverride: autonomySettings.requireCriticalQcOverride,
      defaultVisualStyle: autonomySettings.defaultVisualStyle,
      maxConcurrentTasks: autonomySettings.maxConcurrentTasks,
      maxRevisionsPerOrder: autonomySettings.maxRevisionsPerOrder,
      customSkillsJson: autonomySettings.customSkillsJson,
    });
    setLaunchVisualStyle(autonomySettings.defaultVisualStyle || 'Photorealistic human actors');
  }, [autonomySettings]);

  React.useEffect(() => {
    if (initialProjParam && productionProjects.some((p) => p.id === initialProjParam)) {
      setSelectedId(initialProjParam);
      return;
    }
    if (!selectedId && productionProjects.length > 0) {
      setSelectedId(productionProjects[0].id);
    } else if (selectedId && !productionProjects.some((p) => p.id === selectedId)) {
      setSelectedId(productionProjects[0]?.id ?? '');
    }
  }, [initialProjParam, productionProjects, selectedId]);

  const activeProject = React.useMemo(
    () => productionProjects.find((p) => p.id === selectedId) ?? productionProjects[0] ?? null,
    [productionProjects, selectedId]
  );

  const projectOrders = React.useMemo(
    () =>
      activeProject
        ? productionWorkOrders.filter((o) => o.productionProjectId === activeProject.id)
        : [],
    [productionWorkOrders, activeProject]
  );

  const projectJobs = React.useMemo(
    () =>
      activeProject
        ? productionApiJobs.filter((j) => j.productionProjectId === activeProject.id)
        : [],
    [productionApiJobs, activeProject]
  );

  const isRunning = activeProject ? runningProductionIds.includes(activeProject.id) : false;

  const projectMap = React.useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.title));
    return map;
  }, [projects]);

  const approvedCalendarDays = React.useMemo(() => {
    const grouped = new Map<
      string,
      { key: string; projectId: string; projectTitle: string; day: number; theme: string; approvedCount: number; visualStyle?: string }
    >();
    for (const item of contentCalendarItems) {
      if (item.approvalState !== 'APPROVED') continue;
      const key = `${item.projectId}::${item.day}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.approvedCount += 1;
      } else {
        grouped.set(key, {
          key,
          projectId: item.projectId,
          projectTitle: projectMap.get(item.projectId) || 'Project',
          day: item.day,
          theme: item.theme,
          approvedCount: 1,
          visualStyle: item.visualStyle,
        });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => a.day - b.day);
  }, [contentCalendarItems, projectMap]);

  React.useEffect(() => {
    if (!selectedDayKey && approvedCalendarDays.length > 0) {
      setSelectedDayKey(approvedCalendarDays[0].key);
    }
  }, [approvedCalendarDays, selectedDayKey]);

  const refreshMedia = React.useCallback(async () => {
    if (!activeProject) {
      setBeatImages({});
      setVoiceover(null);
      return;
    }
    const vidId = activeProject.videoProjectId || sanitizeFirestoreId(`vid_${activeProject.id}`);
    const [imgs, vo] = await Promise.all([
      getProjectBeatImages(vidId),
      getProjectVoiceover(vidId),
    ]);
    setBeatImages(imgs);
    setVoiceover(vo);
  }, [activeProject]);

  React.useEffect(() => {
    void refreshMedia();
    return subscribeMediaUpdates(() => {
      void refreshMedia();
    });
  }, [refreshMedia]);

  const skillRegistry = React.useMemo(
    () => buildSkillRegistry(settingsDraft.customSkillsJson),
    [settingsDraft.customSkillsJson]
  );

  const awaitingCheckpoints = projectOrders.filter((o) => o.status === 'AWAITING CHECKPOINT');
  const failedOrRejectedOrders = projectOrders.filter(
    (o) => o.status === 'FAILED' || o.status === 'REJECTED' || o.status === 'BLOCKED'
  );
  const completedCount = projectOrders.filter(
    (o) => o.status === 'APPROVED' || o.status === 'DELIVERED'
  ).length;

  const handleLaunchSelectedDay = async () => {
    const entry = approvedCalendarDays.find((d) => d.key === selectedDayKey);
    if (!entry) return;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const prodId = await createAndStartProduction({
        calendarProjectId: entry.projectId,
        calendarProjectTitle: entry.projectTitle,
        day: entry.day,
        visualStyleOverride: launchVisualStyle,
        autoRun: true,
      });
      setSelectedId(prodId);
      setFeedback(`Launched autonomous production for Day ${entry.day}: "${entry.theme}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start production.');
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async (options?: {
    clearedCheckpoints?: string[];
    retryOnlyFailed?: boolean;
    targetOrderIds?: string[];
  }) => {
    if (!activeProject) return;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await runOrResumeProduction(activeProject.id, options);
      setFeedback('Orchestrator run completed checkpoint/pass.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Orchestrator run failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !overrideOrder || !overrideReason.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await overrideWorkOrderQc(activeProject.id, overrideOrder.id, overrideReason.trim());
      setOverrideOrder(null);
      setOverrideReason('');
      setFeedback(`Human QC override applied to ${overrideOrder.orderKey}. Click "Retry Failed Only" or "Run" to finish downstream steps.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'QC override failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await saveAutonomySettings(settingsDraft);
      setFeedback('Saved Autonomy Checkpoints, Visual Style defaults, and Custom Skills.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save autonomy settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomSkill = () => {
    if (!newSkillName.trim() || !newSkillGuide.trim()) return;
    let existing: ProductionSkillDefinition[] = [];
    try {
      const parsed = JSON.parse(settingsDraft.customSkillsJson || '[]');
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
    const id = `custom_${newSkillName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const nextSkill: ProductionSkillDefinition = {
      id,
      name: newSkillName.trim(),
      department: newSkillDept,
      defaultAgent: 'Executive Director',
      summary: newSkillGuide.trim().slice(0, 120),
      executionGuidelines: [newSkillGuide.trim()],
      qualityChecklist: ['Output aligns with custom skill directive and brief.'],
      isBuiltin: false,
    };
    setSettingsDraft((prev) => ({
      ...prev,
      customSkillsJson: JSON.stringify([...existing.filter((s) => s.id !== id), nextSkill], null, 2),
    }));
    setNewSkillName('');
    setNewSkillGuide('');
  };

  const tabs: Array<{ id: ProductionTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'orders', label: 'Workflow DAG & Orders', icon: Layers },
    { id: 'creative', label: 'Brief, Script & Shotlist', icon: FileText },
    { id: 'deliverables', label: 'Deliverables & Captions', icon: Film },
    { id: 'qc', label: 'QC, Revisions & API Jobs', icon: ShieldCheck },
    { id: 'report', label: 'Executive Report', icon: Sparkles },
    { id: 'settings', label: 'Skills & Checkpoints', icon: Sliders },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Autonomous Production Pipeline
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Central dependency-aware orchestrator converting approved calendar entries into creative briefs, shotlists, assets, QC, and final deliverables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/content-calendar')}>
            <span>Content Calendar</span>
          </Button>
          {approvedCalendarDays.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 p-1.5">
              <select
                aria-label="Approved calendar day to produce"
                value={selectedDayKey}
                onChange={(e) => setSelectedDayKey(e.target.value)}
                className="h-8 rounded border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100"
              >
                {approvedCalendarDays.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.projectTitle} · Day {d.day}: {d.theme.slice(0, 32)} ({d.approvedCount} scenes)
                  </option>
                ))}
              </select>
              <select
                aria-label="Visual production style"
                value={launchVisualStyle}
                onChange={(e) => setLaunchVisualStyle(e.target.value)}
                className="h-8 rounded border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100"
              >
                {VISUAL_STYLE_PRESETS.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={busy} onClick={() => void handleLaunchSelectedDay()}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                <span>Launch Approved Day</span>
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => navigate('/content-calendar')}>
              <span>Approve Entries in Calendar First</span>
            </Button>
          )}
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-400 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-red-400 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-800 bg-slate-900" />
      ) : productionProjects.length === 0 ? (
        <EmptyState
          title="No production projects queued yet"
          description="Mark a Content Calendar day as APPROVED and launch it to generate a Creative Brief, Script, Character Bible, 18-field Shotlist, and departmental work orders."
          action={
            <Button onClick={() => navigate('/content-calendar')}>
              <span>Go to Content Calendar</span>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            {productionProjects.slice(0, 8).map((proj) => {
              const pOrders = productionWorkOrders.filter((o) => o.productionProjectId === proj.id);
              const done = pOrders.filter(
                (o) => o.status === 'APPROVED' || o.status === 'DELIVERED'
              ).length;
              const pct = pOrders.length > 0 ? Math.round((done / pOrders.length) * 100) : 0;
              const active = activeProject?.id === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setSelectedId(proj.id)}
                  className={cn(
                    'rounded-xl border p-4 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-[#2563EB] bg-[#2563EB]/10'
                      : 'border-slate-800 bg-slate-900 hover:border-slate-700'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('border px-1.5 py-0.5 font-mono text-[10px] uppercase', statusTone(proj.status))}>
                      {proj.status}
                    </span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {done}/{pOrders.length}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-white">{proj.title}</p>
                  <p className="mt-1 truncate text-[11px] text-slate-400">
                    Style: {proj.visualStyle} · Day {proj.calendarDay}
                  </p>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden bg-slate-800">
                    <div className="h-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>

          {activeProject ? (
            <div className="space-y-4">
              <Card>
                <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('border px-2 py-0.5 font-mono text-[11px] uppercase', statusTone(activeProject.status))}>
                        {activeProject.status}
                      </span>
                      <span className="border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300">
                        Visual Style: {activeProject.visualStyle}
                      </span>
                      <span className="border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        {activeProject.platform}
                      </span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {completedCount}/{projectOrders.length} work orders done
                      </span>
                    </div>
                    <h3 className="truncate font-display text-lg font-semibold text-white">
                      {activeProject.title}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Audience: {activeProject.targetAudience} · Publish Target: {activeProject.publishDate} · Skills: {activeProject.skillsApplied.length} active
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isRunning ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => pauseProductionRun(activeProject.id)}
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause After Current Step</span>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleResume()}
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{completedCount === 0 ? 'Start Orchestrator' : 'Resume Pipeline'}</span>
                      </Button>
                    )}

                    {failedOrRejectedOrders.length > 0 && !isRunning ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void handleResume({ retryOnlyFailed: true })}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Retry Failed Only</span>
                      </Button>
                    ) : null}

                    {activeProject.videoProjectId ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          navigate(
                            `/video-studio?tab=stitch&projectId=${encodeURIComponent(activeProject.videoProjectId!)}`
                          )
                        }
                      >
                        <Clapperboard className="h-3.5 w-3.5" />
                        <span>Open Video Studio</span>
                      </Button>
                    ) : null}

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || isRunning}
                      onClick={() => {
                        setBusy(true);
                        void removeProductionProject(activeProject.id)
                          .then(() => setFeedback('Removed production project.'))
                          .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Delete failed.'))
                          .finally(() => setBusy(false));
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {awaitingCheckpoints.length > 0 ? (
                <Card className="border-amber-500/40 bg-amber-950/20">
                  <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                        Human Autonomy Checkpoint Required
                      </p>
                      <p className="text-xs text-amber-100">
                        {awaitingCheckpoints[0].error || awaitingCheckpoints[0].description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        disabled={busy || isRunning}
                        onClick={() =>
                          void handleResume({
                            clearedCheckpoints: [
                              'initial_creative_direction',
                              'expensive_api_call',
                              'final_publication',
                            ],
                          })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve Checkpoint & Continue</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              <div className="flex flex-wrap items-center gap-1 border-b border-slate-800 pb-2">
                {tabs.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeTab === 'orders' ? (
                <Card className="overflow-hidden">
                  <CardHeader className="border-b border-slate-800">
                    <CardTitle>Department Work Orders & Dependency Execution</CardTitle>
                    <CardDescription>
                      Independent tasks execute concurrently; dependent tasks remain queued/blocked until upstream deliverables pass Quality Control.
                    </CardDescription>
                  </CardHeader>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          <th className="px-3 py-3">Order</th>
                          <th className="px-3 py-3">Department / Agent</th>
                          <th className="px-3 py-3">Skill</th>
                          <th className="px-3 py-3">Dependencies</th>
                          <th className="px-3 py-3">Status</th>
                          <th className="px-3 py-3">Att / Rev</th>
                          <th className="px-3 py-3">Output References</th>
                          <th className="px-3 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {projectOrders.map((o) => {
                          const canRetry =
                            !isRunning &&
                            (o.status === 'FAILED' || o.status === 'REJECTED' || o.status === 'BLOCKED');
                          const canOverride =
                            !isRunning &&
                            (o.status === 'REJECTED' || o.status === 'FAILED') &&
                            o.outputRefs.length > 0;
                          return (
                            <tr key={o.id} className="align-top hover:bg-slate-900/50">
                              <td className="px-3 py-3">
                                <p className="font-mono font-semibold text-white">{o.orderKey}</p>
                                <p className="mt-0.5 text-[11px] text-slate-400 max-w-[240px]">
                                  {o.description}
                                </p>
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <p className="font-medium text-slate-200">{o.department}</p>
                                <p className="text-[11px] text-slate-400">{o.agent}</p>
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap font-mono text-[11px] text-slate-300">
                                {o.skillId}
                              </td>
                              <td className="px-3 py-3 font-mono text-[11px] text-slate-400">
                                {o.dependsOn.length === 0
                                  ? 'Root'
                                  : o.dependsOn
                                      .map((d) => d.replace(`${activeProject.id}_`, ''))
                                      .join(', ')}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <span className={cn('inline-block border px-2 py-0.5 font-mono text-[10px]', statusTone(o.status))}>
                                  {o.status}
                                </span>
                                {o.qc ? (
                                  <p className="mt-1 font-mono text-[10px] text-slate-400">
                                    QC: {o.qc.verdict} ({o.qc.score ?? 0})
                                  </p>
                                ) : null}
                                {o.error ? (
                                  <p className="mt-1 max-w-[220px] text-[11px] text-amber-300">
                                    {o.error}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap font-mono text-slate-300 tabular-nums">
                                {o.attempts} / r{o.revision}
                              </td>
                              <td className="px-3 py-3 font-mono text-[11px] text-slate-300">
                                {o.outputRefs.length === 0 ? (
                                  <span className="text-slate-600">None yet</span>
                                ) : (
                                  <ul className="space-y-0.5">
                                    {o.outputRefs.map((r, i) => (
                                      <li key={i} className="truncate max-w-[220px]" title={r}>
                                        {r}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right whitespace-nowrap space-x-1">
                                {canRetry ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleResume({
                                        retryOnlyFailed: true,
                                        targetOrderIds: [o.id],
                                      })
                                    }
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    <span>Retry</span>
                                  </Button>
                                ) : null}
                                {canOverride ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => {
                                      setOverrideOrder(o);
                                      setOverrideReason('');
                                    }}
                                  >
                                    <ShieldAlert className="h-3 w-3 text-amber-400" />
                                    <span>QC Override</span>
                                  </Button>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ) : null}

              {activeTab === 'creative' ? (
                <div className="space-y-4">
                  {activeProject.creativeBrief ? (
                    <Card>
                      <CardHeader>
                        <CardTitle>Creative Brief</CardTitle>
                        <CardDescription>
                          Locked visual style: {activeProject.creativeBrief.visualStyle}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Creative Concept</p>
                          <p className="mt-1 text-slate-200 leading-relaxed">{activeProject.creativeBrief.creativeConcept}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Objective</p>
                          <p className="mt-1 text-slate-200 leading-relaxed">{activeProject.creativeBrief.objective}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Target Audience & Emotion</p>
                          <p className="mt-1 text-slate-200">
                            {activeProject.creativeBrief.targetAudience} — {activeProject.creativeBrief.intendedEmotionalResponse}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Required Messaging & CTA</p>
                          <p className="mt-1 text-slate-200">
                            {activeProject.creativeBrief.requiredMessaging} | CTA: {activeProject.creativeBrief.callToAction}
                          </p>
                        </div>
                        <div className="md:col-span-2">
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Visual Direction & Brand Guidelines</p>
                          <p className="mt-1 text-slate-300">
                            {activeProject.creativeBrief.visualDirection} — {activeProject.creativeBrief.brandGuidelines}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null}

                  {activeProject.script ? (
                    <Card>
                      <CardHeader>
                        <CardTitle>Script ({activeProject.script.estimatedDurationSec}s)</CardTitle>
                        <CardDescription>Opening Hook: {activeProject.script.openingHook}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3 text-xs">
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Narrative Arc</p>
                          <p className="mt-1 text-slate-200">{activeProject.script.narrative}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Dialogue / Voiceover Narration</p>
                          <p className="mt-1 whitespace-pre-wrap rounded border border-slate-800 bg-slate-950 p-3 text-slate-200">
                            {activeProject.script.dialogueOrNarration}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 uppercase tracking-wider text-[10px]">Call To Action</p>
                          <p className="mt-1 text-blue-300 font-medium">{activeProject.script.callToAction}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null}

                  {activeProject.characterBible.length > 0 ? (
                    <Card>
                      <CardHeader>
                        <CardTitle>Character Bible & Continuity</CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                        {activeProject.characterBible.map((ch) => {
                          const refImg = beatImages[`char_${ch.characterId}`];
                          return (
                            <div key={ch.characterId} className="rounded-lg border border-slate-800 bg-slate-950 p-4 space-y-2">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="font-semibold text-white">{ch.identity}</p>
                                  <p className="font-mono text-[10px] text-slate-500">{ch.characterId}</p>
                                </div>
                                {refImg?.dataUrl ? (
                                  <img src={refImg.dataUrl} alt={ch.identity} className="h-16 w-16 rounded border border-slate-700 object-cover" />
                                ) : null}
                              </div>
                              <p className="text-slate-300"><strong>Appearance:</strong> {ch.physicalAppearance}</p>
                              <p className="text-slate-300"><strong>Wardrobe:</strong> {ch.clothing}</p>
                              <p className="text-slate-300"><strong>Voice & Personality:</strong> {ch.voiceCharacteristics} — {ch.personality}</p>
                              <p className="text-slate-400"><strong>Continuity:</strong> {ch.continuityRequirements}</p>
                            </div>
                          );
                        })}
                      </CardContent>
                    </Card>
                  ) : null}

                  <Card className="overflow-hidden">
                    <CardHeader>
                      <CardTitle>Structured Shotlist ({activeProject.shotlist.length} Shots)</CardTitle>
                      <CardDescription>Full 18-field production specification consumed by Visual, Video Studio, Audio, and Post-Production.</CardDescription>
                    </CardHeader>
                    <div className="divide-y divide-slate-800">
                      {activeProject.shotlist.map((shot) => (
                        <div key={shot.shotId} className="p-4 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-blue-300">
                              {shot.shotId} · Scene {shot.sceneNumber} / Shot {shot.shotNumber}
                            </span>
                            <span className="font-mono text-slate-400">
                              {shot.sceneDurationSec}s · {shot.cameraAngle} · {shot.cameraDistance} · {shot.cameraMovement}
                            </span>
                          </div>
                          <p className="text-slate-200">{shot.sceneDescription}</p>
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-3 text-[11px] text-slate-400">
                            <div><strong>Positioning:</strong> {shot.characterPositioning}</div>
                            <div><strong>Expression:</strong> {shot.facialExpressions}</div>
                            <div><strong>Motion:</strong> {shot.bodyMovements}</div>
                            <div><strong>Lighting:</strong> {shot.lighting}</div>
                            <div><strong>Environment:</strong> {shot.environment}</div>
                            <div><strong>SFX:</strong> {shot.soundEffects}</div>
                          </div>
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 text-[11px]">
                            <div className="rounded border border-slate-800 bg-slate-950 p-2.5 text-slate-300">
                              <strong className="text-slate-400 block mb-1">Image Prompt ({shot.visualStyle}):</strong>
                              {shot.imageGenerationPrompt}
                            </div>
                            <div className="rounded border border-slate-800 bg-slate-950 p-2.5 text-slate-300">
                              <strong className="text-slate-400 block mb-1">Video Motion Prompt:</strong>
                              {shot.videoGenerationPrompt}
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            <strong>Dialogue:</strong> {shot.dialogue || 'Instrumental / silent'} · <strong>Continuity:</strong> {shot.continuityInstructions}
                          </p>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              ) : null}

              {activeTab === 'deliverables' ? (
                <div className="space-y-4">
                  <Card className="border-slate-700 bg-slate-900">
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="font-semibold text-white">External Publishing Governance: Manual Approval Required</p>
                        <p className="text-slate-400">
                          Status: {activeProject.finalPackage?.externalPublishState ?? 'NOT_PUBLISHED'}. Completed assets stay staged locally & in Video Studio until you publish manually.
                        </p>
                      </div>
                      {activeProject.finalPackage ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadTextFile(
                              `${activeProject.id}_deliverable_package.json`,
                              JSON.stringify(activeProject.finalPackage, null, 2),
                              'application/json'
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download Final Bundle JSON</span>
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Produced Visuals & Audio Previews</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {voiceover?.dataUrl ? (
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-white">Master Voiceover Narration ({voiceover.voice})</span>
                            <span className="font-mono text-slate-400">{voiceover.modelUsed}</span>
                          </div>
                          <audio controls src={voiceover.dataUrl} className="w-full" />
                        </div>
                      ) : null}

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {Object.entries(beatImages).map(([key, img]) => (
                          <div key={key} className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
                            <img src={img.dataUrl} alt={key} className="h-44 w-full object-cover" />
                            <div className="p-3 text-xs space-y-1">
                              <p className="font-mono font-semibold text-white">{key}</p>
                              <p className="font-mono text-[10px] text-slate-400">{img.modelUsed}</p>
                            </div>
                          </div>
                        ))}
                        {Object.keys(beatImages).length === 0 ? (
                          <p className="text-xs text-slate-400">No generated images in browser media vault yet. Start the pipeline to generate visuals.</p>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>

                  {activeProject.finalPackage ? (
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                          <CardTitle>Captions (SRT / WebVTT) & Timeline Manifest</CardTitle>
                          <CardDescription>{activeProject.finalPackage.assets.length} registered deliverables</CardDescription>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadTextFile(
                              `${activeProject.id}_captions.srt`,
                              activeProject.finalPackage!.srtCaptions,
                              'text/plain'
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download SRT</span>
                        </Button>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                        <div>
                          <p className="text-slate-500 uppercase text-[10px] mb-1">SRT Subtitle Track</p>
                          <pre className="max-h-56 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-slate-300">
                            {activeProject.finalPackage.srtCaptions}
                          </pre>
                        </div>
                        <div>
                          <p className="text-slate-500 uppercase text-[10px] mb-1">Platform Copy & CTA</p>
                          <pre className="max-h-56 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 whitespace-pre-wrap text-xs text-slate-200">
                            {activeProject.finalPackage.platformCopy}
                          </pre>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null}
                </div>
              ) : null}

              {activeTab === 'qc' ? (
                <div className="space-y-4">
                  {activeProject.qcSummary ? (
                    <Card>
                      <CardHeader>
                        <CardTitle>Holistic Quality Control Summary</CardTitle>
                        <CardDescription>
                          Verdict: {activeProject.qcSummary.verdict} · Score: {activeProject.qcSummary.score}/100
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs">
                        <p className="text-slate-200">{activeProject.qcSummary.summary}</p>
                        {activeProject.qcSummary.warnings.map((w, i) => (
                          <p key={i} className="text-amber-300">Warning: {w}</p>
                        ))}
                        {activeProject.qcSummary.notes.map((n, i) => (
                          <p key={i} className="text-slate-400">• {n}</p>
                        ))}
                      </CardContent>
                    </Card>
                  ) : null}

                  <Card>
                    <CardHeader>
                      <CardTitle>Revision History & Previous Asset Versions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      {projectOrders.filter((o) => o.previousVersions.length > 0).length === 0 ? (
                        <p className="text-slate-400">No rejected revisions recorded on this project yet.</p>
                      ) : (
                        projectOrders
                          .filter((o) => o.previousVersions.length > 0)
                          .map((o) => (
                            <div key={o.id} className="rounded border border-slate-800 bg-slate-950 p-3 space-y-1">
                              <p className="font-mono font-semibold text-white">
                                {o.orderKey} (Revision {o.revision})
                              </p>
                              <p className="text-slate-400">
                                Current: {o.outputRefs.join(', ') || 'Pending'}
                              </p>
                              <p className="text-amber-300">
                                Previous versions preserved: {o.previousVersions.map((v) => v.join(' | ')).join(' -> ')}
                              </p>
                            </div>
                          ))
                      )}
                    </CardContent>
                  </Card>

                  <Card className="overflow-hidden">
                    <CardHeader>
                      <CardTitle>Idempotent API Job Ledger</CardTitle>
                      <CardDescription>Tracks SUBMITTED → ACCEPTED → GENERATED → RETRIEVED → QC_PASSED to prevent duplicate paid calls.</CardDescription>
                    </CardHeader>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 bg-slate-950 text-[10px] uppercase tracking-wider text-slate-400">
                            <th className="px-3 py-2.5">Idempotency Key</th>
                            <th className="px-3 py-2.5">Operation</th>
                            <th className="px-3 py-2.5">Provider / Model</th>
                            <th className="px-3 py-2.5">Tier</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5">Provider Job ID</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {projectJobs.map((j) => (
                            <tr key={j.id}>
                              <td className="px-3 py-2.5 font-mono text-[11px] text-slate-300">{j.idempotencyKey}</td>
                              <td className="px-3 py-2.5 text-slate-200">{j.operation}</td>
                              <td className="px-3 py-2.5 font-mono text-[11px] text-slate-400">{j.provider} / {j.model}</td>
                              <td className="px-3 py-2.5 text-slate-300">{j.costTier}</td>
                              <td className="px-3 py-2.5">
                                <span className={cn('border px-1.5 py-0.5 font-mono text-[10px]', statusTone(j.status))}>
                                  {j.status}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[11px] text-slate-400">{j.providerJobId || '—'}</td>
                            </tr>
                          ))}
                          {projectJobs.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                                No external media API jobs logged for this project yet.
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </div>
              ) : null}

              {activeTab === 'report' ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Executive Director Production Report</CardTitle>
                    <CardDescription>Automated completion, QC, and operational recommendations summary.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    {activeProject.executiveReport ? (
                      <>
                        <p className="text-sm text-slate-100 leading-relaxed">
                          {activeProject.executiveReport.executiveSummary}
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded border border-slate-800 bg-slate-950 p-3">
                            <p className="text-slate-500 uppercase text-[10px]">Deliverables</p>
                            <p className="mt-1 font-mono text-lg text-white">
                              {activeProject.executiveReport.deliverablesCompleted}/{activeProject.executiveReport.deliverablesTotal}
                            </p>
                          </div>
                          <div className="rounded border border-slate-800 bg-slate-950 p-3">
                            <p className="text-slate-500 uppercase text-[10px]">Revisions Executed</p>
                            <p className="mt-1 font-mono text-lg text-white">
                              {activeProject.executiveReport.revisionsExecuted}
                            </p>
                          </div>
                          <div className="rounded border border-slate-800 bg-slate-950 p-3">
                            <p className="text-slate-500 uppercase text-[10px]">QC Verdict</p>
                            <p className="mt-1 font-mono text-lg text-white">
                              {activeProject.executiveReport.qcOutcome.verdict}
                            </p>
                          </div>
                        </div>
                        <div className="rounded border border-slate-800 bg-slate-950 p-3 space-y-1">
                          <p className="font-semibold text-slate-200">External Publish Notice</p>
                          <p className="text-slate-400">{activeProject.executiveReport.externalPublishNotice}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-200 mb-1">Recommendations</p>
                          <ul className="list-disc pl-5 space-y-1 text-slate-300">
                            {activeProject.executiveReport.recommendations.map((rec, idx) => (
                              <li key={idx}>{rec}</li>
                            ))}
                          </ul>
                        </div>
                      </>
                    ) : (
                      <p className="text-slate-400">Run the orchestrator to generate the Executive Director Report.</p>
                    )}
                  </CardContent>
                </Card>
              ) : null}

              {activeTab === 'settings' ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Human Autonomy Checkpoints & Defaults</CardTitle>
                      <CardDescription>Configure which pipeline milestones pause for Founder sign-off versus running autonomously.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
                        <div className="space-y-2.5">
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settingsDraft.requireInitialCreativeDirection}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, requireInitialCreativeDirection: e.target.checked }))
                              }
                            />
                            <span><strong>Initial Creative Direction:</strong> Pause after Brief/Script/Shotlist before media generation.</span>
                          </label>
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settingsDraft.requireBriefChangesApproval}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, requireBriefChangesApproval: e.target.checked }))
                              }
                            />
                            <span><strong>Changes to Brief:</strong> Require sign-off if brief parameters are modified mid-run.</span>
                          </label>
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settingsDraft.requireExpensiveApiApproval}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, requireExpensiveApiApproval: e.target.checked }))
                              }
                            />
                            <span><strong>Expensive or Unusual API Calls:</strong> Pause before paid multi-shot video generation batches.</span>
                          </label>
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settingsDraft.requireFinalPublicationApproval}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, requireFinalPublicationApproval: e.target.checked }))
                              }
                            />
                            <span><strong>Final Publication / Delivery Sign-off:</strong> Require confirmation before closing Final Delivery.</span>
                          </label>
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={settingsDraft.requireCriticalQcOverride}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, requireCriticalQcOverride: e.target.checked }))
                              }
                            />
                            <span><strong>Critical QC Overrides:</strong> Require documented reason before overriding any failed QC verdict.</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
                          <div className="space-y-1 sm:col-span-3">
                            <Label htmlFor="def-style">Default Visual Style</Label>
                            <select
                              id="def-style"
                              value={settingsDraft.defaultVisualStyle}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, defaultVisualStyle: e.target.value }))
                              }
                              className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                            >
                              {VISUAL_STYLE_PRESETS.map((s) => (
                                <option key={s.id} value={s.name}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="def-conc">Max Concurrent Tasks</Label>
                            <Input
                              id="def-conc"
                              type="number"
                              min={1}
                              max={10}
                              value={settingsDraft.maxConcurrentTasks}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, maxConcurrentTasks: Number(e.target.value) || 3 }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="def-rev">Max Revisions / Order</Label>
                            <Input
                              id="def-rev"
                              type="number"
                              min={0}
                              max={10}
                              value={settingsDraft.maxRevisionsPerOrder}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({ ...p, maxRevisionsPerOrder: Number(e.target.value) || 2 }))
                              }
                            />
                          </div>
                        </div>

                        <Button type="submit" size="sm" disabled={busy}>
                          <span>Save Autonomy Settings</span>
                        </Button>
                      </form>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Modular Filmmaking Skills ({skillRegistry.list().length})</CardTitle>
                      <CardDescription>Reusable production capabilities accessed by agents; extensible without changing the orchestrator.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                        {skillRegistry.list().map((skill) => (
                          <div key={skill.id} className="rounded border border-slate-800 bg-slate-950 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white">{skill.name}</span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {skill.department} · {skill.isBuiltin ? 'Core' : 'Custom'}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-400">{skill.summary}</p>
                          </div>
                        ))}
                      </div>

                      <div className="border-t border-slate-800 pt-3 space-y-2">
                        <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-blue-400" />
                          <span>Add Custom Extensible Skill</span>
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            placeholder="Skill Name (e.g., Documentary Archivist)"
                            value={newSkillName}
                            onChange={(e) => setNewSkillName(e.target.value)}
                          />
                          <select
                            value={newSkillDept}
                            onChange={(e) => setNewSkillDept(e.target.value)}
                            className="flex h-10 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                          >
                            {BUILTIN_PRODUCTION_SKILLS.map((s) => s.department)
                              .filter((v, i, a) => a.indexOf(v) === i)
                              .map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                          </select>
                        </div>
                        <Textarea
                          rows={2}
                          placeholder="Skill directive & quality standard..."
                          value={newSkillGuide}
                          onChange={(e) => setNewSkillGuide(e.target.value)}
                        />
                        <Button type="button" size="sm" variant="outline" onClick={handleAddCustomSkill}>
                          <Plus className="h-3.5 w-3.5" />
                          <span>Register Custom Skill (then Save Settings)</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {overrideOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80" onClick={() => setOverrideOrder(null)} aria-hidden="true" />
          <Card className="relative z-10 w-full max-w-md">
            <CardHeader>
              <CardTitle>Authorized Human QC Override</CardTitle>
              <CardDescription>
                Override failed QC for {overrideOrder.orderKey}. Documented reason is saved permanently on the work order audit trail.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitOverride} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="qc-override-reason">Override Justification</Label>
                  <Textarea
                    id="qc-override-reason"
                    required
                    rows={3}
                    placeholder="Explain why this deliverable is approved despite automated QC rejection..."
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setOverrideOrder(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={busy || !overrideReason.trim()}>
                    Apply Human QC Override
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
