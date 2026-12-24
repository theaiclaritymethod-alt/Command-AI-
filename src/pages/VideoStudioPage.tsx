import * as React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clapperboard,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  getSavedHeyGenMode,
  saveHeyGenMode,
  VIDEO_SAMPLE_PRESETS,
  type HeyGenAvailabilityStatus,
  type HeyGenCreditsMode,
  type VideoAspectRatio,
  type VideoLinkedBrand,
  type VideoPlatform,
} from '../packages/domains/videoStudio.ts';
import {
  produceSingleBeatImage,
  runWorkerAutoProduction,
  type ProductionProgressUpdate,
} from '../packages/domains/autoProducer.ts';
import { authorizedFetch } from '../packages/database/firebase.ts';
import {
  deleteBeatImage,
  getProjectBeatImages,
  getProjectVoiceover,
  saveBeatImage,
  subscribeMediaUpdates,
  type StoredBeatImage,
  type StoredProjectVoiceover,
} from '../packages/database/mediaStore.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { VideoGeminiUnavailableError, useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import type { VideoGenerationResultRecord, VideoShotRecord } from '../packages/shared/types.ts';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Textarea,
} from '../packages/ui/components.tsx';
import { BriefTab } from '../components/video-studio/BriefTab.tsx';
import { ShotDeckTab } from '../components/video-studio/ShotDeckTab.tsx';
import { PromptVariantsTab } from '../components/video-studio/PromptVariantsTab.tsx';
import { ResultsLabTab } from '../components/video-studio/ResultsLabTab.tsx';
import { PromptDoctorTab } from '../components/video-studio/PromptDoctorTab.tsx';
import { ExportPackTab } from '../components/video-studio/ExportPackTab.tsx';
import { StitcherTab } from '../components/video-studio/StitcherTab.tsx';
import { AiTwinStudioTab } from '../components/video-studio/AiTwinStudioTab.tsx';
import { ImageLabStylesTab } from '../components/video-studio/ImageLabStylesTab.tsx';
import { CreativeCopilotTab } from '../components/video-studio/CreativeCopilotTab.tsx';
import { ZenChorusTab } from '../components/video-studio/ZenChorusTab.tsx';
import { ToolProfilesPanel } from '../components/video-studio/ToolProfilesPanel.tsx';

type VideoTabId =
  | 'brief'
  | 'shots'
  | 'variants'
  | 'results'
  | 'doctor'
  | 'export'
  | 'stitch'
  | 'twin'
  | 'imagelab'
  | 'copilot'
  | 'chorus';

const VALID_VIDEO_TABS = new Set<VideoTabId>([
  'brief',
  'shots',
  'variants',
  'results',
  'doctor',
  'export',
  'stitch',
  'twin',
  'imagelab',
  'copilot',
  'chorus',
]);

const TABS: Array<{ id: VideoTabId; label: string }> = [
  { id: 'brief', label: '1. Brief & Script' },
  { id: 'shots', label: '2. Scenes & Visuals' },
  { id: 'variants', label: '3. Tool Prompts' },
  { id: 'results', label: '4. Results' },
  { id: 'doctor', label: '5. Fix Prompts' },
  { id: 'export', label: '6. Export Pack' },
  { id: 'stitch', label: '7. Final Video' },
  { id: 'twin', label: '8. Talking Avatar' },
  { id: 'imagelab', label: '9. Image Generator' },
  { id: 'copilot', label: '10. Live Brainstorm' },
  { id: 'chorus', label: '11. Music & Sound' },
];

const OPTIONAL_STUDIO_TOOLS: Array<{
  tab: VideoTabId;
  title: string;
  description: string;
}> = [
  {
    tab: 'twin',
    title: '8. Talking Avatar',
    description: 'Create a camera-free AI presenter clip or generate voiceover narration.',
  },
  {
    tab: 'imagelab',
    title: '9. Image Generator',
    description: 'Generate or restyle custom reference images to attach to any video scene.',
  },
  {
    tab: 'copilot',
    title: '10. Live Brainstorm',
    description: 'Talk through video ideas, hooks, or pacing with a live creative helper.',
  },
  {
    tab: 'chorus',
    title: '11. Music & Sound',
    description: 'Generate custom ambient audio tracks or backing music for your video.',
  },
];

