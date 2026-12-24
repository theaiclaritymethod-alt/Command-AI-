import { authorizedFetch } from '../database/firebase.ts';
import {
  getProjectBeatImages,
  saveBeatImage,
  saveProjectVoiceover,
  type StoredBeatImage,
  type StoredProjectVoiceover,
} from '../database/mediaStore.ts';
import { buildProductionPackMarkdown, type VideoShotStatus } from './videoStudio.ts';
import { extractSpokenTtsScript, stripMarkdownDelimiters } from './ttsSanitizer.ts';
import type {
  VideoGenerationResultRecord,
  VideoProjectRecord,
  VideoPromptVersionRecord,
  VideoShotRecord,
} from '../shared/types.ts';

export interface ProductionProgressUpdate {
  phase: 'beats' | 'images' | 'voice' | 'deliver' | 'done';
  current: number;
  total: number;
  message: string;
}

export interface AutoProduceSummary {
  imagesGenerated: number;
  imagesSkipped: number;
  imageErrors: string[];
  voiceGenerated: boolean;
  voiceError: string | null;
  packSubmitted: boolean;
  packError: string | null;
  facelessFallbackUsed: boolean;
  heygenNote: string | null;
  qaPassed: boolean;
  qaScore: number;
  qaSummary: string;
  qaIssues: string[];
}

function buildBeatImagePrompt(
  project: VideoProjectRecord,
  shot: VideoShotRecord,
  prompts: VideoPromptVersionRecord[]
): string {
  const shotPrompts = prompts.filter((p) => p.shotId === shot.id);
  const chosen =
    shotPrompts.find((p) => p.isApproved)?.fullPrompt ||
    shotPrompts.find((p) => p.toolProfileId === shot.recommendedToolId)?.fullPrompt ||
    shotPrompts[0]?.fullPrompt ||
    '';

  const raw = chosen || shot.shotDescription;
  // Send only visual prompt details. Never send voice-over, audio cues, headings, or editing notes.
  const cleaned = stripMarkdownDelimiters(raw)
    .replace(/(?:^|\n)\s*(?:Voice[-\s]?Over|Narration|Spoken\s+Script)\s*:[\s\S]*$/i, '')
    .replace(/(?:^|\n)\s*(?:Audio\s+Cue|Ambient\s+Cue|Ambient\s+Sound)\s*:[\s\S]*$/i, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\(\d+\s*words[^\)]*\)/gi, '')
    .replace(/Audio cue:[\s\S]*$/i, '')
    .trim();

  const parts = [
    cleaned,
    project.visualStyle && !cleaned.includes(project.visualStyle) ? `Style: ${stripMarkdownDelimiters(project.visualStyle)}.` : '',
    shot.mood ? `Mood: ${stripMarkdownDelimiters(shot.mood)}.` : '',
    'No text, no captions, no watermarks, no logos, high visual fidelity.',
  ].filter(Boolean);

  return parts.join(' ').trim().slice(0, 2800);
}

function buildNarrationScript(project: VideoProjectRecord, shots: VideoShotRecord[]): string {
  const fromProject = extractSpokenTtsScript(project.scriptText);
  const ordered = [...shots].sort((a, b) => a.beatNumber - b.beatNumber);
  const fromShots = ordered
    .map((s) => extractSpokenTtsScript(s.scriptExcerpt))
    .filter(Boolean)
    .join(' ')
    .trim();
  // Use whichever covers more of the video: a short project script must not
  // replace the fuller spoken lines written on the individual beats.
  const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
  const best = wordCount(fromShots) > wordCount(fromProject) ? fromShots : fromProject;
  return best.slice(0, 3800);
}

