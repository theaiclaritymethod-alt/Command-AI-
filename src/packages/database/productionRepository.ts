import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AutonomyCheckpointSettings,
  CharacterBibleEntry,
  CreativeBrief,
  ExecutiveProductionReport,
  FinalDeliverablePackage,
  ProductionApiJobRecord,
  ProductionApiJobStatus,
  ProductionOrchestrationStatus,
  ProductionOrderStatus,
  ProductionProjectRecord,
  ProductionQcResult,
  ProductionScript,
  ProductionSkillId,
  ProductionWorkOrderRecord,
  ShotlistItem,
} from '../shared/types.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export const DEFAULT_AUTONOMY_SETTINGS: Omit<AutonomyCheckpointSettings, 'ownerId' | 'updatedAt'> = {
  requireInitialCreativeDirection: false,
  requireBriefChangesApproval: true,
  requireExpensiveApiApproval: true,
  requireFinalPublicationApproval: true,
  requireCriticalQcOverride: true,
  defaultVisualStyle: 'Photorealistic human actors',
  maxConcurrentTasks: 3,
  maxRevisionsPerOrder: 2,
  customSkillsJson: '[]',
};

function toDate(val: unknown): Date | null {
  return val instanceof Timestamp ? val.toDate() : null;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

export async function fetchProductionProjects(uid: string): Promise<ProductionProjectRecord[]> {
  const path = 'production_projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items: ProductionProjectRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        calendarProjectId: String(data.calendarProjectId ?? ''),
        calendarDay: typeof data.calendarDay === 'number' ? data.calendarDay : 1,
        calendarItemIds: safeJsonParse<string[]>(data.calendarItemIdsJson, []),
        title: String(data.title ?? ''),
        theme: String(data.theme ?? ''),
        description: String(data.description ?? ''),
        campaignBrand: typeof data.campaignBrand === 'string' ? data.campaignBrand : '',
        platform: typeof data.platform === 'string' ? data.platform : '',
        contentFormat: typeof data.contentFormat === 'string' ? data.contentFormat : '',
        targetAudience: typeof data.targetAudience === 'string' ? data.targetAudience : '',
        publishDate: typeof data.publishDate === 'string' ? data.publishDate : '',
        visualStyle: String(data.visualStyle ?? 'Photorealistic human actors'),
        outputFormats: typeof data.outputFormats === 'string' ? data.outputFormats : '',
        videoProjectId: typeof data.videoProjectId === 'string' && data.videoProjectId ? data.videoProjectId : undefined,
        status: (String(data.status ?? 'QUEUED FOR PRODUCTION') as ProductionOrchestrationStatus),
        checkpointWaiting: typeof data.checkpointWaiting === 'string' && data.checkpointWaiting ? data.checkpointWaiting : undefined,
        skillsApplied: safeJsonParse<ProductionSkillId[]>(data.skillsAppliedJson, []),
        creativeBrief: safeJsonParse<CreativeBrief | null>(data.creativeBriefJson, null),
        script: safeJsonParse<ProductionScript | null>(data.scriptJson, null),
        characterBible: safeJsonParse<CharacterBibleEntry[]>(data.characterBibleJson, []),
        shotlist: safeJsonParse<ShotlistItem[]>(data.shotlistJson, []),
        finalPackage: safeJsonParse<FinalDeliverablePackage | null>(data.finalPackageJson, null),
        executiveReport: safeJsonParse<ExecutiveProductionReport | null>(data.executiveReportJson, null),
        qcSummary: safeJsonParse<ProductionQcResult | null>(data.qcSummaryJson, null),
        lastError: typeof data.lastError === 'string' && data.lastError ? data.lastError : undefined,
        startedAtMs: typeof data.startedAtMs === 'number' ? data.startedAtMs : undefined,
        completedAtMs: typeof data.completedAtMs === 'number' ? data.completedAtMs : undefined,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
    return items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductionWorkOrders(uid: string): Promise<ProductionWorkOrderRecord[]> {
  const path = 'production_work_orders';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          productionProjectId: String(data.productionProjectId ?? ''),
          orderKey: String(data.orderKey ?? d.id),
          department: String(data.department ?? 'Creative'),
          agent: String(data.agent ?? 'Executive Director'),
          skillId: (typeof data.skillId === 'string' && data.skillId ? data.skillId : 'story_architect') as ProductionSkillId,
          description: String(data.description ?? ''),
          inputs: safeJsonParse<string[]>(data.inputsJson, []),
          deliverable: String(data.deliverable ?? 'asset'),
          dependsOn: safeJsonParse<string[]>(data.dependsOnJson, []),
          priority: typeof data.priority === 'number' ? data.priority : 1,
          status: (String(data.status ?? 'QUEUED') as ProductionOrderStatus),
          outputRefs: safeJsonParse<string[]>(data.outputRefsJson, []),
          previousVersions: safeJsonParse<string[][]>(data.previousVersionsJson, []),
          revision: typeof data.revision === 'number' ? data.revision : 0,
          attempts: typeof data.attempts === 'number' ? data.attempts : 0,
          providerJobId: typeof data.providerJobId === 'string' && data.providerJobId ? data.providerJobId : undefined,
          idempotencyKey: String(data.idempotencyKey ?? d.id),
          error: typeof data.error === 'string' && data.error ? data.error : undefined,
          qc: safeJsonParse<ProductionQcResult | undefined>(data.qcJson, undefined),
          startedAtMs: typeof data.startedAtMs === 'number' ? data.startedAtMs : undefined,
          completedAtMs: typeof data.completedAtMs === 'number' ? data.completedAtMs : undefined,
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => b.priority - a.priority || a.orderKey.localeCompare(b.orderKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductionApiJobs(uid: string): Promise<ProductionApiJobRecord[]> {
  const path = 'production_api_jobs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          productionProjectId: String(data.productionProjectId ?? ''),
          workOrderId: String(data.workOrderId ?? ''),
          idempotencyKey: String(data.idempotencyKey ?? ''),
          provider: String(data.provider ?? ''),
          model: typeof data.model === 'string' ? data.model : '',
          operation: String(data.operation ?? ''),
          providerJobId: typeof data.providerJobId === 'string' ? data.providerJobId : '',
          costTier: (data.costTier === 'Paid' ? 'Paid' : 'Free') as 'Free' | 'Paid',
          status: (String(data.status ?? 'SUBMITTED') as ProductionApiJobStatus),
          attempts: typeof data.attempts === 'number' ? data.attempts : 1,
          assetRef: typeof data.assetRef === 'string' && data.assetRef ? data.assetRef : undefined,
          error: typeof data.error === 'string' && data.error ? data.error : undefined,
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAutonomySettings(uid: string): Promise<AutonomyCheckpointSettings> {
  const path = `production_settings/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'production_settings', uid));
    if (!snap.exists()) {
      return {
        ownerId: uid,
        ...DEFAULT_AUTONOMY_SETTINGS,
        updatedAt: null,
      };
    }
    const data = snap.data();
    return {
      ownerId: uid,
      requireInitialCreativeDirection: Boolean(data.requireInitialCreativeDirection),
      requireBriefChangesApproval: Boolean(data.requireBriefChangesApproval ?? true),
      requireExpensiveApiApproval: Boolean(data.requireExpensiveApiApproval ?? true),
      requireFinalPublicationApproval: Boolean(data.requireFinalPublicationApproval ?? true),
      requireCriticalQcOverride: Boolean(data.requireCriticalQcOverride ?? true),
      defaultVisualStyle: String(data.defaultVisualStyle ?? DEFAULT_AUTONOMY_SETTINGS.defaultVisualStyle),
      maxConcurrentTasks: typeof data.maxConcurrentTasks === 'number' ? data.maxConcurrentTasks : 3,
      maxRevisionsPerOrder: typeof data.maxRevisionsPerOrder === 'number' ? data.maxRevisionsPerOrder : 2,
      customSkillsJson: typeof data.customSkillsJson === 'string' ? data.customSkillsJson : '[]',
      updatedAt: toDate(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAutonomySettingsDoc(
  uid: string,
  settings: Omit<AutonomyCheckpointSettings, 'ownerId' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'production_settings', uid);
  try {
    const payload = {
      ownerId: uid,
      requireInitialCreativeDirection: Boolean(settings.requireInitialCreativeDirection),
      requireBriefChangesApproval: Boolean(settings.requireBriefChangesApproval),
      requireExpensiveApiApproval: Boolean(settings.requireExpensiveApiApproval),
      requireFinalPublicationApproval: Boolean(settings.requireFinalPublicationApproval),
      requireCriticalQcOverride: Boolean(settings.requireCriticalQcOverride),
      defaultVisualStyle: settings.defaultVisualStyle.trim().slice(0, 240) || 'Photorealistic human actors',
      maxConcurrentTasks: Math.min(10, Math.max(1, Math.round(settings.maxConcurrentTasks || 3))),
      maxRevisionsPerOrder: Math.min(10, Math.max(0, Math.round(settings.maxRevisionsPerOrder ?? 2))),
      customSkillsJson: (settings.customSkillsJson || '[]').slice(0, 12000),
      updatedAt: serverTimestamp(),
    };
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        requireInitialCreativeDirection: payload.requireInitialCreativeDirection,
        requireBriefChangesApproval: payload.requireBriefChangesApproval,
        requireExpensiveApiApproval: payload.requireExpensiveApiApproval,
        requireFinalPublicationApproval: payload.requireFinalPublicationApproval,
        requireCriticalQcOverride: payload.requireCriticalQcOverride,
        defaultVisualStyle: payload.defaultVisualStyle,
        maxConcurrentTasks: payload.maxConcurrentTasks,
        maxRevisionsPerOrder: payload.maxRevisionsPerOrder,
        customSkillsJson: payload.customSkillsJson,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `production_settings/${uid}`);
  }
}

function serializeProjectPayload(project: ProductionProjectRecord): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: project.ownerId,
    calendarProjectId: sanitizeFirestoreId(project.calendarProjectId),
    calendarDay: Math.min(365, Math.max(1, Math.round(project.calendarDay))),
    calendarItemIdsJson: JSON.stringify(project.calendarItemIds).slice(0, 4000),
    title: project.title.trim().slice(0, 200) || 'Production Project',
    theme: project.theme.trim().slice(0, 240),
    description: project.description.trim().slice(0, 2000),
    visualStyle: project.visualStyle.trim().slice(0, 240) || 'Photorealistic human actors',
    status: project.status,
  };
  if (project.campaignBrand) payload.campaignBrand = project.campaignBrand.slice(0, 160);
  if (project.platform) payload.platform = project.platform.slice(0, 120);
  if (project.contentFormat) payload.contentFormat = project.contentFormat.slice(0, 120);
  if (project.targetAudience) payload.targetAudience = project.targetAudience.slice(0, 300);
  if (project.publishDate) payload.publishDate = project.publishDate.slice(0, 60);
  if (project.outputFormats) payload.outputFormats = project.outputFormats.slice(0, 400);
  if (project.videoProjectId) payload.videoProjectId = sanitizeFirestoreId(project.videoProjectId);
  if (project.checkpointWaiting !== undefined) {
    payload.checkpointWaiting = project.checkpointWaiting.slice(0, 120);
  }
  if (project.skillsApplied?.length) {
    payload.skillsAppliedJson = JSON.stringify(project.skillsApplied).slice(0, 2000);
  }
  if (project.creativeBrief) {
    payload.creativeBriefJson = JSON.stringify(project.creativeBrief).slice(0, 16000);
  }
  if (project.script) {
    payload.scriptJson = JSON.stringify(project.script).slice(0, 24000);
  }
  if (project.characterBible?.length) {
    payload.characterBibleJson = JSON.stringify(project.characterBible).slice(0, 16000);
  }
  if (project.shotlist?.length) {
    payload.shotlistJson = JSON.stringify(project.shotlist).slice(0, 50000);
  }
  if (project.finalPackage) {
    payload.finalPackageJson = JSON.stringify(project.finalPackage).slice(0, 40000);
  }
  if (project.executiveReport) {
    payload.executiveReportJson = JSON.stringify(project.executiveReport).slice(0, 20000);
  }
  if (project.qcSummary) {
    payload.qcSummaryJson = JSON.stringify(project.qcSummary).slice(0, 8000);
  }
  if (project.lastError !== undefined) payload.lastError = project.lastError.slice(0, 1000);
  if (typeof project.startedAtMs === 'number') payload.startedAtMs = project.startedAtMs;
  if (typeof project.completedAtMs === 'number') payload.completedAtMs = project.completedAtMs;
  return payload;
}

function serializeWorkOrderPayload(order: ProductionWorkOrderRecord): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: order.ownerId,
    productionProjectId: sanitizeFirestoreId(order.productionProjectId),
    orderKey: sanitizeFirestoreId(order.orderKey),
    department: order.department.slice(0, 100),
    agent: order.agent.slice(0, 120),
    skillId: (order.skillId || 'story_architect').slice(0, 80),
    description: order.description.slice(0, 1000),
    inputsJson: JSON.stringify(order.inputs ?? []).slice(0, 8000),
    deliverable: order.deliverable.slice(0, 120),
    dependsOnJson: JSON.stringify(order.dependsOn ?? []).slice(0, 2000),
    priority: Math.min(100, Math.max(0, Math.round(order.priority))),
    status: order.status,
    outputRefsJson: JSON.stringify(order.outputRefs ?? []).slice(0, 12000),
    previousVersionsJson: JSON.stringify(order.previousVersions ?? []).slice(0, 16000),
    revision: Math.min(20, Math.max(0, Math.round(order.revision))),
    attempts: Math.min(20, Math.max(0, Math.round(order.attempts))),
    idempotencyKey: order.idempotencyKey.slice(0, 200),
  };
  if (order.providerJobId) payload.providerJobId = order.providerJobId.slice(0, 200);
  if (order.error !== undefined) payload.error = order.error.slice(0, 1500);
  if (order.qc) payload.qcJson = JSON.stringify(order.qc).slice(0, 8000);
  if (typeof order.startedAtMs === 'number') payload.startedAtMs = order.startedAtMs;
  if (typeof order.completedAtMs === 'number') payload.completedAtMs = order.completedAtMs;
  return payload;
}

export async function createProductionProjectWithOrders(params: {
  project: ProductionProjectRecord;
  orders: ProductionWorkOrderRecord[];
  actorName: string;
}): Promise<void> {
  const { project, orders, actorName } = params;
  const projectId = sanitizeFirestoreId(project.id);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'production_projects', projectId), {
      ...serializeProjectPayload(project),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    orders.forEach((order) => {
      const orderId = sanitizeFirestoreId(order.id);
      batch.set(doc(db, 'production_work_orders', orderId), {
        ...serializeWorkOrderPayload(order),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    const logId = sanitizeFirestoreId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: project.ownerId,
      action: 'Production Project Created',
      entityType: 'production_project',
      entityId: projectId,
      description: `Created production project "${project.title.slice(0, 100)}" with ${orders.length} work orders.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `production_projects/${projectId}`);
  }
}

export async function updateProductionProjectDoc(project: ProductionProjectRecord): Promise<void> {
  const projectId = sanitizeFirestoreId(project.id);
  try {
    const payload = serializeProjectPayload(project);
    delete payload.ownerId;
    delete payload.calendarProjectId;
    delete payload.calendarDay;
    await updateDoc(doc(db, 'production_projects', projectId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `production_projects/${projectId}`);
  }
}

export async function saveProductionWorkOrderDoc(order: ProductionWorkOrderRecord): Promise<void> {
  const orderId = sanitizeFirestoreId(order.id);
  try {
    const payload = serializeWorkOrderPayload(order);
    delete payload.ownerId;
    delete payload.productionProjectId;
    delete payload.orderKey;
    await updateDoc(doc(db, 'production_work_orders', orderId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `production_work_orders/${orderId}`);
  }
}

export async function upsertProductionApiJobDoc(job: Omit<ProductionApiJobRecord, 'createdAt' | 'updatedAt'>): Promise<void> {
  const jobId = sanitizeFirestoreId(job.id);
  const ref = doc(db, 'production_api_jobs', jobId);
  try {
    const existing = await getDoc(ref);
    const mutable = {
      provider: job.provider.slice(0, 64),
      model: (job.model || '').slice(0, 160),
      operation: job.operation.slice(0, 80),
      providerJobId: (job.providerJobId || '').slice(0, 200),
      costTier: job.costTier,
      status: job.status,
      attempts: Math.min(50, Math.max(0, Math.round(job.attempts || 1))),
      ...(job.assetRef ? { assetRef: job.assetRef.slice(0, 500) } : {}),
      ...(job.error ? { error: job.error.slice(0, 1000) } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: job.ownerId,
        productionProjectId: sanitizeFirestoreId(job.productionProjectId),
        workOrderId: sanitizeFirestoreId(job.workOrderId),
        idempotencyKey: job.idempotencyKey.slice(0, 200),
        ...mutable,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `production_api_jobs/${jobId}`);
  }
}

export async function deleteProductionProjectCascade(params: {
  uid: string;
  projectId: string;
  workOrderIds: string[];
  apiJobIds: string[];
  actorName: string;
}): Promise<void> {
  const { uid, projectId, workOrderIds, apiJobIds, actorName } = params;
  try {
    const batch = writeBatch(db);
    workOrderIds.forEach((id) => batch.delete(doc(db, 'production_work_orders', sanitizeFirestoreId(id))));
    apiJobIds.forEach((id) => batch.delete(doc(db, 'production_api_jobs', sanitizeFirestoreId(id))));
    batch.delete(doc(db, 'production_projects', sanitizeFirestoreId(projectId)));
    const logId = sanitizeFirestoreId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Production Project Deleted',
      entityType: 'production_project',
      entityId: projectId,
      description: `Removed production project ${projectId} and ${workOrderIds.length} work order(s).`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `production_projects/${projectId}`);
  }
}
