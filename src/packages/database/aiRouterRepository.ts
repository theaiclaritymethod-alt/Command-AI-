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
  AiCostTier,
  AiProviderId,
  AiRouterConfigRecord,
  AiRunRecord,
  AiTaskCategory,
} from '../shared/types.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export const DEFAULT_AI_ROUTER_CONFIG: Omit<AiRouterConfigRecord, 'ownerId' | 'updatedAt'> = {
  defaultFreeProvider: 'unorouter',
  defaultFreeModel: 'deepseek/deepseek-chat:free',
  defaultHeavyProvider: 'gemini',
  defaultHeavyModel: 'gemini-4-neon',
  defaultAudioModel: 'eleven_flash_v2_5',
  allowPaidFallback: false,
  dailyPaidCap: 20,
  customModelsJson: '[]',
};

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  return null;
}

function makeDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

export function countTodaysPaidRuns(runs: AiRunRecord[]): number {
  const todayUtc = new Date().toISOString().slice(0, 10);
  return runs.filter((run) => {
    if (run.tier !== 'Paid') return false;
    if (!run.createdAt) return false;
    return run.createdAt.toISOString().slice(0, 10) === todayUtc;
  }).length;
}

export async function fetchAiRouterConfig(uid: string): Promise<AiRouterConfigRecord> {
  const path = `ai_router_configs/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'ai_router_configs', uid));
    if (!snap.exists()) {
      return {
        ownerId: uid,
        ...DEFAULT_AI_ROUTER_CONFIG,
        updatedAt: null,
      };
    }
    const data = snap.data();
    return {
      ownerId: String(data.ownerId ?? uid),
      defaultFreeProvider:
        (data.defaultFreeProvider as AiProviderId) ??
        DEFAULT_AI_ROUTER_CONFIG.defaultFreeProvider,
      defaultFreeModel: String(
        data.defaultFreeModel ?? DEFAULT_AI_ROUTER_CONFIG.defaultFreeModel
      ),
      defaultHeavyProvider:
        (data.defaultHeavyProvider as AiProviderId) ??
        DEFAULT_AI_ROUTER_CONFIG.defaultHeavyProvider,
      defaultHeavyModel: String(
        data.defaultHeavyModel ?? DEFAULT_AI_ROUTER_CONFIG.defaultHeavyModel
      ),
      defaultAudioModel: String(
        data.defaultAudioModel ?? DEFAULT_AI_ROUTER_CONFIG.defaultAudioModel
      ),
      allowPaidFallback: Boolean(data.allowPaidFallback),
      dailyPaidCap:
        typeof data.dailyPaidCap === 'number'
          ? data.dailyPaidCap
          : DEFAULT_AI_ROUTER_CONFIG.dailyPaidCap,
      customModelsJson: String(data.customModelsJson ?? '[]'),
      updatedAt: toDate(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SaveAiRouterConfigInput {
  defaultFreeProvider: AiProviderId;
  defaultFreeModel: string;
  defaultHeavyProvider: AiProviderId;
  defaultHeavyModel: string;
  defaultAudioModel: string;
  allowPaidFallback: boolean;
  dailyPaidCap: number;
  customModelsJson: string;
}

export async function saveAiRouterConfigDoc(
  uid: string,
  input: SaveAiRouterConfigInput,
  actorName: string
): Promise<void> {
  const configRef = doc(db, 'ai_router_configs', uid);
  const logId = makeDocId('log');

  const payload = {
    ownerId: uid,
    defaultFreeProvider: input.defaultFreeProvider,
    defaultFreeModel: input.defaultFreeModel.trim().slice(0, 160) || 'deepseek/deepseek-chat:free',
    defaultHeavyProvider: input.defaultHeavyProvider,
    defaultHeavyModel: input.defaultHeavyModel.trim().slice(0, 160) || 'gemini-4-neon',
    defaultAudioModel: input.defaultAudioModel.trim().slice(0, 160) || 'eleven_flash_v2_5',
    allowPaidFallback: Boolean(input.allowPaidFallback),
    dailyPaidCap: Math.min(500, Math.max(0, Math.round(Number(input.dailyPaidCap) || 0))),
    customModelsJson: input.customModelsJson.slice(0, 8000),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(configRef);
    if (!existing.exists()) {
      await setDoc(configRef, payload);
    } else {
      await updateDoc(configRef, {
        defaultFreeProvider: payload.defaultFreeProvider,
        defaultFreeModel: payload.defaultFreeModel,
        defaultHeavyProvider: payload.defaultHeavyProvider,
        defaultHeavyModel: payload.defaultHeavyModel,
        defaultAudioModel: payload.defaultAudioModel,
        allowPaidFallback: payload.allowPaidFallback,
        dailyPaidCap: payload.dailyPaidCap,
        customModelsJson: payload.customModelsJson,
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'AI Router Updated',
      entityType: 'ai_router',
      entityId: uid,
      description: `Updated shared AI routing defaults (${payload.defaultFreeProvider}:${payload.defaultFreeModel}, daily paid cap ${payload.dailyPaidCap}).`.slice(
        0,
        500
      ),
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ai_router_configs/${uid}`);
  }
}