export async function produceSingleBeatImage(params: {
  project: VideoProjectRecord;
  shot: VideoShotRecord;
  prompts: VideoPromptVersionRecord[];
  referenceImageUrl?: string;
  mode?: 'image' | 'video';
  useReferenceAsStill?: boolean;
  onUpdateShotStatus?: (shotId: string, status: VideoShotStatus) => Promise<void>;
}): Promise<StoredBeatImage> {
  const visualPrompt = buildBeatImagePrompt(params.project, params.shot, params.prompts);
  const aspectRatio =
    params.project.aspectRatio === '9:16' ||
    params.project.aspectRatio === '1:1' ||
    params.project.aspectRatio === '16:9'
      ? params.project.aspectRatio
      : '16:9';

  // A failed attempt must not undo a scene that already has a usable picture.
  const current = (await getProjectBeatImages(params.project.id))[params.shot.id];
  const hasUsableImage = Boolean(current) && !current.dataUrl.startsWith('/media/');

  const res = await authorizedFetch('/api/v1/visual-generator/generate-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projectId: params.project.id,
      sceneId: params.shot.beatNumber,
      visualPrompt,
      negativePrompt: params.shot.negativePromptBase || undefined,
      referenceImageUrl: params.referenceImageUrl,
      aspectRatio,
      durationSec: params.shot.durationSeconds || 8,
      mode: params.mode || 'image',
      useReferenceAsStill: params.useReferenceAsStill,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    assetUrl?: string;
    stillAssetUrl?: string;
    status?: string;
    provider?: string;
    model?: string;
    error?: string;
    code?: string;
  };

  if (!res.ok || payload.status === 'FAILED' || !payload.assetUrl) {
    const errorMsg =
      payload.error ||
      `Visual Generator failed with HTTP ${res.status}. Real API image/video generation required.`;
    if (params.onUpdateShotStatus && !hasUsableImage) {
      await params.onUpdateShotStatus(params.shot.id, 'needs retry').catch(() => {});
    }
    throw new Error(errorMsg);
  }

  const saved = await saveBeatImage(params.project.id, params.shot.id, {
    dataUrl: payload.assetUrl,
    mimeType:
      /^data:([^;]+);/.exec(payload.assetUrl)?.[1] ??
      (payload.assetUrl.endsWith('.mp4') ? 'video/mp4' : 'image/png'),
    promptUsed: visualPrompt,
    modelUsed: payload.model || 'free-auto',
    createdAt: Date.now(),
  });

  if (!saved) {
    throw new Error('Browser storage could not save the generated visual asset.');
  }

  // A new picture always needs a fresh approval.
  if (params.onUpdateShotStatus) {
    await params.onUpdateShotStatus(params.shot.id, 'generated').catch(() => {});
  }

  return saved;
}

export async function produceProjectVoiceover(params: {
  project: VideoProjectRecord;
  shots: VideoShotRecord[];
  voice?: 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon';
}): Promise<StoredProjectVoiceover> {
  const text = buildNarrationScript(params.project, params.shots);
  if (!text) {
    throw new Error('Add a script or spoken line on at least one beat before generating voiceover.');
  }

  const res = await authorizedFetch('/api/v1/ai-twin/generate-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      voice: params.voice ?? 'Zephyr',
      style:
        params.project.linkedBrand === 'Ubuntu Addiction Recovery'
          ? 'Warm, gentle, compassionate, calm presenter tone'
          : 'Clear, confident, natural South African editorial presenter tone',
      modelId: 'gemini-3.8-flash-lite-tts',
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    audioDataUrl?: string;
    mimeType?: string;
    voice?: string;
    modelUsed?: string;
    error?: string;
  };

  if (!res.ok || !payload.audioDataUrl) {
    throw new Error(payload.error || 'Voice worker could not synthesize the narration.');
  }

  const saved = await saveProjectVoiceover(params.project.id, {
    dataUrl: payload.audioDataUrl,
    mimeType: payload.mimeType || 'audio/wav',
    voice: payload.voice || params.voice || 'Zephyr',
    modelUsed: payload.modelUsed || 'gemini-3.8-flash-lite-tts',
    scriptExcerpt: text.slice(0, 400),
    createdAt: Date.now(),
  });

  if (!saved) {
    throw new Error('Browser storage could not save the generated voiceover audio.');
  }

  return saved;
}

