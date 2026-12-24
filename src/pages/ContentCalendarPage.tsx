import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LayoutGrid,
  Loader2,
  Pencil,
  Play,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import { VISUAL_STYLE_PRESETS } from '../packages/production/skills.ts';
import { authorizedFetch } from '../packages/database/firebase.ts';
import {
  CONTENT_CALENDAR_HEADERS,
  CONTENT_PRODUCTION_STATUSES,
  PROCESS_PROOF_CALENDAR_CSV_PATH,
  computeCalendarStats,
  getStatusBadgeClass,
  getStatusBucket,
  parseContentCalendarCsv,
  serializeContentCalendarToCsv,
  sortCalendarItems,
  type ParsedCalendarCsvRow,
} from '../packages/domains/contentCalendar.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { parseCalendarTag } from '../packages/domains/pipelineLinks.ts';
import { extractSpokenTtsScript } from '../packages/domains/ttsSanitizer.ts';
import { buildMissionControlFixUrl, classifyTaskRouting } from '../packages/domains/taskRouting.ts';
import {
  getAllBookManuscripts,
  isManuscriptReadable,
  subscribeBookVaultUpdates,
  type StoredBookManuscript,
} from '../packages/database/bookVault.ts';
import {
  resolveBlueprintTraining,
  resolveMasterPromptReferences,
  resolveSourceBookExcerpts,
  THIRTY_DAY_BATCHES,
} from '../packages/domains/creativeBlueprint.ts';
import type {
  CalendarApprovalState,
  ContentCalendarItemRecord,
  ContentProductionStatus,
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

type ViewMode = 'table' | 'day';
type StatusBucketFilter = 'all' | 'outstanding' | 'in_progress' | 'ready' | 'published';

const BUCKET_FILTERS: Array<{ id: StatusBucketFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'outstanding', label: 'Outstanding' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'ready', label: 'Ready to Post' },
  { id: 'published', label: 'Published' },
];

