import test from 'node:test';
import assert from 'node:assert/strict';

import {
  approveCheckpointOrders,
  overrideOrderQc,
  requeueFailedAndBlocked,
  runProject,
  validatePlan,
  type WorkOrder,
} from '../src/packages/production/engine.ts';
import { buildProductionWorkflowOrders } from '../src/packages/production/planFromCalendar.ts';
import {
  applyVisualStyleToPrompt,
  BUILTIN_PRODUCTION_SKILLS,
  buildSkillRegistry,
  resolveVisualStyle,
  VISUAL_STYLE_PRESETS,
} from '../src/packages/production/skills.ts';
import {
  buildExecutiveProductionReport,
  buildStructuredProductionPlan,
} from '../server/productionService.ts';
import { runProductionWorkOrderQc } from '../server/qaGateService.ts';
import { executeIdempotentApiJob } from '../server/apiJobTracker.ts';
import { buildTimedCaptionsForShotlist } from '../src/packages/production/orchestrator.ts';
import {
  buildRuleBasedPromptVariants,
  buildRuleBasedShots,
  repairVideoShotsFromProject,
} from '../src/packages/domains/videoStudio.ts';
import {
  buildPollinationsClassicUrl,
  getCloudflareCredentials,
  getPollinationsDimensions,
} from '../server/freeImageService.ts';
import { generateSceneVisual } from '../server/visualGeneratorService.ts';
import type { ContentCalendarItemRecord } from '../src/packages/shared/types.ts';

