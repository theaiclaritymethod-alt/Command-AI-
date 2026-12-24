/**
 * Production engine: work orders, dependencies, QC and recovery.
 * Pure logic. Storage, AI workers and QC are injected, so it can run in the
 * browser today and on the server later without changes.
 */
export type OrderStatus =
  | 'QUEUED'
  | 'ASSIGNED'
  | 'IN PROGRESS'
  | 'SUBMITTED'
  | 'QC REVIEW'
  | 'APPROVED'
  | 'DELIVERED'
  | 'BLOCKED'
  | 'FAILED'
  | 'REJECTED'
  | 'REVISION REQUIRED'
  | 'AWAITING CHECKPOINT';

export type QcVerdict = 'PASS' | 'PASS WITH WARNINGS' | 'FAIL';

export interface QcResult {
  verdict: QcVerdict;
  notes: string[];
  score?: number;
  summary?: string;
  warnings?: string[];
  overriddenByHuman?: boolean;
  overrideReason?: string;
  checkedBy?: string;
  checkedAt?: number;
}

export interface WorkOrder {
  id: string;
  projectId: string;
  department: string;
  agent: string;
  skillId?: string;
  description: string;
  inputs: string[];
  deliverable: string;
  dependsOn: string[];
  priority: number;
  status: OrderStatus;
  createdAt: number;
  completedAt?: number;
  outputRefs: string[];
  previousVersions: string[][];
  revision: number;
  attempts: number;
  /** Set once a provider accepts a job, so a restart polls it instead of paying twice. */
  providerJobId?: string;
  checkpointReason?: string;
  error?: string;
  qc?: QcResult;
}

export interface WorkResult {
  /** Stored assets. Empty means nothing was produced, whatever the API said. */
  outputRefs: string[];
}

export interface EngineDeps {
  execute(order: WorkOrder, idempotencyKey: string, saveJobId: (id: string) => Promise<void>): Promise<WorkResult>;
  review(order: WorkOrder): Promise<QcResult>;
  save(order: WorkOrder): Promise<void>;
  shouldPauseBefore?: (order: WorkOrder, orders: WorkOrder[]) => Promise<string | null> | string | null;
  shouldStop?: () => boolean;
  now?: () => number;
}

export interface EngineOptions {
  concurrency?: number;
  maxAttempts?: number;
  maxRevisions?: number;
}

const DONE: OrderStatus[] = ['APPROVED', 'DELIVERED'];
const DEAD: OrderStatus[] = ['FAILED', 'REJECTED', 'BLOCKED'];
const RUNNABLE: OrderStatus[] = ['QUEUED', 'REVISION REQUIRED'];

export function validatePlan(orders: WorkOrder[]): void {
  const byId = new Map(orders.map((o) => [o.id, o]));
  if (byId.size !== orders.length) throw new Error('Work order IDs must be unique.');
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string) => {
    const order = byId.get(id);
    if (!order) throw new Error(`Unknown dependency: ${id}`);
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'visiting') throw new Error(`Circular dependency at ${id}`);
    state.set(id, 'visiting');
    order.dependsOn.forEach(visit);
    state.set(id, 'done');
  };
  orders.forEach((o) => visit(o.id));
}

/** After a crash or closed tab, puts interrupted orders back in a safe state. */
export function recover(orders: WorkOrder[]): void {
  for (const o of orders) {
    if (o.status === 'ASSIGNED' || o.status === 'IN PROGRESS') o.status = 'QUEUED';
    // Output already exists, so only the check needs repeating.
    else if (o.status === 'QC REVIEW') o.status = 'SUBMITTED';
  }
}

/**
 * Selectively resets failed/rejected orders and any downstream BLOCKED dependents
 * back to QUEUED without touching already APPROVED or DELIVERED work orders.
 */
export function requeueFailedAndBlocked(orders: WorkOrder[], targetIds?: string[]): WorkOrder[] {
  const targetSet = targetIds && targetIds.length > 0 ? new Set(targetIds) : null;
  const resetIds = new Set<string>();

  for (const o of orders) {
    if (DONE.includes(o.status)) continue;
    const isFailedLike = o.status === 'FAILED' || o.status === 'REJECTED';
    if (targetSet ? targetSet.has(o.id) : isFailedLike) {
      o.status = 'QUEUED';
      o.attempts = 0;
      o.error = undefined;
      o.checkpointReason = undefined;
      resetIds.add(o.id);
    }
  }

  const byId = new Map(orders.map((o) => [o.id, o]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const o of orders) {
      if (DONE.includes(o.status) || resetIds.has(o.id)) continue;
      if (
        o.status === 'BLOCKED' &&
        o.dependsOn.every((dep) => {
          const parent = byId.get(dep);
          return parent && !DEAD.includes(parent.status);
        })
      ) {
        o.status = 'QUEUED';
        o.attempts = 0;
        o.error = undefined;
        resetIds.add(o.id);
        changed = true;
      }
    }
  }

  return orders;
}

