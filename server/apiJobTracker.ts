import type { ProductionApiJobStatus } from '../src/packages/shared/types.ts';

export interface TrackedApiJob {
  jobId: string;
  workspaceKey: string;
  productionProjectId: string;
  workOrderId: string;
  idempotencyKey: string;
  provider: string;
  model: string;
  operation: string;
  providerJobId: string;
  costTier: 'Free' | 'Paid';
  status: ProductionApiJobStatus;
  attempts: number;
  assetRef?: string;
  metadata?: Record<string, string | number | boolean>;
  error?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const MAX_CACHE_ENTRIES = 600;
const jobsByScopeKey = new Map<string, TrackedApiJob>();

function scopeKey(workspaceKey: string, idempotencyKey: string): string {
  return `${workspaceKey}::${idempotencyKey}`;
}

function pruneIfNeeded(): void {
  if (jobsByScopeKey.size <= MAX_CACHE_ENTRIES) return;
  const oldestKey = jobsByScopeKey.keys().next().value;
  if (oldestKey) jobsByScopeKey.delete(oldestKey);
}

export function getTrackedApiJob(
  workspaceKey: string,
  idempotencyKey: string
): TrackedApiJob | undefined {
  return jobsByScopeKey.get(scopeKey(workspaceKey, idempotencyKey));
}

export function listTrackedApiJobs(
  workspaceKey: string,
  productionProjectId?: string
): TrackedApiJob[] {
  const out: TrackedApiJob[] = [];
  for (const job of jobsByScopeKey.values()) {
    if (job.workspaceKey !== workspaceKey) continue;
    if (productionProjectId && job.productionProjectId !== productionProjectId) continue;
    out.push(job);
  }
  return out.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function recordApiJobState(params: {
  workspaceKey: string;
  productionProjectId: string;
  workOrderId: string;
  idempotencyKey: string;
  provider: string;
  model: string;
  operation: string;
  costTier: 'Free' | 'Paid';
  status: ProductionApiJobStatus;
  providerJobId?: string;
  assetRef?: string;
  metadata?: Record<string, string | number | boolean>;
  error?: string;
}): TrackedApiJob {
  const key = scopeKey(params.workspaceKey, params.idempotencyKey);
  const existing = jobsByScopeKey.get(key);
  const now = Date.now();
  const jobId = existing?.jobId || `job_${now}_${Math.random().toString(36).slice(2, 8)}`;
  const next: TrackedApiJob = {
    jobId,
    workspaceKey: params.workspaceKey,
    productionProjectId: params.productionProjectId,
    workOrderId: params.workOrderId,
    idempotencyKey: params.idempotencyKey,
    provider: params.provider,
    model: params.model,
    operation: params.operation,
    providerJobId: params.providerJobId ?? existing?.providerJobId ?? jobId,
    costTier: params.costTier,
    status: params.status,
    attempts: (existing?.attempts ?? 0) + (params.status === 'SUBMITTED' ? 1 : 0),
    assetRef: params.assetRef ?? existing?.assetRef,
    metadata: params.metadata ?? existing?.metadata,
    error: params.error,
    createdAtMs: existing?.createdAtMs ?? now,
    updatedAtMs: now,
  };
  jobsByScopeKey.set(key, next);
  pruneIfNeeded();
  return next;
}

/**
 * Guarantees idempotent execution for expensive or external generation calls.
 * If a job for (workspaceKey, idempotencyKey) already retrieved or passed QC with an assetRef,
 * the cached result is returned without firing another provider API request.
 */
export async function executeIdempotentApiJob<T extends { assetRef?: string; providerJobId?: string; model?: string; provider?: string }>(params: {
  workspaceKey: string;
  productionProjectId: string;
  workOrderId: string;
  idempotencyKey: string;
  provider: string;
  model: string;
  operation: string;
  costTier: 'Free' | 'Paid';
  run: (markAccepted: (providerJobId: string) => void) => Promise<T>;
}): Promise<{ deduplicated: boolean; job: TrackedApiJob; result?: T }> {
  const existing = getTrackedApiJob(params.workspaceKey, params.idempotencyKey);
  if (
    existing &&
    (existing.status === 'RETRIEVED' || existing.status === 'QC_PASSED' || existing.status === 'GENERATED') &&
    existing.assetRef
  ) {
    return {
      deduplicated: true,
      job: existing,
    };
  }

  recordApiJobState({
    workspaceKey: params.workspaceKey,
    productionProjectId: params.productionProjectId,
    workOrderId: params.workOrderId,
    idempotencyKey: params.idempotencyKey,
    provider: params.provider,
    model: params.model,
    operation: params.operation,
    costTier: params.costTier,
    status: 'SUBMITTED',
  });

  try {
    const out = await params.run((acceptedId) => {
      recordApiJobState({
        workspaceKey: params.workspaceKey,
        productionProjectId: params.productionProjectId,
        workOrderId: params.workOrderId,
        idempotencyKey: params.idempotencyKey,
        provider: params.provider,
        model: params.model,
        operation: params.operation,
        costTier: params.costTier,
        status: 'ACCEPTED',
        providerJobId: acceptedId,
      });
    });

    if (!out.assetRef || !out.assetRef.trim()) {
      throw new Error('Provider accepted request but did not return a verifiable asset.');
    }

    const generated = recordApiJobState({
      workspaceKey: params.workspaceKey,
      productionProjectId: params.productionProjectId,
      workOrderId: params.workOrderId,
      idempotencyKey: params.idempotencyKey,
      provider: out.provider || params.provider,
      model: out.model || params.model,
      operation: params.operation,
      costTier: params.costTier,
      status: 'GENERATED',
      providerJobId: out.providerJobId,
      assetRef: out.assetRef,
    });

    const retrieved = recordApiJobState({
      workspaceKey: params.workspaceKey,
      productionProjectId: params.productionProjectId,
      workOrderId: params.workOrderId,
      idempotencyKey: params.idempotencyKey,
      provider: generated.provider,
      model: generated.model,
      operation: params.operation,
      costTier: params.costTier,
      status: 'RETRIEVED',
      providerJobId: generated.providerJobId,
      assetRef: out.assetRef,
    });

    return {
      deduplicated: false,
      job: retrieved,
      result: out,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'External API job failed.';
    recordApiJobState({
      workspaceKey: params.workspaceKey,
      productionProjectId: params.productionProjectId,
      workOrderId: params.workOrderId,
      idempotencyKey: params.idempotencyKey,
      provider: params.provider,
      model: params.model,
      operation: params.operation,
      costTier: params.costTier,
      status: 'FAILED',
      error: msg.slice(0, 950),
    });
    throw err;
  }
}

export function clearTrackedApiJobsForTest(): void {
  jobsByScopeKey.clear();
}