export function ContentCalendarPage() {
  const { navigate, searchParams } = useRouter();
  const {
    projects,
    contentCalendarItems,
    videoProjects,
    videoShots,
    productionProjects,
    autonomySettings,
    tasks,
    approvals,
    aiRouterConfig,
    allAiModels,
    paidCallsToday,
    knowledgeDocs,
    savedPrompts,
    settings,
    loading,
    importProcessProof,
    importContentCalendarRows,
    addContentCalendarItem,
    setContentCalendarStatus,
    updateContentCalendarItem,
    removeContentCalendarItem,
    launchCalendarDayToProduction,
    approveCalendarEntries,
    createAndStartProduction,
  } = useWorkspace();

  const initialProjectParam = searchParams.get('projectId') || 'all';
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>(initialProjectParam);
  const [viewMode, setViewMode] = React.useState<ViewMode>('table');
  const [bucketFilter, setBucketFilter] = React.useState<StatusBucketFilter>('all');
  const [search, setSearch] = React.useState('');
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [launchingDayKey, setLaunchingDayKey] = React.useState<string | null>(null);
  const [lastLaunchedInfo, setLastLaunchedInfo] = React.useState<{
    videoProjectId: string;
    label: string;
  } | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Generator modal state
  const [showGenModal, setShowGenModal] = React.useState(false);
  const [genProjectId, setGenProjectId] = React.useState('');
  const [genStartDay, setGenStartDay] = React.useState(1);
  const [genDayCount, setGenDayCount] = React.useState(5);
  const [genScenesPerDay, setGenScenesPerDay] = React.useState(3);
  const [genAspect, setGenAspect] = React.useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [genPalette, setGenPalette] = React.useState(
    'Deep navy, teal and subtle gold accents, natural daylight, realistic editorial photography, no text, no logos'
  );
  const [genFocus, setGenFocus] = React.useState('');
  const [genModelKey, setGenModelKey] = React.useState(
    `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
  );
  const [genBusy, setGenBusy] = React.useState(false);
  const [genPreview, setGenPreview] = React.useState<ParsedCalendarCsvRow[] | null>(null);
  const [genMeta, setGenMeta] = React.useState<string | null>(null);
  const [genAllowCodeProjectOverride, setGenAllowCodeProjectOverride] = React.useState(false);

  // Blueprint training state (AI-Powered 30-Day Content System + optional project source book)
  const [manuscripts, setManuscripts] = React.useState<StoredBookManuscript[]>([]);
  const [blueprintBookKey, setBlueprintBookKey] = React.useState<string>('auto');
  const [genSourceBookKey, setGenSourceBookKey] = React.useState<string>('auto');
  const [masterPromptId, setMasterPromptId] = React.useState<string>('auto');
  const [expandingPrompt, setExpandingPrompt] = React.useState(false);
  const [expandInstructions, setExpandInstructions] = React.useState('');
  const [expandBlueprintNotes, setExpandBlueprintNotes] = React.useState<string | null>(null);
  const [expandError, setExpandError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const rows = await getAllBookManuscripts();
      if (!cancelled) setManuscripts(rows);
    };
    void load();
    const unsub = subscribeBookVaultUpdates(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const readableManuscripts = React.useMemo(
    () => manuscripts.filter((m) => isManuscriptReadable(m)),
    [manuscripts]
  );

  // Edit / Add scene modal state
  const [editingItem, setEditingItem] = React.useState<ContentCalendarItemRecord | null>(null);
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [draftProjectId, setDraftProjectId] = React.useState('');
  const [draftDay, setDraftDay] = React.useState(1);
  const [draftTheme, setDraftTheme] = React.useState('');
  const [draftScene, setDraftScene] = React.useState('Scene 1');
  const [draftSceneOrder, setDraftSceneOrder] = React.useState(1);
  const [draftPurpose, setDraftPurpose] = React.useState('');
  const [draftImagePrompt, setDraftImagePrompt] = React.useState('');
  const [draftAnimPrompt, setDraftAnimPrompt] = React.useState('');
  const [draftVoiceover, setDraftVoiceover] = React.useState('');
  const [draftOnScreen, setDraftOnScreen] = React.useState('');
  const [draftStatus, setDraftStatus] = React.useState<ContentProductionStatus>(
    'Prompt pack complete – image not generated'
  );
  const [draftNotes, setDraftNotes] = React.useState('');
  const [draftAssetUrl, setDraftAssetUrl] = React.useState('');
  const [draftApprovalState, setDraftApprovalState] = React.useState<CalendarApprovalState>('PLANNED');
  const [draftTargetAudience, setDraftTargetAudience] = React.useState('');
  const [draftPlatform, setDraftPlatform] = React.useState('Instagram Reels / YouTube Shorts');
  const [draftContentFormat, setDraftContentFormat] = React.useState('Short-Form Video');
  const [draftCampaignBrand, setDraftCampaignBrand] = React.useState('');
  const [draftPublishDate, setDraftPublishDate] = React.useState('');
  const [draftCreativeDirection, setDraftCreativeDirection] = React.useState('');
  const [draftRequiredMessaging, setDraftRequiredMessaging] = React.useState('');
  const [draftCallToAction, setDraftCallToAction] = React.useState('');
  const [draftBrandGuidelines, setDraftBrandGuidelines] = React.useState('');
  const [draftVisualStyle, setDraftVisualStyle] = React.useState(
    autonomySettings.defaultVisualStyle || 'Photorealistic human actors'
  );
  const [draftOutputFormats, setDraftOutputFormats] = React.useState('MP4 + Stills + SRT/VTT');

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setGenModelKey(`${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`);
  }, [aiRouterConfig.defaultFreeProvider, aiRouterConfig.defaultFreeModel]);

  React.useEffect(() => {
    if (projects.length > 0) {
      if (!genProjectId || !projects.some((p) => p.id === genProjectId)) {
        const preferred =
          selectedProjectId !== 'all' && projects.some((p) => p.id === selectedProjectId)
            ? selectedProjectId
            : projects[0].id;
        setGenProjectId(preferred);
        setDraftProjectId(preferred);
      }
    }
  }, [projects, selectedProjectId, genProjectId]);

  React.useEffect(() => {
    setGenAllowCodeProjectOverride(false);
    if (!genProjectId) return;
    const projectItems = contentCalendarItems.filter((i) => i.projectId === genProjectId);
    const stats = computeCalendarStats(projectItems);
    setGenStartDay(stats.nextSuggestedDay);
  }, [genProjectId, contentCalendarItems]);

  const genProject = React.useMemo(
    () => projects.find((p) => p.id === genProjectId) ?? null,
    [projects, genProjectId]
  );

  const genProjectRouting = React.useMemo(
    () =>
      genProject ? classifyTaskRouting(`${genProject.title} ${genProject.description}`) : null,
    [genProject]
  );

  const blueprintTraining = React.useMemo(
    () =>
      resolveBlueprintTraining({
        manuscripts,
        knowledgeDocs,
        preferredBookKey: blueprintBookKey,
        queryText: `${genFocus} ${genProject?.title ?? ''} 30 day content calendar blueprint framework pillars hooks prompts`,
        limit: 5,
      }),
    [manuscripts, knowledgeDocs, blueprintBookKey, genFocus, genProject]
  );

  const activeMasterPrompts = React.useMemo(
    () => savedPrompts.filter((p) => p.status !== 'Archived' && p.prompt.trim().length > 10),
    [savedPrompts]
  );

  const matchedMasterPrompts = React.useMemo(
    () =>
      resolveMasterPromptReferences({
        savedPrompts,
        preferredPromptId: masterPromptId,
        projectTitle: genProject?.title,
        queryText: genFocus,
        limit: 4,
      }),
    [savedPrompts, masterPromptId, genProject, genFocus]
  );

  const projectMap = React.useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.title));
    return map;
  }, [projects]);

  const textModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality === 'text'),
    [allAiModels]
  );

  const projectScopedItems = React.useMemo(() => {
    if (selectedProjectId === 'all') return sortCalendarItems(contentCalendarItems);
    return sortCalendarItems(
      contentCalendarItems.filter((item) => item.projectId === selectedProjectId)
    );
  }, [contentCalendarItems, selectedProjectId]);

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return projectScopedItems.filter((item) => {
      const bucket = getStatusBucket(item.productionStatus);
      const matchesBucket = bucketFilter === 'all' || bucket === bucketFilter;
      const matchesSearch =
        q === '' ||
        item.theme.toLowerCase().includes(q) ||
        item.scenePurpose.toLowerCase().includes(q) ||
        item.imagePrompt.toLowerCase().includes(q) ||
        item.animationPrompt.toLowerCase().includes(q) ||
        item.voiceover.toLowerCase().includes(q) ||
        item.onScreenText.toLowerCase().includes(q) ||
        `day ${item.day}`.includes(q);
      return matchesBucket && matchesSearch;
    });
  }, [projectScopedItems, bucketFilter, search]);

  const kpis = React.useMemo(
    () => computeCalendarStats(projectScopedItems),
    [projectScopedItems]
  );

  const dayGroups = React.useMemo(() => {
    const map = new Map<string, ContentCalendarItemRecord[]>();
    for (const item of filteredItems) {
      const key = `${item.projectId}::${item.day}`;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries()).map(([key, rows]) => ({
      key,
      projectId: rows[0].projectId,
      projectTitle: projectMap.get(rows[0].projectId) || 'Project',
      day: rows[0].day,
      theme: rows[0].theme,
      fullNarration: rows.find((r) => r.sceneOrder === 1)?.voiceover || rows[0].voiceover,
      rows: sortCalendarItems(rows),
    }));
  }, [filteredItems, projectMap]);

  const hasProcessProofProject = projects.some(
    (p) => p.title.trim().toLowerCase() === 'processproof'
  );
  const processProofRowCount = React.useMemo(() => {
    const pp = projects.find((p) => p.title.trim().toLowerCase() === 'processproof');
    if (!pp) return 0;
    return contentCalendarItems.filter((i) => i.projectId === pp.id).length;
  }, [projects, contentCalendarItems]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      setErrorMsg('Clipboard access was blocked by the browser.');
    }
  };

  const handleImportProcessProofCsv = async () => {
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      let targetProjectId = projects.find(
        (p) => p.title.trim().toLowerCase() === 'processproof'
      )?.id;
      if (!targetProjectId) {
        const bundle = await importProcessProof();
        targetProjectId = bundle.projectId;
      }
      const res = await fetch(PROCESS_PROOF_CALENDAR_CSV_PATH);
      if (!res.ok) throw new Error('Could not load the attached ProcessProof CSV file.');
      const csvText = await res.text();
      const rows = parseContentCalendarCsv(csvText);
      const out = await importContentCalendarRows({
        projectId: targetProjectId,
        rows,
        sourceLabel: 'ProcessProof Day 10–30 CSV',
      });
      setSelectedProjectId(targetProjectId);
      setFeedback(
        out.importedCount > 0
          ? `Imported ${out.importedCount} ProcessProof scenes (Day 10–30)${out.skippedCount > 0 ? `, skipped ${out.skippedCount} duplicates` : ''}.`
          : `All ${out.skippedCount} ProcessProof scenes are already in your database.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to import ProcessProof content calendar.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCustomCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetProjectId =
      selectedProjectId !== 'all' ? selectedProjectId : projects[0]?.id ?? '';
    if (!targetProjectId) {
      setErrorMsg('Create or select a project before importing a CSV calendar.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const text = await file.text();
      const rows = parseContentCalendarCsv(text);
      const out = await importContentCalendarRows({
        projectId: targetProjectId,
        rows,
        sourceLabel: file.name,
      });
      setFeedback(
        `Imported ${out.importedCount} scene${out.importedCount === 1 ? '' : 's'} into "${projectMap.get(targetProjectId) ?? 'project'}"${out.skippedCount > 0 ? ` (${out.skippedCount} duplicate${out.skippedCount === 1 ? '' : 's'} skipped)` : ''}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not parse CSV file.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredItems.length === 0) {
      setErrorMsg('No content calendar rows to export.');
      return;
    }
    const csv = serializeContentCalendarToCsv(filteredItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const label =
      selectedProjectId === 'all'
        ? 'CommandAI_All_Projects'
        : (projectMap.get(selectedProjectId) ?? 'Project').replace(/[^a-zA-Z0-9_-]+/g, '_');
    a.href = url;
    a.download = `${label}_Content_Calendar.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleGenerateCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    const project = projects.find((p) => p.id === genProjectId);
    if (!project) {
      setErrorMsg('Please select a project first.');
      return;
    }
    const routing = classifyTaskRouting(`${project.title} ${project.description}`);
    if (routing.isEngineeringProject && !genAllowCodeProjectOverride) {
      setErrorMsg(
        'This project looks like engineering/code-fix work. Use "Send to Code Fix Workflow" or tick the confirmation box to generate video topics anyway.'
      );
      return;
    }
    const modelOpt = textModels.find((m) => m.id === genModelKey) ?? textModels[0];
    setGenBusy(true);
    setErrorMsg(null);
    setGenMeta(null);
    try {
      const blueprintStatus = resolveBlueprintTraining({
        manuscripts,
        knowledgeDocs,
        preferredBookKey: blueprintBookKey,
        queryText: `${project.title} ${genFocus} 30 day content calendar blueprint framework hooks prompts`,
        limit: 5,
      });
      const sourceExcerpts = resolveSourceBookExcerpts({
        manuscripts,
        bookKey: genSourceBookKey,
        queryText: `${project.title} ${project.description} ${genFocus}`,
        limit: 4,
      });
      const masterPromptRefs = resolveMasterPromptReferences({
        savedPrompts,
        preferredPromptId: masterPromptId,
        projectTitle: project.title,
        queryText: `${project.description} ${genFocus}`,
        limit: 4,
      });

      const res = await authorizedFetch('/api/v1/content-calendar/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectTitle: project.title,
          projectDescription: project.description,
          brandVoice: settings.brandVoice,
          visualPalette: genPalette,
          campaignFocus: genFocus,
          aspectRatio: genAspect,
          startDay: genStartDay,
          dayCount: genDayCount,
          scenesPerDay: genScenesPerDay,
          blueprintExcerpts: blueprintStatus.excerpts,
          sourceBookExcerpts: sourceExcerpts,
          masterPrompts: masterPromptRefs,
          routing: {
            providerId: modelOpt?.providerId ?? aiRouterConfig.defaultFreeProvider,
            modelId: modelOpt?.modelId ?? aiRouterConfig.defaultFreeModel,
            tier: modelOpt?.tier ?? 'Free',
            allowFreeFallback: true,
            dailyPaidCap: aiRouterConfig.dailyPaidCap,
            paidCallsToday,
          },
        }),
      });
      const data = (await res.json()) as {
        items?: ParsedCalendarCsvRow[];
        providerUsed?: string;
        modelUsed?: string;
        latencyMs?: number;
        usedBlueprint?: boolean;
        usedMasterPrompts?: number;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.items) || data.items.length === 0) {
        throw new Error(data.error || 'Creative Director did not return calendar rows.');
      }
      setGenPreview(data.items);
      const trainingParts: string[] = [];
      if (data.usedBlueprint) trainingParts.push(`"${blueprintStatus.title}"`);
      if ((data.usedMasterPrompts ?? 0) > 0) {
        trainingParts.push(
          `${data.usedMasterPrompts} master prompt${data.usedMasterPrompts === 1 ? '' : 's'}`
        );
      }
      setGenMeta(
        `Drafted ${data.items.length} scenes via Creative Director${trainingParts.length > 0 ? ` trained on ${trainingParts.join(' + ')}` : ''} (${data.providerUsed ?? 'ai'} · ${data.modelUsed ?? ''}, ${data.latencyMs ?? 0}ms). Review below before saving.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate content calendar.');
    } finally {
      setGenBusy(false);
    }
  };

  const handleExpandPromptWithBlueprint = async (seed?: {
    projectId: string;
    day: number;
    theme: string;
    scene: string;
    scenePurpose: string;
    imagePrompt: string;
    animationPrompt: string;
    voiceover: string;
    onScreenText: string;
  }) => {
    const targetProjectId = seed?.projectId ?? (editingItem?.projectId || draftProjectId);
    const project = projects.find((p) => p.id === targetProjectId);
    const theme = (seed?.theme ?? draftTheme).trim();
    if (!project || !theme) {
      setExpandError('Enter an episode theme before expanding prompts.');
      return;
    }

    const modelOpt = textModels.find((m) => m.id === genModelKey) ?? textModels[0];
    setExpandingPrompt(true);
    setExpandError(null);
    setExpandBlueprintNotes(null);
    try {
      const bp = resolveBlueprintTraining({
        manuscripts,
        knowledgeDocs,
        preferredBookKey: blueprintBookKey,
        queryText: `${theme} ${seed?.scenePurpose ?? draftPurpose} expand image prompt animation voiceover hook`,
        limit: 5,
      });
      const srcExcerpts = resolveSourceBookExcerpts({
        manuscripts,
        bookKey: genSourceBookKey,
        queryText: `${project.title} ${theme} ${seed?.scenePurpose ?? draftPurpose}`,
        limit: 3,
      });
      const masterPromptRefs = resolveMasterPromptReferences({
        savedPrompts,
        preferredPromptId: masterPromptId,
        projectTitle: project.title,
        queryText: `${theme} ${seed?.scenePurpose ?? draftPurpose} ${expandInstructions}`,
        limit: 4,
      });

      const res = await authorizedFetch('/api/v1/content-calendar/expand-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectTitle: project.title,
          projectDescription: project.description,
          brandVoice: settings.brandVoice,
          visualPalette: genPalette,
          aspectRatio: genAspect,
          day: seed?.day ?? draftDay,
          theme,
          scene: seed?.scene ?? draftScene,
          scenePurpose: seed?.scenePurpose ?? draftPurpose,
          imagePrompt: seed?.imagePrompt ?? draftImagePrompt,
          animationPrompt: seed?.animationPrompt ?? draftAnimPrompt,
          voiceover: seed?.voiceover ?? draftVoiceover,
          onScreenText: seed?.onScreenText ?? draftOnScreen,
          expansionInstructions: expandInstructions.trim(),
          blueprintExcerpts: bp.excerpts,
          sourceBookExcerpts: srcExcerpts,
          masterPrompts: masterPromptRefs,
          routing: {
            providerId: modelOpt?.providerId ?? aiRouterConfig.defaultFreeProvider,
            modelId: modelOpt?.modelId ?? aiRouterConfig.defaultFreeModel,
            tier: modelOpt?.tier ?? 'Free',
            allowFreeFallback: true,
            dailyPaidCap: aiRouterConfig.dailyPaidCap,
            paidCallsToday,
          },
        }),
      });
      const data = (await res.json()) as {
        imagePrompt?: string;
        animationPrompt?: string;
        voiceover?: string;
        onScreenText?: string;
        blueprintNotes?: string;
        usedBlueprint?: boolean;
        usedMasterPrompts?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not expand scene prompts.');
      }
      if (typeof data.imagePrompt === 'string') setDraftImagePrompt(data.imagePrompt);
      if (typeof data.animationPrompt === 'string') setDraftAnimPrompt(data.animationPrompt);
      if (typeof data.voiceover === 'string') setDraftVoiceover(data.voiceover);
      if (typeof data.onScreenText === 'string') setDraftOnScreen(data.onScreenText);
      const appliedParts: string[] = [];
      if (data.usedBlueprint) appliedParts.push(bp.title);
      if ((data.usedMasterPrompts ?? 0) > 0) {
        appliedParts.push(
          `${data.usedMasterPrompts} master prompt${data.usedMasterPrompts === 1 ? '' : 's'}`
        );
      }
      setExpandBlueprintNotes(
        data.blueprintNotes
          ? `${appliedParts.length > 0 ? `Applied (${appliedParts.join(' + ')}): ` : ''}${data.blueprintNotes}`
          : 'Prompts expanded cleanly. Review before saving.'
      );
    } catch (err) {
      setExpandError(err instanceof Error ? err.message : 'Unable to expand prompts.');
    } finally {
      setExpandingPrompt(false);
    }
  };

  const handleSaveGenerated = async () => {
    if (!genPreview || !genProjectId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const out = await importContentCalendarRows({
        projectId: genProjectId,
        rows: genPreview,
        sourceLabel: 'Creative Director AI generation',
      });
      setSelectedProjectId(genProjectId);
      setShowGenModal(false);
      setGenPreview(null);
      setGenMeta(null);
      setFeedback(
        `Saved ${out.importedCount} Creative Director scenes to "${projectMap.get(genProjectId) ?? 'project'}"${out.skippedCount > 0 ? ` (${out.skippedCount} duplicate${out.skippedCount === 1 ? '' : 's'} skipped)` : ''}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save generated calendar.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (item: ContentCalendarItemRecord) => {
    setEditingItem(item);
    setDraftProjectId(item.projectId);
    setDraftDay(item.day);
    setDraftTheme(item.theme);
    setDraftScene(item.scene);
    setDraftSceneOrder(item.sceneOrder);
    setDraftPurpose(item.scenePurpose);
    setDraftImagePrompt(item.imagePrompt);
    setDraftAnimPrompt(item.animationPrompt);
    setDraftVoiceover(item.voiceover);
    setDraftOnScreen(item.onScreenText);
    setDraftStatus(item.productionStatus);
    setDraftNotes(item.notes);
    setDraftAssetUrl(item.assetUrl);
    setDraftApprovalState(item.approvalState ?? 'PLANNED');
    setDraftTargetAudience(item.targetAudience ?? '');
    setDraftPlatform(item.platform ?? 'Instagram Reels / YouTube Shorts');
    setDraftContentFormat(item.contentFormat ?? 'Short-Form Video');
    setDraftCampaignBrand(item.campaignBrand ?? (projectMap.get(item.projectId) || ''));
    setDraftPublishDate(item.publishDate ?? '');
    setDraftCreativeDirection(item.creativeDirection ?? '');
    setDraftRequiredMessaging(item.requiredMessaging ?? '');
    setDraftCallToAction(item.callToAction ?? '');
    setDraftBrandGuidelines(item.brandGuidelines ?? '');
    setDraftVisualStyle(
      item.visualStyle ?? (autonomySettings.defaultVisualStyle || 'Photorealistic human actors')
    );
    setDraftOutputFormats(item.outputFormats ?? 'MP4 + Stills + SRT/VTT');
    setExpandBlueprintNotes(null);
    setExpandError(null);
    setExpandInstructions('');
    setShowAddModal(true);
  };

  const openAddModal = () => {
    const targetPid =
      selectedProjectId !== 'all' ? selectedProjectId : projects[0]?.id ?? '';
    const stats = computeCalendarStats(
      contentCalendarItems.filter((i) => i.projectId === targetPid)
    );
    setEditingItem(null);
    setDraftProjectId(targetPid);
    setDraftDay(stats.nextSuggestedDay);
    setDraftTheme('');
    setDraftScene('Scene 1');
    setDraftSceneOrder(1);
    setExpandBlueprintNotes(null);
    setExpandError(null);
    setExpandInstructions('');
    setDraftPurpose('Opening hook');
    setDraftImagePrompt('');
    setDraftAnimPrompt('');
    setDraftVoiceover('');
    setDraftOnScreen('');
    setDraftStatus('Prompt pack complete – image not generated');
    setDraftNotes('');
    setDraftAssetUrl('');
    setDraftApprovalState('PLANNED');
    setDraftTargetAudience('');
    setDraftPlatform('Instagram Reels / YouTube Shorts');
    setDraftContentFormat('Short-Form Video');
    setDraftCampaignBrand(projectMap.get(targetPid) || '');
    setDraftPublishDate('');
    setDraftCreativeDirection('');
    setDraftRequiredMessaging('');
    setDraftCallToAction('');
    setDraftBrandGuidelines('');
    setDraftVisualStyle(autonomySettings.defaultVisualStyle || 'Photorealistic human actors');
    setDraftOutputFormats('MP4 + Stills + SRT/VTT');
    setShowAddModal(true);
  };

  const handleSaveScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftProjectId || !draftTheme.trim()) {
      setErrorMsg('Project and Theme are required.');
      return;
    }
    if (draftAssetUrl.trim() && !/^https?:\/\/.+/.test(draftAssetUrl.trim())) {
      setErrorMsg('Asset URL must start with http:// or https://');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const briefFields = {
        approvalState: draftApprovalState,
        orchestrationStatus:
          draftApprovalState === 'APPROVED' ? ('APPROVED' as const) : ('PLANNED' as const),
        targetAudience: draftTargetAudience,
        platform: draftPlatform,
        contentFormat: draftContentFormat,
        campaignBrand: draftCampaignBrand,
        publishDate: draftPublishDate,
        creativeDirection: draftCreativeDirection,
        requiredMessaging: draftRequiredMessaging,
        callToAction: draftCallToAction,
        brandGuidelines: draftBrandGuidelines,
        visualStyle: draftVisualStyle,
        outputFormats: draftOutputFormats,
      };
      if (editingItem) {
        await updateContentCalendarItem(editingItem.id, {
          day: draftDay,
          theme: draftTheme,
          scene: draftScene,
          sceneOrder: draftSceneOrder,
          scenePurpose: draftPurpose,
          imagePrompt: draftImagePrompt,
          animationPrompt: draftAnimPrompt,
          voiceover: draftVoiceover,
          onScreenText: draftOnScreen,
          productionStatus: draftStatus,
          notes: draftNotes,
          assetUrl: draftAssetUrl,
          ...briefFields,
        });
        setFeedback(`Updated Day ${draftDay} ${draftScene}.`);
      } else {
        await addContentCalendarItem({
          projectId: draftProjectId,
          day: draftDay,
          theme: draftTheme,
          scene: draftScene,
          sceneOrder: draftSceneOrder,
          scenePurpose: draftPurpose,
          imagePrompt: draftImagePrompt,
          animationPrompt: draftAnimPrompt,
          voiceover: draftVoiceover,
          onScreenText: draftOnScreen,
          productionStatus: draftStatus,
          notes: draftNotes,
          assetUrl: draftAssetUrl,
          ...briefFields,
        });
        setFeedback(`Added Day ${draftDay} ${draftScene} to calendar database.`);
      }
      setShowAddModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save scene.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteScene = async (item: ContentCalendarItemRecord) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await removeContentCalendarItem(item.id);
      setShowAddModal(false);
      setFeedback(`Removed Day ${item.day} ${item.scene}.`);
    } catch {
      setErrorMsg('Unable to delete scene.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (
    itemId: string,
    status: ContentProductionStatus
  ) => {
    setErrorMsg(null);
    try {
      await setContentCalendarStatus(itemId, status);
    } catch {
      setErrorMsg('Unable to update production status.');
    }
  };

  const handleSendToTwin = (item: ContentCalendarItemRecord) => {
    const rawNarration =
      item.voiceover.toLowerCase().includes('use the same continuous narration') || !item.voiceover.trim()
        ? dayGroups
            .find((g) => g.projectId === item.projectId && g.day === item.day)
            ?.fullNarration || item.voiceover
        : item.voiceover;
    const narration = extractSpokenTtsScript(rawNarration);
    const params = new URLSearchParams({
      tab: 'twin',
      twinPrompt: item.imagePrompt.slice(0, 1000),
      twinScript: narration.slice(0, 2000),
      twinMotion: item.animationPrompt.slice(0, 800),
    });
    navigate(`/video-studio?${params.toString()}`);
  };

  const linkedVideoByDayKey = React.useMemo(() => {
    const map = new Map<string, { id: string; status: string; approvedShots: number; totalShots: number }>();
    for (const vp of videoProjects) {
      const ref = parseCalendarTag(vp.creatorNotes);
      if (!ref) continue;
      const key = `${ref.projectId}::${ref.day}`;
      const shots = videoShots.filter((s) => s.videoProjectId === vp.id);
      map.set(key, {
        id: vp.id,
        status: vp.status,
        approvedShots: shots.filter((s) => s.status === 'approved').length,
        totalShots: shots.length,
      });
    }
    return map;
  }, [videoProjects, videoShots]);

  const productionByDayKey = React.useMemo(() => {
    const map = new Map<string, (typeof productionProjects)[number]>();
    for (const p of productionProjects) {
      const key = `${p.calendarProjectId}::${p.calendarDay}`;
      if (!map.has(key)) map.set(key, p);
    }
    return map;
  }, [productionProjects]);

  const handleToggleDayApproval = async (group: {
    projectId: string;
    day: number;
    rows: ContentCalendarItemRecord[];
  }) => {
    const allApproved = group.rows.every((r) => r.approvalState === 'APPROVED');
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await approveCalendarEntries({
        itemIds: group.rows.map((r) => r.id),
        approvalState: allApproved ? 'PLANNED' : 'APPROVED',
      });
      setFeedback(
        allApproved
          ? `Returned Day ${group.day} to PLANNED.`
          : `Approved Day ${group.day} (${group.rows.length} scenes) for autonomous production.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update calendar approval.');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchAutonomousProduction = async (group: {
    key: string;
    projectId: string;
    projectTitle: string;
    day: number;
    theme: string;
    rows: ContentCalendarItemRecord[];
  }) => {
    setLaunchingDayKey(group.key);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const existingProd = productionByDayKey.get(group.key);
      if (existingProd) {
        navigate(`/production?projectId=${encodeURIComponent(existingProd.id)}`);
        return;
      }
      const prodId = await createAndStartProduction({
        calendarProjectId: group.projectId,
        calendarProjectTitle: group.projectTitle,
        day: group.day,
        autoRun: true,
      });
      navigate(`/production?projectId=${encodeURIComponent(prodId)}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start autonomous production.'
      );
    } finally {
      setLaunchingDayKey(null);
    }
  };

  const handleSendDayToProduction = async (group: {
    key: string;
    projectId: string;
    projectTitle: string;
    day: number;
    theme: string;
    rows: ContentCalendarItemRecord[];
  }) => {
    setLaunchingDayKey(group.key);
    setErrorMsg(null);
    setFeedback(null);
    setLastLaunchedInfo(null);
    try {
      const res = await launchCalendarDayToProduction({
        projectId: group.projectId,
        projectTitle: group.projectTitle,
        day: group.day,
        theme: group.theme,
        items: group.rows,
      });
      if (res.created) {
        setFeedback(
          `Day ${group.day} sent to production: created Video Studio project (${res.shotCount} beats with prompts) and ${res.taskCount} Workflow tasks.`
        );
      } else {
        setFeedback(
          `Day ${group.day} is already in Video Studio (${res.shotCount} beats ready).`
        );
      }
      setLastLaunchedInfo({
        videoProjectId: res.videoProjectId,
        label: `Day ${group.day} — ${group.theme}`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send day to production.'
      );
    } finally {
      setLaunchingDayKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Content Calendar Database
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Track generated and outstanding production prompts across every project in the exact 9-column Creative Director format.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            {blueprintTraining.found ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <BookOpen className="h-3.5 w-3.5" />
                <span>
                  Creative Director trained on <strong className="text-emerald-200">{blueprintTraining.title}</strong>
                  {blueprintTraining.sourceType === 'manuscript'
                    ? ` (${blueprintTraining.wordCount.toLocaleString()} words · ${blueprintTraining.chapterCount} sections)`
                    : ' (Knowledge blueprint)'}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/knowledge')}
                className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>
                  Upload &ldquo;AI-Powered 30-Day Content System&rdquo; in Knowledge to train Creative Director on your real blueprint
                </span>
              </button>
            )}
            {activeMasterPrompts.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-blue-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  + {activeMasterPrompts.length} active Master Prompt{activeMasterPrompts.length === 1 ? '' : 's'}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/knowledge')}
                className="inline-flex items-center gap-1.5 text-slate-400 hover:text-blue-300 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Add Master Prompts in Knowledge</span>
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {processProofRowCount < 63 ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleImportProcessProofCsv()}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>
                {hasProcessProofProject
                  ? 'Import ProcessProof CSV (Day 10–30)'
                  : 'Create ProcessProof & Import Day 10–30'}
              </span>
            </Button>
          ) : null}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleCustomCsvFile(e)}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={busy || projects.length === 0}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            <span>Upload CSV</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={filteredItems.length === 0}
            onClick={handleExportCsv}
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={projects.length === 0}
            onClick={openAddModal}
          >
            <Plus className="h-4 w-4" />
            <span>Add Scene</span>
          </Button>
          <Button
            size="sm"
            disabled={projects.length === 0}
            onClick={() => {
              setGenPreview(null);
              setGenMeta(null);
              setShowGenModal(true);
            }}
          >
            <Sparkles className="h-4 w-4" />
            <span>Creative Director Generate</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lastLaunchedInfo ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    navigate(
                      `/video-studio?tab=shots&projectId=${encodeURIComponent(lastLaunchedInfo.videoProjectId)}`
                    )
                  }
                >
                  <Clapperboard className="h-3.5 w-3.5" />
                  <span>Open in Video Studio</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate('/workflow')}
                >
                  <span>View Workflow</span>
                </Button>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setLastLaunchedInfo(null);
              }}
              className="text-emerald-200/80 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-200/80 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Live 4-Step Pipeline Guide */}
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3 sm:grid-cols-4">
        <div className="flex items-center justify-between rounded-lg border border-blue-500/35 bg-blue-950/20 px-3 py-2 text-xs">
          <div>
            <p className="font-semibold text-white">1. Content Calendar</p>
            <p className="text-[11px] text-slate-400">
              {computeCalendarStats(contentCalendarItems).outstanding} outstanding
            </p>
          </div>
          <ArrowRight className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
        </div>
        <button
          type="button"
          onClick={() => navigate('/video-studio?tab=shots')}
          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left text-xs transition-colors hover:border-slate-700 cursor-pointer"
        >
          <div>
            <p className="font-semibold text-slate-200">2. Video Studio</p>
            <p className="text-[11px] text-slate-400">
              {videoProjects.length} active project{videoProjects.length === 1 ? '' : 's'}
            </p>
          </div>
          <ArrowRight className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/workflow')}
          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left text-xs transition-colors hover:border-slate-700 cursor-pointer"
        >
          <div>
            <p className="font-semibold text-slate-200">3. Workflow Map</p>
            <p className="text-[11px] text-slate-400">
              {tasks.filter((t) => t.status !== 'Done').length} active task
              {tasks.filter((t) => t.status !== 'Done').length === 1 ? '' : 's'}
            </p>
          </div>
          <ArrowRight className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/approvals')}
          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left text-xs transition-colors hover:border-slate-700 cursor-pointer"
        >
          <div>
            <p className="font-semibold text-slate-200">4. Approval Center</p>
            <p className="text-[11px] text-slate-400">
              {approvals.filter((a) => a.status === 'Pending').length} awaiting sign-off
            </p>
          </div>
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
        </button>
      </div>

      {/* Per-Project Calendar Switcher Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setSelectedProjectId('all')}
          className={cn(
            'rounded-xl border p-4 text-left transition-colors cursor-pointer',
            selectedProjectId === 'all'
              ? 'border-[#2563EB] bg-[#2563EB]/10'
              : 'border-slate-800 bg-slate-900 hover:border-slate-700'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">All Projects</span>
            <CalendarDays className="h-4 w-4 text-[#2563EB]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
            {contentCalendarItems.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {computeCalendarStats(contentCalendarItems).outstanding} outstanding ·{' '}
            {computeCalendarStats(contentCalendarItems).generatedCount} generated
          </p>
        </button>

        {projects.map((project) => {
          const pItems = contentCalendarItems.filter((i) => i.projectId === project.id);
          const stats = computeCalendarStats(pItems);
          const active = selectedProjectId === project.id;
          return (
            <button
              key={project.id}
              type="button"
              onClick={() => setSelectedProjectId(project.id)}
              className={cn(
                'rounded-xl border p-4 text-left transition-colors cursor-pointer',
                active
                  ? 'border-[#2563EB] bg-[#2563EB]/10'
                  : 'border-slate-800 bg-slate-900 hover:border-slate-700'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-white">
                  {project.title}
                </span>
                <span className="shrink-0 font-mono text-xs text-slate-400">
                  {stats.totalDays}d
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                <span>{stats.outstanding} outstanding</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {stats.completionPct}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-[#2563EB] transition-all"
                  style={{ width: `${stats.completionPct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Total Scenes</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
              {kpis.totalScenes}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Days Planned</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
              {kpis.totalDays}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wider text-amber-400/90">Outstanding</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-300">
              {kpis.outstanding}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wider text-cyan-400/90">In Progress</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-cyan-300">
              {kpis.inProgress}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wider text-blue-400/90">Ready to Post</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-blue-300">
              {kpis.ready}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wider text-emerald-400/90">Published</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-300">
              {kpis.published}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters + View Mode */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          {BUCKET_FILTERS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBucketFilter(b.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                bucketFilter === b.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search theme, prompt, day..."
              aria-label="Search content calendar"
              className="pl-9"
            />
          </div>

          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer',
                viewMode === 'table'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>9-Col Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer',
                viewMode === 'day'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>By Day</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="space-y-3">
          <div className="h-16 rounded-xl border border-slate-800 bg-slate-900" />
          <div className="h-48 rounded-xl border border-slate-800 bg-slate-900" />
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title={
            contentCalendarItems.length === 0
              ? 'No content calendar scenes yet'
              : 'No scenes match your current filters'
          }
          description={
            contentCalendarItems.length === 0
              ? 'Import the attached ProcessProof Day 10–30 CSV or ask the Creative Director to generate a multi-day calendar for any project.'
              : 'Adjust the project selector, status filter, or search text to view other scenes.'
          }
          action={
            contentCalendarItems.length === 0 ? (
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => void handleImportProcessProofCsv()} disabled={busy}>
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Import ProcessProof Day 10–30 CSV</span>
                </Button>
                <Button
                  variant="outline"
                  disabled={projects.length === 0}
                  onClick={() => setShowGenModal(true)}
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Generate with Creative Director</span>
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1380px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/90 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {selectedProjectId === 'all' ? (
                    <th className="whitespace-nowrap px-3 py-3">Project</th>
                  ) : null}
                  {CONTENT_CALENDAR_HEADERS.map((header) => (
                    <th key={header} className="whitespace-nowrap px-3 py-3">
                      {header}
                    </th>
                  ))}
                  <th className="whitespace-nowrap px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredItems.map((item, idx) => {
                  const prev = idx > 0 ? filteredItems[idx - 1] : null;
                  const isFirstOfDay =
                    !prev || prev.projectId !== item.projectId || prev.day !== item.day;
                  const dayKey = `${item.projectId}::${item.day}`;
                  const linkedVideo = linkedVideoByDayKey.get(dayKey);
                  const matchingGroup = isFirstOfDay
                    ? dayGroups.find(
                        (g) => g.projectId === item.projectId && g.day === item.day
                      )
                    : undefined;
                  return (
                  <tr
                    key={item.id}
                    className="align-top transition-colors hover:bg-slate-900/70"
                  >
                    {selectedProjectId === 'all' ? (
                      <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-300">
                        {projectMap.get(item.projectId) || 'Project'}
                      </td>
                    ) : null}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-white">{item.day}</div>
                      {isFirstOfDay && item.orchestrationStatus && item.orchestrationStatus !== 'PLANNED' ? (
                        <div className="mt-1 border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                          {item.orchestrationStatus}
                        </div>
                      ) : null}
                      {isFirstOfDay && linkedVideo ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/video-studio?tab=shots&projectId=${encodeURIComponent(linkedVideo.id)}`
                            )
                          }
                          className="mt-1 inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-950/30 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-950/50 cursor-pointer"
                        >
                          <Clapperboard className="h-2.5 w-2.5" />
                          <span>{linkedVideo.approvedShots}/{linkedVideo.totalShots}</span>
                        </button>
                      ) : null}
                      {isFirstOfDay && matchingGroup ? (
                        <div className="mt-1 flex flex-col gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleDayApproval(matchingGroup)}
                            className={cn(
                              'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-mono cursor-pointer',
                              matchingGroup.rows.every((r) => r.approvalState === 'APPROVED')
                                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                            )}
                          >
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            <span>
                              {matchingGroup.rows.every((r) => r.approvalState === 'APPROVED')
                                ? 'APPROVED'
                                : 'APPROVE'}
                            </span>
                          </button>
                          {matchingGroup.rows.some((r) => r.approvalState === 'APPROVED') ? (
                            <button
                              type="button"
                              disabled={launchingDayKey === matchingGroup.key}
                              onClick={() => void handleLaunchAutonomousProduction(matchingGroup)}
                              className="inline-flex items-center gap-1 rounded border border-blue-500/40 bg-blue-950/30 px-1.5 py-0.5 text-[10px] font-medium text-blue-300 hover:bg-blue-950/50 cursor-pointer"
                            >
                              <Play className="h-2.5 w-2.5" />
                              <span>
                                {productionByDayKey.has(matchingGroup.key) ? 'Pipeline' : 'Run Auto'}
                              </span>
                            </button>
                          ) : !linkedVideo ? (
                            <button
                              type="button"
                              disabled={launchingDayKey === matchingGroup.key}
                              onClick={() => void handleSendDayToProduction(matchingGroup)}
                              className="inline-flex items-center gap-1 rounded border border-blue-500/30 bg-blue-950/30 px-1.5 py-0.5 text-[10px] font-medium text-blue-300 hover:bg-blue-950/50 cursor-pointer"
                            >
                              <Rocket className="h-2.5 w-2.5" />
                              <span>{launchingDayKey === matchingGroup.key ? '...' : 'Produce'}</span>
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 min-w-[160px] max-w-[200px] font-medium text-slate-100">
                      {item.theme}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-300">
                      {item.scene}
                    </td>
                    <td className="px-3 py-3 min-w-[140px] max-w-[170px] text-slate-400">
                      {item.scenePurpose}
                    </td>
                    <td className="px-3 py-3 min-w-[220px] max-w-[260px] text-slate-300">
                      <p className="line-clamp-3 leading-relaxed">{item.imagePrompt}</p>
                      {item.imagePrompt ? (
                        <button
                          type="button"
                          onClick={() => void handleCopy(`img-${item.id}`, item.imagePrompt)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:text-blue-400 cursor-pointer"
                        >
                          {copiedKey === `img-${item.id}` ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedKey === `img-${item.id}` ? 'Copied' : 'Copy prompt'}</span>
                        </button>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 min-w-[200px] max-w-[240px] text-slate-300">
                      <p className="line-clamp-3 leading-relaxed">{item.animationPrompt}</p>
                      {item.animationPrompt ? (
                        <button
                          type="button"
                          onClick={() => void handleCopy(`anim-${item.id}`, item.animationPrompt)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:text-blue-400 cursor-pointer"
                        >
                          {copiedKey === `anim-${item.id}` ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedKey === `anim-${item.id}` ? 'Copied' : 'Copy motion'}</span>
                        </button>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 min-w-[200px] max-w-[240px] text-slate-300">
                      <p className="line-clamp-3 leading-relaxed">{item.voiceover}</p>
                      {item.voiceover ? (
                        <button
                          type="button"
                          onClick={() => void handleCopy(`vo-${item.id}`, item.voiceover)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:text-blue-400 cursor-pointer"
                        >
                          {copiedKey === `vo-${item.id}` ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedKey === `vo-${item.id}` ? 'Copied' : 'Copy script'}</span>
                        </button>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 min-w-[150px] max-w-[190px] text-slate-200">
                      {item.onScreenText}
                    </td>
                    <td className="px-3 py-3 min-w-[220px]">
                      <select
                        aria-label={`Production status for Day ${item.day} ${item.scene}`}
                        value={item.productionStatus}
                        onChange={(e) =>
                          void handleStatusChange(
                            item.id,
                            e.target.value as ContentProductionStatus
                          )
                        }
                        className={cn(
                          'w-full rounded-lg border px-2 py-1.5 text-[11px] font-medium focus:outline-none',
                          getStatusBadgeClass(item.productionStatus)
                        )}
                      >
                        {CONTENT_PRODUCTION_STATUSES.map((status) => (
                          <option key={status} value={status} className="bg-slate-900 text-slate-100">
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Expand prompt with 30-Day Content System blueprint"
                          onClick={() => {
                            openEditModal(item);
                            void handleExpandPromptWithBlueprint({
                              projectId: item.projectId,
                              day: item.day,
                              theme: item.theme,
                              scene: item.scene,
                              scenePurpose: item.scenePurpose,
                              imagePrompt: item.imagePrompt,
                              animationPrompt: item.animationPrompt,
                              voiceover: item.voiceover,
                              onScreenText: item.onScreenText,
                            });
                          }}
                          className="rounded-lg p-1.5 text-blue-400 hover:bg-blue-950/60 hover:text-blue-300 cursor-pointer"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Send to AI Twin Studio"
                          onClick={() => handleSendToTwin(item)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                        >
                          <Clapperboard className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Edit scene"
                          onClick={() => openEditModal(item)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {item.assetUrl && /^https?:\/\//.test(item.assetUrl) ? (
                          <a
                            href={item.assetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open linked asset"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {dayGroups.map((group) => {
            const groupStats = computeCalendarStats(group.rows);
            const linkedVideo = linkedVideoByDayKey.get(`${group.projectId}::${group.day}`);
            const isLaunching = launchingDayKey === group.key;
            return (
              <Card key={group.key}>
                <CardHeader className="pb-3 border-b border-slate-800">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono font-semibold text-[#2563EB]">
                          DAY {group.day}
                        </span>
                        <span>·</span>
                        <span>{group.projectTitle}</span>
                        <span>·</span>
                        <span>
                          {groupStats.generatedCount}/{groupStats.totalScenes} generated
                        </span>
                        {linkedVideo ? (
                          <>
                            <span>·</span>
                            <span className="text-emerald-400 font-medium">
                              In Production ({linkedVideo.approvedShots}/{linkedVideo.totalShots} beats approved)
                            </span>
                          </>
                        ) : null}
                      </div>
                      <CardTitle className="mt-1 text-base">{group.theme}</CardTitle>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant={group.rows.every((r) => r.approvalState === 'APPROVED') ? 'secondary' : 'outline'}
                        disabled={busy}
                        onClick={() => void handleToggleDayApproval(group)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {group.rows.every((r) => r.approvalState === 'APPROVED')
                            ? 'Approved for Production'
                            : 'Approve Day'}
                        </span>
                      </Button>
                      {group.rows.some((r) => r.approvalState === 'APPROVED') ? (
                        <Button
                          size="sm"
                          disabled={isLaunching}
                          onClick={() => void handleLaunchAutonomousProduction(group)}
                        >
                          {isLaunching ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {productionByDayKey.has(group.key)
                              ? 'Open Production Pipeline'
                              : isLaunching
                                ? 'Orchestrating...'
                                : 'Run Autonomous Production'}
                          </span>
                        </Button>
                      ) : null}
                      {linkedVideo ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            navigate(
                              `/video-studio?tab=shots&projectId=${encodeURIComponent(linkedVideo.id)}`
                            )
                          }
                        >
                          <Clapperboard className="h-3.5 w-3.5" />
                          <span>Open in Video Studio</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isLaunching}
                          onClick={() => void handleSendDayToProduction(group)}
                        >
                          {isLaunching ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Rocket className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isLaunching ? 'Sending...' : 'Send Day to Video Studio'}
                          </span>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void handleCopy(`dayvo-${group.key}`, group.fullNarration)
                        }
                      >
                        {copiedKey === `dayvo-${group.key}` ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copy Full Day Narration</span>
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {group.fullNarration}
                  </p>
                </CardHeader>
                <CardContent className="p-0 divide-y divide-slate-800">
                  {group.rows.map((item) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12 lg:items-start"
                    >
                      <div className="lg:col-span-2 space-y-1">
                        <p className="text-xs font-semibold text-white">{item.scene}</p>
                        <p className="text-[11px] text-slate-400">{item.scenePurpose}</p>
                        <p className="text-[11px] font-medium text-blue-300 pt-1">
                          {item.onScreenText}
                        </p>
                      </div>
                      <div className="lg:col-span-4 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] uppercase tracking-wider text-slate-500">
                            Image Prompt
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`img-${item.id}`, item.imagePrompt)}
                            className="text-[11px] text-[#2563EB] hover:text-blue-400 cursor-pointer"
                          >
                            {copiedKey === `img-${item.id}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {item.imagePrompt}
                        </p>
                      </div>
                      <div className="lg:col-span-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] uppercase tracking-wider text-slate-500">
                            Animation Prompt
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(`anim-${item.id}`, item.animationPrompt)
                            }
                            className="text-[11px] text-[#2563EB] hover:text-blue-400 cursor-pointer"
                          >
                            {copiedKey === `anim-${item.id}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {item.animationPrompt}
                        </p>
                      </div>
                      <div className="lg:col-span-3 space-y-2">
                        <select
                          aria-label={`Status for Day ${item.day} ${item.scene}`}
                          value={item.productionStatus}
                          onChange={(e) =>
                            void handleStatusChange(
                              item.id,
                              e.target.value as ContentProductionStatus
                            )
                          }
                          className={cn(
                            'w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-medium focus:outline-none',
                            getStatusBadgeClass(item.productionStatus)
                          )}
                        >
                          {CONTENT_PRODUCTION_STATUSES.map((status) => (
                            <option key={status} value={status} className="bg-slate-900 text-slate-100">
                              {status}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleSendToTwin(item)}
                          >
                            <Clapperboard className="h-3.5 w-3.5" />
                            <span>AI Twin</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal(item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Creative Director Generator Modal */}
      {showGenModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setShowGenModal(false)}
            aria-hidden="true"
          />
          <Card className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle>Creative Director — Generate Content Calendar</CardTitle>
                <CardDescription>
                  Generates rows in the exact 9-column production prompt format matching your ProcessProof CSV.
                </CardDescription>
              </div>
              <button
                type="button"
                aria-label="Close generator modal"
                onClick={() => setShowGenModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <form onSubmit={handleGenerateCalendar} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="gen-project">Project</Label>
                    <select
                      id="gen-project"
                      value={genProjectId}
                      onChange={(e) => setGenProjectId(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gen-start">Start Day</Label>
                    <Input
                      id="gen-start"
                      type="number"
                      min={1}
                      max={365}
                      value={genStartDay}
                      onChange={(e) => setGenStartDay(Number(e.target.value) || 1)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gen-days">Days (1–14)</Label>
                    <Input
                      id="gen-days"
                      type="number"
                      min={1}
                      max={14}
                      value={genDayCount}
                      onChange={(e) => setGenDayCount(Number(e.target.value) || 5)}
                    />
                  </div>
                </div>

                {genProject && genProjectRouting?.isEngineeringProject ? (
                  <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-100">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <div className="space-y-1">
                          <p className="font-semibold text-amber-200">
                            This looks like a code &amp; architecture project, not a video campaign.
                          </p>
                          <p className="leading-relaxed text-amber-100/90">
                            Creative Director only produces social video topics, image prompts, and voiceover scripts — it does not resolve code fixes or audits. Route this project to QA Director / Development instead.
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          setShowGenModal(false);
                          navigate(buildMissionControlFixUrl(genProject.title, genProject.description));
                        }}
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Send to Code Fix Workflow</span>
                      </Button>
                    </div>
                    <label className="flex items-center gap-2 border-t border-amber-500/20 pt-2.5 text-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genAllowCodeProjectOverride}
                        onChange={(e) => setGenAllowCodeProjectOverride(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-amber-500/50 bg-slate-950"
                      />
                      <span>Generate video topics for this project anyway</span>
                    </label>
                  </div>
                ) : null}

                <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-xs">
                      <BookOpen
                        className={`h-4 w-4 shrink-0 ${blueprintTraining.found ? 'text-emerald-400' : 'text-amber-300'}`}
                      />
                      <span className={blueprintTraining.found ? 'text-emerald-200 font-medium' : 'text-amber-200 font-medium'}>
                        {blueprintTraining.found
                          ? `Blueprint active: ${blueprintTraining.title} (${blueprintTraining.excerpts.length} excerpts)`
                          : 'No 30-Day Content System file uploaded yet — using default 30-day structure'}
                      </span>
                    </div>
                    {!blueprintTraining.found ? (
                      <button
                        type="button"
                        onClick={() => {
                          setShowGenModal(false);
                          navigate('/knowledge');
                        }}
                        className="text-xs font-medium text-blue-300 hover:text-blue-200 underline underline-offset-2 cursor-pointer self-start sm:self-auto"
                      >
                        Upload blueprint in Knowledge
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="gen-blueprint" className="text-[11px] text-slate-400">
                        Methodology Blueprint Book
                      </Label>
                      <select
                        id="gen-blueprint"
                        value={blueprintBookKey}
                        onChange={(e) => setBlueprintBookKey(e.target.value)}
                        className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-100"
                      >
                        <option value="auto">Auto (AI-Powered 30-Day Content System)</option>
                        {readableManuscripts.map((ms) => (
                          <option key={ms.key} value={ms.key}>
                            {ms.bookTitle} ({ms.chapters.length} ch)
                          </option>
                        ))}
                        <option value="none">No Blueprint Book</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="gen-source-book" className="text-[11px] text-slate-400">
                        Project Source Book (Optional Topic Content)
                      </Label>
                      <select
                        id="gen-source-book"
                        value={genSourceBookKey}
                        onChange={(e) => setGenSourceBookKey(e.target.value)}
                        className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-100"
                      >
                        <option value="auto">Auto-match project topic</option>
                        {readableManuscripts.map((ms) => (
                          <option key={ms.key} value={ms.key}>
                            {ms.bookTitle} ({ms.chapters.length} ch)
                          </option>
                        ))}
                        <option value="none">None (project brief only)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="gen-master-prompts" className="text-[11px] text-slate-400">
                        Master Prompts Training
                      </Label>
                      <select
                        id="gen-master-prompts"
                        value={masterPromptId}
                        onChange={(e) => setMasterPromptId(e.target.value)}
                        className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-100"
                      >
                        <option value="auto">Auto (top relevant Master Prompts)</option>
                        {activeMasterPrompts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                        <option value="none">None</option>
                      </select>
                    </div>
                  </div>
                  {activeMasterPrompts.length > 0 ? (
                    <p className="text-[11px] text-blue-300/90 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {masterPromptId === 'none'
                          ? 'Master Prompts disabled for this run.'
                          : matchedMasterPrompts.length > 0
                            ? `Active Master Prompts: ${matchedMasterPrompts.map((p) => p.name).join(', ')}`
                            : 'No matching Master Prompts selected.'}
                      </span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      No Master Prompts saved yet —{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setShowGenModal(false);
                          navigate('/knowledge');
                        }}
                        className="text-blue-300 hover:text-blue-200 underline underline-offset-2 cursor-pointer"
                      >
                        import or add Master Prompts in Knowledge
                      </button>
                      .
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2.5">
                    <span className="text-[11px] text-slate-400 mr-1">30-Day Quick Batch:</span>
                    {THIRTY_DAY_BATCHES.map((batch) => (
                      <button
                        key={batch.label}
                        type="button"
                        onClick={() => {
                          setGenStartDay(batch.startDay);
                          setGenDayCount(batch.dayCount);
                          setGenFocus((prev) =>
                            prev.includes('Phase ')
                              ? batch.phaseFocus
                              : [batch.phaseFocus, prev.trim()].filter(Boolean).join(' ')
                          );
                        }}
                        className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-blue-500 hover:text-white cursor-pointer"
                      >
                        {batch.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const standaloneProj = projects.find((proj) =>
                          proj.title.toLowerCase().includes('standalone explorations')
                        );
                        if (standaloneProj) setGenProjectId(standaloneProj.id);
                        const paintingPrompt = activeMasterPrompts.find((p) =>
                          p.name.toLowerCase().includes('educational painting video')
                        );
                        if (paintingPrompt) setMasterPromptId(paintingPrompt.id);
                        setBlueprintBookKey('none');
                        setGenSourceBookKey('none');
                        setGenDayCount(1);
                        setGenScenesPerDay(5);
                        setGenAspect('16:9');
                        setGenPalette(
                          'Exact original painting medium, brushwork, color palette, texture, and period features preserved; do not modernize, smooth, or photorealize; soft volumetric lighting, painterly yet alive, 4K; no text overlays during animation'
                        );
                        setGenFocus(
                          'Educational painting video (40s: 5 continuous 8-second scenes). Painting Title: [PAINTING TITLE] | Artist: [ARTIST NAME] | Key moving elements: [list 3-4]. No music; natural ambient sound + per-scene voiceover only; text overlays post-production only.'
                        );
                      }}
                      className="rounded-md border border-amber-500/50 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer"
                    >
                      Painting Video (5×8s)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="gen-scenes">Scenes per Day</Label>
                    <select
                      id="gen-scenes"
                      value={genScenesPerDay}
                      onChange={(e) => setGenScenesPerDay(Number(e.target.value))}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      <option value={2}>2 scenes / day</option>
                      <option value={3}>3 scenes / day (standard)</option>
                      <option value={4}>4 scenes / day</option>
                      <option value={5}>5 scenes / day</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gen-aspect">Aspect Ratio</Label>
                    <select
                      id="gen-aspect"
                      value={genAspect}
                      onChange={(e) => setGenAspect(e.target.value as '9:16' | '16:9' | '1:1')}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      <option value="9:16">9:16 (Vertical Reels / Shorts)</option>
                      <option value="16:9">16:9 (Horizontal YouTube)</option>
                      <option value="1:1">1:1 (Square)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gen-model">AI Model</Label>
                    <select
                      id="gen-model"
                      value={genModelKey}
                      onChange={(e) => setGenModelKey(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      {textModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gen-palette">Visual Style & Palette</Label>
                  <Input
                    id="gen-palette"
                    value={genPalette}
                    onChange={(e) => setGenPalette(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gen-focus">Campaign Focus / Topics (Optional)</Label>
                  <Textarea
                    id="gen-focus"
                    rows={2}
                    placeholder="e.g., Focus on cash flow mistakes, compliance readiness, and practical SME checklists..."
                    value={genFocus}
                    onChange={(e) => setGenFocus(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowGenModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      genBusy ||
                      Boolean(genProjectRouting?.isEngineeringProject && !genAllowCodeProjectOverride)
                    }
                  >
                    {genBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Generating Calendar...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        <span>Generate {genDayCount * genScenesPerDay} Scenes</span>
                      </>
                    )}
                  </Button>
                </div>
              </form>

              {genMeta ? (
                <p className="rounded-lg border border-blue-500/30 bg-blue-950/30 px-3 py-2 text-xs text-blue-300">
                  {genMeta}
                </p>
              ) : null}

              {genPreview ? (
                <div className="space-y-3 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-white">
                      Preview ({genPreview.length} scenes)
                    </h4>
                    <Button disabled={busy} onClick={() => void handleSaveGenerated()}>
                      {busy ? 'Saving...' : 'Save All to Database'}
                    </Button>
                  </div>
                  <div className="max-h-72 overflow-auto rounded-lg border border-slate-800">
                    <table className="w-full min-w-[760px] text-left text-xs">
                      <thead className="sticky top-0 bg-slate-950 text-[11px] text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Day</th>
                          <th className="px-3 py-2">Theme</th>
                          <th className="px-3 py-2">Scene</th>
                          <th className="px-3 py-2">Purpose</th>
                          <th className="px-3 py-2">On-screen text</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {genPreview.map((r, i) => (
                          <tr key={`${r.day}-${r.scene}-${i}`}>
                            <td className="px-3 py-2 font-mono text-white">{r.day}</td>
                            <td className="px-3 py-2 text-slate-200">{r.theme}</td>
                            <td className="px-3 py-2 text-slate-300 whitespace-nowrap">
                              {r.scene}
                            </td>
                            <td className="px-3 py-2 text-slate-400">{r.scenePurpose}</td>
                            <td className="px-3 py-2 text-blue-300">{r.onScreenText}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Add / Edit Scene Modal */}
      {showAddModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setShowAddModal(false)}
            aria-hidden="true"
          />
          <Card className="relative z-10 max-h-[90vh] w-full max-w-3xl overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle>{editingItem ? 'Edit Content Scene' : 'Add Content Scene'}</CardTitle>
              <button
                type="button"
                aria-label="Close scene modal"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSaveScene} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  {!editingItem ? (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="sc-project">Project</Label>
                      <select
                        id="sc-project"
                        value={draftProjectId}
                        onChange={(e) => setDraftProjectId(e.target.value)}
                        className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-day">Day</Label>
                    <Input
                      id="sc-day"
                      type="number"
                      min={1}
                      max={365}
                      value={draftDay}
                      onChange={(e) => setDraftDay(Number(e.target.value) || 1)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-scene">Scene</Label>
                    <Input
                      id="sc-scene"
                      value={draftScene}
                      onChange={(e) => {
                        setDraftScene(e.target.value);
                        const m = e.target.value.match(/(\d+)/);
                        if (m?.[1]) setDraftSceneOrder(Math.max(1, Number(m[1])));
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-theme">Theme</Label>
                    <Input
                      id="sc-theme"
                      required
                      value={draftTheme}
                      onChange={(e) => setDraftTheme(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-purpose">Scene purpose</Label>
                    <Input
                      id="sc-purpose"
                      value={draftPurpose}
                      onChange={(e) => setDraftPurpose(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2.5 rounded-lg border border-blue-500/30 bg-blue-950/20 p-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-blue-200">
                        Expand Prompts with Blueprint
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {blueprintTraining.found
                          ? `Uses "${blueprintTraining.title}"${matchedMasterPrompts.length > 0 ? ` + ${matchedMasterPrompts.length} active Master Prompt${matchedMasterPrompts.length === 1 ? '' : 's'}` : ''} to expand image, animation, voiceover, and caption prompts.`
                          : matchedMasterPrompts.length > 0
                            ? `Uses ${matchedMasterPrompts.length} active Master Prompt${matchedMasterPrompts.length === 1 ? '' : 's'} (upload "AI-Powered 30-Day Content System" in Knowledge to add your book blueprint).`
                            : 'Upload "AI-Powered 30-Day Content System" or add Master Prompts in Knowledge to train this expander.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={expandingPrompt || !draftTheme.trim()}
                      onClick={() => void handleExpandPromptWithBlueprint()}
                    >
                      {expandingPrompt ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      <span>{expandingPrompt ? 'Expanding...' : 'Expand with Blueprint'}</span>
                    </Button>
                  </div>
                  <Input
                    placeholder="Optional focus (e.g., stronger opening hook, warmer daylight B-roll, 30s TTS pace)..."
                    value={expandInstructions}
                    onChange={(e) => setExpandInstructions(e.target.value)}
                  />
                  {expandError ? <p className="text-xs text-red-400">{expandError}</p> : null}
                  {expandBlueprintNotes ? (
                    <p className="text-xs text-emerald-300">{expandBlueprintNotes}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sc-img">Image prompt (copy/paste)</Label>
                  <Textarea
                    id="sc-img"
                    rows={3}
                    value={draftImagePrompt}
                    onChange={(e) => setDraftImagePrompt(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sc-anim">Animation prompt (copy/paste)</Label>
                  <Textarea
                    id="sc-anim"
                    rows={2}
                    value={draftAnimPrompt}
                    onChange={(e) => setDraftAnimPrompt(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sc-vo">Voiceover (full day narration)</Label>
                  <Textarea
                    id="sc-vo"
                    rows={3}
                    value={draftVoiceover}
                    onChange={(e) => setDraftVoiceover(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-text">On-screen text</Label>
                    <Input
                      id="sc-text"
                      value={draftOnScreen}
                      onChange={(e) => setDraftOnScreen(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-status">Production status</Label>
                    <select
                      id="sc-status"
                      value={draftStatus}
                      onChange={(e) =>
                        setDraftStatus(e.target.value as ContentProductionStatus)
                      }
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                    >
                      {CONTENT_PRODUCTION_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-url">Generated Asset URL (Optional)</Label>
                    <Input
                      id="sc-url"
                      placeholder="https://..."
                      value={draftAssetUrl}
                      onChange={(e) => setDraftAssetUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sc-notes">Tracker Notes (Optional)</Label>
                    <Input
                      id="sc-notes"
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                  <p className="text-xs font-semibold text-white">
                    Production Orchestrator Brief &amp; Approval Metadata
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="sc-approval">Calendar Approval</Label>
                      <select
                        id="sc-approval"
                        value={draftApprovalState}
                        onChange={(e) => setDraftApprovalState(e.target.value as CalendarApprovalState)}
                        className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-100"
                      >
                        <option value="PLANNED">PLANNED</option>
                        <option value="APPROVED">APPROVED</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-vstyle">Visual Production Style</Label>
                      <select
                        id="sc-vstyle"
                        value={draftVisualStyle}
                        onChange={(e) => setDraftVisualStyle(e.target.value)}
                        className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-100"
                      >
                        {VISUAL_STYLE_PRESETS.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-platform">Platform</Label>
                      <Input
                        id="sc-platform"
                        value={draftPlatform}
                        onChange={(e) => setDraftPlatform(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-audience">Target Audience</Label>
                      <Input
                        id="sc-audience"
                        value={draftTargetAudience}
                        onChange={(e) => setDraftTargetAudience(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-format">Content Format</Label>
                      <Input
                        id="sc-format"
                        value={draftContentFormat}
                        onChange={(e) => setDraftContentFormat(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-brand">Campaign / Brand</Label>
                      <Input
                        id="sc-brand"
                        value={draftCampaignBrand}
                        onChange={(e) => setDraftCampaignBrand(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-pubdate">Publication Date</Label>
                      <Input
                        id="sc-pubdate"
                        placeholder="e.g., 2026-05-15"
                        value={draftPublishDate}
                        onChange={(e) => setDraftPublishDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-cta">Call to Action</Label>
                      <Input
                        id="sc-cta"
                        value={draftCallToAction}
                        onChange={(e) => setDraftCallToAction(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-outfmt">Required Output Formats</Label>
                      <Input
                        id="sc-outfmt"
                        value={draftOutputFormats}
                        onChange={(e) => setDraftOutputFormats(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="sc-cdir">Creative Direction</Label>
                      <Textarea
                        id="sc-cdir"
                        rows={2}
                        value={draftCreativeDirection}
                        onChange={(e) => setDraftCreativeDirection(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sc-msg">Required Messaging</Label>
                      <Textarea
                        id="sc-msg"
                        rows={2}
                        value={draftRequiredMessaging}
                        onChange={(e) => setDraftRequiredMessaging(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sc-bguide">Brand Guidelines</Label>
                    <Input
                      id="sc-bguide"
                      value={draftBrandGuidelines}
                      onChange={(e) => setDraftBrandGuidelines(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
                  {editingItem ? (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleDeleteScene(editingItem)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Scene</span>
                    </Button>
                  ) : (
                    <div />
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setShowAddModal(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={busy}>
                      {busy ? 'Saving...' : 'Save Scene'}
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