export async function runWorkerAutoProduction(params: {
  project: VideoProjectRecord;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  results: VideoGenerationResultRecord[];
  forceRegenerateImages?: boolean;
  heygenAvailable?: boolean;
  heygenReason?: string;
  onUpdateShotStatus: (shotId: string, status: VideoShotStatus) => Promise<void>;
  onSaveExportPack: (input: {
    videoProjectId: string;
    title: string;
    markdownContent: string;
    approvedShotCount: number;
    totalShotCount: number;
    submitForApproval: boolean;
  }) => Promise<unknown>;
  onProgress: (update: ProductionProgressUpdate) => void;
}): Promise<AutoProduceSummary> {
  const orderedShots = [...params.shots].sort((a, b) => a.beatNumber - b.beatNumber);
  const existingImages = await getProjectBeatImages(params.project.id);

  const hasHeyGenShot = orderedShots.some(
    (s) => s.recommendedToolId === 'heygen' || /heygen|avatar/i.test(s.shotType)
  );
  const facelessFallbackUsed = params.heygenAvailable === false;
  const heygenNote = facelessFallbackUsed
    ? params.heygenReason ||
      (hasHeyGenShot
        ? 'HeyGen unavailable — workers switched avatar beats to faceless scene visuals + voiceover.'
        : 'HeyGen unavailable — producing faceless visual + voiceover pack.')
    : null;

  if (heygenNote) {
    params.onProgress({
      phase: 'images',
      current: 0,
      total: Math.max(1, orderedShots.length),
      message: heygenNote,
    });
  }

  let imagesGenerated = 0;
  let imagesSkipped = 0;
  let preservedImages = 0;
  const imageErrors: string[] = [];

  for (let i = 0; i < orderedShots.length; i++) {
    const shot = orderedShots[i];
    // Old '/media/' links point at temporary server files, so make those again.
    const hasExisting =
      Boolean(existingImages[shot.id]) && !existingImages[shot.id].dataUrl.startsWith('/media/');
    if (hasExisting && !params.forceRegenerateImages) {
      imagesSkipped += 1;
      params.onProgress({
        phase: 'images',
        current: i + 1,
        total: orderedShots.length,
        message: `Scene ${shot.beatNumber} of ${orderedShots.length} already has a visual — keeping it.`,
      });
      continue;
    }

    params.onProgress({
      phase: 'images',
      current: i + 1,
      total: orderedShots.length,
      message: `Art Director is generating image for Beat ${shot.beatNumber} (${i + 1}/${orderedShots.length})...`,
    });

    try {
      await produceSingleBeatImage({
        project: params.project,
        shot,
        prompts: params.prompts,
        onUpdateShotStatus: params.onUpdateShotStatus,
      });
      imagesGenerated += 1;
    } catch (err) {
      if (hasExisting) {
        preservedImages += 1;
      }
      const msg = err instanceof Error ? err.message : 'Image generation failed.';
      imageErrors.push(`Beat ${shot.beatNumber}: ${msg}`);
      // Stop spamming upstream if API key/quota is clearly blocked workspace-wide.
      if (/billing-enabled|Access denied|API key|not configured|Quota limit/i.test(msg)) {
        for (let j = i + 1; j < orderedShots.length; j++) {
          const nextShot = orderedShots[j];
          const nextExisting =
            Boolean(existingImages[nextShot.id]) &&
            !existingImages[nextShot.id].dataUrl.startsWith('/media/');
          if (nextExisting) preservedImages += 1;
          imageErrors.push(`Beat ${nextShot.beatNumber}: skipped (${msg})`);
        }
        break;
      }
    }
  }

  // Generate voiceover narration
  let voiceGenerated = false;
  let voiceError: string | null = null;
  params.onProgress({
    phase: 'voice',
    current: 1,
    total: 1,
    message: 'Voice Producer is recording the narration audio...',
  });
  try {
    await produceProjectVoiceover({
      project: params.project,
      shots: orderedShots,
    });
    voiceGenerated = true;
  } catch (err) {
    voiceError = err instanceof Error ? err.message : 'Voiceover generation failed.';
  }

  // Compile deliverable & submit to Approval Center if we have beats
  let packSubmitted = false;
  let packError: string | null = null;
  if (orderedShots.length > 0) {
    params.onProgress({
      phase: 'deliver',
      current: 1,
      total: 1,
      message: 'Delivering finished storyboard & audio pack to Approval Center...',
    });

    const promptsByShotId: Record<string, VideoPromptVersionRecord[]> = {};
    params.prompts.forEach((p) => {
      if (!promptsByShotId[p.shotId]) promptsByShotId[p.shotId] = [];
      promptsByShotId[p.shotId].push(p);
    });
    const resultsByShotId: Record<string, VideoGenerationResultRecord[]> = {};
    params.results.forEach((r) => {
      if (!resultsByShotId[r.shotId]) resultsByShotId[r.shotId] = [];
      resultsByShotId[r.shotId].push(r);
    });

    const compiled = buildProductionPackMarkdown({
      project: params.project,
      shots: orderedShots,
      promptsByShotId,
      resultsByShotId,
      onlyApproved: false,
    });

    const mediaHeader = [
      `## Worker-Produced Assets`,
      heygenNote ? `- **Production mode:** Faceless fallback (${heygenNote})` : '',
      `- **Generated/uploaded scene visuals:** ${imagesGenerated + imagesSkipped + preservedImages} / ${orderedShots.length}`,
      `- **Voiceover narration audio:** ${voiceGenerated ? 'Ready to play in Approval Center & Stitcher' : `Pending (${voiceError || 'not generated'})`}`,
      imageErrors.length > 0 ? `- **Visual generation notes:** ${imageErrors[0]}` : '',
      '',
    ]
      .filter(Boolean)
      .join('\n');

    params.onProgress({
      phase: 'deliver',
      current: 1,
      total: 1,
      message: 'QA Director is checking scenes and narration before Approval Center...',
    });

    let qaPassed = false;
    let qaScore = 40;
    let qaSummary = 'QA check did not complete.';
    let qaIssues: string[] = [];

    try {
      const qaRes = await authorizedFetch('/api/v1/qa/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: params.project.title,
          originalPrompt: params.project.scriptText || params.project.videoTopic || params.project.title,
          outputType: 'video',
          scenes: orderedShots.map((s) => {
            const shotPrompts = promptsByShotId[s.id] || [];
            const chosenPrompt =
              shotPrompts.find((p) => p.isApproved) ||
              shotPrompts.find((p) => p.toolProfileId === s.recommendedToolId) ||
              shotPrompts[0];
            return {
              beatNumber: s.beatNumber,
              shotType: s.shotType,
              scriptExcerpt: s.scriptExcerpt,
              shotDescription: s.shotDescription,
              durationSeconds: s.durationSeconds,
              styleNotes: s.styleNotes,
              negativePromptBase: s.negativePromptBase,
              audioNotes: chosenPrompt?.audioNotes,
            };
          }),
        }),
      });
      const qaData = (await qaRes.json().catch(() => ({}))) as {
        passed?: boolean;
        score?: number;
        summary?: string;
        issues?: string[];
        error?: string;
      };
      qaPassed = qaRes.ok && Boolean(qaData.passed);
      qaScore = Number(qaData.score ?? (qaPassed ? 80 : 40));
      qaSummary =
        qaData.summary ||
        qaData.error ||
        (qaPassed ? 'QA passed — ready for approval.' : 'QA blocked delivery before Approvals.');
      qaIssues = Array.isArray(qaData.issues) ? qaData.issues : [];
    } catch {
      qaPassed = false;
      qaScore = 40;
      qaSummary = 'Could not reach QA Director before submitting to Approvals.';
      qaIssues = ['QA check failed to run. Please retry from Video Studio.'];
    }

    // Never queue a deliverable for approval while scenes are still missing pictures.
    const availableVisuals = imagesGenerated + imagesSkipped + preservedImages;
    const missingVisuals = orderedShots.length - availableVisuals;
    const readyForApproval = qaPassed && missingVisuals === 0;

    try {
      await params.onSaveExportPack({
        videoProjectId: params.project.id,
        title: readyForApproval
          ? `${params.project.title} — Ready for Approval`
          : `${params.project.title} — Draft (Held)`,
        markdownContent: `${qaPassed ? `**QA Passed (${qaScore}/100):** ${qaSummary}\n\n` : `**QA Blocked (${qaScore}/100):** ${qaSummary}\n\n`}${mediaHeader}\n${compiled.markdownContent}`.slice(0, 29500),
        approvedShotCount: Math.max(compiled.approvedShotCount, availableVisuals),
        totalShotCount: orderedShots.length,
        submitForApproval: readyForApproval,
      });
      packSubmitted = readyForApproval;
    } catch (err) {
      packError = err instanceof Error ? err.message : 'Unable to save production pack.';
    }

    params.onProgress({
      phase: 'done',
      current: 1,
      total: 1,
      message: qaPassed && packSubmitted
        ? `QA passed (${qaScore}/100) — delivered to Approval Center for your sign-off.`
        : missingVisuals > 0
          ? `${missingVisuals} scene(s) still need a picture, so nothing was sent to Approvals.`
          : `Held by QA Director (${qaScore}/100) — fix issues before sending to Approvals.`,
    });

    return {
      imagesGenerated,
      imagesSkipped,
      imageErrors,
      voiceGenerated,
      voiceError,
      packSubmitted,
      packError,
      facelessFallbackUsed,
      heygenNote,
      qaPassed,
      qaScore,
      qaSummary,
      qaIssues,
    };
  }

  params.onProgress({
    phase: 'done',
    current: 1,
    total: 1,
    message: 'Production run finished with notes.',
  });

  return {
    imagesGenerated,
    imagesSkipped,
    imageErrors,
    voiceGenerated,
    voiceError,
    packSubmitted,
    packError,
    facelessFallbackUsed,
    heygenNote,
    qaPassed: false,
    qaScore: 0,
    qaSummary: 'No visuals or audio were ready for QA review.',
    qaIssues: ['Generate or upload at least one scene visual or voiceover before QA review.'],
  };
}