export function VideoStudioPage() {
  const { navigate, searchParams } = useRouter();
  const {
    videoProjects,
    videoShots,
    videoPrompts,
    videoResults,
    videoRevisions,
    videoExportPacks,
    approvals,
    missions,
    aiRuns,
    savedPrompts,
    aiRouterConfig,
    allAiModels,
    loading,
    addVideoProject,
    loadSampleVideoProject,
    editVideoProject,
    abortVideoProject,
    submitForApproval,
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
  } = useWorkspace();
  const [confirmAbortVideo, setConfirmAbortVideo] = React.useState(false);
  const [abortingVideo, setAbortingVideo] = React.useState(false);
  const [sendingToApprovals, setSendingToApprovals] = React.useState(false);
  const [qaBlock, setQaBlock] = React.useState<{
    score: number;
    summary: string;
    issues: string[];
  } | null>(null);

  const [selectedModelKey, setSelectedModelKey] = React.useState<string>(
    `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
  );
  React.useEffect(() => {
    setSelectedModelKey(
      `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
    );
  }, [aiRouterConfig.defaultFreeProvider, aiRouterConfig.defaultFreeModel]);

  const textModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality === 'text'),
    [allAiModels]
  );
  const freeTextModels = React.useMemo(
    () => textModels.filter((m) => m.tier === 'Free'),
    [textModels]
  );
  const paidTextModels = React.useMemo(
    () => textModels.filter((m) => m.tier === 'Paid'),
    [textModels]
  );
  const activeRouting = React.useMemo(() => {
    const found = textModels.find((m) => m.id === selectedModelKey) ?? textModels[0];
    return found
      ? { providerId: found.providerId, modelId: found.modelId, tier: found.tier }
      : {
          providerId: aiRouterConfig.defaultFreeProvider,
          modelId: aiRouterConfig.defaultFreeModel,
          tier: 'Free' as const,
        };
  }, [
    textModels,
    selectedModelKey,
    aiRouterConfig.defaultFreeProvider,
    aiRouterConfig.defaultFreeModel,
  ]);

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>('');
  const tabParam = searchParams.get('tab') as VideoTabId | null;
  const projectParam = searchParams.get('projectId') ?? '';
  const twinPromptParam = searchParams.get('twinPrompt') ?? '';
  const twinScriptParam = searchParams.get('twinScript') ?? '';
  const twinMotionParam = searchParams.get('twinMotion') ?? '';
  const [activeTab, setActiveTab] = React.useState<VideoTabId>(
    tabParam && VALID_VIDEO_TABS.has(tabParam) ? tabParam : 'brief'
  );
  const [selectedShotId, setSelectedShotId] = React.useState<string | null>(null);
  const [doctorPrefillResult, setDoctorPrefillResult] =
    React.useState<VideoGenerationResultRecord | null>(null);
  const [toolPanelOpen, setToolPanelOpen] = React.useState(false);
  const [showNewModal, setShowNewModal] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [geminiNotice, setGeminiNotice] = React.useState<string | null>(null);
  const [statusBanner, setStatusBanner] = React.useState<string | null>(null);
  const [beatImages, setBeatImages] = React.useState<Record<string, StoredBeatImage>>({});
  const [voiceover, setVoiceover] = React.useState<StoredProjectVoiceover | null>(null);
  const [producingAll, setProducingAll] = React.useState(false);
  const [productionProgress, setProductionProgress] =
    React.useState<ProductionProgressUpdate | null>(null);
  const [generatingShotId, setGeneratingShotId] = React.useState<string | null>(null);
  const [deliveredToApprovals, setDeliveredToApprovals] = React.useState(false);
  const pendingAutoProduceProjectRef = React.useRef<string | null>(null);
  const [heygenMode, setHeygenMode] = React.useState<HeyGenCreditsMode>(() => getSavedHeyGenMode());
  const [heygenStatus, setHeygenStatus] = React.useState<HeyGenAvailabilityStatus | null>(null);
  const [checkingHeygen, setCheckingHeygen] = React.useState(false);

  const checkHeyGenStatus = React.useCallback(async () => {
    setCheckingHeygen(true);
    try {
      const res = await authorizedFetch('/api/v1/video-studio/heygen-status');
      if (res.ok) {
        const data = (await res.json()) as HeyGenAvailabilityStatus;
        setHeygenStatus(data);
      } else {
        setHeygenStatus({
          configured: false,
          available: false,
          creditsRemaining: 0,
          checkedAt: new Date().toISOString(),
          reason: 'Unable to confirm HeyGen availability — defaulting to faceless video plan.',
        });
      }
    } catch {
      setHeygenStatus({
        configured: false,
        available: false,
        creditsRemaining: 0,
        checkedAt: new Date().toISOString(),
        reason: 'Could not reach HeyGen check — defaulting to faceless video plan.',
      });
    } finally {
      setCheckingHeygen(false);
    }
  }, []);

  React.useEffect(() => {
    void checkHeyGenStatus();
  }, [checkHeyGenStatus]);

  const effectiveHeyGenAvailable =
    heygenMode === 'available'
      ? true
      : heygenMode === 'unavailable'
        ? false
        : Boolean(heygenStatus?.available);

  const handleHeyGenModeChange = (next: HeyGenCreditsMode) => {
    setHeygenMode(next);
    saveHeyGenMode(next);
    if (next === 'auto') {
      void checkHeyGenStatus();
    }
  };

  React.useEffect(() => {
    if (tabParam && VALID_VIDEO_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  // New project form state
  const [newTitle, setNewTitle] = React.useState('');
  const [newBrand, setNewBrand] = React.useState<VideoLinkedBrand>('Ubuntu Addiction Recovery');
  const [newPlatform, setNewPlatform] = React.useState<VideoPlatform>('YouTube long-form');
  const [newAspect, setNewAspect] = React.useState<VideoAspectRatio>('16:9');
  const [newDuration, setNewDuration] = React.useState('60 seconds');
  const [newScript, setNewScript] = React.useState('');

  const lastAppliedProjectParamRef = React.useRef<string>('');

  React.useEffect(() => {
    if (videoProjects.length === 0) {
      setSelectedProjectId('');
      return;
    }
    if (
      projectParam &&
      projectParam !== lastAppliedProjectParamRef.current &&
      videoProjects.some((p) => p.id === projectParam)
    ) {
      lastAppliedProjectParamRef.current = projectParam;
      setSelectedProjectId(projectParam);
      return;
    }
    if (!projectParam) {
      lastAppliedProjectParamRef.current = '';
    }
    const stillExists = videoProjects.some((p) => p.id === selectedProjectId);
    if (!stillExists) {
      setSelectedProjectId(videoProjects[0].id);
    }
  }, [videoProjects, selectedProjectId, projectParam]);

  const activeProject = React.useMemo(
    () => videoProjects.find((p) => p.id === selectedProjectId) ?? null,
    [videoProjects, selectedProjectId]
  );

  const projectShots = React.useMemo(
    () =>
      activeProject
        ? videoShots.filter((s) => s.videoProjectId === activeProject.id)
        : [],
    [videoShots, activeProject]
  );

  const projectPrompts = React.useMemo(
    () =>
      activeProject
        ? videoPrompts.filter((p) => p.videoProjectId === activeProject.id)
        : [],
    [videoPrompts, activeProject]
  );

  const projectResults = React.useMemo(
    () =>
      activeProject
        ? videoResults.filter((r) => r.videoProjectId === activeProject.id)
        : [],
    [videoResults, activeProject]
  );

  const projectRevisions = React.useMemo(
    () =>
      activeProject
        ? videoRevisions.filter((r) => r.videoProjectId === activeProject.id)
        : [],
    [videoRevisions, activeProject]
  );

  const projectExportPacks = React.useMemo(
    () =>
      activeProject
        ? videoExportPacks.filter((e) => e.videoProjectId === activeProject.id)
        : [],
    [videoExportPacks, activeProject]
  );

  React.useEffect(() => {
    if (!activeProject) {
      setBeatImages({});
      setVoiceover(null);
      return;
    }
    let cancelled = false;
    const loadMedia = async () => {
      const [imgs, voice] = await Promise.all([
        getProjectBeatImages(activeProject.id),
        getProjectVoiceover(activeProject.id),
      ]);
      if (!cancelled) {
        setBeatImages(imgs);
        setVoiceover(voice);
      }
    };
    void loadMedia();
    const unsub = subscribeMediaUpdates(() => {
      void loadMedia();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeProject?.id]);

  const kpis = React.useMemo(() => {
    const totalBeats = projectShots.length;
    const visualsReady = projectShots.filter((s) => Boolean(beatImages[s.id])).length;
    const approved = projectShots.filter((s) => s.status === 'approved').length;
    const needsRetry = projectShots.filter(
      (s) => s.status === 'needs retry' || s.status === 'rejected'
    ).length;
    return { totalBeats, visualsReady, approved, needsRetry };
  }, [projectShots, beatImages]);

  const executeAutoProductionForProject = React.useCallback(
    async (
      proj: NonNullable<typeof activeProject>,
      shotsForProj: VideoShotRecord[],
      promptsForProj: typeof projectPrompts,
      resultsForProj: typeof projectResults,
      forceRegenerateImages = false
    ) => {
      setProducingAll(true);
      setBusy(true);
      setErrorMsg(null);
      setGeminiNotice(null);
      setStatusBanner(null);
      setDeliveredToApprovals(false);
      try {
        const repaired = await repairProjectShots(proj.id).catch(() => ({
          repairedCount: 0,
          shots: shotsForProj,
          prompts: promptsForProj,
        }));
        const effectiveShots = repaired.shots.length > 0 ? repaired.shots : shotsForProj;
        const effectivePrompts = repaired.prompts.length > 0 ? repaired.prompts : promptsForProj;

        const summary = await runWorkerAutoProduction({
          project: proj,
          shots: effectiveShots,
          prompts: effectivePrompts,
          results: resultsForProj,
          forceRegenerateImages,
          heygenAvailable: effectiveHeyGenAvailable,
          heygenReason:
            heygenMode === 'unavailable'
              ? 'HeyGen credits marked exhausted — workers planned a faceless visual + voiceover pack.'
              : heygenStatus?.reason,
          onUpdateShotStatus: (shotId, status) => updateShot(shotId, { status }),
          onSaveExportPack: createVideoExportPack,
          onProgress: (update) => setProductionProgress(update),
        });

        const totalVisuals = summary.imagesGenerated + summary.imagesSkipped;
        const notes: string[] = [];
        if (summary.facelessFallbackUsed) notes.push('faceless fallback plan');
        notes.push(`${totalVisuals}/${effectiveShots.length} scene visuals ready`);
        notes.push(summary.voiceGenerated ? 'voiceover ready' : 'voiceover needs retry');
        if (summary.packSubmitted) {
          notes.push(`QA passed (${summary.qaScore}/100) · delivered to Approval Center`);
          setDeliveredToApprovals(true);
          setQaBlock(null);
        } else if (!summary.qaPassed) {
          notes.push(`held at QA (${summary.qaScore}/100)`);
          setQaBlock({
            score: summary.qaScore,
            summary: summary.qaSummary,
            issues:
              summary.qaIssues.length > 0
                ? summary.qaIssues
                : ['QA blocked this video project before Approvals.'],
          });
        }
        setStatusBanner(`Workers finished: ${notes.join(' · ')}.`);

        if (summary.imageErrors.length > 0 || summary.voiceError || summary.packError) {
          const firstErr =
            summary.imageErrors[0] || summary.voiceError || summary.packError || '';
          setErrorMsg(firstErr);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Workers could not complete production.'
        );
      } finally {
        setProducingAll(false);
        setBusy(false);
      }
    },
    [repairProjectShots, updateShot, createVideoExportPack, effectiveHeyGenAvailable, heygenMode, heygenStatus?.reason]
  );

  React.useEffect(() => {
    if (
      pendingAutoProduceProjectRef.current &&
      activeProject &&
      pendingAutoProduceProjectRef.current === activeProject.id &&
      projectShots.length > 0 &&
      !producingAll
    ) {
      pendingAutoProduceProjectRef.current = null;
      void executeAutoProductionForProject(
        activeProject,
        projectShots,
        projectPrompts,
        projectResults,
        false
      );
    }
  }, [
    activeProject,
    projectShots,
    projectPrompts,
    projectResults,
    producingAll,
    executeAutoProductionForProject,
  ]);

  const handleAutoProduce = async (forceRegenerateImages = false) => {
    if (!activeProject || producingAll) return;
    if (projectShots.length === 0) {
      setProducingAll(true);
      setBusy(true);
      setErrorMsg(null);
      setStatusBanner(null);
      setProductionProgress({
        phase: 'beats',
        current: 1,
        total: 1,
        message: 'Director is breaking your script into scenes & beats first...',
      });
      try {
        pendingAutoProduceProjectRef.current = activeProject.id;
        await generateProjectShots(activeProject.id, {
          useRuleFallback: true,
          heygenAvailable: effectiveHeyGenAvailable,
          routing: activeRouting,
        });
        setActiveTab('shots');
      } catch (err) {
        pendingAutoProduceProjectRef.current = null;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to build beats first.');
      } finally {
        setProducingAll(false);
        setBusy(false);
      }
      return;
    }
    setActiveTab('shots');
    await executeAutoProductionForProject(
      activeProject,
      projectShots,
      projectPrompts,
      projectResults,
      forceRegenerateImages
    );
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.readAsDataURL(file);
    });

  const handleUploadBeatImage = async (shot: VideoShotRecord, file: File) => {
    if (!activeProject) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setErrorMsg('Please upload a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Please keep uploaded beat images under 10 MB.');
      return;
    }
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const saved = await saveBeatImage(activeProject.id, shot.id, {
        dataUrl,
        mimeType: file.type || 'image/png',
        promptUsed: `User-uploaded visual (${file.name})`,
        modelUsed: 'user-upload',
        createdAt: Date.now(),
      });
      if (!saved) {
        throw new Error('Browser storage could not save the uploaded image.');
      }
      if (shot.status !== 'approved') {
        await updateShot(shot.id, { status: 'generated' }).catch(() => {});
      }
      setStatusBanner(`Uploaded image attached to Beat ${shot.beatNumber}. Ready for Approval Center & Stitcher.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload beat image.');
    }
  };

  const handleRemoveBeatImage = async (shot: VideoShotRecord) => {
    if (!activeProject) return;
    await deleteBeatImage(activeProject.id, shot.id);
    setStatusBanner(`Removed image from Beat ${shot.beatNumber}.`);
  };

  const handleBatchUploadBeatImages = async (files: FileList | null) => {
    if (!activeProject || !files || files.length === 0) return;
    const validFiles = Array.from(files).filter((f) => /^image\/(png|jpeg|jpg|webp)$/i.test(f.type));
    if (validFiles.length === 0) {
      setErrorMsg('Select one or more PNG, JPG, or WebP images.');
      return;
    }
    const orderedShots = [...projectShots].sort((a, b) => a.beatNumber - b.beatNumber);
    if (orderedShots.length === 0) {
      setErrorMsg('Create beats in 2. Shot Deck first, then upload images to assign them.');
      return;
    }
    setErrorMsg(null);
    // Fill beats missing images first; if all filled, replace from Beat 1
    const emptyShots = orderedShots.filter((s) => !beatImages[s.id]);
    const targets = emptyShots.length > 0 ? emptyShots : orderedShots;
    let uploaded = 0;
    for (let i = 0; i < Math.min(validFiles.length, targets.length); i++) {
      await handleUploadBeatImage(targets[i], validFiles[i]);
      uploaded += 1;
    }
    setActiveTab('shots');
    setStatusBanner(`Uploaded ${uploaded} custom image${uploaded === 1 ? '' : 's'} onto your video beats.`);
  };

  const handleGenerateBeatImage = async (shot: VideoShotRecord) => {
    if (!activeProject || generatingShotId) return;
    setGeneratingShotId(shot.id);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      await produceSingleBeatImage({
        project: activeProject,
        shot,
        prompts: projectPrompts,
        onUpdateShotStatus: (shotId, status) => updateShot(shotId, { status }),
      });
      setStatusBanner(
        `Worker generated the scene visual for Beat ${shot.beatNumber}. Review it right below.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Could not generate image for Beat ${shot.beatNumber}.`
      );
    } finally {
      setGeneratingShotId(null);
    }
  };

  const handleLoadSample = async (presetId: string) => {
    setBusy(true);
    setErrorMsg(null);
    setGeminiNotice(null);
    setStatusBanner(null);
    try {
      const id = await loadSampleVideoProject(presetId);
      setSelectedProjectId(id);
      setActiveTab('shots');
      setStatusBanner('Sample Video Studio project created with pre-built beats and tool variants.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load sample video project.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const trimmedScript = newScript.trim();
      const projectInput = {
        linkedBrand: newBrand,
        title: newTitle.trim(),
        videoTopic: newTitle.trim(),
        platform: newPlatform,
        aspectRatio: newAspect,
        targetDuration: newDuration.trim() || '60 seconds',
        targetAudience:
          newBrand === 'Ubuntu Addiction Recovery'
            ? 'Individuals in daily recovery & restoration'
            : newBrand === 'ProcessProof'
              ? 'South African SME business owners'
              : 'General YouTube & short-form viewers',
        tone:
          newBrand === 'Ubuntu Addiction Recovery'
            ? 'Warm, shame-free, steady'
            : newBrand === 'ProcessProof'
              ? 'Plain South African English, practical'
              : 'Clear, grounded, practical',
        visualStyle:
          newBrand === 'ProcessProof'
            ? 'Navy #0F2E4A, Teal #09B3B7, clean office & site B-roll, HeyGen presenter'
            : 'Warm natural morning light, editorial photography, HeyGen presenter',
        scriptText: trimmedScript,
        creatorNotes: 'Camera-shy workflow: HeyGen avatar for narration + Vibes AI/Flow for B-roll.',
      };
      const id = await addVideoProject(projectInput);
      setSelectedProjectId(id);
      setShowNewModal(false);
      setNewTitle('');
      setNewScript('');
      if (trimmedScript.length > 0) {
        try {
          const gen = await generateProjectShots(id, {
            useRuleFallback: true,
            routing: activeRouting,
            projectOverride: projectInput,
          });
          setActiveTab('shots');
          setStatusBanner(
            `Project created with ${gen.shotCount} ready-to-approve beats and starter prompts.`
          );
        } catch {
          setActiveTab('shots');
          setStatusBanner(
            'Project created. Click "Build Instant Beats & Prompts" below to break your script into beats.'
          );
        }
      } else {
        setActiveTab('brief');
        setStatusBanner(
          'Project created. Add your script here, or jump to 2. Shot Deck to draft starter beats.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create video project.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateShots = async (useRuleFallback: boolean) => {
    if (!activeProject) return;
    setBusy(true);
    setErrorMsg(null);
    setGeminiNotice(null);
    setStatusBanner(null);
    try {
      const res = await generateProjectShots(activeProject.id, {
        useRuleFallback,
        heygenAvailable: effectiveHeyGenAvailable,
        routing: activeRouting,
      });
      setActiveTab('shots');
      setStatusBanner(
        `Added ${res.shotCount} structured beats (${res.source === 'rules' ? 'Built-In Studio Rules' : res.source}${res.facelessFallbackApplied ? ' · faceless fallback — HeyGen unavailable' : ''}).`
      );
    } catch (err) {
      if (err instanceof VideoGeminiUnavailableError) {
        setGeminiNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to generate shot deck.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateVariants = async (shotId: string, useRuleFallback: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    setGeminiNotice(null);
    setStatusBanner(null);
    try {
      const res = await generateShotVariants(shotId, {
        useRuleFallback,
        routing: activeRouting,
      });
      setStatusBanner(
        `Generated ${res.variantCount} tool variants (${res.source === 'rules' ? 'Built-In Studio Rules' : res.source}).`
      );
    } catch (err) {
      if (err instanceof VideoGeminiUnavailableError) {
        setGeminiNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to generate prompt variants.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRunDoctor = async (params: {
    shotId: string;
    originalPromptVersionId: string;
    originalPrompt: string;
    resultId: string;
    toolUsed: 'heygen' | 'symphony' | 'vibes-ai' | 'google-flow' | 'arena-ai';
    failureTags: Parameters<typeof runPromptDoctor>[0]['failureTags'];
    failureDescription: string;
    whatWorked: string;
    useRuleFallback: boolean;
  }) => {
    setBusy(true);
    setErrorMsg(null);
    setGeminiNotice(null);
    try {
      const res = await runPromptDoctor({ ...params, routing: activeRouting });
      setStatusBanner(
        `Prompt Doctor completed diagnosis (${res.source === 'rules' ? 'Built-In Rules' : res.source}).`
      );
      return res.output;
    } catch (err) {
      if (err instanceof VideoGeminiUnavailableError) {
        setGeminiNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Prompt Doctor failed.');
      }
      throw err;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Video Studio
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Turn scripts into shot decks, tool prompts, and stitched videos with music, voiceover, and captions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => setToolPanelOpen(true)}>
            <BookOpen className="h-4 w-4" />
            <span>Tool Profiles (5)</span>
          </Button>
          <select
            aria-label="Load sample video preset"
            defaultValue=""
            disabled={busy}
            onChange={(e) => {
              if (!e.target.value) return;
              void handleLoadSample(e.target.value);
              e.target.value = '';
            }}
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200"
          >
            <option value="" disabled>
              Load Sample Project...
            </option>
            {VIDEO_SAMPLE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => setShowNewModal(true)}>
            <Plus className="h-4 w-4" />
            <span>New Video Project</span>
          </Button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {statusBanner ? (
        <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-300">
          {statusBanner}
        </div>
      ) : null}

      {/* Always-visible numbered Video Studio stage tabs */}
      <div
        role="tablist"
        aria-label="Video Studio stages"
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-3"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setGeminiNotice(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#2563EB] text-white'
                  : 'border border-slate-800/80 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && videoProjects.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-sm text-slate-400">
            Loading Video Studio projects...
          </CardContent>
        </Card>
      ) : !activeProject ? (
        activeTab === 'twin' ? (
          <AiTwinStudioTab
            initialPrompt={twinPromptParam}
            initialScript={twinScriptParam}
            initialMotion={twinMotionParam}
          />
        ) : activeTab === 'imagelab' ? (
          <ImageLabStylesTab />
        ) : activeTab === 'copilot' ? (
          <CreativeCopilotTab />
        ) : activeTab === 'chorus' ? (
          <ZenChorusTab />
        ) : (
          <div className="space-y-6">
            <EmptyState
              title="No video projects in Video Studio yet"
              description="Start a new video project by pasting your script or painting prompt, or use the sample menu above to explore a ready-made template."
              action={
                <Button onClick={() => setShowNewModal(true)}>
                  <Clapperboard className="h-4 w-4" />
                  <span>New Video Project</span>
                </Button>
              }
            />

            {(() => {
              const existingTitles = new Set(
                videoProjects.map((p) => p.title.trim().toLowerCase())
              );
              const candidateBriefs = [
                ...approvals
                  .filter((a) => {
                    const text = `${a.title}\n${a.deliverableType}\n${a.summary}`;
                    return /scene\s*\d|animation prompt|voice-?over|40[-\s]?second|5\s*[x×]\s*8|cinematic video|storyboard|video\s*&?\s*creative|video script/i.test(
                      text
                    );
                  })
                  .map((a) => {
                    const linkedRun = a.missionId
                      ? aiRuns.find((r) => r.missionId === a.missionId)
                      : undefined;
                    const linkedMission = a.missionId
                      ? missions.find((m) => m.id === a.missionId)
                      : undefined;
                    const cleanTitle = a.title
                      .replace(/^Scope mission plan:\s*/i, '')
                      .replace(/\*\*/g, '')
                      .replace(/^PROJECT BRIEF\s*/i, '')
                      .trim()
                      .slice(0, 80);
                    return {
                      id: `apr_${a.id}`,
                      source: `From Approvals (${a.status})`,
                      title: cleanTitle || a.title,
                      scriptText: linkedRun?.outputText || linkedMission?.goal || a.summary,
                    };
                  }),
                ...missions
                  .filter((m) =>
                    /scene\s*\d|animation prompt|voice-?over|40[-\s]?second|5\s*[x×]\s*8|cinematic video|storyboard|video script/i.test(
                      `${m.title}\n${m.goal}`
                    )
                  )
                  .map((m) => {
                    const linkedRun = aiRuns.find((r) => r.missionId === m.id);
                    const cleanTitle = m.title
                      .replace(/\*\*/g, '')
                      .replace(/^PROJECT BRIEF\s*/i, '')
                      .trim()
                      .slice(0, 80);
                    return {
                      id: `mis_${m.id}`,
                      source: 'From Mission Control',
                      title: cleanTitle || m.title,
                      scriptText: linkedRun?.outputText || m.goal,
                    };
                  }),
              ].filter((item, idx, arr) => {
                const key = item.title.trim().toLowerCase();
                if (existingTitles.has(key)) return false;
                return arr.findIndex((other) => other.title.trim().toLowerCase() === key) === idx;
              });

              if (candidateBriefs.length === 0) return null;
              return (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      Ready from Your Missions &amp; Approvals ({candidateBriefs.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {candidateBriefs.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-semibold text-white">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-400">{item.source}</p>
                        </div>
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            setErrorMsg(null);
                            try {
                              const isPainting =
                                /painting|brushwork|artwork|artist|5\s*[x×]\s*8|40[-\s]?second/i.test(
                                  `${item.title}\n${item.scriptText}`
                                );
                              const projectInput = {
                                linkedBrand: 'General' as const,
                                title: item.title,
                                videoTopic: item.title,
                                platform: (isPainting ? 'YouTube Shorts' : 'Instagram Reels') as
                                  | 'YouTube Shorts'
                                  | 'Instagram Reels',
                                aspectRatio: (isPainting ? '16:9' : '9:16') as '16:9' | '9:16',
                                targetDuration: isPainting ? '40s (5 x 8s)' : '30s',
                                targetAudience: 'General audience',
                                tone: isPainting
                                  ? 'Contemplative, educational, authentic'
                                  : 'Clear, grounded, practical',
                                visualStyle: isPainting
                                  ? 'Preserve exact original painting brushwork, medium, color palette, texture, and period features. No music — ambient sound + voiceover only.'
                                  : 'Clean editorial visuals matching the script.',
                                scriptText: item.scriptText.slice(0, 15000),
                                creatorNotes: `Imported from ${item.source}.`,
                              };
                              const id = await addVideoProject(projectInput);
                              await generateProjectShots(id, {
                                useRuleFallback: true,
                                heygenAvailable: effectiveHeyGenAvailable,
                                routing: activeRouting,
                                projectOverride: projectInput,
                              });
                              setSelectedProjectId(id);
                              setActiveTab('shots');
                              setStatusBanner(
                                `Imported "${item.title}" and built its scenes in Video Studio.`
                              );
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to convert brief into Video Studio project.'
                              );
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Build Scenes &amp; Open</span>
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })()}

            <div className="space-y-2.5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Optional Specialty Tools (Only Use When Needed)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {OPTIONAL_STUDIO_TOOLS.map((tool) => (
                  <button
                    key={tool.tab}
                    type="button"
                    onClick={() => setActiveTab(tool.tab)}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition-colors hover:border-slate-700 hover:bg-slate-900 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-white">{tool.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {tool.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )
      ) : (
        <>
          {/* Project Switcher & Shared Model Picker */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <Label htmlFor="vs-project-picker" className="text-xs text-slate-400">
                Active Video
              </Label>
              <select
                id="vs-project-picker"
                value={activeProject.id}
                onChange={(e) => {
                  setSelectedProjectId(e.target.value);
                  setSelectedShotId(null);
                  setDoctorPrefillResult(null);
                  setGeminiNotice(null);
                }}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-white sm:w-auto sm:max-w-[320px]"
              >
                {videoProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.linkedBrand})
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab('brief')}
              >
                <span>Edit Brief</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={sendingToApprovals || busy}
                onClick={async () => {
                  setSendingToApprovals(true);
                  setErrorMsg(null);
                  setQaBlock(null);
                  try {
                    const repaired = await repairProjectShots(activeProject.id).catch(() => ({
                      repairedCount: 0,
                      shots: projectShots,
                      prompts: projectPrompts,
                    }));
                    const cleanShots = repaired.shots.length > 0 ? repaired.shots : projectShots;
                    const cleanPrompts = repaired.prompts.length > 0 ? repaired.prompts : projectPrompts;

                    const res = await authorizedFetch('/api/v1/qa/review', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: activeProject.title,
                        originalPrompt:
                          activeProject.scriptText || activeProject.videoTopic || activeProject.title,
                        outputType: 'video',
                        providerId: activeRouting.providerId,
                        modelId: activeRouting.modelId,
                        scenes: cleanShots.map((s) => {
                          const matchedPrompt =
                            cleanPrompts.find((p) => p.shotId === s.id && p.isApproved) ||
                            cleanPrompts.find(
                              (p) => p.shotId === s.id && p.toolProfileId === s.recommendedToolId
                            ) ||
                            cleanPrompts.find((p) => p.shotId === s.id);
                          return {
                            beatNumber: s.beatNumber,
                            shotType: s.shotType,
                            scriptExcerpt: s.scriptExcerpt,
                            shotDescription: s.shotDescription,
                            durationSeconds: s.durationSeconds,
                            styleNotes: s.styleNotes,
                            negativePromptBase: s.negativePromptBase,
                            audioNotes: matchedPrompt?.audioNotes,
                          };
                        }),
                      }),
                    });
                    const qa = (await res.json().catch(() => ({}))) as {
                      passed?: boolean;
                      score?: number;
                      summary?: string;
                      issues?: string[];
                      error?: string;
                    };
                    if (!res.ok || !qa.passed) {
                      setQaBlock({
                        score: Number(qa.score ?? 40),
                        summary:
                          qa.summary ||
                          qa.error ||
                          'QA blocked this video project before Approvals. Fix the issues below first.',
                        issues:
                          Array.isArray(qa.issues) && qa.issues.length > 0
                            ? qa.issues
                            : [qa.error || 'Scenes did not pass QA checks.'],
                      });
                      return;
                    }
                    await submitForApproval({
                      title: activeProject.title,
                      deliverableType: 'Video Scenes & Audio',
                      summary: `QA Passed (${qa.score}/100): ${qa.summary}\n\n${cleanShots.length} scene${cleanShots.length === 1 ? '' : 's'} ready for review. Approve each scene and audio file individually in Approvals.`,
                      submittedBy: 'Video Studio',
                      videoProjectId: activeProject.id,
                    });
                    setStatusBanner(
                      `QA Passed (${qa.score}/100)! Sent "${activeProject.title}" to Approvals for review.`
                    );
                  } catch (err) {
                    setErrorMsg(
                      err instanceof Error ? err.message : 'Unable to run QA or send to Approvals.'
                    );
                  } finally {
                    setSendingToApprovals(false);
                  }
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{sendingToApprovals ? 'Running QA...' : 'Run QA & Send to Approvals'}</span>
              </Button>
              {confirmAbortVideo ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={abortingVideo}
                    onClick={async () => {
                      setAbortingVideo(true);
                      setErrorMsg(null);
                      try {
                        await abortVideoProject(activeProject.id);
                        setConfirmAbortVideo(false);
                        setSelectedProjectId('');
                        setStatusBanner(`Aborted and deleted "${activeProject.title}".`);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Unable to abort this video project.'
                        );
                      } finally {
                        setAbortingVideo(false);
                      }
                    }}
                    className="border-red-500/60 bg-red-950/50 text-red-200 hover:bg-red-900/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{abortingVideo ? 'Deleting...' : 'Confirm Abort'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={abortingVideo}
                    onClick={() => setConfirmAbortVideo(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmAbortVideo(true)}
                  className="text-red-300 hover:bg-red-950/40 hover:text-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Abort</span>
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Label htmlFor="vs-ai-model" className="text-xs text-slate-400 whitespace-nowrap">
                AI Model
              </Label>
              <select
                id="vs-ai-model"
                value={selectedModelKey}
                onChange={(e) => setSelectedModelKey(e.target.value)}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100 sm:w-auto sm:max-w-[260px]"
              >
                <optgroup label="Free Tier">
                  {freeTextModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Paid / Heavy">
                  {paidTextModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              </select>
              <Button variant="ghost" size="sm" onClick={() => navigate('/ai-router')}>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Router</span>
              </Button>
            </div>
          </div>

          {qaBlock ? (
            <div className="space-y-2.5 rounded-xl border border-amber-500/45 bg-amber-950/25 p-4 text-xs text-amber-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-amber-300">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>Blocked by QA Director ({qaBlock.score}/100) — Not Sent to Approvals</span>
                </div>
                <button
                  type="button"
                  onClick={() => setQaBlock(null)}
                  className="text-amber-200/75 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <p>{qaBlock.summary}</p>
              <ul className="list-disc space-y-1 pl-5 text-amber-200/90">
                {qaBlock.issues.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  disabled={sendingToApprovals || busy}
                  onClick={async () => {
                    setSendingToApprovals(true);
                    setErrorMsg(null);
                    try {
                      const feedback = [qaBlock.summary, ...qaBlock.issues].filter(Boolean).join('\n- ');
                      const repaired = await repairProjectShots(activeProject.id, {
                        forceAiRewrite: true,
                        qaFeedback: feedback,
                        routing: activeRouting,
                      });
                      const cleanShots = repaired.shots.length > 0 ? repaired.shots : projectShots;
                      const cleanPrompts =
                        repaired.prompts.length > 0 ? repaired.prompts : projectPrompts;
                      const res = await authorizedFetch('/api/v1/qa/review', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          title: activeProject.title,
                          originalPrompt:
                            activeProject.scriptText || activeProject.videoTopic || activeProject.title,
                          outputType: 'video',
                          providerId: activeRouting.providerId,
                          modelId: activeRouting.modelId,
                          scenes: cleanShots.map((s) => {
                            const matchedPrompt =
                              cleanPrompts.find((p) => p.shotId === s.id && p.isApproved) ||
                              cleanPrompts.find(
                                (p) => p.shotId === s.id && p.toolProfileId === s.recommendedToolId
                              ) ||
                              cleanPrompts.find((p) => p.shotId === s.id);
                            return {
                              beatNumber: s.beatNumber,
                              shotType: s.shotType,
                              scriptExcerpt: s.scriptExcerpt,
                              shotDescription: s.shotDescription,
                              durationSeconds: s.durationSeconds,
                              styleNotes: s.styleNotes,
                              negativePromptBase: s.negativePromptBase,
                              audioNotes: matchedPrompt?.audioNotes,
                            };
                          }),
                        }),
                      });
                      const qa = (await res.json().catch(() => ({}))) as {
                        passed?: boolean;
                        score?: number;
                        summary?: string;
                        issues?: string[];
                        error?: string;
                      };
                      if (!res.ok || !qa.passed) {
                        setQaBlock({
                          score: Number(qa.score ?? 40),
                          summary:
                            qa.summary ||
                            qa.error ||
                            'QA blocked this video project before Approvals. Fix the issues below first.',
                          issues:
                            Array.isArray(qa.issues) && qa.issues.length > 0
                              ? qa.issues
                              : [qa.error || 'Scenes did not pass QA checks.'],
                        });
                        return;
                      }
                      setQaBlock(null);
                      await submitForApproval({
                        title: activeProject.title,
                        deliverableType: 'Video Scenes & Audio',
                        summary: `QA Passed (${qa.score}/100): ${qa.summary}\n\n${cleanShots.length} scene${cleanShots.length === 1 ? '' : 's'} ready for review. Approve each scene and audio file individually in Approvals.`,
                        submittedBy: 'Video Studio',
                        videoProjectId: activeProject.id,
                      });
                      setStatusBanner(
                        `Auto-fixed ${repaired.repairedCount} scene${repaired.repairedCount === 1 ? '' : 's'} & QA Passed (${qa.score}/100)! Sent "${activeProject.title}" to Approvals.`
                      );
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Unable to auto-fix & retry QA.');
                    } finally {
                      setSendingToApprovals(false);
                    }
                  }}
                >
                  <span>Auto-Fix &amp; Retry QA</span>
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setActiveTab('brief')}>
                  Edit Brief
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={sendingToApprovals}
                  onClick={async () => {
                    setSendingToApprovals(true);
                    setErrorMsg(null);
                    try {
                      await submitForApproval({
                        title: activeProject.title,
                        deliverableType: 'Video Scenes & Audio',
                        summary: `QA Override (${qaBlock.score}/100): Sent manually by founder.\n\n${projectShots.length} scene${projectShots.length === 1 ? '' : 's'} ready for review.`,
                        submittedBy: 'Video Studio',
                        videoProjectId: activeProject.id,
                      });
                      setQaBlock(null);
                      setStatusBanner(`Sent "${activeProject.title}" to Approvals with manual QA override.`);
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Unable to send to Approvals.');
                    } finally {
                      setSendingToApprovals(false);
                    }
                  }}
                >
                  Send Anyway
                </Button>
              </div>
            </div>
          ) : null}

          {/* Worker Production Desk — One-click delivery instead of manual prompt copying */}
          <Card className="border-blue-500/35 bg-gradient-to-r from-blue-950/35 via-slate-900 to-slate-900">
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-300">
                      <Wand2 className="h-3.5 w-3.5" />
                      Worker Production Line
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-xs text-slate-300 tabular-nums">
                      {kpis.visualsReady}/{kpis.totalBeats} visuals ready
                    </span>
                    <span className="text-slate-600">·</span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        voiceover ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {voiceover ? 'Voiceover ready' : 'Voiceover pending'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-200">
                    No need to copy prompts or generate images yourself. Click once and your workers build any missing beats, generate the actual scene images &amp; voiceover audio, and deliver the finished preview straight to <strong>Approval Center</strong> for your sign-off.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <input
                    id="batch-beat-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleBatchUploadBeatImages(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <Button
                    variant="secondary"
                    disabled={producingAll || busy || projectShots.length === 0}
                    onClick={() => document.getElementById('batch-beat-upload')?.click()}
                  >
                    <Upload className="h-4 w-4" />
                    <span>Upload Images</span>
                  </Button>
                  <Button
                    disabled={producingAll || busy}
                    onClick={() => void handleAutoProduce(false)}
                  >
                    {producingAll ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    <span>
                      {producingAll
                        ? 'Workers Producing...'
                        : kpis.visualsReady > 0 && kpis.visualsReady >= kpis.totalBeats && voiceover
                          ? 'Re-Deliver to Approval Center'
                          : 'Let Workers Produce & Send for Approval'}
                    </span>
                  </Button>
                  {deliveredToApprovals || (kpis.visualsReady > 0 && voiceover) ? (
                    <Button
                      variant="secondary"
                      onClick={() => navigate('/approvals')}
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>Review in Approval Center</span>
                    </Button>
                  ) : null}
                </div>
              </div>

              {/* HeyGen Availability Check & Faceless Fallback Control */}
              <div
                className={`flex flex-col gap-2.5 rounded-lg border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                  effectiveHeyGenAvailable
                    ? 'border-emerald-500/30 bg-emerald-950/15'
                    : 'border-amber-500/35 bg-amber-950/20'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-semibold ${
                        effectiveHeyGenAvailable ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {effectiveHeyGenAvailable
                        ? 'HeyGen Available · Avatar beats enabled'
                        : 'HeyGen Unavailable · Faceless Video Plan Active'}
                    </span>
                    {checkingHeygen ? (
                      <Loader2 className="h-3 w-3 animate-spin text-slate-400" />
                    ) : null}
                  </div>
                  <p className="text-slate-300/90">
                    {heygenMode === 'unavailable'
                      ? 'Marked out of credits. Workers automatically plan faceless B-roll & image-led beats — upload your own images below or click Generate AI.'
                      : heygenMode === 'available'
                        ? 'Manual override enabled. Workers may queue HeyGen avatar beats.'
                        : heygenStatus?.reason || 'Checking HeyGen availability before planning avatar beats...'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="HeyGen credits mode"
                    value={heygenMode}
                    onChange={(e) => handleHeyGenModeChange(e.target.value as HeyGenCreditsMode)}
                    className="h-8 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200"
                  >
                    <option value="auto">Auto-check HeyGen</option>
                    <option value="unavailable">Credits Out (Faceless)</option>
                    <option value="available">Credits Available</option>
                  </select>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={checkingHeygen}
                    onClick={() => void checkHeyGenStatus()}
                    title="Re-check HeyGen credits"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingHeygen ? 'animate-spin' : ''}`} />
                    <span>Check</span>
                  </Button>
                </div>
              </div>

              {productionProgress ? (
                <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/75 px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-200">{productionProgress.message}</span>
                    {productionProgress.total > 1 ? (
                      <span className="font-mono text-slate-400 tabular-nums">
                        {productionProgress.current}/{productionProgress.total}
                      </span>
                    ) : null}
                  </div>
                  {productionProgress.phase !== 'done' ? (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-blue-500 transition-all"
                        style={{
                          width: `${Math.max(
                            8,
                            Math.round(
                              (productionProgress.current /
                                Math.max(1, productionProgress.total)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {voiceover ? (
                <div className="flex flex-col gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/15 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <span className="inline-flex items-center gap-2 text-xs text-emerald-300">
                    <Volume2 className="h-3.5 w-3.5" />
                    Worker-recorded voiceover ({voiceover.voice})
                  </span>
                  <audio controls src={voiceover.dataUrl} className="h-8 w-full sm:w-80" />
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-400">Scenes / Beats</p>
                <p className="mt-1 font-display text-2xl font-semibold text-white tabular-nums">
                  {kpis.totalBeats}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <ImageIcon className="h-3.5 w-3.5 text-blue-400" />
                  <span>Visuals Generated</span>
                </p>
                <p className="mt-1 font-display text-2xl font-semibold text-blue-400 tabular-nums">
                  {kpis.visualsReady}/{kpis.totalBeats}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Voiceover Audio</span>
                </p>
                <p
                  className={`mt-1 font-display text-2xl font-semibold ${
                    voiceover ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {voiceover ? 'Ready' : 'Pending'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-400">Approved Beats</p>
                <p className="mt-1 font-display text-2xl font-semibold text-emerald-400 tabular-nums">
                  {kpis.approved}
                </p>
              </CardContent>
            </Card>
          </div>

          {activeTab === 'brief' ? (
            <BriefTab
              project={activeProject}
              shotCount={projectShots.length}
              onSaveBrief={(patch) => editVideoProject(activeProject.id, patch)}
              onGenerateShots={handleGenerateShots}
              geminiUnavailableMsg={geminiNotice}
              busy={busy}
            />
          ) : null}

          {activeTab === 'shots' ? (
            <ShotDeckTab
              projectAspectRatio={activeProject.aspectRatio}
              hasScript={Boolean(activeProject.scriptText.trim())}
              shots={projectShots}
              prompts={projectPrompts}
              beatImages={beatImages}
              generatingShotId={generatingShotId}
              onGenerateBeatImage={handleGenerateBeatImage}
              onUploadBeatImage={handleUploadBeatImage}
              onRemoveBeatImage={handleRemoveBeatImage}
              onAddManualShot={(shot) => addManualShot(activeProject.id, shot)}
              onUpdateShot={updateShot}
              onRemoveShot={removeShot}
              onGenerateShots={handleGenerateShots}
              onOpenBrief={() => setActiveTab('brief')}
              onOpenVariants={(shotId) => {
                setSelectedShotId(shotId);
                setActiveTab('variants');
              }}
              onOpenDoctor={(shotId) => {
                setSelectedShotId(shotId);
                setDoctorPrefillResult(null);
                setActiveTab('doctor');
              }}
              busy={busy}
            />
          ) : null}

          {activeTab === 'variants' ? (
            <PromptVariantsTab
              shots={projectShots}
              prompts={projectPrompts}
              selectedShotId={selectedShotId}
              onSelectShot={setSelectedShotId}
              onGenerateVariants={handleGenerateVariants}
              onEditPrompt={editPromptVariant}
              onApproveVariant={async (shotId, promptId) => {
                await selectApprovedVariant(shotId, promptId);
                setStatusBanner(
                  'Prompt approved and set active for this beat. Continue in 4. Results Lab, 6. Export Pack (submits to Approval Center), or 7. Stitch & Export.'
                );
              }}
              geminiUnavailableMsg={geminiNotice}
              busy={busy}
            />
          ) : null}

          {activeTab === 'results' ? (
            <ResultsLabTab
              videoProjectId={activeProject.id}
              shots={projectShots}
              prompts={projectPrompts}
              results={projectResults}
              selectedShotId={selectedShotId}
              onSelectShot={setSelectedShotId}
              onLogResult={async (params) => {
                setBusy(true);
                try {
                  await recordVideoResult(params);
                } finally {
                  setBusy(false);
                }
              }}
              onSendToDoctor={(res) => {
                setSelectedShotId(res.shotId);
                setDoctorPrefillResult(res);
                setActiveTab('doctor');
              }}
              busy={busy}
            />
          ) : null}

          {activeTab === 'doctor' ? (
            <PromptDoctorTab
              videoProjectId={activeProject.id}
              shots={projectShots}
              prompts={projectPrompts}
              results={projectResults}
              revisions={projectRevisions}
              selectedShotId={selectedShotId}
              prefillResult={doctorPrefillResult}
              onSelectShot={(id) => {
                setSelectedShotId(id);
                setDoctorPrefillResult(null);
              }}
              onRunDoctor={handleRunDoctor}
              onPromoteRevisedPrompt={async ({ videoProjectId, shotId, variant }) => {
                setBusy(true);
                try {
                  await saveCustomPromptVariant({
                    videoProjectId,
                    shotId,
                    variant,
                    makeApproved: true,
                  });
                } finally {
                  setBusy(false);
                }
              }}
              geminiUnavailableMsg={geminiNotice}
              busy={busy}
            />
          ) : null}

          {activeTab === 'export' ? (
            <ExportPackTab
              project={activeProject}
              shots={projectShots}
              prompts={projectPrompts}
              results={projectResults}
              exportPacks={projectExportPacks}
              onOpenShotsTab={() => setActiveTab('shots')}
              onSaveExportPack={async (params) => {
                setBusy(true);
                try {
                  await createVideoExportPack(params);
                } finally {
                  setBusy(false);
                }
              }}
              busy={busy}
            />
          ) : null}

          {activeTab === 'stitch' ? (
            <StitcherTab
              key={activeProject.id}
              project={activeProject}
              shots={projectShots}
              prompts={projectPrompts}
            />
          ) : null}

          {activeTab === 'twin' ? (
            <AiTwinStudioTab
              defaultAspectRatio={activeProject.aspectRatio}
              initialPrompt={twinPromptParam}
              initialScript={twinScriptParam}
              initialMotion={twinMotionParam}
              onOpenStitchTab={() => setActiveTab('stitch')}
            />
          ) : null}

          {activeTab === 'imagelab' ? (
            <ImageLabStylesTab
              defaultAspectRatio={activeProject.aspectRatio}
              shots={projectShots}
              onApplyShotVisual={async (shotId, visualPrompt, styleNotes) => {
                await updateShot(shotId, {
                  shotDescription: visualPrompt,
                  ...(styleNotes ? { styleNotes } : {}),
                });
              }}
            />
          ) : null}

          {activeTab === 'copilot' ? (
            <CreativeCopilotTab
              projectContext={`Project: ${activeProject.title}. Brand: ${activeProject.linkedBrand}. Platform: ${activeProject.platform} (${activeProject.aspectRatio}). Tone: ${activeProject.tone}.`}
            />
          ) : null}

          {activeTab === 'chorus' ? (
            <ZenChorusTab onOpenStitchTab={() => setActiveTab('stitch')} />
          ) : null}
        </>
      )}

      {/* New Video Project Modal */}
      {showNewModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setShowNewModal(false)}
            aria-hidden="true"
          />
          <Card className="relative z-10 w-full max-w-xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 pb-4">
              <CardTitle>New Video Studio Project</CardTitle>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleCreateProject} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="np-title">Video Title</Label>
                  <Input
                    id="np-title"
                    required
                    placeholder="e.g., Ubuntu Day 1 Welcome — Shame-Free Recovery"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="np-brand">Brand Guardrail</Label>
                    <select
                      id="np-brand"
                      value={newBrand}
                      onChange={(e) => setNewBrand(e.target.value as VideoLinkedBrand)}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      <option value="Ubuntu Addiction Recovery">Ubuntu Addiction Recovery</option>
                      <option value="ProcessProof">ProcessProof</option>
                      <option value="Author-Level">Author-Level (Melanie Koen)</option>
                      <option value="Pipeline Studio">Pipeline Studio</option>
                      <option value="General">General</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="np-platform">Platform</Label>
                    <select
                      id="np-platform"
                      value={newPlatform}
                      onChange={(e) => {
                        const val = e.target.value as VideoPlatform;
                        setNewPlatform(val);
                        setNewAspect(val === 'YouTube long-form' ? '16:9' : '9:16');
                      }}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      <option value="YouTube long-form">YouTube long-form</option>
                      <option value="YouTube Shorts">YouTube Shorts</option>
                      <option value="TikTok">TikTok</option>
                      <option value="Instagram Reels">Instagram Reels</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="np-aspect">Aspect Ratio</Label>
                    <select
                      id="np-aspect"
                      value={newAspect}
                      onChange={(e) => setNewAspect(e.target.value as VideoAspectRatio)}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                    >
                      <option value="16:9">16:9 (Horizontal)</option>
                      <option value="9:16">9:16 (Vertical)</option>
                      <option value="1:1">1:1 (Square)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="np-dur">Target Duration</Label>
                    <Input
                      id="np-dur"
                      value={newDuration}
                      onChange={(e) => setNewDuration(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="np-script">Initial Script (Optional)</Label>
                    {savedPrompts.length > 0 ? (
                      <select
                        aria-label="Insert saved prompt template into script"
                        defaultValue=""
                        onChange={(e) => {
                          const chosen = savedPrompts.find((p) => p.id === e.target.value);
                          if (!chosen) return;
                          if (!newTitle.trim()) setNewTitle(chosen.name);
                          setNewScript(chosen.prompt);
                          e.target.value = '';
                        }}
                        className="h-7 rounded-md border border-slate-800 bg-slate-950 px-2 text-xs text-slate-300"
                      >
                        <option value="" disabled>
                          Load Saved Prompt...
                        </option>
                        {savedPrompts.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  <Textarea
                    id="np-script"
                    rows={4}
                    placeholder="Paste your voice-over or HeyGen presenter script here..."
                    value={newScript}
                    onChange={(e) => setNewScript(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowNewModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? 'Creating...' : 'Create Project'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <ToolProfilesPanel open={toolPanelOpen} onClose={() => setToolPanelOpen(false)} />
    </div>
  );
}
