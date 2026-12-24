import * as React from 'react';
import { CalendarDays, CheckCircle2, FilePlus2, GitBranch, Plus, Search, Wrench } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { useRouter } from '../packages/shared/router.tsx';
import { createProjectSchema, type CreateProjectInput } from '../packages/shared/schemas.ts';
import type { ProjectStatus } from '../packages/shared/types.ts';
import { formatShortDate } from '../packages/ui/utils.ts';
import { TradingBotsSection } from '../components/projects/TradingBotsSection.tsx';
import { buildMissionControlFixUrl, classifyTaskRouting } from '../packages/domains/taskRouting.ts';

const STATUS_FILTERS: Array<'All' | ProjectStatus> = [
  'All',
  'Planning',
  'In Progress',
  'Review',
  'Completed',
];

export function ProjectsPage() {
  const {
    projects,
    knowledgeDocs,
    tradingBots,
    contentCalendarItems,
    loading,
    addProject,
    importProcessProof,
    importUbuntuRecovery,
    importUbuntuPrelaunch,
    importTradingBundle,
    addTradingBot,
    updateTradingBot,
    removeTradingBot,
    addTask,
  } = useWorkspace();
  const { navigate } = useRouter();
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'All' | ProjectStatus>('All');
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [importingProcessProof, setImportingProcessProof] = React.useState(false);
  const [importingUbuntu, setImportingUbuntu] = React.useState(false);
  const [importingPrelaunch, setImportingPrelaunch] = React.useState(false);
  const [importingTrading, setImportingTrading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'Planning',
      progress: 0,
      ownerName: 'Mel Koen',
    },
  });

  const hasProcessProof = projects.some(
    (p) => p.title.trim().toLowerCase() === 'processproof'
  );
  const hasUbuntuRecovery = projects.some((p) =>
    p.title.trim().toLowerCase().includes('ubuntu addiction recovery')
  );
  const hasUbuntuPrelaunch = knowledgeDocs.some((doc) =>
    doc.title.toLowerCase().includes('pre-launch checklist')
  );
  const hasTradingProject = projects.some(
    (p) => p.title.trim().toLowerCase() === 'trading'
  );
  const hasTradingBots = tradingBots.length > 0;

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesStatus = statusFilter === 'All' || project.status === statusFilter;
      const matchesQuery =
        q === '' ||
        project.title.toLowerCase().includes(q) ||
        project.description.toLowerCase().includes(q) ||
        project.ownerName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [projects, search, statusFilter]);

  const onSubmit = async (data: CreateProjectInput) => {
    setSubmitting(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addProject(data);
      reset({
        title: '',
        description: '',
        status: 'Planning',
        progress: 0,
        ownerName: 'Mel Koen',
      });
      setShowCreateForm(false);
      setFeedback(`Project "${data.title}" added.`);
    } catch {
      setErrorMsg('Failed to create project. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportProcessProof = async () => {
    setImportingProcessProof(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await importProcessProof();
      setFeedback(
        'Added ProcessProof project and imported ProcessProof Project Context into Knowledge.'
      );
    } catch {
      setErrorMsg('Unable to import ProcessProof. Please try again.');
    } finally {
      setImportingProcessProof(false);
    }
  };

  const handleImportUbuntuRecovery = async () => {
    setImportingUbuntu(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await importUbuntuRecovery();
      setFeedback(
        'Added Ubuntu Addiction Recovery project and imported ecosystem, app, website, and books context into Knowledge.'
      );
    } catch {
      setErrorMsg('Unable to import Ubuntu Addiction Recovery. Please try again.');
    } finally {
      setImportingUbuntu(false);
    }
  };

  const handleImportUbuntuPrelaunch = async () => {
    setImportingPrelaunch(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const { taskCount } = await importUbuntuPrelaunch();
      setFeedback(
        `Imported Ubuntu Recovery Pre-Launch Checklist into Knowledge and added ${taskCount} launch tasks to Workflow.`
      );
    } catch {
      setErrorMsg('Unable to import Ubuntu Pre-Launch Checklist. Please try again.');
    } finally {
      setImportingPrelaunch(false);
    }
  };

  const handleImportTradingBundle = async () => {
    setImportingTrading(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const { botCount } = await importTradingBundle();
      setFeedback(
        `Added Trading project, stored ${botCount} MetaTrader 5 bots with code review notes, and indexed the Trading overview into Knowledge.`
      );
    } catch {
      setErrorMsg('Unable to import Trading project and bots. Please try again.');
    } finally {
      setImportingTrading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Projects
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Active initiatives generated from missions or added directly to your workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!hasProcessProof ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportProcessProof()}
              disabled={importingProcessProof}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>
                {importingProcessProof
                  ? 'Adding ProcessProof...'
                  : 'Add ProcessProof'}
              </span>
            </Button>
          ) : null}
          {!hasUbuntuRecovery ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportUbuntuRecovery()}
              disabled={importingUbuntu}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>
                {importingUbuntu
                  ? 'Adding Ubuntu Recovery...'
                  : 'Add Ubuntu Addiction Recovery'}
              </span>
            </Button>
          ) : null}
          {hasUbuntuRecovery && !hasUbuntuPrelaunch ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportUbuntuPrelaunch()}
              disabled={importingPrelaunch}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>
                {importingPrelaunch
                  ? 'Importing Pre-Launch...'
                  : 'Import Ubuntu Pre-Launch'}
              </span>
            </Button>
          ) : null}
          {!hasTradingProject || !hasTradingBots ? (
            <Button
              variant="secondary"
              onClick={() => void handleImportTradingBundle()}
              disabled={importingTrading}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>
                {importingTrading
                  ? 'Importing Trading Bots...'
                  : 'Add Trading & 4 Bots'}
              </span>
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setShowCreateForm((v) => !v)}>
            <Plus className="h-4 w-4" />
            <span>{showCreateForm ? 'Close Form' : 'New Project'}</span>
          </Button>
          <Button onClick={() => navigate('/mission-control')}>New Mission</Button>
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-blue-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/knowledge')}
            className="font-medium text-[#2563EB] hover:text-blue-400 whitespace-nowrap cursor-pointer"
          >
            View in Knowledge
          </button>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {showCreateForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Create Project</CardTitle>
            <CardDescription>
              Add a standalone business project and track its status, progress, and owner.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="prj-title">Project Title</Label>
                  <Input
                    id="prj-title"
                    placeholder="ProcessProof"
                    {...register('title')}
                  />
                  {errors.title ? (
                    <p className="text-xs text-red-400">{errors.title.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prj-status">Status</Label>
                  <select
                    id="prj-status"
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                    {...register('status')}
                  >
                    <option value="Planning">Planning</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Review">Review</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prj-progress">Progress (%)</Label>
                  <Input
                    id="prj-progress"
                    type="number"
                    min={0}
                    max={100}
                    {...register('progress', { valueAsNumber: true })}
                  />
                  {errors.progress ? (
                    <p className="text-xs text-red-400">{errors.progress.message}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="prj-desc">Description</Label>
                  <Textarea
                    id="prj-desc"
                    rows={3}
                    placeholder="HR, payroll support, compliance and business advice for South African SMEs."
                    {...register('description')}
                  />
                  {errors.description ? (
                    <p className="text-xs text-red-400">{errors.description.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prj-owner">Owner</Label>
                  <Input id="prj-owner" placeholder="Mel Koen" {...register('ownerName')} />
                  {errors.ownerName ? (
                    <p className="text-xs text-red-400">{errors.ownerName.message}</p>
                  ) : null}
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                <Button type="button" variant="ghost" onClick={() => setShowCreateForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Save Project'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Filter & Search Bar */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter projects..."
            aria-label="Filter projects"
            className="pl-9"
          />
        </div>
      </div>

      {/* Projects List */}
      {loading ? (
        <div className="space-y-3">
          <div className="h-28 rounded-xl border border-slate-800 bg-slate-900" />
          <div className="h-28 rounded-xl border border-slate-800 bg-slate-900" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={projects.length === 0 ? 'No projects created yet' : 'No matching projects'}
          description={
            projects.length === 0
              ? 'Add ProcessProof directly, create a custom project, or issue a mission in Mission Control.'
              : 'Adjust your search term or status filter to inspect other projects.'
          }
          action={
            projects.length === 0 ? (
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => void handleImportProcessProof()}
                  disabled={importingProcessProof}
                >
                  {importingProcessProof
                    ? 'Adding ProcessProof...'
                    : 'Add ProcessProof'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void handleImportUbuntuRecovery()}
                  disabled={importingUbuntu}
                >
                  {importingUbuntu
                    ? 'Adding Ubuntu Recovery...'
                    : 'Add Ubuntu Addiction Recovery'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void handleImportTradingBundle()}
                  disabled={importingTrading}
                >
                  {importingTrading
                    ? 'Importing Trading Bots...'
                    : 'Add Trading & 4 Bots'}
                </Button>
                <Button variant="outline" onClick={() => setShowCreateForm(true)}>
                  Create Custom Project
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((project) => {
            const projectBots = tradingBots.filter((b) => b.projectId === project.id);
            const isTradingProject = project.title.trim().toLowerCase() === 'trading';
            const showBotsPanel = isTradingProject || projectBots.length > 0;

            return (
              <Card key={project.id} className="overflow-hidden hover:border-slate-700 transition-colors">
                <CardContent className="p-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                    <div className="lg:col-span-6 space-y-1.5">
                      <h3 className="text-base font-semibold text-white">{project.title}</h3>
                      <p className="text-sm leading-relaxed text-slate-400">
                        {project.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-6">
                      <div>
                        <p className="text-xs text-slate-500">Status</p>
                        <p className="mt-1 text-sm font-medium text-[#2563EB]">
                          {project.status}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Created Date</p>
                        <p className="mt-1 font-mono text-sm tabular-nums text-slate-200">
                          {formatShortDate(project.createdAt)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Progress</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full bg-[#2563EB]"
                              style={{ width: `${project.progress}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs tabular-nums text-slate-200">
                            {project.progress}%
                          </span>
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Owner</p>
                        <p className="mt-1 truncate text-sm text-slate-200">
                          {project.ownerName}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    {(() => {
                      const routing = classifyTaskRouting(`${project.title} ${project.description}`);
                      const pCal = contentCalendarItems.filter((i) => i.projectId === project.id);
                      const days = new Set(pCal.map((i) => i.day)).size;
                      const outstanding = pCal.filter(
                        (i) =>
                          i.productionStatus === 'Prompt pack complete – image not generated' ||
                          i.productionStatus === 'Outstanding – prompt draft'
                      ).length;

                      if (routing.isEngineeringProject) {
                        return (
                          <>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                              <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
                                <Wrench className="h-3.5 w-3.5" />
                                <span>{routing.badgeLabel}</span>
                              </span>
                              <span>Assigned dept: Development ({routing.recommendedAgent})</span>
                              {pCal.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/content-calendar?projectId=${project.id}`)}
                                  className="text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline cursor-pointer"
                                >
                                  {pCal.length} calendar row{pCal.length === 1 ? '' : 's'}
                                </button>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => navigate('/workflow')}
                              >
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>Workflow</span>
                              </Button>
                              <Button
                                size="sm"
                                onClick={() =>
                                  navigate(buildMissionControlFixUrl(project.title, project.description))
                                }
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                <span>Assign Code Fix</span>
                              </Button>
                            </div>
                          </>
                        );
                      }

                      return (
                        <>
                          <span className="text-xs text-slate-400">
                            Content Calendar:{' '}
                            <strong className="font-mono text-slate-200">{pCal.length}</strong> scenes
                            {days > 0 ? ` across ${days} days` : ''}
                            {outstanding > 0 ? ` · ${outstanding} outstanding` : ''}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => navigate(`/content-calendar?projectId=${project.id}`)}
                          >
                            <CalendarDays className="h-3.5 w-3.5" />
                            <span>Open Content Calendar</span>
                          </Button>
                        </>
                      );
                    })()}
                  </div>
                </CardContent>

                {showBotsPanel ? (
                  <TradingBotsSection
                    projectId={project.id}
                    projectTitle={project.title}
                    bots={projectBots}
                    onAddBot={addTradingBot}
                    onUpdateBot={updateTradingBot}
                    onRemoveBot={removeTradingBot}
                    onImportPresetBots={
                      isTradingProject && projectBots.length === 0
                        ? handleImportTradingBundle
                        : undefined
                    }
                    onCreateWorkflowTask={addTask}
                  />
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
