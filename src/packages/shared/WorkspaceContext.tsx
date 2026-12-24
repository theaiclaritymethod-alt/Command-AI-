import * as React from 'react';
import { useAuth } from '../auth/AuthContext.tsx';
import { enableNetwork } from 'firebase/firestore';
import { authorizedFetch, db, isFirestoreOfflineError } from '../database/firebase.ts';
import {
  createAuthorBook,
  createProject,
  createWorkflowTask,
  deleteAuthorBook,
  deleteKnowledgeDoc,
  fetchActivityLogs,
  fetchApprovals,
  fetchAuthorBooks,
  fetchBusinessSettings,
  fetchKnowledgeDocs,
  fetchMissions,
  fetchProjects,
  fetchTasks,
  importKnowledgeDoc,
  importMelanieKoenCatalog,
  importProcessProofBundle,
  importUbuntuPrelaunchBundle,
  importUbuntuRecoveryBundle,
  abortMissionCascade,
  abortTaskCascade,
  abortApprovalCascade,
  moveWorkflowTaskStage,
  saveBusinessSettings,
  submitDeliverableForApproval,
  submitExecutiveMission,
  updateApprovalStatus,
  updateKnowledgeDocStatus,
  updateWorkflowTaskStatus,
} from '../database/repository.ts';
import {
  pickShredQuip,
  resolveMissionDepartment,
  resolveWorkerDepartment,
  type MissionShredEvent,
} from '../domains/missionAbort.ts';
import {
  addVideoShotsAndPromptsBatch,
  approvePromptVariantExclusive,
  createVideoProjectWithBeats,
  deleteVideoShotDoc,
  fetchVideoExportPacks,
  fetchVideoProjects,
  fetchVideoPrompts,
  fetchVideoResults,
  fetchVideoRevisions,
  fetchVideoShots,
  launchCalendarDayToProductionBatch,
  logVideoGenerationResult,
  saveShotPromptVariants,
  saveVideoDiagnosisRevision,
  saveVideoExportPackDoc,
  updateVideoProjectDoc,
  deleteVideoProjectCascade,
  updateVideoPromptDoc,
  updateVideoShotDoc,
  type CreateVideoProjectInput,
} from '../database/videoRepository.ts';
import {
  buildDayWorkflowTaskDrafts,
  extractDayContinuousScript,
  getBrandVisualDefaults,
  inferVideoBrand,
  parseCalendarTag,
  parseTaskTag,
  parseVideoProjectTag,
} from '../domains/pipelineLinks.ts';
import {
  buildRuleBasedDiagnosis,
  buildRuleBasedPromptVariants,
  buildRuleBasedShots,
  getSavedHeyGenMode,
  repairVideoShotsFromProject,
  VIDEO_SAMPLE_PRESETS,
  type VideoDiagnosisDraftOutput,
  type VideoFailureTag,
  type VideoPromptDraftInput,
  type VideoResultStatus,
  type VideoShotDraftInput,
  type VideoShotStatus,
  type VideoToolId,
} from '../domains/videoStudio.ts';
import {
  createTradingBotDoc,
  deleteTradingBotDoc,
  fetchTradingBots,
  importTradingProjectBundle,
  updateTradingBotDoc,
  type CreateTradingBotInput,
} from '../database/tradingRepository.ts';
import {
  createSavedPromptDoc,
  deleteSavedPromptDoc,
  fetchSavedPrompts,
  importMasterPromptsBundle,
  importSavedPromptsBatch,
  updateSavedPromptDoc,
  type CreateSavedPromptInput,
} from '../database/promptsRepository.ts';
import {
  PAINTING_VIDEO_PROMPT_NAME,
  SAVED_PROMPTS_PRESET,
  STANDALONE_EXPLORATIONS_PROJECT,
  type SavedPromptPreset,
} from '../domains/prompts.ts';
import {
  approveContentCalendarItemsBatch,
  createContentCalendarItemDoc,
  deleteContentCalendarItemDoc,
  fetchContentCalendarItems,
  importContentCalendarBatch,
  updateContentCalendarItemDoc,
  updateContentCalendarStatusDoc,
} from '../database/contentCalendarRepository.ts';
import {
  DEFAULT_AUTONOMY_SETTINGS,
  deleteProductionProjectCascade,
  fetchAutonomySettings,
  fetchProductionApiJobs,
  fetchProductionProjects,
  fetchProductionWorkOrders,
  saveAutonomySettingsDoc,
} from '../database/productionRepository.ts';
import {
  applyHumanQcOverrideOnOrder,
  createProductionProjectFromApprovedCalendar,
  runProductionOrchestrator,
} from '../production/orchestrator.ts';
import type { ParsedCalendarCsvRow } from '../domains/contentCalendar.ts';
import {
  countTodaysPaidRuns,
  createAiRunDoc,
  DEFAULT_AI_ROUTER_CONFIG,
  deleteAiRunDoc,
  fetchAiRouterConfig,
  fetchAiRuns,
  rateAiRunDoc,
  saveAiRouterConfigDoc,
  type SaveAiRouterConfigInput,
} from '../database/aiRouterRepository.ts';
import {
  BUILTIN_AI_MODELS,
  parseCustomModelsJson,
  type AiCostTier,
  type AiModelOption,
  type AiModality,
  type AiProviderId,
  type AiTaskCategory,
} from '../domains/aiRouter.ts';
import type {
  ActivityLogRecord,
  AiRouterConfigRecord,
  AiRunRecord,
  ApprovalRecord,
  AuthorBookRecord,
  AutonomyCheckpointSettings,
  BusinessSettingsRecord,
  CalendarApprovalState,
  ContentCalendarItemRecord,
  ContentProductionStatus,
  KnowledgeDocRecord,
  KnowledgeDocStatus,
  MissionRecord,
  ProductionApiJobRecord,
  ProductionProjectRecord,
  ProductionWorkOrderRecord,
  ProjectRecord,
  ProviderStatusClientRecord,
  SavedPromptRecord,
  TaskRecord,
  TaskStatus,
  TradingBotRecord,
  VideoExportPackRecord,
  VideoGenerationResultRecord,
  VideoProjectRecord,
  VideoPromptRevisionRecord,
  VideoPromptVersionRecord,
  VideoShotRecord,
  WorkflowStage,
} from './types.ts';
import type {
  BusinessSettingsInput,
  CreateAuthorBookInput,
  CreateContentCalendarItemInput,
  CreateProjectInput,
  CreateTaskInput,
  ImportKnowledgeDocInput,
} from './schemas.ts';
import { observability } from './logger.ts';

export class VideoGeminiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VideoGeminiUnavailableError';
  }
}

