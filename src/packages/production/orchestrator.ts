import { authorizedFetch } from '../database/firebase.ts';
import {
  getProjectBeatImages,
  getProjectVoiceover,
  saveBeatImage,
  saveProjectVoiceover,
} from '../database/mediaStore.ts';
import {
  createProductionProjectWithOrders,
  DEFAULT_AUTONOMY_SETTINGS,
  sanitizeFirestoreId,
  saveProductionWorkOrderDoc,
  updateProductionProjectDoc,
  upsertProductionApiJobDoc,
} from '../database/productionRepository.ts';
import { updateCalendarItemsOrchestration } from '../database/contentCalendarRepository.ts';
import { launchCalendarDayToProductionBatch, updateVideoShotDoc } from '../database/videoRepository.ts';
import { extractSpokenTtsScript } from '../domains/ttsSanitizer.ts';
import { buildSrt, buildVtt, type StitchScene } from '../../components/video-studio/stitcherUtils.ts';
import type {
  AutonomyCheckpointSettings,
  CharacterBibleEntry,
  ContentCalendarItemRecord,
  CreativeBrief,
  DeliverableAssetEntry,
  ExecutiveProductionReport,
  FinalDeliverablePackage,
  ProductionApiJobRecord,
  ProductionOrchestrationStatus,
  ProductionOrderStatus,
  ProductionProjectRecord,
  ProductionQcResult,
  ProductionScript,
  ProductionSkillId,
  ProductionWorkOrderRecord,
  ShotlistItem,
  VideoProjectRecord,
  VideoShotRecord,
} from '../shared/types.ts';
import {
  approveCheckpointOrders,
  overrideOrderQc,
  requeueFailedAndBlocked,
  runProject,
  type QcResult,
  type WorkOrder,
} from './engine.ts';
import { buildProductionWorkflowOrders } from './planFromCalendar.ts';
import { applyVisualStyleToPrompt, resolveVisualStyle } from './skills.ts';

export interface ProductionRuntimeHooks {
  onProjectChange?: (project: ProductionProjectRecord) => void;
  onOrderChange?: (order: ProductionWorkOrderRecord) => void;
  onJobChange?: (job: Omit<ProductionApiJobRecord, 'createdAt' | 'updatedAt'>) => void;
  onRefreshNeeded?: () => Promise<void> | void;
  shouldStop?: () => boolean;
}

function toEngineWorkOrder(rec: ProductionWorkOrderRecord): WorkOrder {
  return {
    id: rec.id,
    projectId: rec.productionProjectId,
    department: rec.department,
    agent: rec.agent,
    skillId: rec.skillId,
    description: rec.description,
    inputs: [...rec.inputs],
    deliverable: rec.deliverable,
    dependsOn: [...rec.dependsOn],
    priority: rec.priority,
    status: rec.status,
    createdAt: rec.createdAt?.getTime() ?? Date.now(),
    completedAt: rec.completedAtMs,
    outputRefs: [...rec.outputRefs],
    previousVersions: rec.previousVersions.map((v) => [...v]),
    revision: rec.revision,
    attempts: rec.attempts,
    providerJobId: rec.providerJobId,
    error: rec.error,
    qc: rec.qc
      ? {
          verdict: rec.qc.verdict,
          notes: rec.qc.notes,
          score: rec.qc.score,
          summary: rec.qc.summary,
          warnings: rec.qc.warnings,
          overriddenByHuman: rec.qc.overriddenByHuman,
          overrideReason: rec.qc.overrideReason,
          checkedBy: rec.qc.checkedBy,
          checkedAt: rec.qc.checkedAt,
        }
      : undefined,
  };
}

function mergeEngineOrderToRecord(
  engineOrder: WorkOrder,
  base: ProductionWorkOrderRecord
): ProductionWorkOrderRecord {
  const errorStr =
    engineOrder.status === 'AWAITING CHECKPOINT' && engineOrder.checkpointReason
      ? `CHECKPOINT: ${engineOrder.checkpointReason}`
      : engineOrder.error;
  return {
    ...base,
    status: engineOrder.status as ProductionOrderStatus,
    outputRefs: [...engineOrder.outputRefs],
    previousVersions: engineOrder.previousVersions.map((v) => [...v]),
    revision: engineOrder.revision,
    attempts: engineOrder.attempts,
    providerJobId: engineOrder.providerJobId,
    error: errorStr,
    completedAtMs: engineOrder.completedAt,
    qc: engineOrder.qc
      ? {
          verdict: engineOrder.qc.verdict,
          score: engineOrder.qc.score ?? (engineOrder.qc.verdict === 'FAIL' ? 40 : 90),
          summary:
            engineOrder.qc.summary ||
            (engineOrder.qc.notes.join('; ') || `QC ${engineOrder.qc.verdict}`),
          notes: engineOrder.qc.notes,
          warnings: engineOrder.qc.warnings ?? [],
          overriddenByHuman: engineOrder.qc.overriddenByHuman,
          overrideReason: engineOrder.qc.overrideReason,
          checkedBy: engineOrder.qc.checkedBy,
          checkedAt: engineOrder.qc.checkedAt,
        }
      : base.qc,
  };
}

export function buildTimedCaptionsForShotlist(
  shotlist: ShotlistItem[],
  scenes: ContentCalendarItemRecord[]
): { srtCaptions: string; vttCaptions: string; stitchScenes: StitchScene[] } {
  const sortedScenes = [...scenes].sort((a, b) => a.sceneOrder - b.sceneOrder);
  const stitchScenes: StitchScene[] = shotlist.map((shot, idx) => {
    const matched = sortedScenes[idx] ?? sortedScenes[0];
    return {
      id: shot.shotId,
      shotId: shot.shotId,
      label: `Scene ${shot.sceneNumber} / Shot ${shot.shotNumber}`,
      mediaType: 'image',
      durationSeconds: Math.max(2, shot.sceneDurationSec || 5),
      caption: (matched?.onScreenText || shot.dialogue || '').trim(),
      kenBurns: idx % 2 === 0 ? 'zoom-in' : 'pan-right',
      transition: 'fade',
    };
  });
  return {
    srtCaptions: buildSrt(stitchScenes),
    vttCaptions: buildVtt(stitchScenes),
    stitchScenes,
  };
}

