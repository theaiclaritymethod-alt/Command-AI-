import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Image as ImageIcon,
  Music,
  Paperclip,
  Play,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../packages/auth/AuthContext.tsx';
import { authorizedFetch } from '../packages/database/firebase.ts';
import {
  saveBeatImage,
  saveProjectVoiceover,
} from '../packages/database/mediaStore.ts';
import { fetchVideoPrompts, fetchVideoShots } from '../packages/database/videoRepository.ts';
import { AbortMissionDialog } from '../components/missions/AbortMissionDialog.tsx';
import { resolveMissionDepartment } from '../packages/domains/missionAbort.ts';
import { WORKFORCE_ROSTER } from '../packages/agents/roster.ts';
import { AI_TASK_CATEGORIES, type AiTaskCategory } from '../packages/domains/aiRouter.ts';
import { classifyTaskRouting } from '../packages/domains/taskRouting.ts';
import type { WorkflowStage } from '../packages/shared/types.ts';
import {
  getAllBookManuscripts,
  isManuscriptReadable,
  searchBookPassages,
  subscribeBookVaultUpdates,
  type StoredBookManuscript,
} from '../packages/database/bookVault.ts';
import { useRouter } from '../packages/shared/router.tsx';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Label,
  Textarea,
} from '../packages/ui/components.tsx';
import {
  MISSION_GOAL_MAX_LENGTH,
  missionSubmissionSchema,
  type MissionSubmissionInput,
} from '../packages/shared/schemas.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { formatShortDate } from '../packages/ui/utils.ts';

const SAMPLE_MISSIONS = [
  'Launch my recovery coaching program.',
  'Build an inbound lead generation campaign for Q3.',
  'Redesign our onboarding email sequence and brand positioning.',
];

