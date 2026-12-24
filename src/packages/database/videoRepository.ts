import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  extractSpokenTtsScript,
  stripMarkdownDelimiters,
  truncateCleanly,
} from '../domains/ttsSanitizer.ts';
import { findApprovalForWork } from './approvalLookup.ts';
import type {
  VideoExportPackRecord,
  VideoGenerationResultRecord,
  VideoPromptRevisionRecord,
  VideoPromptVersionRecord,
  VideoProjectRecord,
  VideoShotRecord,
} from '../shared/types.ts';
import type {
  VideoAspectRatio,
  VideoDiagnosisDraftOutput,
  VideoFailureTag,
  VideoLinkedBrand,
  VideoPlatform,
  VideoProjectStatus,
  VideoPromptDraftInput,
  VideoResultStatus,
  VideoShotDraftInput,
  VideoShotStatus,
  VideoToolId,
} from '../domains/videoStudio.ts';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function fetchVideoProjects(uid: string): Promise<VideoProjectRecord[]> {
  const path = 'video_projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        linkedBrand: (data.linkedBrand as VideoLinkedBrand) ?? 'General',
        title: String(data.title ?? ''),
        videoTopic: String(data.videoTopic ?? ''),
        platform: (data.platform as VideoPlatform) ?? 'YouTube long-form',
        aspectRatio: (data.aspectRatio as VideoAspectRatio) ?? '16:9',
        targetDuration: String(data.targetDuration ?? ''),
        targetAudience: String(data.targetAudience ?? ''),
        tone: String(data.tone ?? ''),
        visualStyle: String(data.visualStyle ?? ''),
        scriptText: String(data.scriptText ?? ''),
        creatorNotes: String(data.creatorNotes ?? ''),
        status: (data.status as VideoProjectStatus) ?? 'draft',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVideoShots(uid: string): Promise<VideoShotRecord[]> {
  const path = 'video_shots';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('beatNumber', 'asc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        videoProjectId: String(data.videoProjectId ?? ''),
        beatNumber: Number(data.beatNumber ?? 1),
        scriptExcerpt: String(data.scriptExcerpt ?? ''),
        visualGoal: String(data.visualGoal ?? ''),
        shotDescription: String(data.shotDescription ?? ''),
        shotType: String(data.shotType ?? ''),
        durationSeconds: Number(data.durationSeconds ?? 6),
        aspectRatio: (data.aspectRatio as VideoAspectRatio) ?? '16:9',
        cameraMovement: String(data.cameraMovement ?? ''),
        mainSubject: String(data.mainSubject ?? ''),
        environment: String(data.environment ?? ''),
        lighting: String(data.lighting ?? ''),
        mood: String(data.mood ?? ''),
        styleNotes: String(data.styleNotes ?? ''),
        negativePromptBase: String(data.negativePromptBase ?? ''),
        recommendedToolId: (data.recommendedToolId as VideoToolId) ?? 'vibes-ai',
        backupToolId: (data.backupToolId as VideoToolId) ?? 'heygen',
        status: (data.status as VideoShotStatus) ?? 'idea',
        editorNotes: String(data.editorNotes ?? ''),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVideoPrompts(uid: string): Promise<VideoPromptVersionRecord[]> {
  const path = 'video_prompts';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        videoProjectId: String(data.videoProjectId ?? ''),
        shotId: String(data.shotId ?? ''),
        toolProfileId: (data.toolProfileId as VideoToolId) ?? 'vibes-ai',
        versionLabel: String(data.versionLabel ?? 'v1.0'),
        fullPrompt: String(data.fullPrompt ?? ''),
        negativePrompt: String(data.negativePrompt ?? ''),
        cameraNotes: String(data.cameraNotes ?? ''),
        motionNotes: String(data.motionNotes ?? ''),
        audioNotes: String(data.audioNotes ?? ''),
        continuityNotes: String(data.continuityNotes ?? ''),
        isApproved: Boolean(data.isApproved),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVideoResults(uid: string): Promise<VideoGenerationResultRecord[]> {
  const path = 'video_results';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        videoProjectId: String(data.videoProjectId ?? ''),
        shotId: String(data.shotId ?? ''),
        promptVersionId: String(data.promptVersionId ?? ''),
        toolProfileId: (data.toolProfileId as VideoToolId) ?? 'vibes-ai',
        resultUrl: String(data.resultUrl ?? ''),
        screenshotUrl: String(data.screenshotUrl ?? ''),
        rating: Number(data.rating ?? 3),
        whatWorked: String(data.whatWorked ?? ''),
        whatFailed: String(data.whatFailed ?? ''),
        failureTags: Array.isArray(data.failureTags)
          ? (data.failureTags as VideoFailureTag[])
          : [],
        status: (data.status as VideoResultStatus) ?? 'generated',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVideoRevisions(uid: string): Promise<VideoPromptRevisionRecord[]> {
  const path = 'video_revisions';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        videoProjectId: String(data.videoProjectId ?? ''),
        shotId: String(data.shotId ?? ''),
        originalPromptVersionId: String(data.originalPromptVersionId ?? ''),
        resultId: String(data.resultId ?? ''),
        failureDescription: String(data.failureDescription ?? ''),
        failureTags: Array.isArray(data.failureTags)
          ? (data.failureTags as VideoFailureTag[])
          : [],
        diagnosis: String(data.diagnosis ?? ''),
        revisedPrompt: String(data.revisedPrompt ?? ''),
        revisedNegativePrompt: String(data.revisedNegativePrompt ?? ''),
        saferVersion: String(data.saferVersion ?? ''),
        cinematicVersion: String(data.cinematicVersion ?? ''),
        changeNotes: String(data.changeNotes ?? ''),
        toolSpecificTips: String(data.toolSpecificTips ?? ''),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVideoExportPacks(uid: string): Promise<VideoExportPackRecord[]> {
  const path = 'video_export_packs';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        videoProjectId: String(data.videoProjectId ?? ''),
        title: String(data.title ?? ''),
        markdownContent: String(data.markdownContent ?? ''),
        approvedShotCount: Number(data.approvedShotCount ?? 0),
        totalShotCount: Number(data.totalShotCount ?? 0),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateVideoProjectInput {
  linkedBrand: VideoLinkedBrand;
  title: string;
  videoTopic: string;
  platform: VideoPlatform;
  aspectRatio: VideoAspectRatio;
  targetDuration: string;
  targetAudience: string;
  tone: string;
  visualStyle: string;
  scriptText: string;
  creatorNotes: string;
}

export async function createVideoProjectWithBeats(params: {
  uid: string;
  actorName: string;
  input: CreateVideoProjectInput;
  shots?: VideoShotDraftInput[];
  variantsByBeat?: Record<number, VideoPromptDraftInput[]>;
}): Promise<string> {
  const { uid, actorName, input, shots = [], variantsByBeat = {} } = params;
  const projectId = makeId('vprj');
  const logId = makeId('log');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'video_projects', projectId), {
      ownerId: uid,
      linkedBrand: input.linkedBrand,
      title: input.title.trim().slice(0, 200),
      videoTopic: input.videoTopic.trim().slice(0, 300),
      platform: input.platform,
      aspectRatio: input.aspectRatio,
      targetDuration: input.targetDuration.trim().slice(0, 60),
      targetAudience: input.targetAudience.trim().slice(0, 200),
      tone: input.tone.trim().slice(0, 120),
      visualStyle: input.visualStyle.trim().slice(0, 300),
      scriptText: input.scriptText.trim().slice(0, 15000),
      creatorNotes: input.creatorNotes.trim().slice(0, 2000),
      status: shots.length > 0 ? 'in_progress' : 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    shots.forEach((shot, sIdx) => {
      const shotId = `vsh_${Date.now()}_${sIdx + 1}`;
      const shotVariants = variantsByBeat[shot.beatNumber] ?? [];
      batch.set(doc(db, 'video_shots', shotId), {
        ownerId: uid,
        videoProjectId: projectId,
        beatNumber: shot.beatNumber,
        scriptExcerpt: shot.scriptExcerpt.slice(0, 1000),
        visualGoal: shot.visualGoal.slice(0, 600),
        shotDescription: shot.shotDescription.slice(0, 1500),
        shotType: shot.shotType.slice(0, 120),
        durationSeconds: Math.min(120, Math.max(1, shot.durationSeconds)),
        aspectRatio: shot.aspectRatio,
        cameraMovement: shot.cameraMovement.slice(0, 120),
        mainSubject: shot.mainSubject.slice(0, 300),
        environment: shot.environment.slice(0, 400),
        lighting: shot.lighting.slice(0, 200),
        mood: shot.mood.slice(0, 200),
        styleNotes: shot.styleNotes.slice(0, 400),
        negativePromptBase: shot.negativePromptBase.slice(0, 600),
        recommendedToolId: shot.recommendedToolId,
        backupToolId: shot.backupToolId,
        status: shotVariants.length > 0 ? 'prompt ready' : 'idea',
        editorNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      shotVariants.forEach((v, vIdx) => {
        const promptId = `vpr_${Date.now()}_${sIdx + 1}_${vIdx + 1}`;
        batch.set(doc(db, 'video_prompts', promptId), {
          ownerId: uid,
          videoProjectId: projectId,
          shotId,
          toolProfileId: v.toolProfileId,
          versionLabel: v.versionLabel.slice(0, 80),
          fullPrompt: v.fullPrompt.slice(0, 4000),
          negativePrompt: v.negativePrompt.slice(0, 1000),
          cameraNotes: v.cameraNotes.slice(0, 400),
          motionNotes: v.motionNotes.slice(0, 400),
          audioNotes: v.audioNotes.slice(0, 400),
          continuityNotes: v.continuityNotes.slice(0, 400),
          isApproved: Boolean(v.isApproved),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Video Project Created',
      entityType: 'video_project',
      entityId: projectId,
      description: `Created Video Studio project "${input.title.trim()}" (${shots.length} beats).`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `video_projects/${projectId}`);
  }
}

export async function updateVideoProjectDoc(
  videoProjectId: string,
  patch: Partial<CreateVideoProjectInput & { status: VideoProjectStatus }>
): Promise<void> {
  const path = `video_projects/${videoProjectId}`;
  try {
    await updateDoc(doc(db, 'video_projects', videoProjectId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addVideoShotsAndPromptsBatch(params: {
  uid: string;
  videoProjectId: string;
  shots: VideoShotDraftInput[];
  variantsByBeat: Record<number, VideoPromptDraftInput[]>;
}): Promise<void> {
  const { uid, videoProjectId, shots, variantsByBeat } = params;
  try {
    const batch = writeBatch(db);
    shots.forEach((shot, sIdx) => {
      const shotId = `vsh_${Date.now()}_${sIdx + 1}`;
      const shotVariants = variantsByBeat[shot.beatNumber] ?? [];
      batch.set(doc(db, 'video_shots', shotId), {
        ownerId: uid,
        videoProjectId,
        beatNumber: shot.beatNumber,
        scriptExcerpt: shot.scriptExcerpt.slice(0, 1000),
        visualGoal: shot.visualGoal.slice(0, 600),
        shotDescription: shot.shotDescription.slice(0, 1500),
        shotType: shot.shotType.slice(0, 120),
        durationSeconds: Math.min(120, Math.max(1, shot.durationSeconds)),
        aspectRatio: shot.aspectRatio,
        cameraMovement: shot.cameraMovement.slice(0, 120),
        mainSubject: shot.mainSubject.slice(0, 300),
        environment: shot.environment.slice(0, 400),
        lighting: shot.lighting.slice(0, 200),
        mood: shot.mood.slice(0, 200),
        styleNotes: shot.styleNotes.slice(0, 400),
        negativePromptBase: shot.negativePromptBase.slice(0, 600),
        recommendedToolId: shot.recommendedToolId,
        backupToolId: shot.backupToolId,
        status: shotVariants.length > 0 ? 'prompt ready' : 'idea',
        editorNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      shotVariants.forEach((v, vIdx) => {
        const promptId = `vpr_${Date.now()}_${sIdx + 1}_${vIdx + 1}`;
        batch.set(doc(db, 'video_prompts', promptId), {
          ownerId: uid,
          videoProjectId,
          shotId,
          toolProfileId: v.toolProfileId,
          versionLabel: v.versionLabel.slice(0, 80),
          fullPrompt: v.fullPrompt.slice(0, 4000),
          negativePrompt: v.negativePrompt.slice(0, 1000),
          cameraNotes: v.cameraNotes.slice(0, 400),
          motionNotes: v.motionNotes.slice(0, 400),
          audioNotes: v.audioNotes.slice(0, 400),
          continuityNotes: v.continuityNotes.slice(0, 400),
          isApproved: Boolean(v.isApproved),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    batch.update(doc(db, 'video_projects', videoProjectId), {
      status: 'in_progress',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `video_shots/${videoProjectId}`);
  }
}

export async function updateVideoShotDoc(
  shotId: string,
  patch: Partial<{
    beatNumber: number;
    scriptExcerpt: string;
    visualGoal: string;
    shotDescription: string;
    shotType: string;
    durationSeconds: number;
    aspectRatio: VideoAspectRatio;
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
): Promise<void> {
  try {
    await updateDoc(doc(db, 'video_shots', shotId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `video_shots/${shotId}`);
  }
}

export async function deleteVideoShotDoc(shotId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'video_shots', shotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `video_shots/${shotId}`);
  }
}

export async function saveShotPromptVariants(params: {
  uid: string;
  videoProjectId: string;
  shotId: string;
  variants: VideoPromptDraftInput[];
}): Promise<void> {
  const { uid, videoProjectId, shotId, variants } = params;
  try {
    const batch = writeBatch(db);
    variants.forEach((v, idx) => {
      const promptId = `vpr_${Date.now()}_${idx + 1}`;
      batch.set(doc(db, 'video_prompts', promptId), {
        ownerId: uid,
        videoProjectId,
        shotId,
        toolProfileId: v.toolProfileId,
        versionLabel: v.versionLabel.slice(0, 80),
        fullPrompt: v.fullPrompt.slice(0, 4000),
        negativePrompt: v.negativePrompt.slice(0, 1000),
        cameraNotes: v.cameraNotes.slice(0, 400),
        motionNotes: v.motionNotes.slice(0, 400),
        audioNotes: v.audioNotes.slice(0, 400),
        continuityNotes: v.continuityNotes.slice(0, 400),
        isApproved: Boolean(v.isApproved),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.update(doc(db, 'video_shots', shotId), {
      status: 'prompt ready',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `video_prompts/${shotId}`);
  }
}

export async function updateVideoPromptDoc(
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
): Promise<void> {
  try {
    await updateDoc(doc(db, 'video_prompts', promptId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `video_prompts/${promptId}`);
  }
}

export async function approvePromptVariantExclusive(params: {
  promptId: string;
  siblingPromptIds: string[];
}): Promise<void> {
  const { promptId, siblingPromptIds } = params;
  try {
    const batch = writeBatch(db);
    siblingPromptIds.forEach((id) => {
      batch.update(doc(db, 'video_prompts', id), {
        isApproved: id === promptId,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `video_prompts/${promptId}`);
  }
}

export async function logVideoGenerationResult(params: {
  uid: string;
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
}): Promise<string> {
  const resultId = makeId('vres');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'video_results', resultId), {
      ownerId: params.uid,
      videoProjectId: params.videoProjectId,
      shotId: params.shotId,
      promptVersionId: params.promptVersionId.slice(0, 128),
      toolProfileId: params.toolProfileId,
      resultUrl: params.resultUrl.trim().slice(0, 500),
      screenshotUrl: params.screenshotUrl.trim().slice(0, 500),
      rating: Math.min(5, Math.max(1, params.rating)),
      whatWorked: params.whatWorked.trim().slice(0, 1000),
      whatFailed: params.whatFailed.trim().slice(0, 1000),
      failureTags: params.failureTags.slice(0, 10),
      status: params.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nextShotStatus: VideoShotStatus =
      params.status === 'approved'
        ? 'approved'
        : params.status === 'needs retry'
          ? 'needs retry'
          : params.status === 'rejected'
            ? 'rejected'
            : 'generated';

    batch.update(doc(db, 'video_shots', params.shotId), {
      status: nextShotStatus,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return resultId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `video_results/${resultId}`);
  }
}

export async function saveVideoDiagnosisRevision(params: {
  uid: string;
  videoProjectId: string;
  shotId: string;
  originalPromptVersionId: string;
  resultId: string;
  failureDescription: string;
  failureTags: VideoFailureTag[];
  output: VideoDiagnosisDraftOutput;
}): Promise<string> {
  const revisionId = makeId('vrev');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'video_revisions', revisionId), {
      ownerId: params.uid,
      videoProjectId: params.videoProjectId,
      shotId: params.shotId,
      originalPromptVersionId: params.originalPromptVersionId.slice(0, 128),
      resultId: params.resultId.slice(0, 128),
      failureDescription: params.failureDescription.trim().slice(0, 1500),
      failureTags: params.failureTags.slice(0, 10),
      diagnosis: params.output.diagnosis.slice(0, 2000),
      revisedPrompt: params.output.revisedPrompt.slice(0, 4000),
      revisedNegativePrompt: params.output.revisedNegativePrompt.slice(0, 1000),
      saferVersion: params.output.saferVersion.slice(0, 4000),
      cinematicVersion: params.output.cinematicVersion.slice(0, 4000),
      changeNotes: params.output.changeNotes.slice(0, 1500),
      toolSpecificTips: params.output.toolSpecificTips.slice(0, 1500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return revisionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `video_revisions/${revisionId}`);
  }
}

export async function saveVideoExportPackDoc(params: {
  uid: string;
  videoProjectId: string;
  title: string;
  markdownContent: string;
  approvedShotCount: number;
  totalShotCount: number;
  submitForApproval: boolean;
  actorName: string;
  projectCreatorNotes?: string;
}): Promise<string> {
  const packId = makeId('vpack');
  const logId = makeId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'video_export_packs', packId), {
      ownerId: params.uid,
      videoProjectId: params.videoProjectId,
      title: params.title.trim().slice(0, 200),
      markdownContent: params.markdownContent.slice(0, 30000),
      approvedShotCount: params.approvedShotCount,
      totalShotCount: params.totalShotCount,
      createdAt: serverTimestamp(),
    });

    // One approval per video: reuse it, or reopen it after changes.
    const existing = params.submitForApproval
      ? await findApprovalForWork({ uid: params.uid, videoProjectId: params.videoProjectId })
      : null;
    if (existing?.status === 'Changes Requested') {
      batch.update(doc(db, 'approvals', existing.id), {
        status: 'Pending',
        updatedAt: serverTimestamp(),
      });
    }

    if (params.submitForApproval && !existing) {
      const approvalId = makeId('app');
      const calMatch = /\[Calendar:[a-zA-Z0-9_-]+:Day\d{1,3}\]/.exec(
        params.projectCreatorNotes ?? ''
      );
      const tags = `[Video:${params.videoProjectId}]${calMatch ? ` ${calMatch[0]}` : ''}`;
      batch.set(doc(db, 'approvals', approvalId), {
        ownerId: params.uid,
        title: `Video Production Pack: ${params.title}`.slice(0, 200),
        deliverableType: 'Video Production Pack',
        summary:
          `Compiled ${params.approvedShotCount} approved shots out of ${params.totalShotCount} beats ready for NLE assembly and publishing review. ${tags}`.slice(
            0,
            2000
          ),
        status: 'Pending',
        submittedBy: 'Video Producer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: params.uid,
      action: params.submitForApproval
        ? 'Production Pack Submitted'
        : 'Production Pack Saved',
      entityType: 'video_export_pack',
      entityId: packId,
      description: `Exported "${params.title}" (${params.approvedShotCount}/${params.totalShotCount} approved beats).`,
      actor: params.actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return packId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `video_export_packs/${packId}`);
  }
}

export async function launchCalendarDayToProductionBatch(params: {
  uid: string;
  projectId: string;
  projectTitle: string;
  day: number;
  theme: string;
  linkedBrand: VideoLinkedBrand;
  targetAudience: string;
  tone: string;
  visualStyle: string;
  fullNarration: string;
  scenes: Array<{
    scene: string;
    sceneOrder: number;
    scenePurpose: string;
    imagePrompt: string;
    animationPrompt: string;
    voiceover: string;
    onScreenText: string;
  }>;
  workflowTasks: Array<{
    title: string;
    description: string;
    stage: 'Planning' | 'Research' | 'Content' | 'Creative' | 'QA' | 'Approval';
    assignedAgent: string;
    priority: 'Low' | 'Medium' | 'High';
    status: 'Pending' | 'In Progress';
  }>;
  videoProjectId: string;
  actorName: string;
}): Promise<{ videoProjectId: string; shotCount: number; taskCount: number }> {
  const { videoProjectId, uid } = params;
  const calTag = `[Calendar:${params.projectId.replace(/[^a-zA-Z0-9_-]/g, '')}:Day${Math.min(
    365,
    Math.max(1, Math.round(params.day))
  )}]`;
  const title = `Day ${params.day} — ${params.theme.trim()}`.slice(0, 200);
  const stamp = Date.now();
  const logId = makeId('log');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'video_projects', videoProjectId), {
      ownerId: uid,
      linkedBrand: params.linkedBrand,
      title,
      videoTopic: params.theme.trim().slice(0, 300),
      platform: 'Instagram Reels',
      aspectRatio: '9:16',
      targetDuration: `${Math.max(15, params.scenes.length * 6)} seconds`.slice(0, 60),
      targetAudience: params.targetAudience.slice(0, 200),
      tone: params.tone.slice(0, 120),
      visualStyle: params.visualStyle.slice(0, 300),
      scriptText: params.fullNarration.trim().slice(0, 15000),
      creatorNotes:
        `Created from Content Calendar (${params.projectTitle}, Day ${params.day}). ${calTag}`.slice(
          0,
          2000
        ),
      status: 'in_progress',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    params.scenes.forEach((sc, idx) => {
      const shotId = `vsh_${stamp}_${idx + 1}`;
      const promptId = `vpr_${stamp}_${idx + 1}_1`;
      const cleanImagePrompt = stripMarkdownDelimiters(sc.imagePrompt.trim());
      const cleanAnimPrompt = stripMarkdownDelimiters(sc.animationPrompt.trim());
      const descBase = [cleanImagePrompt, cleanAnimPrompt]
        .filter(Boolean)
        .join(' Motion: ');
      const shotDescription = truncateCleanly(descBase || `${sc.scene}: ${sc.scenePurpose}`, 1450);
      const fullPrompt = truncateCleanly(descBase || `${sc.scene}: ${params.theme}`, 3900);
      const rawScriptLine = sc.voiceover.toLowerCase().includes('use the same continuous narration')
        ? params.fullNarration
        : sc.voiceover;
      const scriptLine = truncateCleanly(
        extractSpokenTtsScript(rawScriptLine) || stripMarkdownDelimiters(rawScriptLine),
        950
      );
      const wantsNoMusic = /\bno\s+music\b|\bambient\s+(?:sound|audio)\b/i.test(
        `${cleanAnimPrompt} ${params.visualStyle}`
      );
      const negPrompt = wantsNoMusic
        ? 'distorted hands, warped text, watermark, blurry faces, music, background music, musical score'
        : 'distorted hands, warped text, watermark, blurry faces';

      batch.set(doc(db, 'video_shots', shotId), {
        ownerId: uid,
        videoProjectId,
        beatNumber: Math.min(100, idx + 1),
        scriptExcerpt: scriptLine,
        visualGoal: truncateCleanly(`${sc.scene}${sc.scenePurpose ? ` — ${sc.scenePurpose}` : ''}`, 580),
        shotDescription,
        shotType: sc.scene.slice(0, 120) || 'Scene',
        durationSeconds: 6,
        aspectRatio: '9:16',
        cameraMovement: cleanAnimPrompt.slice(0, 120),
        mainSubject: params.theme.trim().slice(0, 300),
        environment: params.visualStyle.slice(0, 400),
        lighting: 'Clean editorial lighting',
        mood: params.tone.slice(0, 200),
        styleNotes: truncateCleanly(
          [
            sc.onScreenText ? `On-screen text: ${sc.onScreenText}.` : '',
            wantsNoMusic ? 'No music — ambient sound + voice-over only.' : '',
          ]
            .filter(Boolean)
            .join(' '),
          390
        ),
        negativePromptBase: negPrompt,
        recommendedToolId: 'google-flow',
        backupToolId: 'arena-ai',
        status: 'prompt ready',
        editorNotes: sc.onScreenText ? `Overlay: ${sc.onScreenText}`.slice(0, 1000) : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'video_prompts', promptId), {
        ownerId: uid,
        videoProjectId,
        shotId,
        toolProfileId: 'google-flow',
        versionLabel: 'Calendar v1'.slice(0, 80),
        fullPrompt,
        negativePrompt: negPrompt,
        cameraNotes: cleanAnimPrompt.slice(0, 400),
        motionNotes: cleanAnimPrompt.slice(0, 400),
        audioNotes: truncateCleanly(
          wantsNoMusic
            ? `${scriptLine ? `Spoken track ready. ` : ''}No music — natural ambient sound + voice-over only.`
            : scriptLine,
          390
        ),
        continuityNotes: `${params.projectTitle} Day ${params.day} ${sc.scene}`.slice(0, 400),
        isApproved: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    params.workflowTasks.forEach((task, idx) => {
      const taskId = `task_${stamp}_${idx + 1}`;
      batch.set(doc(db, 'tasks', taskId), {
        ownerId: uid,
        projectId: params.projectId,
        title: task.title.trim().slice(0, 200),
        description: task.description.trim().slice(0, 2000),
        stage: task.stage,
        assignedAgent: task.assignedAgent.slice(0, 120),
        status: task.status,
        priority: task.priority,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Calendar Day Sent to Production',
      entityType: 'video_project',
      entityId: videoProjectId,
      description: `Sent Day ${params.day} ("${params.theme.slice(0, 60)}") with ${params.scenes.length} beats and ${params.workflowTasks.length} workflow tasks.`,
      actor: params.actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      videoProjectId,
      shotCount: params.scenes.length,
      taskCount: params.workflowTasks.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `video_projects/${videoProjectId}`);
  }
}

export async function deleteVideoProjectCascade(params: {
  uid: string;
  actorName: string;
  videoProjectId: string;
  projectTitle: string;
  shotIds: string[];
  promptIds: string[];
  resultIds: string[];
  revisionIds: string[];
  packIds: string[];
  linkedTaskIds: string[];
  linkedPendingApprovalIds: string[];
}): Promise<{ deletedDocs: number; clearedApprovals: number }> {
  const ops: Array<{ col: string; id: string }> = [
    ...params.promptIds.map((id) => ({ col: 'video_prompts', id })),
    ...params.resultIds.map((id) => ({ col: 'video_results', id })),
    ...params.revisionIds.map((id) => ({ col: 'video_revisions', id })),
    ...params.packIds.map((id) => ({ col: 'video_export_packs', id })),
    ...params.shotIds.map((id) => ({ col: 'video_shots', id })),
    ...params.linkedTaskIds.map((id) => ({ col: 'tasks', id })),
    ...params.linkedPendingApprovalIds.map((id) => ({ col: 'approvals', id })),
    { col: 'video_projects', id: params.videoProjectId },
  ];

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        batch.delete(doc(db, op.col, op.id));
      }
      if (i + CHUNK_SIZE >= ops.length) {
        const logId = makeId('log');
        batch.set(doc(db, 'activity_logs', logId), {
          ownerId: params.uid,
          action: 'Video Project Aborted',
          entityType: 'video_project',
          entityId: params.videoProjectId,
          description: `Aborted and shredded video project "${params.projectTitle.slice(0, 100)}" (${params.shotIds.length} scenes, ${params.linkedTaskIds.length} linked tasks, ${params.linkedPendingApprovalIds.length} approvals).`.slice(
            0,
            500
          ),
          actor: (params.actorName || 'Founder').slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return {
      deletedDocs: ops.length,
      clearedApprovals: params.linkedPendingApprovalIds.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `video_projects/${params.videoProjectId}`);
  }
}