export async function fetchAiRuns(uid: string): Promise<AiRunRecord[]> {
  const path = 'ai_runs';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          missionId: String(data.missionId ?? ''),
          taskCategory: (data.taskCategory as AiTaskCategory) ?? 'Strategy & Mission',
          workerRole: String(data.workerRole ?? 'Executive Director'),
          providerId: (data.providerId as AiProviderId) ?? 'unorouter',
          modelId: String(data.modelId ?? ''),
          tier: (data.tier as AiCostTier) ?? 'Free',
          promptSummary: String(data.promptSummary ?? ''),
          outputText: String(data.outputText ?? ''),
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
          rating: typeof data.rating === 'number' ? data.rating : 0,
          notes: String(data.notes ?? ''),
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .slice(0, 60);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateAiRunInput {
  missionId?: string;
  taskCategory: AiTaskCategory;
  workerRole: string;
  providerId: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  promptSummary: string;
  outputText: string;
  latencyMs: number;
  rating?: number;
  notes?: string;
}

export async function createAiRunDoc(
  uid: string,
  input: CreateAiRunInput,
  missionUpdate?: { missionId: string; executiveSummary: string }
): Promise<string> {
  const runId = makeDocId('run');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'ai_runs', runId), {
      ownerId: uid,
      missionId: (input.missionId ?? '').slice(0, 128),
      taskCategory: input.taskCategory,
      workerRole: (input.workerRole.trim() || 'Executive Director').slice(0, 120),
      providerId: input.providerId,
      modelId: (input.modelId.trim() || 'default').slice(0, 160),
      tier: input.tier,
      promptSummary: (input.promptSummary.trim() || 'AI Task').slice(0, 4000),
      outputText: (input.outputText.trim() || 'Completed.').slice(0, 15000),
      latencyMs: Math.min(300000, Math.max(0, Math.round(input.latencyMs || 0))),
      rating: Math.min(5, Math.max(0, Math.round(input.rating ?? 0))),
      notes: (input.notes ?? '').slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (missionUpdate?.missionId) {
      batch.update(doc(db, 'missions', missionUpdate.missionId), {
        executiveSummary: missionUpdate.executiveSummary.slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return runId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ai_runs/${runId}`);
  }
}

export async function rateAiRunDoc(
  runId: string,
  rating: number,
  notes: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'ai_runs', runId), {
      rating: Math.min(5, Math.max(0, Math.round(rating))),
      notes: notes.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ai_runs/${runId}`);
  }
}

export async function deleteAiRunDoc(runId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ai_runs', runId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ai_runs/${runId}`);
  }
}