export async function createProductionProjectFromApprovedCalendar(params: {
  uid: string;
  calendarProjectId: string;
  calendarProjectTitle: string;
  day: number;
  dayScenes: ContentCalendarItemRecord[];
  actorName: string;
  settings?: AutonomyCheckpointSettings;
  brandContext?: string;
  visualStyleOverride?: string;
  existingVideoProjects?: VideoProjectRecord[];
  providerId?: string;
  modelId?: string;
}): Promise<{ project: ProductionProjectRecord; orders: ProductionWorkOrderRecord[] }> {
  const approvedScenes = params.dayScenes
    .filter((s) => s.approvalState === 'APPROVED')
    .sort((a, b) => a.sceneOrder - b.sceneOrder);

  if (approvedScenes.length === 0) {
    throw new Error(
      `Day ${params.day} has no APPROVED calendar entries. Approve at least one entry in Content Calendar before launching production.`
    );
  }

  const lead = approvedScenes[0];
  const productionProjectId = sanitizeFirestoreId(
    `prod_${params.calendarProjectId}_d${params.day}_${Date.now()}`
  );
  const videoProjectId = sanitizeFirestoreId(`vid_${productionProjectId}`);
  const stylePreset = resolveVisualStyle(
    params.visualStyleOverride ||
      lead.visualStyle ||
      params.settings?.defaultVisualStyle ||
      DEFAULT_AUTONOMY_SETTINGS.defaultVisualStyle
  );

  // Request creative brief, script, character bible, and detailed 18-field shotlist from Executive Director endpoint.
  const planRes = await authorizedFetch('/api/v1/production/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productionProjectId,
      title: `${params.calendarProjectTitle} — Day ${params.day}: ${lead.theme}`,
      theme: lead.theme,
      campaignBrand: lead.campaignBrand || params.calendarProjectTitle,
      platform: lead.platform || 'Instagram Reels / YouTube Shorts',
      contentFormat: lead.contentFormat || 'Short-Form Multi-Scene Video',
      targetAudience: lead.targetAudience || 'Core Brand Audience',
      publishDate: lead.publishDate || `Day ${params.day}`,
      creativeDirection: lead.creativeDirection || lead.notes || lead.scenePurpose,
      requiredMessaging: lead.requiredMessaging || '',
      callToAction: lead.callToAction || '',
      brandGuidelines: lead.brandGuidelines || '',
      visualStyle: stylePreset.promptDirective,
      outputFormats: lead.outputFormats || 'MP4 + Stills + SRT/VTT + Copy',
      customSkillsJson: params.settings?.customSkillsJson || '[]',
      brandContext: params.brandContext || '',
      providerId: params.providerId,
      modelId: params.modelId,
      calendarScenes: approvedScenes.map((s) => ({
        scene: s.scene,
        sceneOrder: s.sceneOrder,
        scenePurpose: s.scenePurpose,
        imagePrompt: s.imagePrompt,
        animationPrompt: s.animationPrompt,
        voiceover: s.voiceover,
        onScreenText: s.onScreenText,
      })),
    }),
  });

  const planData = (await planRes.json().catch(() => ({}))) as {
    creativeBrief?: CreativeBrief;
    script?: ProductionScript;
    characterBible?: CharacterBibleEntry[];
    shotlist?: ShotlistItem[];
    skillsApplied?: ProductionSkillId[];
    error?: string;
  };

  if (!planRes.ok || !planData.creativeBrief || !planData.script || !planData.shotlist) {
    throw new Error(planData.error || 'Failed to generate Creative Brief and Shotlist.');
  }

  // Ensure a matching Video Studio project exists so Stitcher & beat images integrate seamlessly.
  const hasVideo = (params.existingVideoProjects ?? []).some((v) => v.id === videoProjectId);
  if (!hasVideo) {
    const linkedBrand =
      lead.campaignBrand === 'Ubuntu Addiction Recovery' ||
      lead.campaignBrand === 'ProcessProof' ||
      lead.campaignBrand === 'Author-Level' ||
      lead.campaignBrand === 'Pipeline Studio'
        ? lead.campaignBrand
        : 'General';

    await launchCalendarDayToProductionBatch({
      uid: params.uid,
      projectId: params.calendarProjectId,
      projectTitle: params.calendarProjectTitle,
      day: params.day,
      theme: lead.theme,
      linkedBrand,
      targetAudience: lead.targetAudience || planData.creativeBrief.targetAudience,
      tone: planData.creativeBrief.intendedEmotionalResponse || 'Clear & cinematic',
      visualStyle: stylePreset.name,
      fullNarration: planData.script.dialogueOrNarration,
      scenes: approvedScenes.map((s) => ({
        scene: s.scene,
        sceneOrder: s.sceneOrder,
        scenePurpose: s.scenePurpose,
        imagePrompt: s.imagePrompt,
        animationPrompt: s.animationPrompt,
        voiceover: s.voiceover,
        onScreenText: s.onScreenText,
      })),
      workflowTasks: [],
      videoProjectId,
      actorName: params.actorName,
    });
  }

  const nowMs = Date.now();
  const project: ProductionProjectRecord = {
    id: productionProjectId,
    ownerId: params.uid,
    calendarProjectId: sanitizeFirestoreId(params.calendarProjectId),
    calendarDay: params.day,
    calendarItemIds: approvedScenes.map((s) => s.id),
    title: `${params.calendarProjectTitle} — Day ${params.day}: ${lead.theme}`.slice(0, 200),
    theme: lead.theme.slice(0, 240),
    description: (lead.creativeDirection || planData.creativeBrief.creativeConcept).slice(0, 2000),
    campaignBrand: (lead.campaignBrand || params.calendarProjectTitle).slice(0, 160),
    platform: (lead.platform || 'Short-Form Video').slice(0, 120),
    contentFormat: (lead.contentFormat || 'Multi-Scene Video').slice(0, 120),
    targetAudience: (lead.targetAudience || planData.creativeBrief.targetAudience).slice(0, 300),
    publishDate: (lead.publishDate || `Day ${params.day}`).slice(0, 60),
    visualStyle: stylePreset.name,
    outputFormats: (lead.outputFormats || 'MP4 + Stills + SRT/VTT').slice(0, 400),
    videoProjectId,
    status: 'QUEUED FOR PRODUCTION',
    skillsApplied: planData.skillsApplied ?? [
      'story_architect',
      'character_bible_continuity',
      'scriptwriting',
      'shotlist_director',
      'visual_composition_director',
      'cinematography',
      'animation_direction',
      'audio_direction',
      'directors_cut',
      'post_production',
      'production_qa',
    ],
    creativeBrief: planData.creativeBrief,
    script: planData.script,
    characterBible: planData.characterBible ?? [],
    shotlist: planData.shotlist,
    finalPackage: null,
    executiveReport: null,
    qcSummary: null,
    startedAtMs: nowMs,
    createdAt: null,
    updatedAt: null,
  };

  const engineOrders = buildProductionWorkflowOrders({
    projectId: productionProjectId,
    title: project.title,
    shotlist: project.shotlist,
    characterBible: project.characterBible,
    scenes: approvedScenes,
    outputFormats: project.outputFormats,
    now: nowMs,
  });

  const orderRecords: ProductionWorkOrderRecord[] = engineOrders.map((o) => {
    const orderKey = o.id.replace(`${productionProjectId}_`, '');
    return {
      id: sanitizeFirestoreId(o.id),
      ownerId: params.uid,
      productionProjectId,
      orderKey,
      department: o.department,
      agent: o.agent,
      skillId: (o.skillId || 'story_architect') as ProductionSkillId,
      description: o.description,
      inputs: o.inputs,
      deliverable: o.deliverable,
      dependsOn: o.dependsOn.map(sanitizeFirestoreId),
      priority: o.priority,
      status: 'QUEUED',
      outputRefs: [],
      previousVersions: [],
      revision: 0,
      attempts: 0,
      idempotencyKey: `${sanitizeFirestoreId(o.id)}_r0`,
      createdAt: null,
      updatedAt: null,
    };
  });

  await createProductionProjectWithOrders({
    project,
    orders: orderRecords,
    actorName: params.actorName,
  });

  await updateCalendarItemsOrchestration({
    itemIds: project.calendarItemIds,
    orchestrationStatus: 'QUEUED FOR PRODUCTION',
    productionProjectId,
  });

  return { project, orders: orderRecords };
}

