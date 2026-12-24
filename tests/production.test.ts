import test from 'node:test';
import assert from 'node:assert/strict';
import { runProject, validatePlan, type EngineDeps, type WorkOrder } from '../src/packages/production/engine.ts';
import { planFromCalendarDay } from '../src/packages/production/planFromCalendar.ts';

const rows = [1, 2, 3].map((n) => ({
  id: `r${n}`, ownerId: 'u', projectId: 'cal1', day: 2, theme: 'T', scene: `Scene ${n}`, sceneOrder: n,
  scenePurpose: '', imagePrompt: `img ${n}`, animationPrompt: '', voiceover: `line ${n}`, onScreenText: '',
  productionStatus: 'Prompt pack complete – image not generated' as const, notes: '', assetUrl: '',
  createdAt: null, updatedAt: null,
}));
const plan = () => planFromCalendarDay(rows, 1);
const get = (o: WorkOrder[], key: string) => o.find((x) => x.id.endsWith(`d2_${key}`))!;
const deps = (over: Partial<EngineDeps> = {}): EngineDeps => ({
  execute: async (o) => ({ outputRefs: [`asset:${o.id}:r${o.revision}`] }),
  review: async () => ({ verdict: 'PASS', notes: [] }),
  save: async () => {},
  ...over,
});

test('same calendar day gives the same IDs', () => {
  assert.deepEqual(plan().map((o) => o.id), plan().map((o) => o.id));
  assert.equal(plan().length, 8);
});

test('full project runs in dependency order, in parallel', async () => {
  let active = 0, peak = 0;
  const approved: string[] = [];
  const out = await runProject(plan(), deps({
    execute: async (o) => {
      assert.ok(o.dependsOn.every((d) => approved.includes(d)), `${o.id} started early`);
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return { outputRefs: ['a'] };
    },
    save: async (o) => { if (o.status === 'APPROVED') approved.push(o.id); },
  }));
  assert.ok(out.every((o) => o.status === 'APPROVED'));
  assert.equal(peak, 3);
});

test('API failure blocks only what depends on it, and can be resumed', async () => {
  const orders = await runProject(plan(), deps({
    execute: async (o) => {
      if (o.id.endsWith('voice')) throw new Error('timeout');
      return { outputRefs: ['a'] };
    },
  }));
  assert.equal(get(orders, 'voice').status, 'FAILED');
  assert.equal(get(orders, 'image_1').status, 'APPROVED');
  assert.equal(get(orders, 'assembly').status, 'BLOCKED');
  const calls: string[] = [];
  for (const o of orders) if (o.status !== 'APPROVED') { o.status = 'QUEUED'; o.attempts = 0; }
  await runProject(orders, deps({ execute: async (o) => { calls.push(o.id); return { outputRefs: ['a'] }; } }));
  assert.equal(calls.length, 4);
});

test('an empty result is not a completed task', async () => {
  const orders = await runProject(plan(), deps({ execute: async () => ({ outputRefs: [] }) }));
  assert.equal(get(orders, 'script').status, 'FAILED');
});

test('QC rejection keeps the old version and stops after the limit', async () => {
  const orders = await runProject(plan(), deps({
    review: async (o) => ({ verdict: o.id.endsWith('image_1') && o.revision === 0 ? 'FAIL' : 'PASS', notes: [] }),
  }));
  assert.equal(get(orders, 'image_1').revision, 1);
  assert.equal(get(orders, 'image_1').previousVersions.length, 1);
  const bad = await runProject(plan(), deps({ review: async () => ({ verdict: 'FAIL', notes: ['no'] }) }));
  assert.equal(get(bad, 'script').status, 'REJECTED');
  assert.equal(get(bad, 'assembly').status, 'BLOCKED');
});

test('QC outage does not pass work', async () => {
  const orders = await runProject(plan(), deps({ review: async () => { throw new Error('down'); } }));
  assert.equal(get(orders, 'script').status, 'BLOCKED');
});

test('after interruption, finished output is checked, not regenerated', async () => {
  const orders = plan();
  get(orders, 'script').status = 'QC REVIEW';
  get(orders, 'script').outputRefs = ['kept'];
  const calls: string[] = [];
  await runProject(orders, deps({ execute: async (o) => { calls.push(o.id); return { outputRefs: ['a'] }; } }));
  assert.ok(!calls.includes(get(orders, 'script').id));
});

test('circular dependencies are refused', () => {
  const orders = plan();
  orders[0].dependsOn = [orders.at(-1)!.id];
  assert.throws(() => validatePlan(orders), /Circular/);
});

test('failure blocks transitive dependents regardless of order array position', async () => {
  const orders = plan().reverse();
  await runProject(orders, deps({
    execute: async (o) => {
      if (o.id.endsWith('voice')) throw new Error('timeout');
      return { outputRefs: ['a'] };
    },
  }));
  assert.equal(get(orders, 'voice').status, 'FAILED');
  assert.equal(get(orders, 'captions').status, 'BLOCKED');
  assert.equal(get(orders, 'assembly').status, 'BLOCKED');
  assert.equal(get(orders, 'final_qc').status, 'BLOCKED');
});