export function approveCheckpointOrders(orders: WorkOrder[], targetIds?: string[]): WorkOrder[] {
  const targetSet = targetIds && targetIds.length > 0 ? new Set(targetIds) : null;
  for (const o of orders) {
    if (o.status === 'AWAITING CHECKPOINT' && (!targetSet || targetSet.has(o.id))) {
      o.status = 'QUEUED';
      o.checkpointReason = undefined;
      o.error = undefined;
    }
  }
  return orders;
}

export function overrideOrderQc(order: WorkOrder, reason: string, actor = 'Founder'): WorkOrder {
  if (order.outputRefs.length === 0) {
    throw new Error('Cannot override QC when no deliverable output reference exists.');
  }
  order.qc = {
    verdict: 'PASS WITH WARNINGS',
    score: order.qc?.score ?? 70,
    summary: `Approved via authorized human QC override: ${reason}`,
    notes: [...(order.qc?.notes ?? []), `Human QC override (${actor}): ${reason}`],
    warnings: [...(order.qc?.warnings ?? []), `QC overridden by ${actor}: ${reason}`],
    overriddenByHuman: true,
    overrideReason: reason,
    checkedBy: actor,
    checkedAt: Date.now(),
  };
  order.error = undefined;
  order.status = 'APPROVED';
  order.completedAt = Date.now();
  return order;
}

export async function runProject(
  orders: WorkOrder[],
  deps: EngineDeps,
  options: EngineOptions = {}
): Promise<WorkOrder[]> {
  const { concurrency = 3, maxAttempts = 2, maxRevisions = 2 } = options;
  const now = deps.now ?? Date.now;
  validatePlan(orders);
  recover(orders);
  const byId = new Map(orders.map((o) => [o.id, o]));
  const running = new Map<string, Promise<void>>();

  const set = async (o: WorkOrder, status: OrderStatus) => {
    o.status = status;
    await deps.save(o);
  };

  const check = async (o: WorkOrder) => {
    await set(o, 'QC REVIEW');
    try {
      o.qc = await deps.review(o);
    } catch (err) {
      // No verdict is not a pass.
      o.error = `QC could not run: ${(err as Error).message}`;
      return set(o, 'BLOCKED');
    }
    if (o.qc.verdict !== 'FAIL') {
      o.completedAt = now();
      o.error = undefined;
      return set(o, 'APPROVED');
    }
    if (o.revision >= maxRevisions) return set(o, 'REJECTED');
    o.previousVersions.push(o.outputRefs);
    o.outputRefs = [];
    o.providerJobId = undefined;
    o.revision += 1;
    o.attempts = 0;
    return set(o, 'REVISION REQUIRED');
  };

  const work = async (o: WorkOrder) => {
    if (o.status === 'SUBMITTED') return check(o);
    if (deps.shouldPauseBefore) {
      const pauseReason = await deps.shouldPauseBefore(o, orders);
      if (pauseReason) {
        o.checkpointReason = pauseReason;
        return set(o, 'AWAITING CHECKPOINT');
      }
    }
    await set(o, 'ASSIGNED');
    o.attempts += 1;
    await set(o, 'IN PROGRESS');
    try {
      const result = await deps.execute(o, `${o.id}:r${o.revision}`, async (jobId) => {
        o.providerJobId = jobId;
        await deps.save(o);
      });
      if (result.outputRefs.length === 0) throw new Error('No deliverable was produced.');
      o.outputRefs = result.outputRefs;
      await set(o, 'SUBMITTED');
    } catch (err) {
      o.error = (err as Error).message;
      return set(o, o.attempts < maxAttempts ? (o.revision > 0 ? 'REVISION REQUIRED' : 'QUEUED') : 'FAILED');
    }
    return check(o);
  };

  for (;;) {
    let blockedChanged = true;
    while (blockedChanged) {
      blockedChanged = false;
      for (const o of orders) {
        if (running.has(o.id)) continue;
        const needs = o.dependsOn.map((id) => byId.get(id)!);
        const dead = needs.find((n) => DEAD.includes(n.status));
        if (dead && RUNNABLE.includes(o.status)) {
          o.error = `Waiting on ${dead.id} (${dead.status}).`;
          await set(o, 'BLOCKED');
          blockedChanged = true;
        }
      }
    }
    if (!deps.shouldStop?.()) {
      const ready = orders
        .filter((o) => !running.has(o.id))
        .filter((o) => o.status === 'SUBMITTED' ||
          (RUNNABLE.includes(o.status) && o.dependsOn.every((id) => DONE.includes(byId.get(id)!.status))))
        .sort((a, b) => b.priority - a.priority);
      for (const o of ready.slice(0, Math.max(0, concurrency - running.size))) {
        running.set(o.id, work(o).finally(() => running.delete(o.id)));
      }
    }
    if (running.size === 0) return orders;
    await Promise.race(running.values());
  }
}