interface WorkspaceContextValue {
  missions: MissionRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  approvals: ApprovalRecord[];
  activityLogs: ActivityLogRecord[];
  knowledgeDocs: KnowledgeDocRecord[];
  authorBooks: AuthorBookRecord[];
  videoProjects: VideoProjectRecord[];
  videoShots: VideoShotRecord[];
  videoPrompts: VideoPromptVersionRecord[];
  videoResults: VideoGenerationResultRecord[];
  videoRevisions: VideoPromptRevisionRecord[];
  videoExportPacks: VideoExportPackRecord[];
  tradingBots: TradingBotRecord[];
  savedPrompts: SavedPromptRecord[];
  contentCalendarItems: ContentCalendarItemRecord[];
  productionProjects: ProductionProjectRecord[];
  productionWorkOrders: ProductionWorkOrderRecord[];
  productionApiJobs: ProductionApiJobRecord[];
  autonomySettings: AutonomyCheckpointSettings;
  runningProductionIds: string[];
  aiRouterConfig: AiRouterConfigRecord;
  aiRuns: AiRunRecord[];
  aiProviders: ProviderStatusClientRecord[];
  allAiModels: AiModelOption[];
  paidCallsToday: number;
  pendingMissionPrompt: SavedPromptRecord | null;
  setPendingMissionPrompt: (prompt: SavedPromptRecord | null) => void;
  activeShredEvent: MissionShredEvent | null;
  clearShredEvent: () => void;
  shredModalEvent: MissionShredEvent | null;
  dismissShredModal: () => void;
  settings: BusinessSettingsRecord;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  refreshAiProviders: () => Promise<void>;
  saveAiRouterSettings: (input: SaveAiRouterConfigInput) => Promise<void>;
  runSharedAiTask: (params: {
    providerId: AiProviderId;
    modelId: string;
    tier: AiCostTier;
    modality?: AiModality;
    taskCategory: AiTaskCategory;
    workerRole: string;
    systemInstruction?: string;
    prompt: string;
    missionId?: string;
    allowFreeFallback?: boolean;
  }) => Promise<{
    runId: string;
    providerId: AiProviderId;
    modelId: string;
    tier: AiCostTier;
    text: string;
    imageDataUrl?: string;
    latencyMs: number;
    fallbackUsed: boolean;
  }>;
  synthesizeElevenLabsAudio: (params: {
    text: string;
    voiceId?: string;
    modelId?: string;
    tier?: AiCostTier;
    workerRole?: string;
  }) => Promise<{
    runId: string;
    audioDataUrl: string;
    voiceId: string;
    modelId: string;
    latencyMs: number;
  }>;
  rateAiRun: (runId: string, rating: number, notes: string) => Promise<void>;
  removeAiRun: (runId: string) => Promise<void>;
  issueMission: (
    goal: string,
    options?: { assignedAgent?: string; stage?: WorkflowStage }
  ) => Promise<{
    missionId: string;
    projectId: string;
    taskId: string;
    assignedAgent: string;
    stage: WorkflowStage;
  }>;
  submitForApproval: (params: {
    title: string;
    deliverableType: string;
    summary: string;
    submittedBy: string;
    projectId?: string;
    missionId?: string;
    taskId?: string;
    videoProjectId?: string;
  }) => Promise<string>;
  abortMission: (missionId: string) => Promise<MissionShredEvent>;
  abortTask: (taskId: string) => Promise<MissionShredEvent>;
  abortApproval: (approvalId: string) => Promise<MissionShredEvent>;
  saveSettings: (input: BusinessSettingsInput) => Promise<void>;
  addProject: (input: CreateProjectInput) => Promise<string>;
  importProcessProof: () => Promise<{ projectId: string; knowledgeDocId: string }>;
  importUbuntuRecovery: () => Promise<{ projectId: string; knowledgeDocId: string }>;
  importUbuntuPrelaunch: () => Promise<{ knowledgeDocId: string; taskCount: number }>;
  importTradingBundle: () => Promise<{
    projectId: string;
    botCount: number;
    knowledgeDocId: string;
  }>;
  addTradingBot: (input: CreateTradingBotInput) => Promise<string>;
  updateTradingBot: (
    botId: string,
    patch: Partial<Omit<CreateTradingBotInput, 'projectId'>>
  ) => Promise<void>;
  removeTradingBot: (botId: string) => Promise<void>;
  importMasterPrompts: () => Promise<{ count: number; knowledgeDocId?: string }>;
  importPromptsFromCsv: (items: SavedPromptPreset[]) => Promise<{ count: number }>;
  addSavedPrompt: (input: CreateSavedPromptInput) => Promise<string>;
  updateSavedPrompt: (
    promptId: string,
    patch: Partial<CreateSavedPromptInput>
  ) => Promise<void>;
  removeSavedPrompt: (promptId: string) => Promise<void>;
  addContentCalendarItem: (input: CreateContentCalendarItemInput) => Promise<string>;
  importContentCalendarRows: (params: {
    projectId: string;
    rows: ParsedCalendarCsvRow[];
    sourceLabel: string;
  }) => Promise<{ importedCount: number; skippedCount: number }>;
  setContentCalendarStatus: (
    itemId: string,
    status: ContentProductionStatus
  ) => Promise<void>;
  updateContentCalendarItem: (
    itemId: string,
    patch: Partial<Omit<CreateContentCalendarItemInput, 'projectId'>>
  ) => Promise<void>;
  removeContentCalendarItem: (itemId: string) => Promise<void>;
  addTask: (input: CreateTaskInput) => Promise<void>;
  moveTask: (
    taskId: string,
    nextStage: WorkflowStage
  ) => Promise<{ approvalCreated: boolean }>;
  setTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  decideApproval: (
    approvalId: string,
    status: 'Approved' | 'Changes Requested'
  ) => Promise<{
    updatedTasks: number;
    updatedCalendarRows: number;
    updatedVideoProject: boolean;
  }>;
  launchCalendarDayToProduction: (params: {
    projectId: string;
    projectTitle: string;
    day: number;
    theme: string;
    items: ContentCalendarItemRecord[];
  }) => Promise<{
    videoProjectId: string;
    created: boolean;
    shotCount: number;
    taskCount: number;
  }>;
  addKnowledgeDoc: (input: ImportKnowledgeDocInput) => Promise<string>;
  setKnowledgeDocStatus: (docId: string, status: KnowledgeDocStatus) => Promise<void>;
  removeKnowledgeDoc: (docId: string) => Promise<void>;
  addAuthorBook: (input: CreateAuthorBookInput) => Promise<string>;
  importAuthorCatalog: () => Promise<{ count: number }>;
  removeAuthorBook: (bookId: string) => Promise<void>;
  addVideoProject: (input: CreateVideoProjectInput) => Promise<string>;
  loadSampleVideoProject: (presetId: string) => Promise<string>;
  editVideoProject: (
    videoProjectId: string,
    patch: Partial<CreateVideoProjectInput & { status: VideoProjectRecord['status'] }>
  ) => Promise<void>;
  abortVideoProject: (
    videoProjectId: string
  ) => Promise<{ deletedDocs: number; clearedApprovals: number; shredEvent: MissionShredEvent }>;
  generateProjectShots: (
    videoProjectId: string,
    options?: {
      useRuleFallback?: boolean;
      heygenAvailable?: boolean;
      routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
      projectOverride?: CreateVideoProjectInput;
    }
  ) => Promise<{ shotCount: number; source: string; facelessFallbackApplied?: boolean }>;
  repairProjectShots: (
    videoProjectId: string,
    options?: {
      forceAiRewrite?: boolean;
      qaFeedback?: string;
      routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
    }
  ) => Promise<{
    repairedCount: number;
    shots: VideoShotRecord[];
    prompts: VideoPromptVersionRecord[];
  }>;
  updateShot: (
    shotId: string,
    patch: Partial<{
      beatNumber: number;
      scriptExcerpt: string;
      visualGoal: string;
      shotDescription: string;
      shotType: string;
      durationSeconds: number;
      aspectRatio: VideoShotRecord['aspectRatio'];
      cameraMovement: string;
      mainSubject: string;
      environment: string;
      lighting: string;
      mood: string;
      styleNotes: string;
      negativePromptBase: string;
      recommendedToolId: VideoToolId;
      backupToolId: VideoToolId;
      status: VideoShotStatus;
      editorNotes: string;
    }>
  ) => Promise<void>;
  addManualShot: (videoProjectId: string, shot: VideoShotDraftInput) => Promise<void>;
  removeShot: (shotId: string) => Promise<void>;
  generateShotVariants: (
    shotId: string,
    options?: {
      useRuleFallback?: boolean;
      routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
    }
  ) => Promise<{ variantCount: number; source: string }>;
  editPromptVariant: (
    promptId: string,
    patch: Partial<{
      versionLabel: string;
      fullPrompt: string;
      negativePrompt: string;
      cameraNotes: string;
      motionNotes: string;
      audioNotes: string;
      continuityNotes: string;
      isApproved: boolean;
    }>
  ) => Promise<void>;
  selectApprovedVariant: (shotId: string, promptId: string) => Promise<void>;
  saveCustomPromptVariant: (params: {
    videoProjectId: string;
    shotId: string;
    variant: VideoPromptDraftInput;
    makeApproved?: boolean;
  }) => Promise<void>;
  recordVideoResult: (params: {
    videoProjectId: string;
    shotId: string;
    promptVersionId: string;
    toolProfileId: VideoToolId;
    resultUrl: string;
    screenshotUrl: string;
    rating: number;
    whatWorked: string;
    whatFailed: string;
    failureTags: VideoFailureTag[];
    status: VideoResultStatus;
  }) => Promise<string>;
  runPromptDoctor: (params: {
    shotId: string;
    originalPromptVersionId: string;
    originalPrompt: string;
    resultId: string;
    toolUsed: VideoToolId;
    failureTags: VideoFailureTag[];
    failureDescription: string;
    whatWorked: string;
    useRuleFallback?: boolean;
    routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
  }) => Promise<{ revisionId: string; output: VideoDiagnosisDraftOutput; source: string }>;
  createVideoExportPack: (params: {
    videoProjectId: string;
    title: string;
    markdownContent: string;
    approvedShotCount: number;
    totalShotCount: number;
    submitForApproval: boolean;
  }) => Promise<string>;
  approveCalendarEntries: (params: {
    itemIds: string[];
    approvalState: CalendarApprovalState;
    briefPatch?: Partial<Omit<CreateContentCalendarItemInput, 'projectId'>>;
  }) => Promise<void>;
  createAndStartProduction: (params: {
    calendarProjectId: string;
    calendarProjectTitle: string;
    day: number;
    visualStyleOverride?: string;
    autoRun?: boolean;
  }) => Promise<string>;
  runOrResumeProduction: (
    productionProjectId: string,
    options?: {
      clearedCheckpoints?: string[];
      retryOnlyFailed?: boolean;
      targetOrderIds?: string[];
    }
  ) => Promise<void>;
  pauseProductionRun: (productionProjectId: string) => void;
  overrideWorkOrderQc: (
    productionProjectId: string,
    workOrderId: string,
    reason: string
  ) => Promise<void>;
  removeProductionProject: (productionProjectId: string) => Promise<void>;
  saveAutonomySettings: (
    next: Omit<AutonomyCheckpointSettings, 'ownerId' | 'updatedAt'>
  ) => Promise<void>;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

const EMPTY_SETTINGS: BusinessSettingsRecord = {
  ownerId: '',
  businessName: '',
  industry: '',
  website: '',
  brandVoice: '',
  primaryGoal: '',
  updatedAt: null,
};

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const [missions, setMissions] = React.useState<MissionRecord[]>([]);
  const [projects, setProjects] = React.useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = React.useState<TaskRecord[]>([]);
  const [approvals, setApprovals] = React.useState<ApprovalRecord[]>([]);
  const [activityLogs, setActivityLogs] = React.useState<ActivityLogRecord[]>([]);
  const [knowledgeDocs, setKnowledgeDocs] = React.useState<KnowledgeDocRecord[]>([]);
  const [authorBooks, setAuthorBooks] = React.useState<AuthorBookRecord[]>([]);
  const [videoProjects, setVideoProjects] = React.useState<VideoProjectRecord[]>([]);
  const [videoShots, setVideoShots] = React.useState<VideoShotRecord[]>([]);
  const [videoPrompts, setVideoPrompts] = React.useState<VideoPromptVersionRecord[]>([]);
  const [videoResults, setVideoResults] = React.useState<VideoGenerationResultRecord[]>([]);
  const [videoRevisions, setVideoRevisions] = React.useState<VideoPromptRevisionRecord[]>([]);
  const [videoExportPacks, setVideoExportPacks] = React.useState<VideoExportPackRecord[]>([]);
  const [tradingBots, setTradingBots] = React.useState<TradingBotRecord[]>([]);
  const [savedPrompts, setSavedPrompts] = React.useState<SavedPromptRecord[]>([]);
  const [contentCalendarItems, setContentCalendarItems] = React.useState<
    ContentCalendarItemRecord[]
  >([]);
  const [productionProjects, setProductionProjects] = React.useState<ProductionProjectRecord[]>([]);
  const [productionWorkOrders, setProductionWorkOrders] = React.useState<
    ProductionWorkOrderRecord[]
  >([]);
  const [productionApiJobs, setProductionApiJobs] = React.useState<ProductionApiJobRecord[]>([]);
  const [autonomySettings, setAutonomySettings] = React.useState<AutonomyCheckpointSettings>({
    ownerId: '',
    ...DEFAULT_AUTONOMY_SETTINGS,
    updatedAt: null,
  });
  const [runningProductionIds, setRunningProductionIds] = React.useState<string[]>([]);
  const productionStopSignalsRef = React.useRef<Set<string>>(new Set());
  const [aiRouterConfig, setAiRouterConfig] = React.useState<AiRouterConfigRecord>({
    ownerId: '',
    ...DEFAULT_AI_ROUTER_CONFIG,
    updatedAt: null,
  });
  const [aiRuns, setAiRuns] = React.useState<AiRunRecord[]>([]);
  const [aiProviders, setAiProviders] = React.useState<ProviderStatusClientRecord[]>([]);
  const [pendingMissionPrompt, setPendingMissionPrompt] =
    React.useState<SavedPromptRecord | null>(null);
  const [activeShredEvent, setActiveShredEvent] =
    React.useState<MissionShredEvent | null>(null);
  const [shredModalEvent, setShredModalEvent] =
    React.useState<MissionShredEvent | null>(null);
  const clearShredEvent = React.useCallback(() => setActiveShredEvent(null), []);
  const dismissShredModal = React.useCallback(() => setShredModalEvent(null), []);
  const triggerShredCutscene = React.useCallback((event: MissionShredEvent) => {
    setActiveShredEvent(event);
    setShredModalEvent(event);
  }, []);
  const [settings, setSettings] = React.useState<BusinessSettingsRecord>(EMPTY_SETTINGS);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const uid = user?.uid ?? null;
  const seededPaintingSandboxRef = React.useRef<Set<string>>(new Set());

  const refreshAiProviders = React.useCallback(async () => {
    if (!uid) {
      setAiProviders([]);
      return;
    }
    try {
      const res = await authorizedFetch('/api/v1/ai-router/status');
      if (!res.ok) return;
      const data = (await res.json()) as { providers?: ProviderStatusClientRecord[] };
      if (Array.isArray(data.providers)) {
        setAiProviders(data.providers);
      }
    } catch {
      // Non-fatal if server status check momentarily unavailable
    }
  }, [uid]);

  const refresh = React.useCallback(async () => {
    if (!uid) {
      setMissions([]);
      setProjects([]);
      setTasks([]);
      setApprovals([]);
      setActivityLogs([]);
      setKnowledgeDocs([]);
      setAuthorBooks([]);
      setVideoProjects([]);
      setVideoShots([]);
      setVideoPrompts([]);
      setVideoResults([]);
      setVideoRevisions([]);
      setVideoExportPacks([]);
      setTradingBots([]);
      setSavedPrompts([]);
      setContentCalendarItems([]);
      setProductionProjects([]);
      setProductionWorkOrders([]);
      setProductionApiJobs([]);
      setAutonomySettings({
        ownerId: '',
        ...DEFAULT_AUTONOMY_SETTINGS,
        updatedAt: null,
      });
      setAiRouterConfig({
        ownerId: '',
        ...DEFAULT_AI_ROUTER_CONFIG,
        updatedAt: null,
      });
      setAiRuns([]);
      setSettings(EMPTY_SETTINGS);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const loadAll = async () =>
      Promise.all([
        fetchMissions(uid),
        fetchProjects(uid),
        fetchTasks(uid),
        fetchApprovals(uid),
        fetchActivityLogs(uid),
        fetchKnowledgeDocs(uid),
        fetchAuthorBooks(uid),
        fetchVideoProjects(uid),
        fetchVideoShots(uid),
        fetchVideoPrompts(uid),
        fetchVideoResults(uid),
        fetchVideoRevisions(uid),
        fetchVideoExportPacks(uid),
        fetchTradingBots(uid),
        fetchSavedPrompts(uid),
        fetchContentCalendarItems(uid),
        fetchAiRouterConfig(uid),
        fetchAiRuns(uid),
        fetchBusinessSettings(uid),
        fetchProductionProjects(uid),
        fetchProductionWorkOrders(uid),
        fetchProductionApiJobs(uid),
        fetchAutonomySettings(uid),
      ]);

    try {
      let result: Awaited<ReturnType<typeof loadAll>>;
      try {
        result = await loadAll();
      } catch (firstErr) {
        if (!isFirestoreOfflineError(firstErr)) throw firstErr;
        await enableNetwork(db).catch(() => undefined);
        result = await loadAll();
      }
      const [
        m,
        p,
        t,
        a,
        l,
        k,
        b,
        vp,
        vs,
        vpr,
        vres,
        vrev,
        vpack,
        tb,
        sp,
        cal,
        arc,
        aruns,
        s,
        prodProjects,
        prodOrders,
        prodJobs,
        autoSet,
      ] = result;
      setMissions(m);
      setProjects(p);
      setTasks(t);
      setApprovals(a);
      setActivityLogs(l);
      setKnowledgeDocs(k);
      setAuthorBooks(b);
      setVideoProjects(vp);
      setVideoShots(vs);
      setVideoPrompts(vpr);
      setVideoResults(vres);
      setVideoRevisions(vrev);
      setVideoExportPacks(vpack);
      setTradingBots(tb);
      setSavedPrompts(sp);
      setContentCalendarItems(cal);
      setAiRouterConfig(arc);
      setAiRuns(aruns);
      setSettings(s);
      setProductionProjects(prodProjects);
      setProductionWorkOrders(prodOrders);
      setProductionApiJobs(prodJobs);
      setAutonomySettings(autoSet);
      void refreshAiProviders();

      // One-time idempotent seed for existing & new workspaces:
      // Ensure "Standalone Explorations" project and "Educational Painting Video (40s / 5×8s)" master prompt exist.
      const seedStorageKey = `commandai_seeded_painting_sandbox_v1_${uid}`;
      const alreadySeededLocally = (() => {
        try {
          return window.localStorage.getItem(seedStorageKey) === '1';
        } catch {
          return false;
        }
      })();
      if (!alreadySeededLocally && !seededPaintingSandboxRef.current.has(uid)) {
        seededPaintingSandboxRef.current.add(uid);
        void (async () => {
          try {
            let nextProjects = p;
            let nextPrompts = sp;
            let changed = false;

            const hasStandaloneProject = p.some((proj) =>
              proj.title.trim().toLowerCase().includes('standalone explorations')
            );
            if (!hasStandaloneProject) {
              await createProject(uid, STANDALONE_EXPLORATIONS_PROJECT, 'Creative Director');
              nextProjects = await fetchProjects(uid);
              changed = true;
            }

            const paintingPreset = SAVED_PROMPTS_PRESET.find(
              (item) => item.name === PAINTING_VIDEO_PROMPT_NAME
            );
            const hasPaintingPrompt = sp.some((item) =>
              item.name.trim().toLowerCase().includes('educational painting video')
            );
            if (paintingPreset && !hasPaintingPrompt) {
              await createSavedPromptDoc(uid, paintingPreset, 'Creative Director');
              nextPrompts = await fetchSavedPrompts(uid);
              changed = true;
            }

            try {
              window.localStorage.setItem(seedStorageKey, '1');
            } catch {
              // Ignore storage errors
            }

            if (changed) {
              setProjects(nextProjects);
              setSavedPrompts(nextPrompts);
            }
          } catch {
            // Non-fatal; allow retry on next session if offline
            seededPaintingSandboxRef.current.delete(uid);
          }
        })();
      }
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        setError(
          'Cannot reach the database right now. Your workspace will retry automatically when connectivity returns.'
        );
      } else {
        observability.captureException(err, { scope: 'workspace_refresh' });
        setError('Unable to load workspace data. Please refresh or check your connection.');
      }
    } finally {
      setLoading(false);
    }
  }, [uid, refreshAiProviders]);