export function MissionControlPage() {
  const { navigate, searchParams } = useRouter();
  const { user } = useAuth();
  const {
    missions,
    projects,
    tasks,
    savedPrompts,
    knowledgeDocs,
    authorBooks,
    settings,
    aiRouterConfig,
    allAiModels,
    aiRuns,
    paidCallsToday,
    pendingMissionPrompt,
    setPendingMissionPrompt,
    loading,
    issueMission,
    moveTask,
    submitForApproval,
    addVideoProject,
    generateProjectShots,
    repairProjectShots,
    abortMission,
    runSharedAiTask,
    rateAiRun,
  } = useWorkspace();

  const [submitting, setSubmitting] = React.useState(false);
  const [runningMissionId, setRunningMissionId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [qaReport, setQaReport] = React.useState<{
    passed: boolean;
    score: number;
    summary: string;
    issues: string[];
    overridePayload?: Parameters<typeof submitForApproval>[0];
  } | null>(null);
  const [overridingQa, setOverridingQa] = React.useState(false);
  const [loadedPromptName, setLoadedPromptName] = React.useState<string | null>(null);
  const [pendingAbortMissionId, setPendingAbortMissionId] = React.useState<string | null>(null);
  const [aborting, setAborting] = React.useState(false);

  const [selectedModelKey, setSelectedModelKey] = React.useState<string>(
    `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
  );
  const [workerRole, setWorkerRole] = React.useState<string>('Executive Director');
  const [taskCategory, setTaskCategory] = React.useState<AiTaskCategory>('Strategy & Mission');
  const [manualRoutingOverride, setManualRoutingOverride] = React.useState<boolean>(false);
  const [runImmediately, setRunImmediately] = React.useState<boolean>(true);
  const [autoSendApproval, setAutoSendApproval] = React.useState<boolean>(true);
  const [attachedFiles, setAttachedFiles] = React.useState<
    Array<{
      id: string;
      name: string;
      type: string;
      kind: 'image' | 'audio' | 'text';
      dataUrl: string;
      textContent?: string;
      size: number;
    }>
  >([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [manuscripts, setManuscripts] = React.useState<StoredBookManuscript[]>([]);
  const [sourceBookKey, setSourceBookKey] = React.useState<string>('auto');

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

  const [latestOutput, setLatestOutput] = React.useState<{
    runId: string;
    missionTitle: string;
    providerId: string;
    modelId: string;
    tier: string;
    text: string;
    imageDataUrl?: string;
    latencyMs: number;
  } | null>(null);

  React.useEffect(() => {
    setSelectedModelKey(
      `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
    );
  }, [aiRouterConfig.defaultFreeProvider, aiRouterConfig.defaultFreeModel]);

  const llmModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality !== 'audio'),
    [allAiModels]
  );
  const freeModels = React.useMemo(
    () => llmModels.filter((m) => m.tier === 'Free'),
    [llmModels]
  );
  const paidModels = React.useMemo(
    () => llmModels.filter((m) => m.tier === 'Paid'),
    [llmModels]
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<MissionSubmissionInput>({
    resolver: zodResolver(missionSubmissionSchema),
  });

  const goalLength = (watch('goal') ?? '').length;

  React.useEffect(() => {
    if (!pendingMissionPrompt) return;
    setValue('goal', pendingMissionPrompt.prompt, { shouldValidate: true });
    setLoadedPromptName(pendingMissionPrompt.name);
    setPendingMissionPrompt(null);
  }, [pendingMissionPrompt, setPendingMissionPrompt, setValue]);

  const goalTextValue = watch('goal') ?? '';

  const prefillGoal = searchParams.get('goal') ?? '';
  const prefillWorker = searchParams.get('worker') ?? '';
  const prefillCategory = searchParams.get('category') ?? '';
  const appliedPrefillRef = React.useRef<string>('');

  React.useEffect(() => {
    const sig = `${prefillGoal}|${prefillWorker}|${prefillCategory}`;
    if (!sig.replace(/\|/g, '') || appliedPrefillRef.current === sig) return;
    appliedPrefillRef.current = sig;

    if (prefillGoal) {
      setValue('goal', prefillGoal, { shouldValidate: true });
      setLoadedPromptName(null);
    }
    const validWorker = WORKFORCE_ROSTER.find((w) => w.name === prefillWorker);
    const validCategory = AI_TASK_CATEGORIES.find((c) => c === prefillCategory && c !== 'Audio & Voice');
    if (validWorker) {
      setWorkerRole(validWorker.name);
      setManualRoutingOverride(true);
    }
    if (validCategory) {
      setTaskCategory(validCategory);
      setManualRoutingOverride(true);
    }
  }, [prefillGoal, prefillWorker, prefillCategory, setValue]);

  const routingSuggestion = React.useMemo(
    () => classifyTaskRouting(goalTextValue),
    [goalTextValue]
  );

  React.useEffect(() => {
    if (manualRoutingOverride || routingSuggestion.confidence === 'default') return;
    if (workerRole !== routingSuggestion.recommendedAgent) {
      setWorkerRole(routingSuggestion.recommendedAgent);
    }
    if (taskCategory !== routingSuggestion.recommendedCategory) {
      setTaskCategory(routingSuggestion.recommendedCategory);
    }
  }, [manualRoutingOverride, routingSuggestion, workerRole, taskCategory]);

  const unreadableManuscriptKeys = React.useMemo(
    () => new Set(manuscripts.filter((m) => !isManuscriptReadable(m)).map((m) => m.key)),
    [manuscripts]
  );

  const selectedBookUnreadable =
    sourceBookKey !== 'auto' &&
    sourceBookKey !== 'none' &&
    unreadableManuscriptKeys.has(sourceBookKey);

  const liveBookMatches = React.useMemo(() => {
    if (sourceBookKey === 'none' || manuscripts.length === 0) return [];
    return searchBookPassages(manuscripts, goalTextValue, {
      bookKey: sourceBookKey === 'auto' ? undefined : sourceBookKey,
      limit: 4,
    });
  }, [manuscripts, goalTextValue, sourceBookKey]);

  const buildGroundedInstruction = React.useCallback(
    (role: string, category: AiTaskCategory, goalText = '') => {
      const topKnowledge = knowledgeDocs
        .slice(0, 4)
        .map((d) => `${d.title}: ${d.usefulHighlights || d.content.slice(0, 180)}`)
        .join('\n');
      const bookSummary =
        authorBooks.length > 0
          ? `Author catalog (${authorBooks.length} titles): ${authorBooks
              .slice(0, 5)
              .map((b) => b.title)
              .join('; ')}`
          : '';
      const matchedPassages =
        sourceBookKey !== 'none' && manuscripts.length > 0
          ? searchBookPassages(manuscripts, goalText, {
              bookKey: sourceBookKey === 'auto' ? undefined : sourceBookKey,
              limit: 4,
            })
          : [];
      const bookGrounding =
        matchedPassages.length > 0
          ? `REAL EXCERPTS FROM THE AUTHOR'S UPLOADED BOOKS (base your content faithfully on these concepts, language, and lessons):\n${matchedPassages
              .map((m, i) => `[Excerpt ${i + 1} — "${m.bookTitle}", ${m.chapterTitle}]\n${m.text.slice(0, 1400)}`)
              .join('\n\n')}`
          : '';

      return [
        `You are the ${role} inside CommandAI.`,
        settings.businessName ? `Business: ${settings.businessName} (${settings.industry}).` : '',
        settings.brandVoice ? `Brand Voice: ${settings.brandVoice}.` : '',
        settings.primaryGoal ? `Primary Workspace Goal: ${settings.primaryGoal}.` : '',
        topKnowledge ? `Grounded Knowledge:\n${topKnowledge}` : '',
        bookSummary,
        bookGrounding,
        `Task Category: ${category}. Deliver practical, plain-English, step-by-step output respecting brand guardrails.`,
        `WORKER DELIVERABLE QUALITY RULES (MANDATORY FOR ALL VIDEO, SCRIPT & PROMPT OUTPUTS):
1. Pure spoken voice-over lines: Write ONLY natural spoken English inside Voice-Over sections. NEVER include timing or word-count metadata like "(15 words | ~6.5 sec)" inside spoken quotes, and NEVER wrap spoken text in markdown bold "**" or headers. Put any timing label on its own label header before the colon (never inside the spoken line).
2. Clean, unformatted visual & animation prompts: NEVER use markdown syntax ("**", "*", "__", "\`", "#") inside Animation Prompt or Image Prompt body text (keep painting titles and artist names as plain text, e.g., The Last Supper by Leonardo da Vinci).
3. Complete every visual prompt cleanly: Always finish all motion, brushwork/texture, lighting, and camera details in complete sentences — never stop mid-word or mid-sentence.
4. Preserve ambient audio & no-music directives: For every scene, include a dedicated plain-text "Audio / Ambient Cue:" line with the environment sound, and explicitly enforce "No music — ambient sound + voice-over only" whenever the brief asks for no music.`,
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 12000);
    },
    [knowledgeDocs, authorBooks, settings, manuscripts, sourceBookKey]
  );

  const executeModelOnMission = async (missionId: string, missionTitle: string, goalText: string) => {
    const model = llmModels.find((m) => m.id === selectedModelKey) ?? llmModels[0];
    if (!model) throw new Error('No AI model selected.');

    const res = await runSharedAiTask({
      providerId: model.providerId,
      modelId: model.modelId,
      tier: model.tier,
      modality: model.modality,
      taskCategory,
      workerRole,
      systemInstruction: buildGroundedInstruction(workerRole, taskCategory, goalText),
      prompt: goalText,
      missionId,
      allowFreeFallback: true,
    });

    setLatestOutput({
      runId: res.runId,
      missionTitle,
      providerId: res.providerId,
      modelId: res.modelId,
      tier: res.tier,
      text: res.text,
      imageDataUrl: res.imageDataUrl,
      latencyMs: res.latencyMs,
    });
    return res;
  };

  const resolveStageForWorker = (roleName: string): WorkflowStage => {
    if (roleName === routingSuggestion.recommendedAgent) {
      return routingSuggestion.recommendedStage;
    }
    const lower = roleName.toLowerCase();
    if (lower.includes('qa')) return 'QA';
    if (lower.includes('creative') || lower.includes('video') || lower.includes('graphic')) return 'Creative';
    if (lower.includes('copy') || lower.includes('email') || lower.includes('seo')) return 'Content';
    if (lower.includes('research') || lower.includes('knowledge') || lower.includes('brand')) return 'Research';
    return 'Planning';
  };

  const handleAttachFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    const added: typeof attachedFiles = [];
    for (const file of Array.from(fileList).slice(0, 8)) {
      if (file.size > 15 * 1024 * 1024) {
        setErrorMsg(`"${file.name}" is over 15 MB. Please attach smaller files.`);
        continue;
      }
      const isImage = /^image\/(png|jpeg|jpg|webp)$/i.test(file.type);
      const isAudio = /^audio\/(mpeg|mp3|wav|x-wav|mp4|m4a|x-m4a|ogg)$/i.test(file.type) || /\.(mp3|wav|m4a|ogg)$/i.test(file.name);
      const isText = /^text\//i.test(file.type) || /\.(txt|md|csv)$/i.test(file.name);
      if (!isImage && !isAudio && !isText) {
        setErrorMsg(`Unsupported file "${file.name}". Use PNG/JPG/WebP, MP3/WAV/M4A/OGG, or TXT/MD/CSV.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
        reader.readAsDataURL(file);
      });
      const textContent = isText ? (await file.text()).slice(0, 6000) : undefined;
      added.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        type: file.type || (isImage ? 'image/png' : isAudio ? 'audio/mpeg' : 'text/plain'),
        kind: isImage ? 'image' : isAudio ? 'audio' : 'text',
        dataUrl,
        textContent,
        size: file.size,
      });
    }
    if (added.length > 0) {
      setAttachedFiles((prev) => [...prev, ...added].slice(0, 10));
    }
  };

  const runQaGate = async (payload: {
    title: string;
    originalPrompt: string;
    outputType: 'text' | 'video';
    outputText?: string;
    scenes?: Array<{
      beatNumber: number;
      shotType?: string;
      scriptExcerpt?: string;
      shotDescription?: string;
      durationSeconds?: number;
      styleNotes?: string;
      negativePromptBase?: string;
      audioNotes?: string;
    }>;
  }): Promise<{ passed: boolean; score: number; summary: string; issues: string[] }> => {
    const res = await authorizedFetch('/api/v1/qa/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        passed: false,
        score: 40,
        summary: errData.error || 'QA review could not complete. Fix or retry before sending to Approvals.',
        issues: [errData.error || 'QA Director service returned an error.'],
      };
    }
    const data = (await res.json()) as {
      passed?: boolean;
      score?: number;
      summary?: string;
      issues?: string[];
    };
    return {
      passed: Boolean(data.passed),
      score: Number(data.score ?? 0),
      summary: String(data.summary ?? ''),
      issues: Array.isArray(data.issues) ? data.issues : [],
    };
  };

  const onSubmit = async (data: MissionSubmissionInput) => {
    setSubmitting(true);
    setFeedback(null);
    setErrorMsg(null);
    setQaReport(null);
    try {
      const targetStage = resolveStageForWorker(workerRole);
      const created = await issueMission(data.goal, {
        assignedAgent: workerRole,
        stage: targetStage,
      });

      const imageFiles = attachedFiles.filter((f) => f.kind === 'image');
      const audioFiles = attachedFiles.filter((f) => f.kind === 'audio');
      const textFiles = attachedFiles.filter((f) => f.kind === 'text' && f.textContent);
      const textContext =
        textFiles.length > 0
          ? `\n\n--- ATTACHED REFERENCE NOTES ---\n${textFiles
              .map((f) => `[${f.name}]\n${f.textContent}`)
              .join('\n\n')}`
          : '';
      const shortTitle = (() => {
        const pMatch = data.goal.match(/Painting Title:\s*\*?\*?([^\n*]+)\*?\*?/i);
        const aMatch = data.goal.match(/Artist:\s*\*?\*?([^\n*]+)\*?\*?/i);
        if (pMatch) {
          const p = pMatch[1].trim();
          const a = aMatch?.[1]?.trim();
          if (p && !/^\[.*\]$/.test(p)) {
            return (a && !/^\[.*\]$/.test(a) ? `${p} — ${a}` : p).slice(0, 90);
          }
        }
        const cleanLines = data.goal
          .split('\n')
          .map((l) => l.replace(/^#+\s*/, '').replace(/\*\*/g, '').replace(/^[-*_]{3,}$/, '').trim())
          .filter((l) => l.length > 0 && !/^project brief$/i.test(l));
        return (cleanLines[0] || 'New Production').slice(0, 90);
      })();

      const hasExplicitScenes = /(?:^|\n)\s*(?:#{1,4}\s*)?SCENE\s+\d+/i.test(data.goal);
      const isVideoMission =
        imageFiles.length > 0 ||
        audioFiles.length > 0 ||
        taskCategory === 'Video & Creative' ||
        /5\s*[x×]\s*8|5 continuous scenes|40[-\s]?second|animation prompt|voice-?over|storyboard|cinematic video|video script/i.test(
          data.goal
        );

      // Video / media workflow: always build a linked Video Studio project & parsed scenes so it appears in Video Studio and Approvals
      if (isVideoMission && user) {
        const isPainting = /painting|brushwork|artwork|artist|5\s*[x×]\s*8|40[-\s]?second/i.test(data.goal);
        let scriptForStudio = (data.goal + textContext).slice(0, 15000);
        if (!hasExplicitScenes && imageFiles.length === 0 && audioFiles.length === 0 && runImmediately) {
          try {
            const expanded = await executeModelOnMission(
              created.missionId,
              shortTitle,
              data.goal + textContext
            );
            if (expanded.text.trim().length > 40) {
              scriptForStudio = expanded.text.slice(0, 15000);
            }
          } catch {
            // Fall back to the submitted goal text when scene-expansion call is unavailable.
          }
        }

        const projectInput = {
          linkedBrand: 'General' as const,
          title: shortTitle,
          videoTopic: shortTitle,
          platform: (isPainting ? 'YouTube Shorts' : 'Instagram Reels') as
            | 'YouTube Shorts'
            | 'Instagram Reels',
          aspectRatio: (isPainting ? '16:9' : '9:16') as '16:9' | '9:16',
          targetDuration: isPainting ? '40s (5 x 8s)' : '30s',
          targetAudience: 'General audience',
          tone: isPainting ? 'Contemplative, educational, authentic' : 'Clear, engaging, grounded',
          visualStyle: isPainting
            ? 'Preserve exact original painting brushwork, medium, color palette, texture, and period features. No music — ambient sound + voiceover only.'
            : 'Clean editorial visuals matching the prompt and reference files.',
          scriptText: scriptForStudio,
          creatorNotes:
            imageFiles.length > 0 || audioFiles.length > 0
              ? `Created from Mission Control with ${imageFiles.length} image(s) and ${audioFiles.length} audio file(s).`
              : 'Created automatically from Mission Control video directive.',
        };
        const videoProjectId = await addVideoProject(projectInput);

        const model = llmModels.find((m) => m.id === selectedModelKey) ?? llmModels[0];
        await generateProjectShots(videoProjectId, {
          useRuleFallback: false,
          heygenAvailable: false,
          projectOverride: projectInput,
          routing: model
            ? {
                providerId: model.providerId,
                modelId: model.modelId,
                tier: model.tier,
              }
            : undefined,
        });

        await repairProjectShots(videoProjectId).catch(() => null);

        const [freshShots, freshPrompts] = await Promise.all([
          fetchVideoShots(user.uid),
          fetchVideoPrompts(user.uid),
        ]);
        const projectShots = freshShots
          .filter((s) => s.videoProjectId === videoProjectId)
          .sort((a, b) => a.beatNumber - b.beatNumber);
        const projectPrompts = freshPrompts.filter((p) => p.videoProjectId === videoProjectId);

        for (let i = 0; i < projectShots.length; i += 1) {
          const img = imageFiles.length === 1 ? imageFiles[0] : imageFiles[i];
          if (img) {
            await saveBeatImage(videoProjectId, projectShots[i].id, {
              dataUrl: img.dataUrl,
              mimeType: img.type,
              promptUsed: `Uploaded source image: ${img.name}`,
              modelUsed: 'user-upload',
              createdAt: Date.now(),
            });
          }
        }

        if (audioFiles[0]) {
          await saveProjectVoiceover(videoProjectId, {
            dataUrl: audioFiles[0].dataUrl,
            mimeType: audioFiles[0].type,
            voice: `Uploaded: ${audioFiles[0].name}`,
            modelUsed: 'user-upload',
            scriptExcerpt: shortTitle,
            createdAt: Date.now(),
          });
        }

        if (!autoSendApproval) {
          setFeedback(
            `Created Video Project "${shortTitle}" with ${projectShots.length} scene${projectShots.length === 1 ? '' : 's'} in Video Studio.`
          );
          reset();
          setAttachedFiles([]);
          setLoadedPromptName(null);
          setManualRoutingOverride(false);
          return;
        }

        const baseSummary = `${projectShots.length} scene${projectShots.length === 1 ? '' : 's'} ready in Video Studio${
          imageFiles.length > 0 || audioFiles.length > 0
            ? ` with ${imageFiles.length} uploaded image${imageFiles.length === 1 ? '' : 's'}${audioFiles.length > 0 ? ` and ${audioFiles.length} audio file` : ''}`
            : ' — open Video Studio to generate or upload visuals & audio, or review scenes here'
        }.`;
        const qa = await runQaGate({
          title: shortTitle,
          originalPrompt: data.goal + textContext,
          outputType: 'video',
          scenes: projectShots.map((s) => {
            const matchedPrompt =
              projectPrompts.find((p) => p.shotId === s.id && p.isApproved) ||
              projectPrompts.find((p) => p.shotId === s.id && p.toolProfileId === s.recommendedToolId) ||
              projectPrompts.find((p) => p.shotId === s.id);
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
        });

        const approvalPayload: Parameters<typeof submitForApproval>[0] = {
          title: shortTitle,
          deliverableType: isPainting ? 'Painting Video (5×8s)' : 'Video Scenes & Audio',
          summary: qa.passed
            ? `QA Passed (${qa.score}/100): ${qa.summary}\n\n${baseSummary}`
            : baseSummary,
          submittedBy: workerRole,
          projectId: created.projectId,
          missionId: created.missionId,
          taskId: created.taskId,
          videoProjectId,
        };

        if (!qa.passed) {
          await moveTask(created.taskId, 'QA').catch(() => {});
          setQaReport({ ...qa, overridePayload: approvalPayload });
          return;
        }

        await submitForApproval(approvalPayload);

        setFeedback(
          `QA Passed (${qa.score}/100)! Created "${shortTitle}" in Video Studio (${projectShots.length} scenes) and sent to Approvals for your sign-off.`
        );
        reset();
        setAttachedFiles([]);
        setLoadedPromptName(null);
        setManualRoutingOverride(false);
        return;
      }

      if (runImmediately) {
        try {
          const out = await executeModelOnMission(
            created.missionId,
            shortTitle,
            data.goal + textContext
          );
          if (autoSendApproval) {
            const qa = await runQaGate({
              title: shortTitle,
              originalPrompt: data.goal + textContext,
              outputType: 'text',
              outputText: out.text,
            });
            const rawSummary = out.text.slice(0, 1500) || `Completed by ${created.assignedAgent}.`;
            const approvalPayload: Parameters<typeof submitForApproval>[0] = {
              title: shortTitle,
              deliverableType: taskCategory,
              summary: qa.passed
                ? `QA Passed (${qa.score}/100): ${qa.summary}\n\n${rawSummary}`
                : rawSummary,
              submittedBy: created.assignedAgent,
              projectId: created.projectId,
              missionId: created.missionId,
              taskId: created.taskId,
            };

            if (!qa.passed) {
              await moveTask(created.taskId, 'QA').catch(() => {});
              setQaReport({ ...qa, overridePayload: approvalPayload });
              return;
            }

            await submitForApproval(approvalPayload);
            setFeedback(
              `QA Passed (${qa.score}/100)! ${created.assignedAgent} finished via ${out.providerId}:${out.modelId} and sent the result to Approvals.`
            );
          } else {
            setFeedback(
              `Mission saved to ${created.stage} and executed by ${created.assignedAgent} via ${out.providerId}:${out.modelId} (${out.tier}).`
            );
          }
        } catch (aiErr) {
          setFeedback(`Mission saved to ${created.stage} and assigned to ${created.assignedAgent}.`);
          setErrorMsg(
            aiErr instanceof Error
              ? `Mission was saved, but the AI worker call failed: ${aiErr.message}`
              : 'Mission saved, but AI execution failed.'
          );
        }
      } else {
        setFeedback(`Mission persisted to ${created.stage} and assigned to ${created.assignedAgent}.`);
      }
      reset();
      setAttachedFiles([]);
      setLoadedPromptName(null);
      setManualRoutingOverride(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Failed to process request: ${err.message}`
          : 'Failed to store mission. Please check your connection and retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRerunExisting = async (missionId: string, missionTitle: string, goalText: string) => {
    setRunningMissionId(missionId);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const out = await executeModelOnMission(missionId, missionTitle, goalText);
      setFeedback(
        `Re-ran "${missionTitle}" with ${out.providerId}:${out.modelId} (${out.tier}) in ${out.latencyMs} ms.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to execute selected model.');
    } finally {
      setRunningMissionId(null);
    }
  };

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
    setFeedback(null);
    setErrorMsg(null);
    try {
      const event = await abortMission(pendingAbortMission.id);
      setPendingAbortMissionId(null);
      setFeedback(
        `Aborted and shredded "${event.missionTitle}" via ${event.workerName} (${event.departmentName}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to abort this mission. Please retry.'
      );
    } finally {
      setAborting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Mission Control
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Issue objectives to your Executive Director or specialists using the shared Free-first AI Router, and test different models side-by-side.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 tabular-nums">
            Paid Today: {paidCallsToday}/{aiRouterConfig.dailyPaidCap}
          </span>
          <Button variant="outline" size="sm" onClick={() => navigate('/ai-router')}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Compare Lab &amp; Keys</span>
          </Button>
        </div>
      </div>

      {/* Large Command Interface */}
      <Card>
        <CardHeader>
          <CardTitle>Issue Executive Directive</CardTitle>
          <CardDescription>
            Choose which worker and AI model from your shared key pool should execute this directive.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="mc-model">AI Model (Shared Pool)</Label>
                <select
                  id="mc-model"
                  value={selectedModelKey}
                  onChange={(e) => setSelectedModelKey(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  <optgroup label="Free Tier (Everyday Default)">
                    {freeModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Paid / Heavy & Image Models">
                    {paidModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mc-worker">Target Worker</Label>
                <select
                  id="mc-worker"
                  value={workerRole}
                  onChange={(e) => {
                    setWorkerRole(e.target.value);
                    setManualRoutingOverride(true);
                  }}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  {WORKFORCE_ROSTER.map((w) => (
                    <option key={w.roleKey} value={w.name}>
                      {w.name} ({w.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mc-category">Task Issue Category</Label>
                <select
                  id="mc-category"
                  value={taskCategory}
                  onChange={(e) => {
                    setTaskCategory(e.target.value as AiTaskCategory);
                    setManualRoutingOverride(true);
                  }}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  {AI_TASK_CATEGORIES.filter((c) => c !== 'Audio & Voice').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {routingSuggestion.confidence !== 'default' ? (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  routingSuggestion.isEngineeringProject && workerRole !== 'QA Director'
                    ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                    : 'border-cyan-500/30 bg-cyan-950/20 text-cyan-200'
                }`}
              >
                <span>
                  {routingSuggestion.reason}
                  {manualRoutingOverride &&
                  (workerRole !== routingSuggestion.recommendedAgent ||
                    taskCategory !== routingSuggestion.recommendedCategory)
                    ? ` (Currently overridden to ${workerRole} · ${taskCategory}.)`
                    : ''}
                </span>
                {manualRoutingOverride &&
                (workerRole !== routingSuggestion.recommendedAgent ||
                  taskCategory !== routingSuggestion.recommendedCategory) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkerRole(routingSuggestion.recommendedAgent);
                      setTaskCategory(routingSuggestion.recommendedCategory);
                      setManualRoutingOverride(false);
                    }}
                    className="font-medium underline underline-offset-2 hover:text-white cursor-pointer"
                  >
                    Use {routingSuggestion.recommendedAgent}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Textarea
                rows={5}
                placeholder="What would you like us to accomplish today? (e.g., a detailed multi-scene video brief covering images, animation, voiceover, music, and captions.)"
                aria-label="Executive mission goal"
                className="min-h-[150px] text-base"
                {...register('goal')}
              />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-400">
                  {manuscripts.length > 0 ? (
                    selectedBookUnreadable ||
                    (sourceBookKey === 'auto' &&
                      liveBookMatches.length === 0 &&
                      unreadableManuscriptKeys.size > 0) ? (
                      <button
                        type="button"
                        onClick={() => navigate('/knowledge')}
                        className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 cursor-pointer text-left"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {selectedBookUnreadable
                            ? 'Selected PDF has unreadable text — open Knowledge to re-read with OCR'
                            : `${unreadableManuscriptKeys.size} book${unreadableManuscriptKeys.size === 1 ? '' : 's'} need re-upload (unreadable PDF text)`}
                        </span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-emerald-300">
                        <BookOpen className="h-3.5 w-3.5" />
                        {sourceBookKey === 'none'
                          ? 'Book grounding paused'
                          : `${liveBookMatches.length} readable excerpt${liveBookMatches.length === 1 ? '' : 's'} ready from your books`}
                      </span>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/knowledge')}
                      className="inline-flex items-center gap-1.5 text-blue-300 hover:text-blue-200 cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Upload your books in Knowledge to ground content</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {manuscripts.length > 0 ? (
                    <select
                      aria-label="Source book for grounding"
                      value={sourceBookKey}
                      onChange={(e) => setSourceBookKey(e.target.value)}
                      className="h-8 rounded-md border border-slate-800 bg-slate-950 px-2 text-xs text-slate-200"
                    >
                      <option value="auto">All Uploaded Books ({manuscripts.length})</option>
                      {manuscripts.map((ms) => (
                        <option key={ms.key} value={ms.key}>
                          {ms.bookTitle}{' '}
                          {unreadableManuscriptKeys.has(ms.key)
                            ? '(needs re-upload / OCR)'
                            : `(${ms.chapters.length} ch)`}
                        </option>
                      ))}
                      <option value="none">No Book Grounding</option>
                    </select>
                  ) : null}
                  <span
                    className={`font-mono tabular-nums whitespace-nowrap ${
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
              </div>
            </div>
            {/* Upload Source Files right alongside the prompt */}
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Paperclip className="h-3.5 w-3.5 text-blue-400" />
                  <span>
                    Attach source files <span className="text-slate-500">(painting/images, audio, or notes — auto-builds scenes for approval)</span>
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/x-m4a,.mp3,.wav,.m4a,.ogg,.txt,.md,.csv"
                  className="hidden"
                  onChange={(e) => {
                    void handleAttachFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Files</span>
                </Button>
              </div>
              {attachedFiles.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {attachedFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      {file.kind === 'image' ? (
                        <img
                          src={file.dataUrl}
                          alt={file.name}
                          className="h-6 w-6 rounded object-cover"
                        />
                      ) : file.kind === 'audio' ? (
                        <Music className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5 text-blue-400" />
                      )}
                      <span className="max-w-44 truncate">{file.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() =>
                          setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))
                        }
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {errors.goal ? (
              <p className="text-xs text-red-400">{errors.goal.message}</p>
            ) : null}
            {errorMsg ? <p className="text-xs text-red-400">{errorMsg}</p> : null}
            {loadedPromptName ? (
              <p className="text-xs text-slate-400">
                Loaded template: <span className="text-slate-200 font-medium">{loadedPromptName}</span> — fill in any bracketed placeholders before issuing.
              </p>
            ) : null}
            {qaReport && !qaReport.passed ? (
              <div className="space-y-2.5 rounded-xl border border-amber-500/45 bg-amber-950/25 p-4 text-xs text-amber-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Blocked by QA Director ({qaReport.score}/100) — Not Sent to Approvals</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQaReport(null)}
                    className="text-amber-200/75 hover:text-white cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-amber-100/90">{qaReport.summary}</p>
                {qaReport.issues.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-amber-200/90">
                    {qaReport.issues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-amber-200/80">
                    Your prompt and uploaded files are still loaded above — edit and re-run to fix.
                  </span>
                  {qaReport.overridePayload ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={overridingQa}
                      onClick={async () => {
                        if (!qaReport.overridePayload) return;
                        setOverridingQa(true);
                        setErrorMsg(null);
                        try {
                          await submitForApproval({
                            ...qaReport.overridePayload,
                            summary: `QA Override (${qaReport.score}/100): Sent manually by founder.\n\n${qaReport.overridePayload.summary}`,
                          });
                          setQaReport(null);
                          setFeedback('Sent to Approvals with manual QA override.');
                          reset();
                          setAttachedFiles([]);
                          setLoadedPromptName(null);
                          setManualRoutingOverride(false);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Could not send to Approvals.');
                        } finally {
                          setOverridingQa(false);
                        }
                      }}
                    >
                      {overridingQa ? 'Sending...' : 'Send Anyway'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
            {feedback ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{feedback}</span>
                </div>
                <Button size="sm" variant="outline" type="button" onClick={() => navigate('/approvals')}>
                  Review in Approvals
                </Button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {savedPrompts.length > 0 ? (
                  <select
                    aria-label="Load saved prompt template"
                    defaultValue=""
                    onChange={(e) => {
                      const chosen = savedPrompts.find((p) => p.id === e.target.value);
                      if (!chosen) return;
                      setValue('goal', chosen.prompt, { shouldValidate: true });
                      setLoadedPromptName(chosen.name);
                      e.target.value = '';
                    }}
                    className="h-8 rounded-md border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-200 focus-visible:outline-none focus-visible:border-[#2563EB]"
                  >
                    <option value="" disabled>
                      Load Saved Prompt ({savedPrompts.length})...
                    </option>
                    {savedPrompts.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.category})
                      </option>
                    ))}
                  </select>
                ) : null}
                <span className="text-xs text-slate-500">Examples:</span>
                {SAMPLE_MISSIONS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setValue('goal', sample, { shouldValidate: true });
                      setLoadedPromptName(null);
                    }}
                    className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-700 hover:text-white transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSendApproval}
                    onChange={(e) => setAutoSendApproval(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-[#2563EB]"
                  />
                  <span>Auto-send to Approvals &amp; notify me</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={runImmediately}
                    onChange={(e) => setRunImmediately(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-[#2563EB]"
                  />
                  <span>Run immediately</span>
                </label>

                <Button type="submit" size="lg" disabled={submitting}>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {submitting
                      ? attachedFiles.some((f) => f.kind === 'image' || f.kind === 'audio')
                        ? 'Building Scenes & Sending to Approvals...'
                        : runImmediately
                          ? 'Running Worker...'
                          : 'Recording Mission...'
                      : attachedFiles.some((f) => f.kind === 'image' || f.kind === 'audio')
                        ? 'Build Scenes & Notify for Approval'
                        : runImmediately
                          ? 'Run & Send to Approvals'
                          : 'Save to Planning'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {latestOutput ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">
                  Latest Worker Response · {latestOutput.missionTitle}
                </CardTitle>
                <CardDescription className="text-xs tabular-nums">
                  {latestOutput.providerId} · {latestOutput.modelId} ({latestOutput.tier}) ·{' '}
                  {latestOutput.latencyMs} ms
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate('/ai-router')}>
                Compare Side-by-Side
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {latestOutput.imageDataUrl ? (
              <img
                src={latestOutput.imageDataUrl}
                alt="Worker generated visual"
                className="max-h-72 rounded-lg border border-slate-800 object-contain"
              />
            ) : null}
            <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-4 font-sans text-xs leading-relaxed text-slate-200">
              {latestOutput.text}
            </pre>
          </CardContent>
        </Card>
      ) : null}

      {/* Submitted Missions List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-white">
            Submitted Missions
          </h3>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {missions.length} total
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="h-24 rounded-xl border border-slate-800 bg-slate-900" />
            <div className="h-24 rounded-xl border border-slate-800 bg-slate-900" />
          </div>
        ) : missions.length === 0 ? (
          <EmptyState
            title="No missions recorded yet"
            description="Submit your first command above. Each mission creates an Executive Director plan and linked project automatically."
          />
        ) : (
          <div className="space-y-3">
            {missions.map((mission) => {
              const missionRuns = aiRuns.filter((r) => r.missionId === mission.id);
              const latestRun = missionRuns[0];
              const isRunningThis = runningMissionId === mission.id;

              return (
                <Card key={mission.id}>
                  <CardContent className="p-6 space-y-4">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="space-y-1.5 min-w-0">
                        <h4 className="text-base font-semibold text-white">
                          {mission.title}
                        </h4>
                        <p className="text-sm text-slate-300">{mission.goal}</p>
                        <p className="pt-1 text-xs text-slate-500">
                          {mission.executiveSummary}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-start sm:items-end gap-2 text-xs">
                        <span className="font-medium text-[#2563EB]">
                          Status: {mission.status}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {formatShortDate(mission.createdAt)}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isRunningThis || submitting || aborting}
                            onClick={() =>
                              void handleRerunExisting(mission.id, mission.title, mission.goal)
                            }
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>
                              {isRunningThis ? 'Running...' : 'Run with Selected Model'}
                            </span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isRunningThis || submitting || aborting}
                            onClick={() => setPendingAbortMissionId(mission.id)}
                            className="border-red-500/40 text-red-300 hover:border-red-400 hover:bg-red-950/60 hover:text-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Abort Mission</span>
                          </Button>
                        </div>
                      </div>
                    </div>

                    {latestRun ? (
                      <div className="space-y-2 border-t border-slate-800 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-400 tabular-nums">
                            Latest AI Run ({missionRuns.length} total):{' '}
                            <span className="font-medium text-slate-200">
                              {latestRun.providerId} · {latestRun.modelId} ({latestRun.tier})
                            </span>{' '}
                            · {latestRun.latencyMs} ms
                          </span>

                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => void rateAiRun(latestRun.id, star, latestRun.notes)}
                                className="p-0.5 cursor-pointer"
                                title={`Rate ${star} star${star > 1 ? 's' : ''}`}
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${
                                    star <= latestRun.rating
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-700 hover:text-slate-400'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-3 font-sans text-xs leading-relaxed text-slate-300">
                          {latestRun.outputText}
                        </pre>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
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