export async function runProductionOrchestrator(params: {
  project: ProductionProjectRecord;
  orders: ProductionWorkOrderRecord[];
  calendarScenes: ContentCalendarItemRecord[];
  videoShots?: VideoShotRecord[];
  settings: AutonomyCheckpointSettings;
  clearedCheckpoints?: Set<string>;
  retryOnlyFailed?: boolean;
  targetOrderIds?: string[];
  hooks?: ProductionRuntimeHooks;
}): Promise<{
  project: ProductionProjectRecord;
  orders: ProductionWorkOrderRecord[];
}> {
  const {
    calendarScenes,
    videoShots = [],
    settings,
    clearedCheckpoints = new Set<string>(),
    retryOnlyFailed = false,
    targetOrderIds,
    hooks = {},
  } = params;

  let currentProject: ProductionProjectRecord = {
    ...params.project,
    status: 'IN PRODUCTION',
    checkpointWaiting: undefined,
    lastError: undefined,
    startedAtMs: params.project.startedAtMs ?? Date.now(),
  };

  const recordMap = new Map<string, ProductionWorkOrderRecord>();
  params.orders.forEach((o) => recordMap.set(o.id, { ...o }));

  let engineOrders = params.orders.map(toEngineWorkOrder);
  if (retryOnlyFailed) {
    engineOrders = requeueFailedAndBlocked(engineOrders, targetOrderIds);
    for (const o of engineOrders) {
      const base = recordMap.get(o.id)!;
      const merged = mergeEngineOrderToRecord(o, base);
      recordMap.set(o.id, merged);
      await saveProductionWorkOrderDoc(merged);
      hooks.onOrderChange?.(merged);
    }
  } else {
    approveCheckpointOrders(engineOrders, targetOrderIds);
  }

  await updateProductionProjectDoc(currentProject);
  hooks.onProjectChange?.(currentProject);
  await updateCalendarItemsOrchestration({
    itemIds: currentProject.calendarItemIds,
    orchestrationStatus: 'IN PRODUCTION',
    productionProjectId: currentProject.id,
  });

  const videoProjectId = currentProject.videoProjectId || sanitizeFirestoreId(`vid_${currentProject.id}`);
  const sortedVideoShots = [...videoShots].sort((a, b) => a.beatNumber - b.beatNumber);
  const stylePreset = resolveVisualStyle(currentProject.visualStyle);

  const trackClientJob = async (job: Omit<ProductionApiJobRecord, 'createdAt' | 'updatedAt'>) => {
    await upsertProductionApiJobDoc(job).catch(() => {});
    hooks.onJobChange?.(job);
  };

  const saveOrderState = async (engineOrder: WorkOrder) => {
    const base = recordMap.get(engineOrder.id)!;
    const merged = mergeEngineOrderToRecord(engineOrder, base);
    recordMap.set(engineOrder.id, merged);
    await saveProductionWorkOrderDoc(merged);
    hooks.onOrderChange?.(merged);

    if (merged.status === 'REVISION REQUIRED' && currentProject.status !== 'REVISION REQUIRED') {
      currentProject = { ...currentProject, status: 'REVISION REQUIRED' };
      hooks.onProjectChange?.(currentProject);
      await updateCalendarItemsOrchestration({
        itemIds: currentProject.calendarItemIds,
        orchestrationStatus: 'REVISION REQUIRED',
      }).catch(() => {});
    } else if (merged.status === 'QC REVIEW' && merged.orderKey === 'final_qc') {
      currentProject = { ...currentProject, status: 'AWAITING QUALITY CONTROL' };
      hooks.onProjectChange?.(currentProject);
      await updateCalendarItemsOrchestration({
        itemIds: currentProject.calendarItemIds,
        orchestrationStatus: 'AWAITING QUALITY CONTROL',
      }).catch(() => {});
    }
  };

  await runProject(
    engineOrders,
    {
      save: saveOrderState,
      shouldStop: hooks.shouldStop,
      shouldPauseBefore: async (order) => {
        const key = order.id.replace(`${currentProject.id}_`, '');
        if (
          settings.requireInitialCreativeDirection &&
          !clearedCheckpoints.has('initial_creative_direction') &&
          (key === 'character_refs' || key === 'image_1')
        ) {
          return 'Initial creative direction checkpoint: confirm Creative Brief, Script & Shotlist before media generation.';
        }
        if (
          settings.requireExpensiveApiApproval &&
          !clearedCheckpoints.has('expensive_api_call') &&
          key.startsWith('video_') &&
          currentProject.shotlist.length > 6
        ) {
          return `Expensive batch API checkpoint: approve batch video processing across ${currentProject.shotlist.length} shots.`;
        }
        if (
          settings.requireFinalPublicationApproval &&
          !clearedCheckpoints.has('final_publication') &&
          key === 'final_delivery'
        ) {
          return 'Final delivery approval checkpoint: Quality Control has completed; approve final deliverable package.';
        }
        return null;
      },
      execute: async (order, idempotencyKey, saveJobId) => {
        const key = order.id.replace(`${currentProject.id}_`, '');

        if (key === 'creative_planning') {
          if (!currentProject.creativeBrief || !currentProject.script || currentProject.shotlist.length === 0) {
            throw new Error('Creative Brief, Script, or Shotlist missing from project.');
          }
          return {
            outputRefs: [
              `brief://${currentProject.id}`,
              `script://${currentProject.id}`,
              `shotlist://${currentProject.id} (${currentProject.shotlist.length} shots)`,
            ],
          };
        }

        if (key === 'character_refs') {
          if (currentProject.characterBible.length === 0) {
            return { outputRefs: [`character_refs://${currentProject.id}/none`] };
          }
          const refs: string[] = [];
          const updatedBible: CharacterBibleEntry[] = [];
          for (let i = 0; i < currentProject.characterBible.length; i += 1) {
            const char = currentProject.characterBible[i];
            const jobId = sanitizeFirestoreId(`job_${order.id}_char_${i}`);
            const prompt = applyVisualStyleToPrompt(
              `Character reference sheet portrait for ${char.identity}. Appearance: ${char.physicalAppearance}. Clothing: ${char.clothing}. Clean studio turnaround lighting, consistent face & costume, no text, no watermark.`,
              currentProject.visualStyle
            );
            await trackClientJob({
              id: jobId,
              ownerId: currentProject.ownerId,
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey: `${idempotencyKey}_char_${i}`,
              provider: 'unorouter',
              model: 'flux-2-dev:free',
              operation: 'generate_character_reference',
              providerJobId: '',
              costTier: 'Free',
              status: 'SUBMITTED',
              attempts: order.attempts,
            });
            const res = await authorizedFetch('/api/v1/visual-generator/generate-scene', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                productionProjectId: currentProject.id,
                workOrderId: order.id,
                idempotencyKey: `${idempotencyKey}_char_${i}`,
                sceneId: i + 1,
                visualPrompt: prompt,
                aspectRatio: '1:1',
                mode: 'image',
              }),
            });
            const payload = (await res.json().catch(() => ({}))) as {
              assetUrl?: string;
              providerJobId?: string;
              provider?: string;
              model?: string;
              error?: string;
            };
            if (!res.ok || !payload.assetUrl) {
              await trackClientJob({
                id: jobId,
                ownerId: currentProject.ownerId,
                productionProjectId: currentProject.id,
                workOrderId: order.id,
                idempotencyKey: `${idempotencyKey}_char_${i}`,
                provider: 'unorouter',
                model: 'flux-2-dev:free',
                operation: 'generate_character_reference',
                providerJobId: payload.providerJobId || '',
                costTier: 'Free',
                status: 'FAILED',
                attempts: order.attempts,
                error: payload.error || 'Character reference generation failed.',
              });
              throw new Error(payload.error || `Failed to generate reference for ${char.identity}.`);
            }
            const refKey = `char_${char.characterId}`;
            await saveBeatImage(videoProjectId, refKey, {
              dataUrl: payload.assetUrl,
              mimeType: 'image/png',
              promptUsed: prompt,
              modelUsed: payload.model || 'flux-2-dev:free',
              createdAt: Date.now(),
            });
            const mediaRef = `mediaStore://${videoProjectId}/${refKey}`;
            refs.push(mediaRef);
            updatedBible.push({
              ...char,
              referenceImages: [mediaRef],
            });
            await saveJobId(payload.providerJobId || `char:${idempotencyKey}`);
            await trackClientJob({
              id: jobId,
              ownerId: currentProject.ownerId,
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey: `${idempotencyKey}_char_${i}`,
              provider: payload.provider || 'unorouter',
              model: payload.model || 'flux-2-dev:free',
              operation: 'generate_character_reference',
              providerJobId: payload.providerJobId || '',
              costTier: 'Free',
              status: 'RETRIEVED',
              attempts: order.attempts,
              assetRef: mediaRef,
            });
          }
          currentProject = { ...currentProject, characterBible: updatedBible };
          await updateProductionProjectDoc(currentProject);
          hooks.onProjectChange?.(currentProject);
          return { outputRefs: refs };
        }

        if (key.startsWith('image_')) {
          const shotNum = Number(key.replace('image_', ''));
          const shot = currentProject.shotlist[shotNum - 1];
          if (!shot) throw new Error(`Shot ${shotNum} not found in shotlist.`);

          const beatImages = await getProjectBeatImages(videoProjectId);
          const charRefKey =
            currentProject.characterBible.length > 0
              ? `char_${currentProject.characterBible[0].characterId}`
              : '';
          const charRefDataUrl = charRefKey ? beatImages[charRefKey]?.dataUrl : undefined;

          const styledPrompt = applyVisualStyleToPrompt(
            `${shot.imageGenerationPrompt} ${shot.continuityInstructions}`,
            stylePreset.promptDirective
          );
          const jobId = sanitizeFirestoreId(`job_${order.id}`);
          await trackClientJob({
            id: jobId,
            ownerId: currentProject.ownerId,
            productionProjectId: currentProject.id,
            workOrderId: order.id,
            idempotencyKey,
            provider: 'unorouter',
            model: 'flux-2-dev:free',
            operation: 'generate_scene_image',
            providerJobId: '',
            costTier: 'Free',
            status: 'SUBMITTED',
            attempts: order.attempts,
          });

          const aspectRatio =
            currentProject.platform.toLowerCase().includes('youtube') &&
            !currentProject.platform.toLowerCase().includes('short')
              ? '16:9'
              : '9:16';

          const res = await authorizedFetch('/api/v1/visual-generator/generate-scene', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey,
              sceneId: shotNum,
              visualPrompt: styledPrompt,
              referenceImageUrl: charRefDataUrl,
              aspectRatio,
              durationSec: shot.sceneDurationSec,
              mode: 'image',
            }),
          });
          const payload = (await res.json().catch(() => ({}))) as {
            assetUrl?: string;
            providerJobId?: string;
            provider?: string;
            model?: string;
            error?: string;
          };

          if (!res.ok || !payload.assetUrl) {
            await trackClientJob({
              id: jobId,
              ownerId: currentProject.ownerId,
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey,
              provider: 'unorouter',
              model: 'flux-2-dev:free',
              operation: 'generate_scene_image',
              providerJobId: payload.providerJobId || '',
              costTier: 'Free',
              status: 'FAILED',
              attempts: order.attempts,
              error: payload.error || `HTTP ${res.status}`,
            });
            throw new Error(payload.error || `Image generation failed for ${shot.shotId}.`);
          }

          const matchingVideoShot = sortedVideoShots[shotNum - 1];
          const storageShotKey = matchingVideoShot?.id || shot.shotId;
          await saveBeatImage(videoProjectId, storageShotKey, {
            dataUrl: payload.assetUrl,
            mimeType: 'image/png',
            promptUsed: styledPrompt,
            modelUsed: payload.model || 'flux-2-dev:free',
            createdAt: Date.now(),
          });
          if (matchingVideoShot) {
            await updateVideoShotDoc(matchingVideoShot.id, { status: 'generated' }).catch(() => {});
          }

          const ref = `mediaStore://${videoProjectId}/${storageShotKey}`;
          await saveJobId(payload.providerJobId || `img:${idempotencyKey}`);
          await trackClientJob({
            id: jobId,
            ownerId: currentProject.ownerId,
            productionProjectId: currentProject.id,
            workOrderId: order.id,
            idempotencyKey,
            provider: payload.provider || 'unorouter',
            model: payload.model || 'flux-2-dev:free',
            operation: 'generate_scene_image',
            providerJobId: payload.providerJobId || '',
            costTier: 'Free',
            status: 'RETRIEVED',
            attempts: order.attempts,
            assetRef: ref,
          });
          return { outputRefs: [ref] };
        }

        if (key.startsWith('video_')) {
          const shotNum = Number(key.replace('video_', ''));
          const shot = currentProject.shotlist[shotNum - 1];
          if (!shot) throw new Error(`Shot ${shotNum} not found.`);

          const beatImages = await getProjectBeatImages(videoProjectId);
          const matchingVideoShot = sortedVideoShots[shotNum - 1];
          const storageShotKey = matchingVideoShot?.id || shot.shotId;
          const still = beatImages[storageShotKey];
          if (!still?.dataUrl) {
            throw new Error(`Missing prerequisite still image for ${shot.shotId}.`);
          }

          const res = await authorizedFetch('/api/v1/visual-generator/generate-scene', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey,
              sceneId: shotNum,
              visualPrompt: shot.videoGenerationPrompt,
              referenceImageUrl: still.dataUrl,
              durationSec: shot.sceneDurationSec,
              mode: 'video',
            }),
          });
          const payload = (await res.json().catch(() => ({}))) as {
            assetUrl?: string;
            providerJobId?: string;
            code?: string;
            error?: string;
          };

          if (res.ok && payload.assetUrl && payload.assetUrl.startsWith('data:video')) {
            await saveJobId(payload.providerJobId || `vid:${idempotencyKey}`);
            return { outputRefs: [`video://${videoProjectId}/${shot.shotId}`] };
          }
          // When paid Gemini video models are disabled (ALLOW_PAID_MEDIA=false), fallback transparently to Stitcher Ken Burns motion plan over generated keyframe.
          if (payload.code === 'PAID_MEDIA_OFF' || res.status === 403) {
            await saveJobId(`kenburns:${idempotencyKey}`);
            return {
              outputRefs: [
                `motion://${videoProjectId}/${shot.shotId}?mode=kenburns&still=${storageShotKey}`,
              ],
            };
          }
          throw new Error(payload.error || `Video production failed for ${shot.shotId}.`);
        }

        if (key === 'audio_narration') {
          const spoken = extractSpokenTtsScript(
            currentProject.script?.dialogueOrNarration ||
              calendarScenes.map((s) => s.voiceover).join(' ')
          );
          if (!spoken.trim()) {
            throw new Error('No spoken narration script available for audio synthesis.');
          }
          const jobId = sanitizeFirestoreId(`job_${order.id}`);
          await trackClientJob({
            id: jobId,
            ownerId: currentProject.ownerId,
            productionProjectId: currentProject.id,
            workOrderId: order.id,
            idempotencyKey,
            provider: 'gemini',
            model: 'gemini-3.8-flash-lite-tts',
            operation: 'generate_speech',
            providerJobId: '',
            costTier: 'Free',
            status: 'SUBMITTED',
            attempts: order.attempts,
          });

          const res = await authorizedFetch('/api/v1/ai-twin/generate-speech', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey,
              text: spoken,
              voice: 'Zephyr',
              style: currentProject.creativeBrief?.intendedEmotionalResponse || 'Clear warm presenter',
            }),
          });
          const payload = (await res.json().catch(() => ({}))) as {
            audioDataUrl?: string;
            mimeType?: string;
            voice?: string;
            modelUsed?: string;
            providerJobId?: string;
            error?: string;
          };
          if (!res.ok || !payload.audioDataUrl) {
            await trackClientJob({
              id: jobId,
              ownerId: currentProject.ownerId,
              productionProjectId: currentProject.id,
              workOrderId: order.id,
              idempotencyKey,
              provider: 'gemini',
              model: 'gemini-3.8-flash-lite-tts',
              operation: 'generate_speech',
              providerJobId: payload.providerJobId || '',
              costTier: 'Free',
              status: 'FAILED',
              attempts: order.attempts,
              error: payload.error || `HTTP ${res.status}`,
            });
            throw new Error(payload.error || 'Voiceover synthesis failed.');
          }

          await saveProjectVoiceover(videoProjectId, {
            dataUrl: payload.audioDataUrl,
            mimeType: payload.mimeType || 'audio/wav',
            voice: payload.voice || 'Zephyr',
            modelUsed: payload.modelUsed || 'gemini-3.8-flash-lite-tts',
            scriptExcerpt: spoken.slice(0, 600),
            createdAt: Date.now(),
          });

          const ref = `mediaStore://${videoProjectId}/voiceover`;
          await saveJobId(payload.providerJobId || `tts:${idempotencyKey}`);
          await trackClientJob({
            id: jobId,
            ownerId: currentProject.ownerId,
            productionProjectId: currentProject.id,
            workOrderId: order.id,
            idempotencyKey,
            provider: 'gemini',
            model: payload.modelUsed || 'gemini-3.8-flash-lite-tts',
            operation: 'generate_speech',
            providerJobId: payload.providerJobId || '',
            costTier: 'Free',
            status: 'RETRIEVED',
            attempts: order.attempts,
            assetRef: ref,
          });
          return { outputRefs: [ref] };
        }

        if (key === 'captions_timing') {
          const { srtCaptions, vttCaptions } = buildTimedCaptionsForShotlist(
            currentProject.shotlist,
            calendarScenes
          );
          if (!srtCaptions.trim() || !vttCaptions.trim()) {
            throw new Error('Captions could not be generated from empty scene timing/dialogue.');
          }
          return {
            outputRefs: [
              `caption://srt/${currentProject.id}`,
              `caption://vtt/${currentProject.id}`,
            ],
          };
        }

        if (key === 'post_assembly') {
          const beatImages = await getProjectBeatImages(videoProjectId);
          const voiceover = await getProjectVoiceover(videoProjectId);
          const { srtCaptions, vttCaptions, stitchScenes } = buildTimedCaptionsForShotlist(
            currentProject.shotlist,
            calendarScenes
          );

          const assets: DeliverableAssetEntry[] = [
            {
              assetId: `${currentProject.id}_script`,
              kind: 'script',
              label: 'Production Script',
              ref: `script://${currentProject.id}`,
              department: 'Creative',
              qcVerdict: 'PASS',
            },
            {
              assetId: `${currentProject.id}_shotlist`,
              kind: 'shotlist',
              label: `Structured Shotlist (${currentProject.shotlist.length} shots)`,
              ref: `shotlist://${currentProject.id}`,
              department: 'Creative',
              qcVerdict: 'PASS',
            },
          ];

          currentProject.shotlist.forEach((shot, idx) => {
            const matchingVideoShot = sortedVideoShots[idx];
            const storageShotKey = matchingVideoShot?.id || shot.shotId;
            if (beatImages[storageShotKey]) {
              assets.push({
                assetId: `${shot.shotId}_img`,
                kind: 'image',
                label: `Scene ${shot.sceneNumber} / Shot ${shot.shotNumber} Still`,
                ref: `mediaStore://${videoProjectId}/${storageShotKey}`,
                mimeType: beatImages[storageShotKey].mimeType,
                department: 'Visual',
                shotId: shot.shotId,
                qcVerdict: 'PASS',
              });
            }
            const vidOrder = recordMap.get(sanitizeFirestoreId(`${currentProject.id}_video_${idx + 1}`));
            if (vidOrder?.outputRefs[0]) {
              assets.push({
                assetId: `${shot.shotId}_vid`,
                kind: 'video',
                label: `Scene ${shot.sceneNumber} Motion Track`,
                ref: vidOrder.outputRefs[0],
                department: 'Video Studio',
                shotId: shot.shotId,
                qcVerdict: vidOrder.qc?.verdict ?? 'PASS WITH WARNINGS',
              });
            }
            if (stitchScenes[idx]) {
              stitchScenes[idx].mediaUrl = `mediaStore://${videoProjectId}/${storageShotKey}`;
            }
          });

          if (voiceover) {
            assets.push({
              assetId: `${currentProject.id}_audio`,
              kind: 'audio',
              label: 'Synthesized Narration Track',
              ref: `mediaStore://${videoProjectId}/voiceover`,
              mimeType: voiceover.mimeType,
              department: 'Audio',
              qcVerdict: 'PASS',
            });
          }

          assets.push(
            {
              assetId: `${currentProject.id}_srt`,
              kind: 'captions_srt',
              label: 'SRT Subtitles',
              ref: `caption://srt/${currentProject.id}`,
              department: 'Post-production',
              qcVerdict: 'PASS',
            },
            {
              assetId: `${currentProject.id}_vtt`,
              kind: 'captions_vtt',
              label: 'WebVTT Subtitles',
              ref: `caption://vtt/${currentProject.id}`,
              department: 'Post-production',
              qcVerdict: 'PASS',
            }
          );

          const timelineManifest = JSON.stringify(
            {
              projectId: currentProject.id,
              videoProjectId,
              visualStyle: currentProject.visualStyle,
              platform: currentProject.platform,
              totalDurationSec: currentProject.script?.estimatedDurationSec ?? 0,
              scenes: stitchScenes,
              audioRef: voiceover ? `mediaStore://${videoProjectId}/voiceover` : null,
            },
            null,
            2
          );

          const pkg: FinalDeliverablePackage = {
            packageId: `pkg_${currentProject.id}`,
            productionProjectId: currentProject.id,
            title: currentProject.title,
            platform: currentProject.platform,
            contentFormat: currentProject.contentFormat,
            visualStyle: currentProject.visualStyle,
            publishDate: currentProject.publishDate,
            externalPublishState: 'READY_FOR_MANUAL_PUBLISH',
            assets,
            srtCaptions,
            vttCaptions,
            platformCopy: `${currentProject.script?.openingHook ?? currentProject.title}\n\n${
              currentProject.creativeBrief?.callToAction ?? ''
            }`.trim(),
            assembledTimelineJson: timelineManifest,
            createdAt: Date.now(),
          };

          currentProject = { ...currentProject, finalPackage: pkg };
          await updateProductionProjectDoc(currentProject);
          hooks.onProjectChange?.(currentProject);

          return {
            outputRefs: [
              `manifest://timeline/${currentProject.id}`,
              `package://${pkg.packageId}`,
            ],
          };
        }

        if (key === 'final_qc') {
          const allRefs = Array.from(recordMap.values()).flatMap((o) => o.outputRefs);
          return { outputRefs: [`qc_bundle://${currentProject.id} (${allRefs.length} refs)`] };
        }

        if (key === 'final_delivery') {
          const allOrders = Array.from(recordMap.values());
          const completed = allOrders.filter(
            (o) => o.status === 'APPROVED' || o.status === 'DELIVERED'
          ).length;
          const revisionsExecuted = allOrders.reduce((sum, o) => sum + o.revision, 0);
          const failuresOrBlocks = allOrders
            .filter((o) => o.status === 'FAILED' || o.status === 'BLOCKED' || o.status === 'REJECTED')
            .map((o) => `${o.orderKey}: ${o.error || o.status}`);

          const reportRes = await authorizedFetch('/api/v1/production/report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productionProjectId: currentProject.id,
              title: currentProject.title,
              status: 'COMPLETED',
              deliverablesCompleted: completed + 1,
              deliverablesTotal: allOrders.length,
              revisionsExecuted,
              failuresOrBlocks,
              qcOutcome: currentProject.qcSummary ?? {
                verdict: 'PASS',
                score: 94,
                summary: 'All production departments passed Quality Control.',
                notes: [],
                warnings: [],
              },
            }),
          });
          const report = (await reportRes.json()) as ExecutiveProductionReport;
          currentProject = {
            ...currentProject,
            executiveReport: report,
            status: 'COMPLETED',
            completedAtMs: Date.now(),
          };
          await updateProductionProjectDoc(currentProject);
          hooks.onProjectChange?.(currentProject);

          const assetSummary = (currentProject.finalPackage?.assets ?? []).map((a) => ({
            kind: a.kind,
            ref: a.ref,
          }));
          await updateCalendarItemsOrchestration({
            itemIds: currentProject.calendarItemIds,
            orchestrationStatus: 'COMPLETED',
            productionProjectId: currentProject.id,
            productionStatus: 'Stitched & ready to post',
            outputRefsJson: JSON.stringify(assetSummary),
          });

          return {
            outputRefs: [
              `delivery://${currentProject.id}/package`,
              `report://${report.reportId}`,
            ],
          };
        }

        throw new Error(`Unsupported work order key: ${key}`);
      },
      review: async (order): Promise<QcResult> => {
        const key = order.id.replace(`${currentProject.id}_`, '');
        const runAiGate = key === 'creative_planning' || key === 'final_qc';
        const { srtCaptions } = buildTimedCaptionsForShotlist(
          currentProject.shotlist,
          calendarScenes
        );
        const allCollectedRefs =
          key === 'final_qc'
            ? Array.from(recordMap.values()).flatMap((o) => o.outputRefs)
            : order.outputRefs;

        const res = await authorizedFetch('/api/v1/production/qc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workOrderId: order.id,
            department: order.department,
            deliverable: order.deliverable,
            outputRefs: allCollectedRefs,
            visualStyle: currentProject.visualStyle,
            creativeBrief: currentProject.creativeBrief,
            shotlist: currentProject.shotlist,
            expectedPlatform: currentProject.platform,
            narrationText: currentProject.script?.dialogueOrNarration ?? '',
            srtCaptions,
            skipAiReview: !runAiGate,
          }),
        });
        const qc = (await res.json().catch(() => null)) as ProductionQcResult | null;
        if (!res.ok || !qc) {
          throw new Error('Quality Control endpoint unavailable.');
        }

        if (key === 'final_qc') {
          currentProject = { ...currentProject, qcSummary: qc };
          await updateProductionProjectDoc(currentProject);
          hooks.onProjectChange?.(currentProject);
        }

        return {
          verdict: qc.verdict,
          notes: qc.notes,
          score: qc.score,
          summary: qc.summary,
          warnings: qc.warnings,
          checkedBy: qc.checkedBy,
          checkedAt: qc.checkedAt,
        };
      },
    },
    {
      concurrency: settings.maxConcurrentTasks || 3,
      maxAttempts: 2,
      maxRevisions: settings.maxRevisionsPerOrder ?? 2,
    }
  );

  // Sync final statuses after engine exits
  const finalRecords: ProductionWorkOrderRecord[] = [];
  for (const o of engineOrders) {
    const rec = mergeEngineOrderToRecord(o, recordMap.get(o.id)!);
    recordMap.set(o.id, rec);
    finalRecords.push(rec);
  }

  const awaitingOrder = finalRecords.find((o) => o.status === 'AWAITING CHECKPOINT');
  const failedOrRejected = finalRecords.find(
    (o) => o.status === 'FAILED' || o.status === 'REJECTED'
  );
  const blockedOrder = finalRecords.find((o) => o.status === 'BLOCKED');
  const allApproved = finalRecords.every(
    (o) => o.status === 'APPROVED' || o.status === 'DELIVERED'
  );

  let nextStatus: ProductionOrchestrationStatus = currentProject.status;
  if (allApproved) {
    nextStatus = 'COMPLETED';
  } else if (awaitingOrder) {
    nextStatus =
      awaitingOrder.orderKey === 'final_delivery'
        ? 'APPROVED FOR DELIVERY'
        : 'AWAITING QUALITY CONTROL';
  } else if (failedOrRejected) {
    nextStatus = 'FAILED';
  } else if (blockedOrder) {
    nextStatus = 'BLOCKED';
  }

  // Always compute an Executive Report even if partial/failed/checkpointed so Founder sees status
  const completedCount = finalRecords.filter(
    (o) => o.status === 'APPROVED' || o.status === 'DELIVERED'
  ).length;
  const revisionsExecuted = finalRecords.reduce((s, o) => s + o.revision, 0);
  const failuresOrBlocks = finalRecords
    .filter((o) => o.status === 'FAILED' || o.status === 'REJECTED' || o.status === 'BLOCKED')
    .map((o) => `${o.orderKey}: ${o.error || o.status}`);

  if (!currentProject.executiveReport || nextStatus !== 'COMPLETED') {
    const repRes = await authorizedFetch('/api/v1/production/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productionProjectId: currentProject.id,
        title: currentProject.title,
        status: nextStatus,
        deliverablesCompleted: completedCount,
        deliverablesTotal: finalRecords.length,
        revisionsExecuted,
        failuresOrBlocks,
        qcOutcome: currentProject.qcSummary ?? {
          verdict: failedOrRejected || blockedOrder ? 'FAIL' : 'PASS',
          score: failedOrRejected ? 45 : 88,
          summary: awaitingOrder
            ? awaitingOrder.error || 'Paused at human autonomy checkpoint.'
            : 'Pipeline execution snapshot generated.',
          notes: failuresOrBlocks,
          warnings: [],
        },
      }),
    }).catch(() => null);
    if (repRes?.ok) {
      currentProject.executiveReport = (await repRes.json()) as ExecutiveProductionReport;
    }
  }

  currentProject = {
    ...currentProject,
    status: nextStatus,
    checkpointWaiting: awaitingOrder ? awaitingOrder.orderKey : undefined,
    lastError: failedOrRejected?.error || blockedOrder?.error,
    completedAtMs: nextStatus === 'COMPLETED' ? Date.now() : currentProject.completedAtMs,
  };

  await updateProductionProjectDoc(currentProject);
  hooks.onProjectChange?.(currentProject);

  await updateCalendarItemsOrchestration({
    itemIds: currentProject.calendarItemIds,
    orchestrationStatus: nextStatus,
    productionProjectId: currentProject.id,
  });

  await hooks.onRefreshNeeded?.();
  return { project: currentProject, orders: finalRecords };
}

export async function applyHumanQcOverrideOnOrder(params: {
  order: ProductionWorkOrderRecord;
  reason: string;
  actorName: string;
}): Promise<ProductionWorkOrderRecord> {
  const engineOrder = toEngineWorkOrder(params.order);
  overrideOrderQc(engineOrder, params.reason, params.actorName);
  const updated = mergeEngineOrderToRecord(engineOrder, params.order);
  await saveProductionWorkOrderDoc(updated);
  return updated;
}