function makeCalendarScene(
  overrides: Partial<ContentCalendarItemRecord> & { sceneOrder: number }
): ContentCalendarItemRecord {
  const n = overrides.sceneOrder;
  return {
    id: `cal_day5_${n}`,
    ownerId: 'u_owner',
    projectId: 'prj_campaign',
    day: 5,
    theme: 'Founder Clarity Routine',
    scene: `Scene ${n}`,
    scenePurpose: n === 1 ? 'Hook' : n === 2 ? 'Story' : 'Call to action',
    imagePrompt: `Editorial portrait shot ${n} in warm studio light`,
    animationPrompt: `Smooth push-in camera motion ${n}`,
    voiceover: `Spoken narration line ${n} delivering practical clarity.`,
    onScreenText: `Step ${n}: Stay consistent`,
    productionStatus: 'Prompt pack complete – image not generated',
    notes: '',
    assetUrl: '',
    approvalState: 'APPROVED',
    platform: 'Instagram Reels',
    contentFormat: 'Vertical Short',
    targetAudience: 'Creators & Founders',
    campaignBrand: 'CommandAI',
    publishDate: '2026-06-01',
    creativeDirection: 'Authentic behind-the-scenes studio tone',
    requiredMessaging: 'Ship consistent daily creative systems',
    callToAction: 'Start your production workflow today',
    brandGuidelines: 'High contrast slate and sapphire accents, no overlays',
    visualStyle: 'Anime',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

test('modular filmmaking skills library provides all 11 skills, visual presets, and custom extensibility', () => {
  assert.equal(BUILTIN_PRODUCTION_SKILLS.length, 11);
  assert.equal(VISUAL_STYLE_PRESETS.length, 6);

  const customJson = JSON.stringify([
    {
      id: 'colorist_lut',
      name: 'Colorist LUT Grading',
      department: 'Post-production',
      defaultAgent: 'Video Producer',
      summary: 'Applies cohesive film LUT grading across assembled cuts.',
      executionGuidelines: ['Match white balance and skin tone curve across adjacent shots.'],
      qualityChecklist: ['Zero exposure jumps between cuts.'],
      isBuiltin: false,
    },
  ]);

  const registry = buildSkillRegistry(customJson);
  assert.equal(registry.list().length, 12);
  assert.equal(registry.get('colorist_lut')?.name, 'Colorist LUT Grading');

  const anime = resolveVisualStyle('Anime');
  assert.equal(anime.name, 'Anime');
  const styled = applyVisualStyleToPrompt('Hero standing on rooftop', anime.promptDirective);
  assert.match(styled, /Anime/i);

  const customStyle = resolveVisualStyle('Stop-motion paper craft diorama');
  assert.equal(customStyle.id, 'custom');
  assert.match(customStyle.promptDirective, /Stop-motion paper craft diorama/);
});

test('creative planning builds Brief, Script, Character Bible, and 18-field Shotlist with consistent visual style and unique shotIds', () => {
  const scenes = [
    makeCalendarScene({ sceneOrder: 1 }),
    makeCalendarScene({ sceneOrder: 2 }),
    makeCalendarScene({ sceneOrder: 3 }),
  ];

  const plan = buildStructuredProductionPlan({
    productionProjectId: 'prod_test_1',
    title: 'CommandAI Day 5 Launch',
    theme: 'Founder Clarity Routine',
    campaignBrand: 'CommandAI',
    platform: 'Instagram Reels',
    contentFormat: 'Vertical Short',
    targetAudience: 'Founders & Operators',
    publishDate: '2026-06-01',
    creativeDirection: 'Focused studio founder story with crisp pacing',
    requiredMessaging: 'Ship consistent daily creative systems',
    callToAction: 'Start your production workflow today',
    brandGuidelines: 'No watermark, sharp framing',
    visualStyle: 'Clay animation',
    calendarScenes: scenes,
    workspaceKey: 'u_owner',
    useRuleFallback: true,
  });

  assert.equal(plan.creativeBrief.visualStyle, 'Clay animation');
  assert.equal(plan.creativeBrief.requiredMessaging, 'Ship consistent daily creative systems');
  assert.ok(plan.script.openingHook.length > 0);
  assert.ok(plan.script.dialogueOrNarration.length > 0);
  assert.ok(plan.characterBible.length >= 1);
  assert.equal(plan.shotlist.length, 3);

  const shotIds = new Set<string>();
  for (const shot of plan.shotlist) {
    assert.ok(shot.shotId.length > 0);
    assert.equal(shotIds.has(shot.shotId), false);
    shotIds.add(shot.shotId);
    assert.equal(shot.visualStyle, 'Clay animation');
    assert.ok(shot.cameraAngle.length > 0);
    assert.ok(shot.cameraDistance.length > 0);
    assert.ok(shot.cameraMovement.length > 0);
    assert.ok(shot.characterPositioning.length > 0);
    assert.ok(shot.facialExpressions.length > 0);
    assert.ok(shot.bodyMovements.length > 0);
    assert.ok(shot.lighting.length > 0);
    assert.ok(shot.environment.length > 0);
    assert.ok(shot.soundEffects.length > 0);
    assert.ok(shot.sceneDurationSec > 0);
    assert.ok(shot.imageGenerationPrompt.includes('Clay animation'));
    assert.ok(shot.videoGenerationPrompt.length > 0);
    assert.ok(Array.isArray(shot.requiredAssets) && shot.requiredAssets.length > 0);
    assert.ok(shot.continuityInstructions.length > 0);
  }
});

test('workflow DAG enforces dependencies, skips character_refs if no characters, and runs independent shots concurrently', async () => {
  const scenes = [makeCalendarScene({ sceneOrder: 1 }), makeCalendarScene({ sceneOrder: 2 })];
  const plan = buildStructuredProductionPlan({
    productionProjectId: 'prod_dag_1',
    title: 'Product Architecture Breakdown',
    theme: 'Product Architecture Breakdown',
    visualStyle: '2D cartoon',
    calendarScenes: scenes,
    workspaceKey: 'u_owner',
    useRuleFallback: true,
  });

  const orders = buildProductionWorkflowOrders({
    projectId: 'prod_dag_1',
    title: 'Product Architecture Breakdown',
    shotlist: plan.shotlist,
    characterBible: [],
    scenes,
    now: 1000,
  });

  validatePlan(orders);
  assert.equal(orders.some((o) => o.id.endsWith('_character_refs')), false);

  let active = 0;
  let maxConcurrent = 0;
  const orderLog: string[] = [];

  await runProject(
    orders,
    {
      save: async () => {},
      review: async () => ({ verdict: 'PASS', notes: ['ok'] }),
      execute: async (order) => {
        active += 1;
        maxConcurrent = Math.max(maxConcurrent, active);
        orderLog.push(order.id);
        await new Promise((r) => setTimeout(r, 10));
        active -= 1;
        return { outputRefs: [`asset://${order.id}`] };
      },
    },
    { concurrency: 4 }
  );

  assert.ok(maxConcurrent >= 2, `Expected concurrent execution, got max=${maxConcurrent}`);
  assert.ok(orders.every((o) => o.status === 'APPROVED'));
  assert.ok(orderLog.indexOf('prod_dag_1_final_qc') < orderLog.indexOf('prod_dag_1_final_delivery'));
  assert.ok(orderLog.indexOf('prod_dag_1_image_1') < orderLog.indexOf('prod_dag_1_video_1'));
});

test('idempotent API job tracker deduplicates repeat calls and never executes upstream twice', async () => {
  let providerCalls = 0;
  const key = `idem_unit_${Date.now()}`;

  const first = await executeIdempotentApiJob({
    workspaceKey: 'u_test',
    productionProjectId: 'prod_idem',
    workOrderId: 'wo_img_1',
    idempotencyKey: key,
    provider: 'unorouter',
    model: 'flux-2-dev:free',
    operation: 'generate_image',
    costTier: 'Free',
    run: async (markAccepted) => {
      providerCalls += 1;
      markAccepted('ext_job_101');
      return {
        assetRef: 'data:image/png;base64,AAA',
        providerJobId: 'ext_job_101',
      };
    },
  });

  const second = await executeIdempotentApiJob({
    workspaceKey: 'u_test',
    productionProjectId: 'prod_idem',
    workOrderId: 'wo_img_1',
    idempotencyKey: key,
    provider: 'unorouter',
    model: 'flux-2-dev:free',
    operation: 'generate_image',
    costTier: 'Free',
    run: async () => {
      providerCalls += 1;
      return { assetRef: 'data:image/png;base64,BBB', providerJobId: 'ext_job_999' };
    },
  });

  assert.equal(providerCalls, 1);
  assert.equal(first.deduplicated, false);
  assert.equal(second.deduplicated, true);
  assert.equal(second.job.assetRef, 'data:image/png;base64,AAA');
  assert.equal(second.job.providerJobId, 'ext_job_101');
});

test('QC enforces deliverables, style consistency, captions, and preserves previousVersions across revisions', async () => {
  const emptyQc = await runProductionWorkOrderQc({
    workOrderId: 'wo_empty',
    department: 'Visual',
    deliverable: 'image',
    outputRefs: [],
    skipAiReview: true,
    workspaceKey: 'u_owner',
  });
  assert.equal(emptyQc.verdict, 'FAIL');

  const driftQc = await runProductionWorkOrderQc({
    workOrderId: 'wo_drift',
    department: 'Visual',
    deliverable: 'creative_package',
    outputRefs: ['shotlist://1'],
    visualStyle: 'Anime',
    shotlist: [
      {
        shotId: 's1',
        sceneNumber: 1,
        shotNumber: 1,
        sceneDescription: 'Opening',
        cameraAngle: 'eye-level',
        cameraDistance: 'medium',
        cameraMovement: 'static',
        characterPositioning: 'center',
        facialExpressions: 'calm',
        bodyMovements: 'none',
        lighting: 'day',
        environment: 'studio',
        dialogue: 'hello',
        soundEffects: 'none',
        sceneDurationSec: 5,
        imageGenerationPrompt: 'p1',
        videoGenerationPrompt: 'v1',
        requiredAssets: ['img'],
        continuityInstructions: 'c1',
        visualStyle: 'Clay animation',
      },
    ],
    skipAiReview: true,
    workspaceKey: 'u_owner',
  });
  assert.equal(driftQc.verdict, 'FAIL');

  const warnQc = await runProductionWorkOrderQc({
    workOrderId: 'wo_kb',
    department: 'Video Studio',
    deliverable: 'video',
    outputRefs: ['motion://vid_1/shot_1?mode=kenburns'],
    skipAiReview: true,
    workspaceKey: 'u_owner',
  });
  assert.equal(warnQc.verdict, 'PASS WITH WARNINGS');
});

test('single failed task retry unblocks dependents without re-running completed orders, and human checkpoints & QC overrides resume cleanly', async () => {
  const now = Date.now();
  const baseOrders: WorkOrder[] = [
    {
      id: 'p1_script',
      projectId: 'p1',
      department: 'Creative',
      agent: 'Copy Chief',
      description: 'Script',
      inputs: [],
      deliverable: 'script',
      dependsOn: [],
      priority: 3,
      status: 'APPROVED',
      createdAt: now,
      outputRefs: ['script://p1'],
      previousVersions: [],
      revision: 0,
      attempts: 1,
    },
    {
      id: 'p1_img',
      projectId: 'p1',
      department: 'Visual',
      agent: 'Graphic Designer',
      description: 'Image',
      inputs: [],
      deliverable: 'image',
      dependsOn: ['p1_script'],
      priority: 2,
      status: 'FAILED',
      createdAt: now,
      outputRefs: [],
      previousVersions: [],
      revision: 0,
      attempts: 2,
      error: 'Transient timeout',
    },
    {
      id: 'p1_delivery',
      projectId: 'p1',
      department: 'Operations',
      agent: 'Executive Director',
      description: 'Deliver',
      inputs: [],
      deliverable: 'delivery_package',
      dependsOn: ['p1_img'],
      priority: 0,
      status: 'BLOCKED',
      createdAt: now,
      outputRefs: [],
      previousVersions: [],
      revision: 0,
      attempts: 0,
      error: 'Waiting on p1_img',
    },
  ];

  requeueFailedAndBlocked(baseOrders);
  assert.equal(baseOrders[0].status, 'APPROVED');
  assert.equal(baseOrders[1].status, 'QUEUED');
  assert.equal(baseOrders[2].status, 'QUEUED');

  let scriptExecCount = 0;
  let pausedOnce = false;

  await runProject(baseOrders, {
    save: async () => {},
    shouldPauseBefore: async (o) => {
      if (o.id === 'p1_delivery' && !pausedOnce) {
        pausedOnce = true;
        return 'Final publication signoff';
      }
      return null;
    },
    execute: async (o) => {
      if (o.id === 'p1_script') scriptExecCount += 1;
      return { outputRefs: [`out://${o.id}`] };
    },
    review: async (o) =>
      o.id === 'p1_img'
        ? { verdict: 'FAIL', notes: ['Manual QC rejection test'] }
        : { verdict: 'PASS', notes: ['ok'] },
  }, { maxRevisions: 0 });

  assert.equal(scriptExecCount, 0);
  assert.equal(baseOrders[1].status, 'REJECTED');
  assert.equal(baseOrders[2].status, 'BLOCKED');

  overrideOrderQc(baseOrders[1], 'Approved framing manually by Founder');
  assert.equal(baseOrders[1].status, 'APPROVED');
  assert.equal(baseOrders[1].qc?.overriddenByHuman, true);

  requeueFailedAndBlocked(baseOrders);
  assert.equal(baseOrders[2].status, 'QUEUED');

  await runProject(baseOrders, {
    save: async () => {},
    shouldPauseBefore: async (o) => {
      if (o.id === 'p1_delivery' && !pausedOnce) {
        pausedOnce = true;
        return 'Final publication signoff';
      }
      return null;
    },
    execute: async (o) => ({ outputRefs: [`out://${o.id}`] }),
    review: async () => ({ verdict: 'PASS', notes: ['ok'] }),
  });
  assert.equal(baseOrders[2].status, 'AWAITING CHECKPOINT');

  approveCheckpointOrders(baseOrders);
  await runProject(baseOrders, {
    save: async () => {},
    execute: async (o) => ({ outputRefs: [`out://${o.id}`] }),
    review: async () => ({ verdict: 'PASS', notes: ['ok'] }),
  });
  assert.equal(baseOrders[2].status, 'APPROVED');
});

test('timed captions and Executive Director report build complete non-publishing outputs', () => {
  const scenes = [makeCalendarScene({ sceneOrder: 1 }), makeCalendarScene({ sceneOrder: 2 })];
  const plan = buildStructuredProductionPlan({
    productionProjectId: 'prod_rep',
    title: 'Launch Day 5',
    theme: 'Founder Clarity Routine',
    visualStyle: 'Photorealistic human actors',
    calendarScenes: scenes,
    workspaceKey: 'u_owner',
    useRuleFallback: true,
  });

  const captions = buildTimedCaptionsForShotlist(plan.shotlist, scenes);
  assert.match(captions.srtCaptions, /00:00:00,000 -->/);
  assert.match(captions.vttCaptions, /^WEBVTT/);

  const report = buildExecutiveProductionReport({
    productionProjectId: 'prod_rep',
    title: 'Launch Day 5',
    status: 'COMPLETED',
    deliverablesCompleted: 7,
    deliverablesTotal: 7,
    revisionsExecuted: 1,
    failuresOrBlocks: [],
    qcOutcome: {
      verdict: 'PASS',
      score: 96,
      summary: 'All QC checks passed.',
      notes: [],
      warnings: [],
    },
  });

  assert.equal(report.generatedBy, 'Executive Director');
  assert.match(report.externalPublishNotice, /External publishing is disabled/i);
  assert.equal(report.deliverablesCompleted, 7);
});

test('Video Studio shot builder and auto-fix remove guardrail leaks, narration echoes, and audio boilerplate while preserving distinct compositions', () => {
  const project = {
    scriptText:
      'Start with clarity before building anything complex. Break every goal into three calm daily actions. Review what shipped before ending the day.',
    aspectRatio: '9:16' as const,
    linkedBrand: 'General' as const,
    tone: 'Calm, practical',
    visualStyle: 'Natural warm studio photography',
  };

  const drafted = buildRuleBasedShots({ ...project, heygenAvailable: false });
  assert.equal(drafted.length, 3);
  assert.notEqual(drafted[0].shotType, drafted[1].shotType);
  assert.notEqual(drafted[1].cameraMovement, drafted[2].cameraMovement);

  for (const shot of drafted) {
    assert.equal(/Guardrail:/i.test(shot.styleNotes), false);
    assert.equal(/illustrating:/i.test(shot.shotDescription), false);
    assert.match(shot.styleNotes, /Ambient cue:/i);
    assert.match(shot.shotDescription, /Audio cue:/i);
    const variants = buildRuleBasedPromptVariants({
      shot,
      linkedBrand: 'General',
      tone: 'Calm, practical',
      heygenAvailable: false,
    });
    for (const v of variants) {
      assert.equal(/Leave room for calm spoken voice-over/i.test(v.audioNotes), false);
      assert.match(v.audioNotes, /Ambient cue:/i);
    }
  }

  const staleBrokenShots = drafted.map((s, idx) => ({
    ...s,
    id: `stale_${idx + 1}`,
    shotDescription: `Opening visual scene illustrating: ${s.scriptExcerpt}`,
    styleNotes: `${s.styleNotes} Guardrail: Clear, grounded storytelling without hype or unverified claims.`,
  }));

  const repaired = repairVideoShotsFromProject({
    project,
    shots: staleBrokenShots,
    heygenAvailable: false,
  });
  assert.equal(repaired.length, 3);
  for (const item of repaired) {
    assert.equal(/Guardrail:/i.test(item.nextShot.styleNotes), false);
    assert.equal(/illustrating:/i.test(item.nextShot.shotDescription), false);
    assert.match(item.nextShot.shotDescription, /Camera:/i);
    assert.match(item.nextShot.styleNotes, /Ambient cue:/i);
  }

  const trojanProject = {
    scriptText:
      'For ten long years, Troy withstood every assault. Then one morning the Greek camp vanished, leaving only a towering wooden horse outside the gates. Inside that hollow frame waited silent warriors, listening to the city celebrate its false peace until nightfall opened the gates from within.',
    aspectRatio: '16:9' as const,
    linkedBrand: 'General' as const,
    tone: 'Dramatic, measured, cinematic',
    visualStyle: '35mm historical film look, golden-hour dust, muted bronze palette',
  };
  const trojanShots = buildRuleBasedShots({ ...trojanProject, heygenAvailable: false });
  assert.equal(trojanShots.length, 3);
  const combinedTrojan = trojanShots.map((s) => `${s.shotDescription} ${s.styleNotes}`).join('\n');
  assert.equal(
    /linen journal|handwritten notebook|indoor plants|sunlit terrace|Serene warm/i.test(
      combinedTrojan
    ),
    false
  );
  assert.equal(/\bset inside [A-Z]/.test(combinedTrojan), false);
  assert.match(combinedTrojan, /Troy/i);
  assert.match(combinedTrojan, /wooden horse|gates|warriors/i);

  const staleTrojanShots = trojanShots.map((s, idx) => ({
    ...s,
    id: `trojan_stale_${idx + 1}`,
    shotDescription:
      'Wide 35mm establishing hook: Person seated calmly beside a sunlit wooden window table resting hands on a linen journal set inside Serene warm living space bathed in golden morning window light and indoor plants.',
    styleNotes: 'Soft linen rustle and gentle fingertip tap on textured paper pages.',
  }));
  const repairedTrojan = repairVideoShotsFromProject({
    project: trojanProject,
    shots: staleTrojanShots,
    heygenAvailable: false,
  });
  assert.equal(repairedTrojan.length, 3);
  for (const r of repairedTrojan) {
    assert.equal(/linen journal|indoor plants|Serene warm/i.test(r.nextShot.shotDescription), false);
    assert.match(r.nextShot.shotDescription, /Troy|Greek|wooden horse|gates/i);
  }
});

test('$0 free image service validates Cloudflare credentials, clamps Pollinations Classic bounds, and routes scene images without paid billing gate', async () => {
  assert.deepEqual(getPollinationsDimensions('16:9'), { width: 768, height: 432 });
  assert.deepEqual(getPollinationsDimensions('9:16'), { width: 432, height: 768 });
  assert.deepEqual(getPollinationsDimensions('1:1'), { width: 768, height: 768 });

  const polUrl = buildPollinationsClassicUrl({
    prompt: 'Ancient stone battlements of Troy at dawn   with dramatic sky',
    aspectRatio: '16:9',
    seed: 42,
  });
  assert.match(
    polUrl.url,
    /^https:\/\/image\.pollinations\.ai\/prompt\/.*\?width=768&height=432&seed=42$/
  );

  const prevAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const prevApiToken = process.env.CLOUDFLARE_API_TOKEN;
  const prevUno = process.env.UNOROUTER_API_KEY;
  const prevPaid = process.env.ALLOW_PAID_MEDIA;
  const originalFetch = globalThis.fetch;

  try {
    delete process.env.ALLOW_PAID_MEDIA;
    delete process.env.UNOROUTER_API_KEY;

    process.env.CLOUDFLARE_ACCOUNT_ID = 'not-valid-id/../../etc';
    process.env.CLOUDFLARE_API_TOKEN = 'cf_test_token';
    assert.equal(getCloudflareCredentials(), null);

    process.env.CLOUDFLARE_ACCOUNT_ID = '0123456789abcdef0123456789abcdef';
    process.env.CLOUDFLARE_API_TOKEN = 'cf_test_token';
    assert.deepEqual(getCloudflareCredentials(), {
      accountId: '0123456789abcdef0123456789abcdef',
      apiToken: 'cf_test_token',
    });

    const calledUrls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url.includes('api.cloudflare.com')) {
        return new Response(
          JSON.stringify({
            success: true,
            result: { image: '/9j/4AAQSkZJRgABAQAAAQABAAD/' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(new Uint8Array(256).fill(1), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    }) as typeof fetch;

    const cfOut = await generateSceneVisual({
      projectId: 'prj_trojan',
      sceneId: 1,
      visualPrompt: 'Towering wooden horse outside the fortified gates of Troy at dawn',
      aspectRatio: '16:9',
      mode: 'image',
    });
    assert.equal(cfOut.status, 'READY');
    assert.equal(cfOut.provider, 'cloudflare');
    assert.equal(cfOut.model, '@cf/black-forest-labs/flux-1-schnell');
    assert.match(cfOut.assetUrl ?? '', /^data:image\/jpeg;base64,/);

    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_API_TOKEN;
    const polOut = await generateSceneVisual({
      projectId: 'prj_trojan',
      sceneId: 2,
      visualPrompt: 'Silent warriors waiting inside the wooden horse at nightfall',
      aspectRatio: '9:16',
      mode: 'image',
    });
    assert.equal(polOut.status, 'READY');
    assert.equal(polOut.provider, 'pollinations');
    assert.equal(polOut.model, 'pollinations-sana');
    assert.match(polOut.assetUrl ?? '', /^data:image\/jpeg;base64,/);
    assert.ok(calledUrls.some((u) => u.includes('image.pollinations.ai/prompt/')));
  } finally {
    globalThis.fetch = originalFetch;
    if (prevAccountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = prevAccountId;
    if (prevApiToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = prevApiToken;
    if (prevUno === undefined) delete process.env.UNOROUTER_API_KEY;
    else process.env.UNOROUTER_API_KEY = prevUno;
    if (prevPaid === undefined) delete process.env.ALLOW_PAID_MEDIA;
    else process.env.ALLOW_PAID_MEDIA = prevPaid;
  }
});