  React.useEffect(() => {
    if (!authReady) return;
    void refresh();
  }, [authReady, refresh]);

  React.useEffect(() => {
    if (!authReady || !uid) return;
    const handleOnline = () => {
      void enableNetwork(db)
        .catch(() => undefined)
        .finally(() => {
          void refresh();
        });
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authReady, uid, refresh]);

  const issueMission = React.useCallback(
    async (goal: string, options?: { assignedAgent?: string; stage?: WorkflowStage }) => {
      if (!user) throw new Error('Authentication required.');
      const ownerName = user.displayName || user.email || 'Founder';
      const result = await submitExecutiveMission({
        uid: user.uid,
        goal,
        ownerName,
        settings,
        assignedAgent: options?.assignedAgent,
        stage: options?.stage,
      });
      observability.trackEvent('mission_issued', {
        missionId: result.missionId,
        assignedAgent: result.assignedAgent,
        stage: result.stage,
      });
      await refresh();
      return result;
    },
    [user, settings, refresh]
  );

  const collectVideoCascadeIds = React.useCallback(
    (videoProjectIds: string[]) => {
      const vpSet = new Set(videoProjectIds.filter(Boolean));
      const existingVideoProjectIds = new Set(videoProjects.map((p) => p.id));
      return {
        projectIds: Array.from(vpSet).filter((id) => existingVideoProjectIds.has(id)),
        shotIds: videoShots.filter((s) => vpSet.has(s.videoProjectId)).map((s) => s.id),
        promptIds: videoPrompts.filter((p) => vpSet.has(p.videoProjectId)).map((p) => p.id),
        resultIds: videoResults.filter((r) => vpSet.has(r.videoProjectId)).map((r) => r.id),
        revisionIds: videoRevisions.filter((r) => vpSet.has(r.videoProjectId)).map((r) => r.id),
        packIds: videoExportPacks.filter((e) => vpSet.has(e.videoProjectId)).map((e) => e.id),
      };
    },
    [videoProjects, videoShots, videoPrompts, videoResults, videoRevisions, videoExportPacks]
  );

  const removeDeletedFromState = React.useCallback(
    (deleted: {
      missionIds?: string[];
      projectIds?: string[];
      taskIds?: string[];
      approvalIds?: string[];
      runIds?: string[];
      videoCascade?: {
        projectIds: string[];
        shotIds: string[];
        promptIds: string[];
        resultIds: string[];
        revisionIds: string[];
        packIds: string[];
      };
    }) => {
      if (deleted.missionIds?.length) {
        const set = new Set(deleted.missionIds);
        setMissions((prev) => prev.filter((m) => !set.has(m.id)));
      }
      if (deleted.projectIds?.length) {
        const set = new Set(deleted.projectIds);
        setProjects((prev) => prev.filter((p) => !set.has(p.id)));
      }
      if (deleted.taskIds?.length) {
        const set = new Set(deleted.taskIds);
        setTasks((prev) => prev.filter((t) => !set.has(t.id)));
      }
      if (deleted.approvalIds?.length) {
        const set = new Set(deleted.approvalIds);
        setApprovals((prev) => prev.filter((a) => !set.has(a.id)));
      }
      if (deleted.runIds?.length) {
        const set = new Set(deleted.runIds);
        setAiRuns((prev) => prev.filter((r) => !set.has(r.id)));
      }
      if (deleted.videoCascade) {
        const vc = deleted.videoCascade;
        if (vc.projectIds.length) {
          const set = new Set(vc.projectIds);
          setVideoProjects((prev) => prev.filter((p) => !set.has(p.id)));
        }
        if (vc.shotIds.length) {
          const set = new Set(vc.shotIds);
          setVideoShots((prev) => prev.filter((s) => !set.has(s.id)));
        }
        if (vc.promptIds.length) {
          const set = new Set(vc.promptIds);
          setVideoPrompts((prev) => prev.filter((p) => !set.has(p.id)));
        }
        if (vc.resultIds.length) {
          const set = new Set(vc.resultIds);
          setVideoResults((prev) => prev.filter((r) => !set.has(r.id)));
        }
        if (vc.revisionIds.length) {
          const set = new Set(vc.revisionIds);
          setVideoRevisions((prev) => prev.filter((r) => !set.has(r.id)));
        }
        if (vc.packIds.length) {
          const set = new Set(vc.packIds);
          setVideoExportPacks((prev) => prev.filter((e) => !set.has(e.id)));
        }
      }
    },
    []
  );

  const abortMission = React.useCallback(
    async (missionId: string): Promise<MissionShredEvent> => {
      if (!user) throw new Error('Authentication required.');
      const mission = missions.find((m) => m.id === missionId);
      if (!mission) throw new Error('Mission not found.');

      const deptMeta = resolveMissionDepartment({ mission, tasks, aiRuns });
      const linkedProjectIds = projects
        .filter((p) => p.missionId === missionId)
        .map((p) => p.id);
      const linkedTasks = tasks.filter((t) => t.missionId === missionId);
      const linkedTaskIds = linkedTasks.map((t) => t.id);
      const linkedTaskIdSet = new Set(linkedTaskIds);
      const linkedRunIds = aiRuns
        .filter((r) => r.missionId === missionId)
        .map((r) => r.id);
      const linkedApprovals = approvals.filter((a) => {
        if (a.missionId === missionId) return true;
        const tTag = parseTaskTag(a.summary);
        return Boolean(tTag && linkedTaskIdSet.has(tTag));
      });
      const linkedApprovalIds = linkedApprovals.map((a) => a.id);

      const taggedVideoIds = [
        ...linkedTasks.map((t) => parseVideoProjectTag(t.description)),
        ...linkedApprovals.map((a) => parseVideoProjectTag(a.summary)),
      ].filter((id): id is string => Boolean(id));
      const videoCascade = collectVideoCascadeIds(taggedVideoIds);

      const actorName = user.displayName || user.email || 'Founder';
      await abortMissionCascade({
        uid: user.uid,
        missionId,
        missionTitle: mission.title,
        departmentName: deptMeta.departmentName,
        workerName: deptMeta.workerName,
        actorName,
        linkedProjectIds,
        linkedTaskIds,
        linkedRunIds,
        linkedApprovalIds,
        videoCascade,
      });

      removeDeletedFromState({
        missionIds: [missionId],
        projectIds: linkedProjectIds,
        taskIds: linkedTaskIds,
        approvalIds: linkedApprovalIds,
        runIds: linkedRunIds,
        videoCascade,
      });

      const now = Date.now();
      const shredEvent: MissionShredEvent = {
        ...deptMeta,
        eventId: `shred_${missionId}_${now}`,
        missionId,
        missionTitle: mission.title,
        itemLabel: 'Mission',
        quip: pickShredQuip(missionId),
        deletedProjects: linkedProjectIds.length,
        deletedTasks: linkedTaskIds.length,
        deletedRuns: linkedRunIds.length,
        deletedApprovals: linkedApprovalIds.length,
        deletedVideos: videoCascade.projectIds.length,
        startedAt: now,
        // Keep active long enough for both the modal cutscene and inspecting the 3D deck
        expiresAt: now + 22000,
      };
      triggerShredCutscene(shredEvent);
      observability.trackEvent('mission_aborted', {
        missionId,
        deptId: deptMeta.deptId,
        workerName: deptMeta.workerName,
      });
      await refresh();
      return shredEvent;
    },
    [
      user,
      missions,
      projects,
      tasks,
      aiRuns,
      approvals,
      collectVideoCascadeIds,
      removeDeletedFromState,
      triggerShredCutscene,
      refresh,
    ]
  );

  const abortTask = React.useCallback(
    async (taskId: string): Promise<MissionShredEvent> => {
      if (!user) throw new Error('Authentication required.');
      const task = tasks.find((t) => t.id === taskId);
      if (!task) throw new Error('Task not found.');

      const deptMeta = resolveWorkerDepartment({
        workerName: task.assignedAgent,
        textHint: `${task.title} ${task.description ?? ''}`,
        fallbackDept: 'operations',
      });

      const linkedApprovals = approvals.filter((a) => {
        if (parseTaskTag(a.summary) === taskId) return true;
        if (
          a.title.trim().toLowerCase() === task.title.trim().toLowerCase() &&
          (a.projectId ?? '') === (task.projectId ?? '')
        ) {
          return true;
        }
        return false;
      });
      const linkedApprovalIds = linkedApprovals.map((a) => a.id);

      const taggedVideoIds = [
        parseVideoProjectTag(task.description),
        ...linkedApprovals.map((a) => parseVideoProjectTag(a.summary)),
      ].filter((id): id is string => Boolean(id));
      const videoCascade = collectVideoCascadeIds(taggedVideoIds);

      const actorName = user.displayName || user.email || 'Founder';
      await abortTaskCascade({
        uid: user.uid,
        taskId,
        taskTitle: task.title,
        departmentName: deptMeta.departmentName,
        workerName: deptMeta.workerName,
        actorName,
        linkedApprovalIds,
        videoCascade,
      });

      removeDeletedFromState({
        taskIds: [taskId],
        approvalIds: linkedApprovalIds,
        videoCascade,
      });

      const now = Date.now();
      const shredEvent: MissionShredEvent = {
        ...deptMeta,
        eventId: `shred_${taskId}_${now}`,
        missionId: task.missionId || taskId,
        missionTitle: task.title,
        itemLabel: 'Task',
        quip: pickShredQuip(taskId),
        deletedProjects: 0,
        deletedTasks: 1,
        deletedRuns: 0,
        deletedApprovals: linkedApprovalIds.length,
        deletedVideos: videoCascade.projectIds.length,
        startedAt: now,
        expiresAt: now + 22000,
      };
      triggerShredCutscene(shredEvent);
      observability.trackEvent('task_aborted', {
        taskId,
        deptId: deptMeta.deptId,
        workerName: deptMeta.workerName,
      });
      await refresh();
      return shredEvent;
    },
    [
      user,
      tasks,
      approvals,
      collectVideoCascadeIds,
      removeDeletedFromState,
      triggerShredCutscene,
      refresh,
    ]
  );

  const abortApproval = React.useCallback(
    async (approvalId: string): Promise<MissionShredEvent> => {
      if (!user) throw new Error('Authentication required.');
      const approval = approvals.find((a) => a.id === approvalId);
      if (!approval) throw new Error('Approval item not found.');

      const titleClean = approval.title
        .replace(/^Video Production Pack:\s*/i, '')
        .replace(/^Scope mission plan:\s*/i, '')
        .replace(/\*\*/g, '')
        .replace(/^PROJECT BRIEF\s*/i, '')
        .trim()
        .toLowerCase();
      const taggedVideoId = parseVideoProjectTag(approval.summary);
      const matchedVideoProj =
        (taggedVideoId ? videoProjects.find((p) => p.id === taggedVideoId) : undefined) ??
        videoProjects.find((p) => p.title.trim().toLowerCase() === titleClean);
      const videoCascade = collectVideoCascadeIds(
        matchedVideoProj ? [matchedVideoProj.id] : taggedVideoId ? [taggedVideoId] : []
      );

      const taggedTaskId = parseTaskTag(approval.summary);
      const missionId = approval.missionId;
      const hasOtherApprovedForMission = Boolean(
        missionId &&
          approvals.some(
            (a) => a.id !== approvalId && a.missionId === missionId && a.status === 'Approved'
          )
      );
      const cascadeMissionId = missionId && !hasOtherApprovedForMission ? missionId : undefined;

      const linkedTaskIds = tasks
        .filter((t) => {
          if (taggedTaskId && t.id === taggedTaskId) return true;
          if (cascadeMissionId && t.missionId === cascadeMissionId) return true;
          if (
            t.title.trim().toLowerCase() === approval.title.trim().toLowerCase() &&
            (t.projectId ?? '') === (approval.projectId ?? '')
          ) {
            return true;
          }
          if (matchedVideoProj && parseVideoProjectTag(t.description) === matchedVideoProj.id) {
            return true;
          }
          return false;
        })
        .map((t) => t.id);

      const linkedTaskIdSet = new Set(linkedTaskIds);
      const siblingApprovalIds = approvals
        .filter((a) => {
          if (a.id === approvalId || a.status === 'Approved') return false;
          if (cascadeMissionId && a.missionId === cascadeMissionId) return true;
          const aTaskTag = parseTaskTag(a.summary);
          if (aTaskTag && linkedTaskIdSet.has(aTaskTag)) return true;
          if (matchedVideoProj && parseVideoProjectTag(a.summary) === matchedVideoProj.id) {
            return true;
          }
          return false;
        })
        .map((a) => a.id);

      const linkedProjectIds = cascadeMissionId
        ? projects.filter((p) => p.missionId === cascadeMissionId).map((p) => p.id)
        : [];
      const linkedRunIds = cascadeMissionId
        ? aiRuns.filter((r) => r.missionId === cascadeMissionId).map((r) => r.id)
        : [];

      const primaryTask = linkedTaskIds.length > 0 ? tasks.find((t) => t.id === linkedTaskIds[0]) : undefined;
      const deptMeta = resolveWorkerDepartment({
        workerName: primaryTask?.assignedAgent || approval.submittedBy,
        textHint: `${approval.title} ${approval.summary}`,
        fallbackDept: matchedVideoProj ? 'creative' : 'executive',
      });

      const actorName = user.displayName || user.email || 'Founder';
      await abortApprovalCascade({
        uid: user.uid,
        approvalId,
        approvalTitle: approval.title,
        departmentName: deptMeta.departmentName,
        workerName: deptMeta.workerName,
        actorName,
        linkedTaskIds,
        siblingApprovalIds,
        linkedMissionId: cascadeMissionId,
        linkedProjectIds,
        linkedRunIds,
        videoCascade,
      });

      removeDeletedFromState({
        missionIds: cascadeMissionId ? [cascadeMissionId] : [],
        projectIds: linkedProjectIds,
        taskIds: linkedTaskIds,
        approvalIds: [approvalId, ...siblingApprovalIds],
        runIds: linkedRunIds,
        videoCascade,
      });

      const now = Date.now();
      const shredEvent: MissionShredEvent = {
        ...deptMeta,
        eventId: `shred_${approvalId}_${now}`,
        missionId: approval.missionId || approvalId,
        missionTitle: approval.title,
        itemLabel: cascadeMissionId ? 'Mission' : 'Deliverable',
        quip: pickShredQuip(approvalId),
        deletedProjects: linkedProjectIds.length,
        deletedTasks: linkedTaskIds.length,
        deletedRuns: linkedRunIds.length,
        deletedApprovals: 1 + siblingApprovalIds.length,
        deletedVideos: videoCascade.projectIds.length,
        startedAt: now,
        expiresAt: now + 22000,
      };
      triggerShredCutscene(shredEvent);
      observability.trackEvent('approval_aborted', {
        approvalId,
        deptId: deptMeta.deptId,
        workerName: deptMeta.workerName,
      });
      await refresh();
      return shredEvent;
    },
    [
      user,
      approvals,
      projects,
      aiRuns,
      videoProjects,
      tasks,
      collectVideoCascadeIds,
      removeDeletedFromState,
      triggerShredCutscene,
      refresh,
    ]
  );

  const saveSettings = React.useCallback(
    async (input: BusinessSettingsInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await saveBusinessSettings(user.uid, input, actorName);
      observability.trackEvent('business_profile_saved');
      await refresh();
    },
    [user, refresh]
  );

  const addProject = React.useCallback(
    async (input: CreateProjectInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await createProject(user.uid, input, actorName);
      observability.trackEvent('project_created', { projectId: id });
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const importProcessProof = React.useCallback(async () => {
    if (!user) throw new Error('Authentication required.');
    const actorName = user.displayName || user.email || 'Founder';
    const result = await importProcessProofBundle(user.uid, actorName);
    observability.trackEvent('process_proof_imported', { projectId: result.projectId });
    await refresh();
    return result;
  }, [user, refresh]);

  const importUbuntuRecovery = React.useCallback(async () => {
    if (!user) throw new Error('Authentication required.');
    const actorName = user.displayName || user.email || 'Founder';
    const result = await importUbuntuRecoveryBundle(user.uid, actorName);
    observability.trackEvent('ubuntu_recovery_imported', { projectId: result.projectId });
    await refresh();
    return result;
  }, [user, refresh]);

  const importUbuntuPrelaunch = React.useCallback(async () => {
    if (!user) throw new Error('Authentication required.');
    const actorName = user.displayName || user.email || 'Founder';
    const ubuntuProject = projects.find((p) =>
      p.title.toLowerCase().includes('ubuntu addiction recovery')
    );
    const result = await importUbuntuPrelaunchBundle(
      user.uid,
      actorName,
      ubuntuProject?.id
    );
    observability.trackEvent('ubuntu_prelaunch_imported', {
      knowledgeDocId: result.knowledgeDocId,
      taskCount: result.taskCount,
    });
    await refresh();
    return result;
  }, [user, projects, refresh]);

  const importTradingBundle = React.useCallback(async () => {
    if (!user) throw new Error('Authentication required.');
    const actorName = user.displayName || user.email || 'Founder';
    const existingTradingProject = projects.find(
      (p) => p.title.trim().toLowerCase() === 'trading'
    );
    const result = await importTradingProjectBundle(
      user.uid,
      actorName,
      existingTradingProject?.id
    );
    observability.trackEvent('trading_bundle_imported', {
      projectId: result.projectId,
      botCount: result.botCount,
    });
    await refresh();
    return result;
  }, [user, projects, refresh]);

  const addTradingBot = React.useCallback(
    async (input: CreateTradingBotInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await createTradingBotDoc(user.uid, input, actorName);
      observability.trackEvent('trading_bot_created', { botId: id });
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const updateTradingBot = React.useCallback(
    async (botId: string, patch: Partial<Omit<CreateTradingBotInput, 'projectId'>>) => {
      if (!user) throw new Error('Authentication required.');
      const cleanPatch: Partial<Omit<CreateTradingBotInput, 'projectId'>> = {};
      if (patch.name !== undefined) cleanPatch.name = patch.name.trim().slice(0, 160);
      if (patch.fileName !== undefined) cleanPatch.fileName = patch.fileName.trim().slice(0, 160);
      if (patch.version !== undefined) cleanPatch.version = patch.version.trim().slice(0, 40);
      if (patch.platform !== undefined) cleanPatch.platform = patch.platform;
      if (patch.magicNumber !== undefined) {
        cleanPatch.magicNumber = patch.magicNumber.trim().slice(0, 40);
      }
      if (patch.strategySummary !== undefined) {
        cleanPatch.strategySummary = patch.strategySummary.trim().slice(0, 1200);
      }
      if (patch.timeframes !== undefined) {
        cleanPatch.timeframes = patch.timeframes.trim().slice(0, 120);
      }
      if (patch.riskSummary !== undefined) {
        cleanPatch.riskSummary = patch.riskSummary.trim().slice(0, 600);
      }
      if (patch.auditFindings !== undefined) {
        cleanPatch.auditFindings = patch.auditFindings.trim().slice(0, 4000);
      }
      if (patch.sourceCode !== undefined) {
        cleanPatch.sourceCode = patch.sourceCode.slice(0, 40000);
      }
      if (patch.status !== undefined) cleanPatch.status = patch.status;
      await updateTradingBotDoc(botId, cleanPatch);
      await refresh();
    },
    [user, refresh]
  );

  const removeTradingBot = React.useCallback(
    async (botId: string) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await deleteTradingBotDoc(user.uid, botId, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const importMasterPrompts = React.useCallback(async () => {
    if (!user) throw new Error('Authentication required.');
    const actorName = user.displayName || user.email || 'Founder';
    const hasSummaryDoc = knowledgeDocs.some((doc) =>
      doc.title.toLowerCase().includes('master prompt library')
    );
    const result = await importMasterPromptsBundle(user.uid, actorName, !hasSummaryDoc);
    observability.trackEvent('master_prompts_imported', { count: result.count });
    await refresh();
    return result;
  }, [user, knowledgeDocs, refresh]);

  const importPromptsFromCsv = React.useCallback(
    async (items: SavedPromptPreset[]) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const result = await importSavedPromptsBatch(user.uid, items, actorName);
      observability.trackEvent('prompts_csv_imported', { count: result.count });
      await refresh();
      return result;
    },
    [user, refresh]
  );

  const addSavedPrompt = React.useCallback(
    async (input: CreateSavedPromptInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await createSavedPromptDoc(user.uid, input, actorName);
      observability.trackEvent('saved_prompt_created', { promptId: id });
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const updateSavedPrompt = React.useCallback(
    async (promptId: string, patch: Partial<CreateSavedPromptInput>) => {
      if (!user) throw new Error('Authentication required.');
      const cleanPatch: Partial<CreateSavedPromptInput> = {};
      if (patch.name !== undefined) cleanPatch.name = patch.name.trim().slice(0, 200);
      if (patch.prompt !== undefined) cleanPatch.prompt = patch.prompt.trim().slice(0, 8000);
      if (patch.category !== undefined) {
        cleanPatch.category = (patch.category.trim() || 'General').slice(0, 120);
      }
      if (patch.tags !== undefined) cleanPatch.tags = patch.tags.trim().slice(0, 400);
      if (patch.aiTool !== undefined) cleanPatch.aiTool = patch.aiTool.trim().slice(0, 120);
      if (patch.projectScope !== undefined) {
        cleanPatch.projectScope = (patch.projectScope.trim() || 'General').slice(0, 120);
      }
      if (patch.status !== undefined) cleanPatch.status = patch.status;
      if (patch.effectiveness !== undefined) cleanPatch.effectiveness = patch.effectiveness;
      await updateSavedPromptDoc(promptId, cleanPatch);
      await refresh();
    },
    [user, refresh]
  );

  const removeSavedPrompt = React.useCallback(
    async (promptId: string) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await deleteSavedPromptDoc(user.uid, promptId, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const addContentCalendarItem = React.useCallback(
    async (input: CreateContentCalendarItemInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await createContentCalendarItemDoc(user.uid, input, actorName);
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const importContentCalendarRows = React.useCallback(
    async (params: {
      projectId: string;
      rows: ParsedCalendarCsvRow[];
      sourceLabel: string;
    }) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const existingKeys = new Set(
        contentCalendarItems.map(
          (item) => `${item.projectId}::${item.day}::${item.scene.trim().toLowerCase()}`
        )
      );
      const out = await importContentCalendarBatch({
        uid: user.uid,
        projectId: params.projectId,
        rows: params.rows,
        existingKeys,
        actorName,
        sourceLabel: params.sourceLabel,
      });
      await refresh();
      return out;
    },
    [user, contentCalendarItems, refresh]
  );

  const setContentCalendarStatus = React.useCallback(
    async (itemId: string, status: ContentProductionStatus) => {
      if (!user) throw new Error('Authentication required.');
      await updateContentCalendarStatusDoc(itemId, status);
      setContentCalendarItems((prev) =>
        prev.map((item) =>
          item.id === itemId ? { ...item, productionStatus: status } : item
        )
      );
    },
    [user]
  );

  const updateContentCalendarItem = React.useCallback(
    async (
      itemId: string,
      patch: Partial<Omit<CreateContentCalendarItemInput, 'projectId'>>
    ) => {
      if (!user) throw new Error('Authentication required.');
      await updateContentCalendarItemDoc(itemId, patch);
      await refresh();
    },
    [user, refresh]
  );

  const removeContentCalendarItem = React.useCallback(
    async (itemId: string) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await deleteContentCalendarItemDoc(user.uid, itemId, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const paidCallsToday = React.useMemo(() => countTodaysPaidRuns(aiRuns), [aiRuns]);

  const allAiModels = React.useMemo(() => {
    const custom = parseCustomModelsJson(aiRouterConfig.customModelsJson);
    const seen = new Set(BUILTIN_AI_MODELS.map((m) => m.id));
    return [...BUILTIN_AI_MODELS, ...custom.filter((c) => !seen.has(c.id))];
  }, [aiRouterConfig.customModelsJson]);

  const saveAiRouterSettings = React.useCallback(
    async (input: SaveAiRouterConfigInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await saveAiRouterConfigDoc(user.uid, input, actorName);
      observability.trackEvent('ai_router_config_saved');
      await refresh();
    },
    [user, refresh]
  );

  const runSharedAiTask = React.useCallback(
    async (params: {
      providerId: AiProviderId;
      modelId: string;
      tier: AiCostTier;
      modality?: AiModality;
      taskCategory: AiTaskCategory;
      workerRole: string;
      systemInstruction?: string;
      prompt: string;
      missionId?: string;
      allowFreeFallback?: boolean;
    }) => {
      if (!user) throw new Error('Authentication required.');
      const res = await authorizedFetch('/api/v1/ai-router/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: params.providerId,
          modelId: params.modelId,
          tier: params.tier,
          modality: params.modality ?? 'text',
          systemInstruction: params.systemInstruction,
          prompt: params.prompt,
          allowFreeFallback: params.allowFreeFallback ?? true,
          dailyPaidCap: aiRouterConfig.dailyPaidCap,
          paidCallsToday,
          workspaceKey: user.uid,
        }),
      });
      const payload = (await res.json()) as {
        providerId?: AiProviderId;
        modelId?: string;
        tier?: AiCostTier;
        text?: string;
        imageDataUrl?: string;
        latencyMs?: number;
        fallbackUsed?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.text) {
        throw new Error(payload.error || 'AI Router execution failed.');
      }

      const finalProvider = payload.providerId ?? params.providerId;
      const finalModel = payload.modelId ?? params.modelId;
      const finalTier = payload.tier ?? params.tier;
      const summaryLine = `${finalProvider}:${finalModel} (${finalTier}) · ${payload.text.replace(/\s+/g, ' ').slice(0, 420)}`;

      const runId = await createAiRunDoc(
        user.uid,
        {
          missionId: params.missionId,
          taskCategory: params.taskCategory,
          workerRole: params.workerRole,
          providerId: finalProvider,
          modelId: finalModel,
          tier: finalTier,
          promptSummary: params.prompt,
          outputText: payload.imageDataUrl
            ? `${payload.text}\n[Generated visual asset returned in preview]`
            : payload.text,
          latencyMs: payload.latencyMs ?? 0,
        },
        params.missionId
          ? { missionId: params.missionId, executiveSummary: summaryLine }
          : undefined
      );

      await refresh();
      return {
        runId,
        providerId: finalProvider,
        modelId: finalModel,
        tier: finalTier,
        text: payload.text,
        imageDataUrl: payload.imageDataUrl,
        latencyMs: payload.latencyMs ?? 0,
        fallbackUsed: Boolean(payload.fallbackUsed),
      };
    },
    [user, aiRouterConfig.dailyPaidCap, paidCallsToday, refresh]
  );

  const synthesizeElevenLabsAudio = React.useCallback(
    async (params: {
      text: string;
      voiceId?: string;
      modelId?: string;
      tier?: AiCostTier;
      workerRole?: string;
    }) => {
      if (!user) throw new Error('Authentication required.');
      const chosenModel = params.modelId || aiRouterConfig.defaultAudioModel || 'eleven_flash_v2_5';
      const tier: AiCostTier =
        params.tier ?? (chosenModel === 'eleven_multilingual_v2' ? 'Paid' : 'Free');

      const res = await authorizedFetch('/api/v1/ai-router/elevenlabs/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: params.text,
          voiceId: params.voiceId,
          modelId: chosenModel,
          tier,
          dailyPaidCap: aiRouterConfig.dailyPaidCap,
          paidCallsToday,
          workspaceKey: user.uid,
        }),
      });
      const payload = (await res.json()) as {
        audioDataUrl?: string;
        voiceId?: string;
        modelId?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok || !payload.audioDataUrl) {
        throw new Error(payload.error || 'ElevenLabs synthesis failed.');
      }

      const runId = await createAiRunDoc(user.uid, {
        taskCategory: 'Audio & Voice',
        workerRole: params.workerRole || 'Video Producer',
        providerId: 'elevenlabs',
        modelId: payload.modelId ?? chosenModel,
        tier,
        promptSummary: params.text.slice(0, 1000),
        outputText: `Generated MP3 voiceover (voice: ${payload.voiceId ?? 'default'}, model: ${payload.modelId ?? chosenModel}, ${params.text.trim().length} chars).`,
        latencyMs: payload.latencyMs ?? 0,
      });

      await refresh();
      return {
        runId,
        audioDataUrl: payload.audioDataUrl,
        voiceId: payload.voiceId ?? 'default',
        modelId: payload.modelId ?? chosenModel,
        latencyMs: payload.latencyMs ?? 0,
      };
    },
    [user, aiRouterConfig.defaultAudioModel, aiRouterConfig.dailyPaidCap, paidCallsToday, refresh]
  );

  const rateAiRun = React.useCallback(
    async (runId: string, rating: number, notes: string) => {
      if (!user) throw new Error('Authentication required.');
      await rateAiRunDoc(runId, rating, notes);
      await refresh();
    },
    [user, refresh]
  );

  const removeAiRun = React.useCallback(
    async (runId: string) => {
      if (!user) throw new Error('Authentication required.');
      await deleteAiRunDoc(runId);
      await refresh();
    },
    [user, refresh]
  );

  const addTask = React.useCallback(
    async (input: CreateTaskInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await createWorkflowTask(user.uid, input, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const moveTask = React.useCallback(
    async (taskId: string, nextStage: WorkflowStage) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const task = tasks.find((t) => t.id === taskId);
      const res = await moveWorkflowTaskStage(user.uid, taskId, nextStage, actorName, {
        task,
        existingApprovals: approvals,
      });
      await refresh();
      return res;
    },
    [user, tasks, approvals, refresh]
  );

  const setTaskStatus = React.useCallback(
    async (taskId: string, status: TaskStatus) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await updateWorkflowTaskStatus(user.uid, taskId, status, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const decideApproval = React.useCallback(
    async (approvalId: string, status: 'Approved' | 'Changes Requested') => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const approval = approvals.find((a) => a.id === approvalId);
      const res = await updateApprovalStatus(user.uid, approvalId, status, actorName, {
        approval,
        tasks,
        calendarItems: contentCalendarItems,
        videoProjects,
      });
      await refresh();
      return res;
    },
    [user, approvals, tasks, contentCalendarItems, videoProjects, refresh]
  );

  const submitForApproval = React.useCallback(
    async (params: {
      title: string;
      deliverableType: string;
      summary: string;
      submittedBy: string;
      projectId?: string;
      missionId?: string;
      taskId?: string;
      videoProjectId?: string;
    }) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await submitDeliverableForApproval({
        uid: user.uid,
        actorName,
        ...params,
      });
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const launchCalendarDayToProduction = React.useCallback(
    async (params: {
      projectId: string;
      projectTitle: string;
      day: number;
      theme: string;
      items: ContentCalendarItemRecord[];
    }) => {
      if (!user) throw new Error('Authentication required.');
      const existing = videoProjects.find((vp) => {
        const tag = parseCalendarTag(vp.creatorNotes);
        return tag && tag.projectId === params.projectId && tag.day === params.day;
      });
      if (existing) {
        return {
          videoProjectId: existing.id,
          created: false,
          shotCount: videoShots.filter((s) => s.videoProjectId === existing.id).length,
          taskCount: 0,
        };
      }

      const actorName = user.displayName || user.email || 'Founder';
      const sorted = [...params.items].sort((a, b) => a.sceneOrder - b.sceneOrder);
      const fullNarration = extractDayContinuousScript(sorted);
      const brand = inferVideoBrand(params.projectTitle);
      const defaults = getBrandVisualDefaults(brand);
      const videoProjectId = `vproj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const workflowTasks = buildDayWorkflowTaskDrafts({
        projectId: params.projectId,
        day: params.day,
        theme: params.theme,
        sceneCount: sorted.length,
        videoProjectId,
      });

      const res = await launchCalendarDayToProductionBatch({
        uid: user.uid,
        projectId: params.projectId,
        projectTitle: params.projectTitle,
        day: params.day,
        theme: params.theme,
        linkedBrand: brand,
        targetAudience: defaults.targetAudience,
        tone: defaults.tone,
        visualStyle: defaults.visualStyle,
        fullNarration,
        scenes: sorted.map((item) => ({
          scene: item.scene,
          sceneOrder: item.sceneOrder,
          scenePurpose: item.scenePurpose,
          imagePrompt: item.imagePrompt,
          animationPrompt: item.animationPrompt,
          voiceover: item.voiceover,
          onScreenText: item.onScreenText,
        })),
        workflowTasks,
        videoProjectId,
        actorName,
      });
      await refresh();
      return {
        videoProjectId: res.videoProjectId,
        created: true,
        shotCount: res.shotCount,
        taskCount: res.taskCount,
      };
    },
    [user, videoProjects, videoShots, refresh]
  );

  const addKnowledgeDoc = React.useCallback(
    async (input: ImportKnowledgeDocInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const docId = await importKnowledgeDoc(user.uid, input, actorName);
      observability.trackEvent('knowledge_doc_imported', { category: input.category });
      await refresh();
      return docId;
    },
    [user, refresh]
  );

  const setKnowledgeDocStatus = React.useCallback(
    async (docId: string, status: KnowledgeDocStatus) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await updateKnowledgeDocStatus(user.uid, docId, status, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const removeKnowledgeDoc = React.useCallback(
    async (docId: string) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await deleteKnowledgeDoc(user.uid, docId, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const addAuthorBook = React.useCallback(
    async (input: CreateAuthorBookInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await createAuthorBook(user.uid, input, actorName);
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const importAuthorCatalog = React.useCallback(async () => {
    if (!user) throw new Error('Authentication required.');
    const actorName = user.displayName || user.email || 'Founder';
    const result = await importMelanieKoenCatalog(user.uid, actorName);
    observability.trackEvent('author_catalog_imported', { count: result.count });
    await refresh();
    return result;
  }, [user, refresh]);

  const removeAuthorBook = React.useCallback(
    async (bookId: string) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      await deleteAuthorBook(user.uid, bookId, actorName);
      await refresh();
    },
    [user, refresh]
  );

  const addVideoProject = React.useCallback(
    async (input: CreateVideoProjectInput) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const id = await createVideoProjectWithBeats({
        uid: user.uid,
        actorName,
        input,
      });
      observability.trackEvent('video_project_created', { videoProjectId: id });
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const loadSampleVideoProject = React.useCallback(
    async (presetId: string) => {
      if (!user) throw new Error('Authentication required.');
      const preset =
        VIDEO_SAMPLE_PRESETS.find((p) => p.id === presetId) ?? VIDEO_SAMPLE_PRESETS[0];
      const actorName = user.displayName || user.email || 'Founder';
      const mode = getSavedHeyGenMode();
      const heygenAvailable = mode === 'available';
      const shots = buildRuleBasedShots({
        scriptText: preset.scriptText,
        aspectRatio: preset.aspectRatio,
        linkedBrand: preset.linkedBrand,
        tone: preset.tone,
        visualStyle: preset.visualStyle,
        heygenAvailable,
      });
      const variantsByBeat: Record<number, VideoPromptDraftInput[]> = {};
      shots.forEach((shot) => {
        variantsByBeat[shot.beatNumber] = buildRuleBasedPromptVariants({
          shot,
          linkedBrand: preset.linkedBrand,
          tone: preset.tone,
          heygenAvailable,
        });
      });

      const id = await createVideoProjectWithBeats({
        uid: user.uid,
        actorName,
        input: {
          linkedBrand: preset.linkedBrand,
          title: preset.title,
          videoTopic: preset.videoTopic,
          platform: preset.platform,
          aspectRatio: preset.aspectRatio,
          targetDuration: preset.targetDuration,
          targetAudience: preset.targetAudience,
          tone: preset.tone,
          visualStyle: preset.visualStyle,
          scriptText: preset.scriptText,
          creatorNotes: preset.creatorNotes,
        },
        shots,
        variantsByBeat,
      });
      observability.trackEvent('video_sample_loaded', { presetId: preset.id, videoProjectId: id });
      await refresh();
      return id;
    },
    [user, refresh]
  );

  const editVideoProject = React.useCallback(
    async (
      videoProjectId: string,
      patch: Partial<CreateVideoProjectInput & { status: VideoProjectRecord['status'] }>
    ) => {
      if (!user) throw new Error('Authentication required.');
      const cleanPatch: Partial<CreateVideoProjectInput & { status: VideoProjectRecord['status'] }> = {};
      if (patch.linkedBrand !== undefined) cleanPatch.linkedBrand = patch.linkedBrand;
      if (patch.title !== undefined) cleanPatch.title = patch.title.trim().slice(0, 200);
      if (patch.videoTopic !== undefined) cleanPatch.videoTopic = patch.videoTopic.trim().slice(0, 300);
      if (patch.platform !== undefined) cleanPatch.platform = patch.platform;
      if (patch.aspectRatio !== undefined) cleanPatch.aspectRatio = patch.aspectRatio;
      if (patch.targetDuration !== undefined) cleanPatch.targetDuration = patch.targetDuration.trim().slice(0, 60);
      if (patch.targetAudience !== undefined) cleanPatch.targetAudience = patch.targetAudience.trim().slice(0, 200);
      if (patch.tone !== undefined) cleanPatch.tone = patch.tone.trim().slice(0, 120);
      if (patch.visualStyle !== undefined) cleanPatch.visualStyle = patch.visualStyle.trim().slice(0, 300);
      if (patch.scriptText !== undefined) cleanPatch.scriptText = patch.scriptText.trim().slice(0, 15000);
      if (patch.creatorNotes !== undefined) cleanPatch.creatorNotes = patch.creatorNotes.trim().slice(0, 2000);
      if (patch.status !== undefined) cleanPatch.status = patch.status;
      await updateVideoProjectDoc(videoProjectId, cleanPatch);
      await refresh();
    },
    [user, refresh]
  );

  const abortVideoProject = React.useCallback(
    async (videoProjectId: string) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const targetProj = videoProjects.find((p) => p.id === videoProjectId);
      const calRef = parseCalendarTag(targetProj?.creatorNotes);
      const shotIds = videoShots.filter((s) => s.videoProjectId === videoProjectId).map((s) => s.id);
      const promptIds = videoPrompts.filter((p) => p.videoProjectId === videoProjectId).map((p) => p.id);
      const resultIds = videoResults.filter((r) => r.videoProjectId === videoProjectId).map((r) => r.id);
      const revisionIds = videoRevisions.filter((r) => r.videoProjectId === videoProjectId).map((r) => r.id);
      const packIds = videoExportPacks.filter((e) => e.videoProjectId === videoProjectId).map((e) => e.id);
      const linkedTaskIds = tasks
        .filter((t) => {
          if (parseVideoProjectTag(t.description) === videoProjectId) return true;
          if (calRef) {
            const tCal = parseCalendarTag(t.description);
            if (tCal && tCal.projectId === calRef.projectId && tCal.day === calRef.day) return true;
          }
          return false;
        })
        .map((t) => t.id);
      const linkedTaskIdSet = new Set(linkedTaskIds);
      const linkedPendingApprovalIds = approvals
        .filter((a) => {
          if (parseVideoProjectTag(a.summary) === videoProjectId) return true;
          const aTaskTag = parseTaskTag(a.summary);
          if (aTaskTag && linkedTaskIdSet.has(aTaskTag) && a.status !== 'Approved') return true;
          if (targetProj && a.status !== 'Approved') {
            const cleanApprovalTitle = a.title
              .replace(/^Video Production Pack:\s*/i, '')
              .replace(/^Scope mission plan:\s*/i, '')
              .replace(/\*\*/g, '')
              .replace(/^PROJECT BRIEF\s*/i, '')
              .trim()
              .toLowerCase();
            if (cleanApprovalTitle === targetProj.title.trim().toLowerCase()) {
              return true;
            }
          }
          return false;
        })
        .map((a) => a.id);

      const res = await deleteVideoProjectCascade({
        uid: user.uid,
        actorName,
        videoProjectId,
        projectTitle: targetProj?.title || 'Video Project',
        shotIds,
        promptIds,
        resultIds,
        revisionIds,
        packIds,
        linkedTaskIds,
        linkedPendingApprovalIds,
      });

      removeDeletedFromState({
        taskIds: linkedTaskIds,
        approvalIds: linkedPendingApprovalIds,
        videoCascade: {
          projectIds: [videoProjectId],
          shotIds,
          promptIds,
          resultIds,
          revisionIds,
          packIds,
        },
      });

      const deptMeta = resolveWorkerDepartment({
        workerName: 'Creative Director',
        textHint: `${targetProj?.title || ''} ${targetProj?.videoTopic || ''}`,
        fallbackDept: 'creative',
      });
      const now = Date.now();
      const shredEvent: MissionShredEvent = {
        ...deptMeta,
        eventId: `shred_${videoProjectId}_${now}`,
        missionId: videoProjectId,
        missionTitle: targetProj?.title || 'Video Project',
        itemLabel: 'Video Project',
        quip: pickShredQuip(videoProjectId),
        deletedProjects: 0,
        deletedTasks: linkedTaskIds.length,
        deletedRuns: 0,
        deletedApprovals: linkedPendingApprovalIds.length,
        deletedVideos: 1,
        startedAt: now,
        expiresAt: now + 22000,
      };
      triggerShredCutscene(shredEvent);
      observability.trackEvent('video_project_aborted', {
        videoProjectId,
        deptId: deptMeta.deptId,
        workerName: deptMeta.workerName,
      });
      await refresh();
      return { ...res, shredEvent };
    },
    [
      user,
      videoProjects,
      videoShots,
      videoPrompts,
      videoResults,
      videoRevisions,
      videoExportPacks,
      tasks,
      approvals,
      removeDeletedFromState,
      triggerShredCutscene,
      refresh,
    ]
  );

  const generateProjectShots = React.useCallback(
    async (
      videoProjectId: string,
      options?: {
        useRuleFallback?: boolean;
        heygenAvailable?: boolean;
        routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
        projectOverride?: CreateVideoProjectInput;
      }
    ) => {
      if (!user) throw new Error('Authentication required.');
      let project: CreateVideoProjectInput | undefined =
        videoProjects.find((p) => p.id === videoProjectId) ?? options?.projectOverride;
      if (!project) {
        const latestProjects = await fetchVideoProjects(user.uid);
        project = latestProjects.find((p) => p.id === videoProjectId);
      }
      if (!project) throw new Error('Video project not found.');

      const mode = getSavedHeyGenMode();
      const resolvedHeyGen =
        typeof options?.heygenAvailable === 'boolean'
          ? options.heygenAvailable
          : mode === 'available';
      let draftedShots: VideoShotDraftInput[] = [];
      let source = 'rules';
      let facelessFallbackApplied = !resolvedHeyGen;

      if (!options?.useRuleFallback) {
        const res = await authorizedFetch('/api/v1/video-studio/analyze-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: project.title,
            linkedBrand: project.linkedBrand,
            platform: project.platform,
            aspectRatio: project.aspectRatio,
            tone: project.tone,
            visualStyle: project.visualStyle,
            scriptText: project.scriptText,
            heygenAvailable: options?.heygenAvailable,
            routing: {
              providerId: options?.routing?.providerId ?? aiRouterConfig.defaultFreeProvider,
              modelId: options?.routing?.modelId ?? aiRouterConfig.defaultFreeModel,
              tier: options?.routing?.tier ?? 'Free',
              allowFreeFallback: true,
              dailyPaidCap: aiRouterConfig.dailyPaidCap,
              paidCallsToday,
              workspaceKey: user.uid,
            },
          }),
        });
        const payload = (await res.json()) as {
          shots?: VideoShotDraftInput[];
          source?: string;
          modelUsed?: string;
          facelessFallbackApplied?: boolean;
          error?: string;
          code?: string;
        };
        if (res.status === 503 && payload.code === 'GEMINI_UNAVAILABLE') {
          throw new VideoGeminiUnavailableError(
            payload.error || 'No configured Free AI provider key found in Settings > Secrets.'
          );
        }
        if (!res.ok || !Array.isArray(payload.shots)) {
          throw new Error(payload.error || 'Unable to generate shot deck.');
        }
        draftedShots = payload.shots;
        facelessFallbackApplied = Boolean(payload.facelessFallbackApplied);
        source = payload.modelUsed
          ? `${payload.source ?? 'ai'} (${payload.modelUsed})`
          : (payload.source ?? 'ai');
      } else {
        draftedShots = buildRuleBasedShots({
          scriptText: project.scriptText,
          aspectRatio: project.aspectRatio,
          linkedBrand: project.linkedBrand,
          tone: project.tone,
          visualStyle: project.visualStyle,
          heygenAvailable: resolvedHeyGen,
        });
        facelessFallbackApplied = !resolvedHeyGen;
      }

      const existingMaxBeat = videoShots
        .filter((s) => s.videoProjectId === videoProjectId)
        .reduce((max, s) => Math.max(max, s.beatNumber), 0);

      const normalizedShots = draftedShots.map((shot, idx) => ({
        ...shot,
        beatNumber: Math.min(100, existingMaxBeat + idx + 1),
      }));

      const variantsByBeat: Record<number, VideoPromptDraftInput[]> = {};
      normalizedShots.forEach((shot) => {
        variantsByBeat[shot.beatNumber] = buildRuleBasedPromptVariants({
          shot,
          linkedBrand: project.linkedBrand,
          tone: project.tone,
          heygenAvailable: !facelessFallbackApplied,
        });
      });

      await addVideoShotsAndPromptsBatch({
        uid: user.uid,
        videoProjectId,
        shots: normalizedShots,
        variantsByBeat,
      });

      await refresh();
      return { shotCount: normalizedShots.length, source, facelessFallbackApplied };
    },
    [
      user,
      videoProjects,
      videoShots,
      aiRouterConfig.defaultFreeProvider,
      aiRouterConfig.defaultFreeModel,
      aiRouterConfig.dailyPaidCap,
      paidCallsToday,
      refresh,
    ]
  );

  const repairProjectShots = React.useCallback(
    async (
      videoProjectId: string,
      options?: {
        forceAiRewrite?: boolean;
        qaFeedback?: string;
        routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
      }
    ) => {
      if (!user) throw new Error('Authentication required.');
      let project = videoProjects.find((p) => p.id === videoProjectId);
      if (!project) {
        const latestProjects = await fetchVideoProjects(user.uid);
        project = latestProjects.find((p) => p.id === videoProjectId);
      }
      const stateShots = videoShots
        .filter((s) => s.videoProjectId === videoProjectId)
        .sort((a, b) => a.beatNumber - b.beatNumber);
      const rawShots =
        stateShots.length > 0
          ? stateShots
          : (await fetchVideoShots(user.uid))
              .filter((s) => s.videoProjectId === videoProjectId)
              .sort((a, b) => a.beatNumber - b.beatNumber);
      const statePrompts = videoPrompts.filter((p) => p.videoProjectId === videoProjectId);
      const rawPrompts =
        statePrompts.length > 0
          ? statePrompts
          : (await fetchVideoPrompts(user.uid)).filter((p) => p.videoProjectId === videoProjectId);

      if (!project || rawShots.length === 0) {
        return { repairedCount: 0, shots: rawShots, prompts: rawPrompts };
      }

      const mode = getSavedHeyGenMode();
      let workingShots: VideoShotRecord[] = [...rawShots];
      let aiRewroteCount = 0;

      if (options?.forceAiRewrite && project.scriptText.trim().length >= 20) {
        try {
          const res = await authorizedFetch('/api/v1/video-studio/analyze-script', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: project.title,
              linkedBrand: project.linkedBrand,
              platform: project.platform,
              aspectRatio: project.aspectRatio,
              tone: project.tone,
              visualStyle: project.visualStyle,
              scriptText: project.scriptText,
              heygenAvailable: mode === 'available',
              qaFeedback: options.qaFeedback,
              desiredSceneCount: rawShots.length,
              routing: {
                providerId: options.routing?.providerId ?? aiRouterConfig.defaultFreeProvider,
                modelId: options.routing?.modelId ?? aiRouterConfig.defaultFreeModel,
                tier: options.routing?.tier ?? 'Free',
                allowFreeFallback: true,
                dailyPaidCap: aiRouterConfig.dailyPaidCap,
                paidCallsToday,
                workspaceKey: user.uid,
              },
            }),
          });
          const payload = (await res.json().catch(() => ({}))) as {
            shots?: VideoShotDraftInput[];
          };
          if (res.ok && Array.isArray(payload.shots) && payload.shots.length > 0) {
            workingShots = rawShots.map((existing, idx) => {
              const aiShot = payload.shots![idx] ?? payload.shots![payload.shots!.length - 1];
              if (!aiShot) return existing;
              return {
                ...existing,
                scriptExcerpt: aiShot.scriptExcerpt || existing.scriptExcerpt,
                visualGoal: aiShot.visualGoal || existing.visualGoal,
                shotDescription: aiShot.shotDescription || existing.shotDescription,
                shotType: aiShot.shotType || existing.shotType,
                cameraMovement: aiShot.cameraMovement || existing.cameraMovement,
                mainSubject: aiShot.mainSubject || existing.mainSubject,
                environment: aiShot.environment || existing.environment,
                lighting: aiShot.lighting || existing.lighting,
                styleNotes: aiShot.styleNotes || existing.styleNotes,
                negativePromptBase: aiShot.negativePromptBase || existing.negativePromptBase,
              };
            });
            for (const ws of workingShots) {
              await updateVideoShotDoc(ws.id, {
                scriptExcerpt: ws.scriptExcerpt,
                visualGoal: ws.visualGoal,
                shotDescription: ws.shotDescription,
                shotType: ws.shotType,
                cameraMovement: ws.cameraMovement,
                mainSubject: ws.mainSubject,
                environment: ws.environment,
                lighting: ws.lighting,
                styleNotes: ws.styleNotes,
                negativePromptBase: ws.negativePromptBase,
              });
            }
            aiRewroteCount = workingShots.length;
          }
        } catch {
          // Fall through cleanly to deterministic rule-based repair below
        }
      }

      const repairs = repairVideoShotsFromProject({
        project,
        shots: workingShots,
        heygenAvailable: mode === 'available',
      });

      const repairedById = new Map(repairs.map((r) => [r.shotId, r]));
      const nextShots: VideoShotRecord[] = workingShots.map((s) => {
        const rep = repairedById.get(s.id);
        return rep ? { ...s, ...rep.patch } : s;
      });
      const nextPrompts: VideoPromptVersionRecord[] = [...rawPrompts];
      let promptsUpdated = 0;

      for (const shotDoc of nextShots) {
        const rep = repairedById.get(shotDoc.id);
        if (rep) {
          await updateVideoShotDoc(rep.shotId, rep.patch);
        }
        const existingForShot = nextPrompts.filter((p) => p.shotId === shotDoc.id);
        const hasStalePrompts = existingForShot.some(
          (p) =>
            /Leave room for calm spoken voice-over/i.test(p.audioNotes) ||
            /Guardrail:/i.test(p.continuityNotes) ||
            /\billustrating:\s*/i.test(p.fullPrompt)
        );
        if (!rep && aiRewroteCount === 0 && !hasStalePrompts) continue;

        const variants = buildRuleBasedPromptVariants({
          shot: rep?.nextShot ?? shotDoc,
          linkedBrand: project.linkedBrand,
          tone: project.tone,
          heygenAvailable: mode === 'available',
        });
        for (const pDoc of existingForShot) {
          const matchedVariant = variants.find((v) => v.toolProfileId === pDoc.toolProfileId);
          if (!matchedVariant) continue;
          const promptPatch = {
            fullPrompt: matchedVariant.fullPrompt.slice(0, 4000),
            negativePrompt: matchedVariant.negativePrompt.slice(0, 1000),
            audioNotes: matchedVariant.audioNotes.slice(0, 400),
            cameraNotes: matchedVariant.cameraNotes.slice(0, 400),
            motionNotes: matchedVariant.motionNotes.slice(0, 400),
            continuityNotes: matchedVariant.continuityNotes.slice(0, 400),
          };
          await updateVideoPromptDoc(pDoc.id, promptPatch);
          const idx = nextPrompts.findIndex((x) => x.id === pDoc.id);
          if (idx >= 0) {
            nextPrompts[idx] = { ...nextPrompts[idx], ...promptPatch };
          }
          promptsUpdated += 1;
        }
      }

      if (repairs.length === 0 && aiRewroteCount === 0 && promptsUpdated === 0) {
        return { repairedCount: 0, shots: workingShots, prompts: rawPrompts };
      }

      setVideoShots((prev) =>
        prev.map((s) => {
          const updated = nextShots.find((ns) => ns.id === s.id);
          return updated ?? s;
        })
      );
      setVideoPrompts((prev) =>
        prev.map((p) => {
          const updated = nextPrompts.find((np) => np.id === p.id);
          return updated ?? p;
        })
      );

      return {
        repairedCount: Math.max(repairs.length, aiRewroteCount, promptsUpdated),
        shots: nextShots,
        prompts: nextPrompts,
      };
    },
    [
      user,
      videoProjects,
      videoShots,
      videoPrompts,
      aiRouterConfig.defaultFreeProvider,
      aiRouterConfig.defaultFreeModel,
      aiRouterConfig.dailyPaidCap,
      paidCallsToday,
    ]
  );

  const updateShot = React.useCallback(
    async (
      shotId: string,
      patch: Partial<{
        beatNumber: number;
        scriptExcerpt: string;
        visualGoal: string;
        shotDescription: string;
        shotType: string;
        durationSeconds: number;
        aspectRatio: VideoShotRecord['aspectRatio'];
        cameraMovement: string;
        mainSubject: string;
        environment: string;
        lighting: string;
        mood: string;
        styleNotes: string;
        negativePromptBase: string;
        recommendedToolId: VideoToolId;
        backupToolId: VideoToolId;
        status: VideoShotStatus;
        editorNotes: string;
      }>
    ) => {
      if (!user) throw new Error('Authentication required.');
      const cleanPatch: Record<string, unknown> = {};
      if (patch.beatNumber !== undefined) cleanPatch.beatNumber = Math.min(100, Math.max(1, patch.beatNumber));
      if (patch.scriptExcerpt !== undefined) cleanPatch.scriptExcerpt = patch.scriptExcerpt.slice(0, 1000);
      if (patch.visualGoal !== undefined) cleanPatch.visualGoal = patch.visualGoal.slice(0, 600);
      if (patch.shotDescription !== undefined) cleanPatch.shotDescription = patch.shotDescription.slice(0, 1500);
      if (patch.shotType !== undefined) cleanPatch.shotType = patch.shotType.slice(0, 120);
      if (patch.durationSeconds !== undefined) {
        cleanPatch.durationSeconds = Math.min(120, Math.max(1, patch.durationSeconds));
      }
      if (patch.aspectRatio !== undefined) cleanPatch.aspectRatio = patch.aspectRatio;
      if (patch.cameraMovement !== undefined) cleanPatch.cameraMovement = patch.cameraMovement.slice(0, 120);
      if (patch.mainSubject !== undefined) cleanPatch.mainSubject = patch.mainSubject.slice(0, 300);
      if (patch.environment !== undefined) cleanPatch.environment = patch.environment.slice(0, 400);
      if (patch.lighting !== undefined) cleanPatch.lighting = patch.lighting.slice(0, 200);
      if (patch.mood !== undefined) cleanPatch.mood = patch.mood.slice(0, 200);
      if (patch.styleNotes !== undefined) cleanPatch.styleNotes = patch.styleNotes.slice(0, 400);
      if (patch.negativePromptBase !== undefined) cleanPatch.negativePromptBase = patch.negativePromptBase.slice(0, 600);
      if (patch.recommendedToolId !== undefined) cleanPatch.recommendedToolId = patch.recommendedToolId;
      if (patch.backupToolId !== undefined) cleanPatch.backupToolId = patch.backupToolId;
      if (patch.status !== undefined) cleanPatch.status = patch.status;
      if (patch.editorNotes !== undefined) cleanPatch.editorNotes = patch.editorNotes.slice(0, 1000);

      await updateVideoShotDoc(shotId, cleanPatch as Parameters<typeof updateVideoShotDoc>[1]);
      await refresh();
    },
    [user, refresh]
  );

  const addManualShot = React.useCallback(
    async (videoProjectId: string, shot: VideoShotDraftInput) => {
      if (!user) throw new Error('Authentication required.');
      const project = videoProjects.find((p) => p.id === videoProjectId);
      const variants = buildRuleBasedPromptVariants({
        shot,
        linkedBrand: project?.linkedBrand ?? 'General',
        tone: project?.tone ?? shot.mood,
      });
      await addVideoShotsAndPromptsBatch({
        uid: user.uid,
        videoProjectId,
        shots: [shot],
        variantsByBeat: { [shot.beatNumber]: variants },
      });
      await refresh();
    },
    [user, videoProjects, refresh]
  );

  const removeShot = React.useCallback(
    async (shotId: string) => {
      if (!user) throw new Error('Authentication required.');
      await deleteVideoShotDoc(shotId);
      await refresh();
    },
    [user, refresh]
  );

  const generateShotVariants = React.useCallback(
    async (
      shotId: string,
      options?: {
        useRuleFallback?: boolean;
        routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
      }
    ) => {
      if (!user) throw new Error('Authentication required.');
      const shot = videoShots.find((s) => s.id === shotId);
      if (!shot) throw new Error('Shot beat not found.');
      const project = videoProjects.find((p) => p.id === shot.videoProjectId);
      const linkedBrand = project?.linkedBrand ?? 'General';
      const tone = project?.tone ?? shot.mood;

      let variants: VideoPromptDraftInput[] = [];
      let source = 'rules';

      const shotPayload: VideoShotDraftInput = {
        beatNumber: shot.beatNumber,
        scriptExcerpt: shot.scriptExcerpt,
        visualGoal: shot.visualGoal,
        shotDescription: shot.shotDescription,
        shotType: shot.shotType,
        durationSeconds: shot.durationSeconds,
        aspectRatio: shot.aspectRatio,
        cameraMovement: shot.cameraMovement,
        mainSubject: shot.mainSubject,
        environment: shot.environment,
        lighting: shot.lighting,
        mood: shot.mood,
        styleNotes: shot.styleNotes,
        negativePromptBase: shot.negativePromptBase,
        recommendedToolId: shot.recommendedToolId,
        backupToolId: shot.backupToolId,
      };

      if (!options?.useRuleFallback) {
        const res = await authorizedFetch('/api/v1/video-studio/generate-prompts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shot: shotPayload,
            linkedBrand,
            tone,
            routing: {
              providerId: options?.routing?.providerId ?? aiRouterConfig.defaultFreeProvider,
              modelId: options?.routing?.modelId ?? aiRouterConfig.defaultFreeModel,
              tier: options?.routing?.tier ?? 'Free',
              allowFreeFallback: true,
              dailyPaidCap: aiRouterConfig.dailyPaidCap,
              paidCallsToday,
              workspaceKey: user.uid,
            },
          }),
        });
        const payload = (await res.json()) as {
          variants?: VideoPromptDraftInput[];
          source?: string;
          modelUsed?: string;
          error?: string;
          code?: string;
        };
        if (res.status === 503 && payload.code === 'GEMINI_UNAVAILABLE') {
          throw new VideoGeminiUnavailableError(
            payload.error || 'No configured Free AI provider key found in Settings > Secrets.'
          );
        }
        if (!res.ok || !Array.isArray(payload.variants)) {
          throw new Error(payload.error || 'Unable to generate tool variants.');
        }
        variants = payload.variants;
        source = payload.modelUsed
          ? `${payload.source ?? 'ai'} (${payload.modelUsed})`
          : (payload.source ?? 'ai');
      } else {
        variants = buildRuleBasedPromptVariants({
          shot: shotPayload,
          linkedBrand,
          tone,
        });
      }

      await saveShotPromptVariants({
        uid: user.uid,
        videoProjectId: shot.videoProjectId,
        shotId: shot.id,
        variants,
      });
      await refresh();
      return { variantCount: variants.length, source };
    },
    [
      user,
      videoShots,
      videoProjects,
      aiRouterConfig.defaultFreeProvider,
      aiRouterConfig.defaultFreeModel,
      aiRouterConfig.dailyPaidCap,
      paidCallsToday,
      refresh,
    ]
  );

  const editPromptVariant = React.useCallback(
    async (
      promptId: string,
      patch: Partial<{
        versionLabel: string;
        fullPrompt: string;
        negativePrompt: string;
        cameraNotes: string;
        motionNotes: string;
        audioNotes: string;
        continuityNotes: string;
        isApproved: boolean;
      }>
    ) => {
      if (!user) throw new Error('Authentication required.');
      const cleanPatch: Record<string, unknown> = {};
      if (patch.versionLabel !== undefined) cleanPatch.versionLabel = patch.versionLabel.slice(0, 80);
      if (patch.fullPrompt !== undefined) cleanPatch.fullPrompt = patch.fullPrompt.slice(0, 4000);
      if (patch.negativePrompt !== undefined) cleanPatch.negativePrompt = patch.negativePrompt.slice(0, 1000);
      if (patch.cameraNotes !== undefined) cleanPatch.cameraNotes = patch.cameraNotes.slice(0, 400);
      if (patch.motionNotes !== undefined) cleanPatch.motionNotes = patch.motionNotes.slice(0, 400);
      if (patch.audioNotes !== undefined) cleanPatch.audioNotes = patch.audioNotes.slice(0, 400);
      if (patch.continuityNotes !== undefined) cleanPatch.continuityNotes = patch.continuityNotes.slice(0, 400);
      if (patch.isApproved !== undefined) cleanPatch.isApproved = patch.isApproved;
      await updateVideoPromptDoc(promptId, cleanPatch as Parameters<typeof updateVideoPromptDoc>[1]);
      await refresh();
    },
    [user, refresh]
  );

  const selectApprovedVariant = React.useCallback(
    async (shotId: string, promptId: string) => {
      if (!user) throw new Error('Authentication required.');
      const siblingIds = videoPrompts
        .filter((p) => p.shotId === shotId)
        .map((p) => p.id);
      if (!siblingIds.includes(promptId)) {
        siblingIds.push(promptId);
      }
      await approvePromptVariantExclusive({ promptId, siblingPromptIds: siblingIds });
      await refresh();
    },
    [user, videoPrompts, refresh]
  );

  const saveCustomPromptVariant = React.useCallback(
    async (params: {
      videoProjectId: string;
      shotId: string;
      variant: VideoPromptDraftInput;
      makeApproved?: boolean;
    }) => {
      if (!user) throw new Error('Authentication required.');
      if (params.makeApproved) {
        const siblingIds = videoPrompts
          .filter((p) => p.shotId === params.shotId && p.isApproved)
          .map((p) => p.id);
        await Promise.all(
          siblingIds.map((id) => updateVideoPromptDoc(id, { isApproved: false }))
        );
      }
      await saveShotPromptVariants({
        uid: user.uid,
        videoProjectId: params.videoProjectId,
        shotId: params.shotId,
        variants: [{ ...params.variant, isApproved: Boolean(params.makeApproved ?? params.variant.isApproved) }],
      });
      await refresh();
    },
    [user, videoPrompts, refresh]
  );

  const recordVideoResult = React.useCallback(
    async (params: {
      videoProjectId: string;
      shotId: string;
      promptVersionId: string;
      toolProfileId: VideoToolId;
      resultUrl: string;
      screenshotUrl: string;
      rating: number;
      whatWorked: string;
      whatFailed: string;
      failureTags: VideoFailureTag[];
      status: VideoResultStatus;
    }) => {
      if (!user) throw new Error('Authentication required.');
      const resultId = await logVideoGenerationResult({
        uid: user.uid,
        ...params,
      });
      await refresh();
      return resultId;
    },
    [user, refresh]
  );

  const runPromptDoctor = React.useCallback(
    async (params: {
      shotId: string;
      originalPromptVersionId: string;
      originalPrompt: string;
      resultId: string;
      toolUsed: VideoToolId;
      failureTags: VideoFailureTag[];
      failureDescription: string;
      whatWorked: string;
      useRuleFallback?: boolean;
      routing?: { providerId: AiProviderId; modelId: string; tier: AiCostTier };
    }) => {
      if (!user) throw new Error('Authentication required.');
      const shot = videoShots.find((s) => s.id === params.shotId);
      if (!shot) throw new Error('Shot beat not found.');

      const shotPayload: VideoShotDraftInput = {
        beatNumber: shot.beatNumber,
        scriptExcerpt: shot.scriptExcerpt,
        visualGoal: shot.visualGoal,
        shotDescription: shot.shotDescription,
        shotType: shot.shotType,
        durationSeconds: shot.durationSeconds,
        aspectRatio: shot.aspectRatio,
        cameraMovement: shot.cameraMovement,
        mainSubject: shot.mainSubject,
        environment: shot.environment,
        lighting: shot.lighting,
        mood: shot.mood,
        styleNotes: shot.styleNotes,
        negativePromptBase: shot.negativePromptBase,
        recommendedToolId: shot.recommendedToolId,
        backupToolId: shot.backupToolId,
      };

      let output: VideoDiagnosisDraftOutput;
      let source = 'rules';

      if (!params.useRuleFallback) {
        const res = await authorizedFetch('/api/v1/video-studio/diagnose-prompt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shot: shotPayload,
            originalPrompt: params.originalPrompt,
            toolUsed: params.toolUsed,
            failureTags: params.failureTags,
            failureDescription: params.failureDescription,
            whatWorked: params.whatWorked,
            routing: {
              providerId: params.routing?.providerId ?? aiRouterConfig.defaultFreeProvider,
              modelId: params.routing?.modelId ?? aiRouterConfig.defaultFreeModel,
              tier: params.routing?.tier ?? 'Free',
              allowFreeFallback: true,
              dailyPaidCap: aiRouterConfig.dailyPaidCap,
              paidCallsToday,
              workspaceKey: user.uid,
            },
          }),
        });
        const payload = (await res.json()) as {
          diagnosis?: VideoDiagnosisDraftOutput;
          source?: string;
          modelUsed?: string;
          error?: string;
          code?: string;
        };
        if (res.status === 503 && payload.code === 'GEMINI_UNAVAILABLE') {
          throw new VideoGeminiUnavailableError(
            payload.error || 'No configured Free AI provider key found in Settings > Secrets.'
          );
        }
        if (!res.ok || !payload.diagnosis) {
          throw new Error(payload.error || 'Unable to run Prompt Doctor.');
        }
        output = payload.diagnosis;
        source = payload.modelUsed
          ? `${payload.source ?? 'ai'} (${payload.modelUsed})`
          : (payload.source ?? 'ai');
      } else {
        output = buildRuleBasedDiagnosis({
          shot: shotPayload,
          originalPrompt: params.originalPrompt,
          toolUsed: params.toolUsed,
          failureTags: params.failureTags,
          failureDescription: params.failureDescription,
          whatWorked: params.whatWorked,
        });
      }

      const revisionId = await saveVideoDiagnosisRevision({
        uid: user.uid,
        videoProjectId: shot.videoProjectId,
        shotId: shot.id,
        originalPromptVersionId: params.originalPromptVersionId,
        resultId: params.resultId,
        failureDescription: params.failureDescription,
        failureTags: params.failureTags,
        output,
      });

      await refresh();
      return { revisionId, output, source };
    },
    [
      user,
      videoShots,
      aiRouterConfig.defaultFreeProvider,
      aiRouterConfig.defaultFreeModel,
      aiRouterConfig.dailyPaidCap,
      paidCallsToday,
      refresh,
    ]
  );

  const createVideoExportPack = React.useCallback(
    async (params: {
      videoProjectId: string;
      title: string;
      markdownContent: string;
      approvedShotCount: number;
      totalShotCount: number;
      submitForApproval: boolean;
    }) => {
      if (!user) throw new Error('Authentication required.');
      const actorName = user.displayName || user.email || 'Founder';
      const parentVideo = videoProjects.find((vp) => vp.id === params.videoProjectId);
      const id = await saveVideoExportPackDoc({
        uid: user.uid,
        actorName,
        projectCreatorNotes: parentVideo?.creatorNotes,
        ...params,
      });
      observability.trackEvent('video_export_pack_created', {
        videoProjectId: params.videoProjectId,
        submitForApproval: params.submitForApproval,
      });
      await refresh();
      return id;
    },
    [user, videoProjects, refresh]
  );

  const approveCalendarEntries = React.useCallback(
    async (params: {
      itemIds: string[];
      approvalState: CalendarApprovalState;
      briefPatch?: Partial<Omit<CreateContentCalendarItemInput, 'projectId'>>;
    }) => {
      if (!uid) throw new Error('Sign in required.');
      await approveContentCalendarItemsBatch({
        uid,
        itemIds: params.itemIds,
        approvalState: params.approvalState,
        actorName: user?.displayName || user?.email || 'Founder',
        briefPatch: params.briefPatch,
      });
      await refresh();
    },
    [uid, user, refresh]
  );

  const runOrResumeProduction = React.useCallback(
    async (
      productionProjectId: string,
      options?: {
        clearedCheckpoints?: string[];
        retryOnlyFailed?: boolean;
        targetOrderIds?: string[];
      }
    ) => {
      if (!uid) throw new Error('Sign in required.');
      const targetProj = productionProjects.find((p) => p.id === productionProjectId);
      if (!targetProj) throw new Error('Production project not found.');
      const targetOrders = productionWorkOrders.filter(
        (o) => o.productionProjectId === productionProjectId
      );
      const dayScenes = contentCalendarItems.filter(
        (c) =>
          c.projectId === targetProj.calendarProjectId && c.day === targetProj.calendarDay
      );
      const linkedShots = targetProj.videoProjectId
        ? videoShots.filter((s) => s.videoProjectId === targetProj.videoProjectId)
        : [];

      productionStopSignalsRef.current.delete(productionProjectId);
      setRunningProductionIds((prev) =>
        prev.includes(productionProjectId) ? prev : [...prev, productionProjectId]
      );

      try {
        await runProductionOrchestrator({
          project: targetProj,
          orders: targetOrders,
          calendarScenes: dayScenes,
          videoShots: linkedShots,
          settings: autonomySettings,
          clearedCheckpoints: new Set(options?.clearedCheckpoints ?? []),
          retryOnlyFailed: options?.retryOnlyFailed,
          targetOrderIds: options?.targetOrderIds,
          hooks: {
            shouldStop: () => productionStopSignalsRef.current.has(productionProjectId),
            onProjectChange: (updatedProj) => {
              setProductionProjects((prev) =>
                prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
              );
            },
            onOrderChange: (updatedOrder) => {
              setProductionWorkOrders((prev) =>
                prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
              );
            },
            onJobChange: (updatedJob) => {
              setProductionApiJobs((prev) => {
                const idx = prev.findIndex((j) => j.id === updatedJob.id);
                const full: ProductionApiJobRecord = {
                  ...updatedJob,
                  createdAt: prev[idx]?.createdAt ?? null,
                  updatedAt: null,
                };
                if (idx >= 0) {
                  return prev.map((j, i) => (i === idx ? full : j));
                }
                return [full, ...prev];
              });
            },
          },
        });
        await refresh();
      } finally {
        setRunningProductionIds((prev) => prev.filter((id) => id !== productionProjectId));
      }
    },
    [
      uid,
      productionProjects,
      productionWorkOrders,
      contentCalendarItems,
      videoShots,
      autonomySettings,
      refresh,
    ]
  );

  const createAndStartProduction = React.useCallback(
    async (params: {
      calendarProjectId: string;
      calendarProjectTitle: string;
      day: number;
      visualStyleOverride?: string;
      autoRun?: boolean;
    }): Promise<string> => {
      if (!uid) throw new Error('Sign in required.');
      const dayScenes = contentCalendarItems.filter(
        (c) => c.projectId === params.calendarProjectId && c.day === params.day
      );
      const brandDocs = knowledgeDocs
        .filter((d) => d.status !== 'Superseded')
        .slice(0, 3)
        .map((d) => `${d.title}: ${d.usefulHighlights || d.content.slice(0, 300)}`)
        .join('\n');

      const { project, orders } = await createProductionProjectFromApprovedCalendar({
        uid,
        calendarProjectId: params.calendarProjectId,
        calendarProjectTitle: params.calendarProjectTitle,
        day: params.day,
        dayScenes,
        actorName: user?.displayName || user?.email || 'Executive Director',
        settings: autonomySettings,
        brandContext: brandDocs,
        visualStyleOverride: params.visualStyleOverride,
        existingVideoProjects: videoProjects,
        providerId: aiRouterConfig.defaultFreeProvider,
        modelId: aiRouterConfig.defaultFreeModel,
      });

      setProductionProjects((prev) => [project, ...prev]);
      setProductionWorkOrders((prev) => [...orders, ...prev]);
      await refresh();

      if (params.autoRun) {
        const refreshedShots = await fetchVideoShots(uid);
        productionStopSignalsRef.current.delete(project.id);
        setRunningProductionIds((prev) => (prev.includes(project.id) ? prev : [...prev, project.id]));
        void runProductionOrchestrator({
          project,
          orders,
          calendarScenes: dayScenes,
          videoShots: refreshedShots.filter((s) => s.videoProjectId === project.videoProjectId),
          settings: autonomySettings,
          hooks: {
            shouldStop: () => productionStopSignalsRef.current.has(project.id),
            onProjectChange: (updatedProj) => {
              setProductionProjects((prev) =>
                prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
              );
            },
            onOrderChange: (updatedOrder) => {
              setProductionWorkOrders((prev) =>
                prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
              );
            },
            onJobChange: (updatedJob) => {
              setProductionApiJobs((prev) => {
                const idx = prev.findIndex((j) => j.id === updatedJob.id);
                const full: ProductionApiJobRecord = {
                  ...updatedJob,
                  createdAt: prev[idx]?.createdAt ?? null,
                  updatedAt: null,
                };
                if (idx >= 0) {
                  return prev.map((j, i) => (i === idx ? full : j));
                }
                return [full, ...prev];
              });
            },
          },
        })
          .then(() => refresh())
          .finally(() => {
            setRunningProductionIds((prev) => prev.filter((id) => id !== project.id));
          });
      }

      return project.id;
    },
    [
      uid,
      contentCalendarItems,
      knowledgeDocs,
      user,
      autonomySettings,
      videoProjects,
      aiRouterConfig,
      refresh,
    ]
  );

  const pauseProductionRun = React.useCallback((productionProjectId: string) => {
    productionStopSignalsRef.current.add(productionProjectId);
  }, []);

  const overrideWorkOrderQc = React.useCallback(
    async (productionProjectId: string, workOrderId: string, reason: string) => {
      if (!uid) throw new Error('Sign in required.');
      const targetOrder = productionWorkOrders.find(
        (o) => o.id === workOrderId && o.productionProjectId === productionProjectId
      );
      if (!targetOrder) throw new Error('Work order not found.');
      const updated = await applyHumanQcOverrideOnOrder({
        order: targetOrder,
        reason,
        actorName: user?.displayName || user?.email || 'Founder',
      });
      setProductionWorkOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      await refresh();
    },
    [uid, productionWorkOrders, user, refresh]
  );

  const removeProductionProject = React.useCallback(
    async (productionProjectId: string) => {
      if (!uid) throw new Error('Sign in required.');
      const workOrderIds = productionWorkOrders
        .filter((o) => o.productionProjectId === productionProjectId)
        .map((o) => o.id);
      const apiJobIds = productionApiJobs
        .filter((j) => j.productionProjectId === productionProjectId)
        .map((j) => j.id);
      await deleteProductionProjectCascade({
        uid,
        projectId: productionProjectId,
        workOrderIds,
        apiJobIds,
        actorName: user?.displayName || user?.email || 'Founder',
      });
      await refresh();
    },
    [uid, productionWorkOrders, productionApiJobs, user, refresh]
  );

  const saveAutonomySettings = React.useCallback(
    async (next: Omit<AutonomyCheckpointSettings, 'ownerId' | 'updatedAt'>) => {
      if (!uid) throw new Error('Sign in required.');
      await saveAutonomySettingsDoc(uid, next);
      await refresh();
    },
    [uid, refresh]
  );

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      missions,
      projects,
      tasks,
      approvals,
      activityLogs,
      knowledgeDocs,
      authorBooks,
      videoProjects,
      videoShots,
      videoPrompts,
      videoResults,
      videoRevisions,
      videoExportPacks,
      tradingBots,
      savedPrompts,
      contentCalendarItems,
      productionProjects,
      productionWorkOrders,
      productionApiJobs,
      autonomySettings,
      runningProductionIds,
      aiRouterConfig,
      aiRuns,
      aiProviders,
      allAiModels,
      paidCallsToday,
      pendingMissionPrompt,
      setPendingMissionPrompt,
      activeShredEvent,
      clearShredEvent,
      shredModalEvent,
      dismissShredModal,
      settings,
      loading,
      error,
      refresh,
      refreshAiProviders,
      saveAiRouterSettings,
      runSharedAiTask,
      synthesizeElevenLabsAudio,
      rateAiRun,
      removeAiRun,
      issueMission,
      abortMission,
      abortTask,
      abortApproval,
      saveSettings,
      addProject,
      importProcessProof,
      importUbuntuRecovery,
      importUbuntuPrelaunch,
      importTradingBundle,
      addTradingBot,
      updateTradingBot,
      removeTradingBot,
      importMasterPrompts,
      importPromptsFromCsv,
      addSavedPrompt,
      updateSavedPrompt,
      removeSavedPrompt,
      addContentCalendarItem,
      importContentCalendarRows,
      setContentCalendarStatus,
      updateContentCalendarItem,
      removeContentCalendarItem,
      addTask,
      moveTask,
      setTaskStatus,
      decideApproval,
      submitForApproval,
      launchCalendarDayToProduction,
      addKnowledgeDoc,
      setKnowledgeDocStatus,
      removeKnowledgeDoc,
      addAuthorBook,
      importAuthorCatalog,
      removeAuthorBook,
      addVideoProject,
      loadSampleVideoProject,
      editVideoProject,
      abortVideoProject,
      generateProjectShots,
      repairProjectShots,
      updateShot,
      addManualShot,
      removeShot,
      generateShotVariants,
      editPromptVariant,
      selectApprovedVariant,
      saveCustomPromptVariant,
      recordVideoResult,
      runPromptDoctor,
      createVideoExportPack,
      approveCalendarEntries,
      createAndStartProduction,
      runOrResumeProduction,
      pauseProductionRun,
      overrideWorkOrderQc,
      removeProductionProject,
      saveAutonomySettings,
    }),
    [
      missions,
      projects,
      tasks,
      approvals,
      activityLogs,
      knowledgeDocs,
      authorBooks,
      videoProjects,
      videoShots,
      videoPrompts,
      videoResults,
      videoRevisions,
      videoExportPacks,
      tradingBots,
      savedPrompts,
      contentCalendarItems,
      productionProjects,
      productionWorkOrders,
      productionApiJobs,
      autonomySettings,
      runningProductionIds,
      aiRouterConfig,
      aiRuns,
      aiProviders,
      allAiModels,
      paidCallsToday,
      pendingMissionPrompt,
      activeShredEvent,
      clearShredEvent,
      shredModalEvent,
      dismissShredModal,
      settings,
      loading,
      error,
      refresh,
      refreshAiProviders,
      saveAiRouterSettings,
      runSharedAiTask,
      synthesizeElevenLabsAudio,
      rateAiRun,
      removeAiRun,
      issueMission,
      abortMission,
      abortTask,
      abortApproval,
      saveSettings,
      addProject,
      importProcessProof,
      importUbuntuRecovery,
      importUbuntuPrelaunch,
      importTradingBundle,
      addTradingBot,
      updateTradingBot,
      removeTradingBot,
      importMasterPrompts,
      importPromptsFromCsv,
      addSavedPrompt,
      updateSavedPrompt,
      removeSavedPrompt,
      addContentCalendarItem,
      importContentCalendarRows,
      setContentCalendarStatus,
      updateContentCalendarItem,
      removeContentCalendarItem,
      addTask,
      moveTask,
      setTaskStatus,
      decideApproval,
      submitForApproval,
      launchCalendarDayToProduction,
      addKnowledgeDoc,
      setKnowledgeDocStatus,
      removeKnowledgeDoc,
      addAuthorBook,
      importAuthorCatalog,
      removeAuthorBook,
      addVideoProject,
      loadSampleVideoProject,
      editVideoProject,
      abortVideoProject,
      generateProjectShots,
      repairProjectShots,
      updateShot,
      addManualShot,
      removeShot,
      generateShotVariants,
      editPromptVariant,
      selectApprovedVariant,
      saveCustomPromptVariant,
      recordVideoResult,
      runPromptDoctor,
      createVideoExportPack,
      approveCalendarEntries,
      createAndStartProduction,
      runOrResumeProduction,
      pauseProductionRun,
      overrideWorkOrderQc,
      removeProductionProject,
      saveAutonomySettings,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider.');
  }
  return ctx;
}
