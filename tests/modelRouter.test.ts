import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  ALL_AI_TASKS,
  AiTask,
  DEFAULT_TASK_ROUTES,
  ModelRouter,
  defaultModelRouter,
  isAiTask,
  type ModelRoute,
} from '../src/packages/domains/modelRouter.ts';
import {
  SecretKey,
  getSecretKeyNames,
  getSecretPresenceMap,
  readSecretValue,
} from '../server/secretKeys.ts';
import { executeAiTask } from '../server/taskModelRouter.ts';

test('every AiTask resolves to its configured default ModelRoute', () => {
  for (const task of ALL_AI_TASKS) {
    assert.equal(isAiTask(task), true);
    const route = defaultModelRouter.resolve(task);
    assert.equal(route.provider, DEFAULT_TASK_ROUTES[task].provider);
    assert.equal(route.modelId, DEFAULT_TASK_ROUTES[task].modelId);
    assert.equal(route.modality, DEFAULT_TASK_ROUTES[task].modality);
  }

  assert.equal(defaultModelRouter.resolve(AiTask.SUMMARIZE).provider, 'unorouter');
  assert.equal(defaultModelRouter.resolve(AiTask.CODE_DEBUG).provider, 'unorouter');
  assert.equal(defaultModelRouter.resolve(AiTask.IMAGE_CAPTION).provider, 'gemini');
  assert.equal(defaultModelRouter.resolve(AiTask.TRANSLATE).provider, 'qwen');
  assert.equal(defaultModelRouter.resolve(AiTask.FAST_CHAT).provider, 'unorouter');
  assert.equal(defaultModelRouter.resolve(AiTask.VISION_OCR).provider, 'gemini');
  assert.equal(defaultModelRouter.resolve(AiTask.IMAGE_GENERATION).provider, 'cloudflare');
  assert.equal(defaultModelRouter.resolve(AiTask.AUDIO_TTS).provider, 'elevenlabs');
  assert.equal(isAiTask('UNKNOWN_TASK'), false);
});

test('manual override replaces the default route without mutating defaults', () => {
  const override: ModelRoute = {
    provider: 'openai',
    modelId: 'gpt-4.1-mini',
    tier: 'Free',
    modality: 'text',
  };

  const resolved = defaultModelRouter.resolve(AiTask.FAST_CHAT, override);
  assert.equal(resolved.provider, 'openai');
  assert.equal(resolved.modelId, 'gpt-4.1-mini');

  const subsequentDefault = defaultModelRouter.resolve(AiTask.FAST_CHAT);
  assert.equal(subsequentDefault.provider, 'unorouter');
});

test('resolveChain unwinds fallbacks and prevents cycles', () => {
  const a: ModelRoute = { provider: 'unorouter', modelId: 'm1', tier: 'Free', modality: 'text' };
  const b: ModelRoute = { provider: 'gemini', modelId: 'm2', tier: 'Free', modality: 'text' };
  a.fallbackRoute = b;
  b.fallbackRoute = a; // intentional cycle

  const customRouter = new ModelRouter({ [AiTask.SUMMARIZE]: a });
  const chain = customRouter.resolveChain(AiTask.SUMMARIZE);
  assert.equal(chain.length, 2);
  assert.equal(chain[0].provider, 'unorouter');
  assert.equal(chain[1].provider, 'gemini');
});

test('executeAiTask falls back cleanly when the primary route fails', async () => {
  const calls: string[] = [];
  const result = await executeAiTask(
    {
      task: AiTask.SUMMARIZE,
      prompt: 'Summarize Q4 highlights in 3 bullets.',
    },
    {
      executor: async (req) => {
        calls.push(`${req.providerId}:${req.modelId}`);
        if (req.providerId === 'unorouter') {
          throw new Error('Upstream 503');
        }
        return {
          providerId: req.providerId,
          modelId: req.modelId,
          tier: req.tier,
          modality: req.modality ?? 'text',
          text: 'Summary complete.',
          latencyMs: 42,
          fallbackUsed: false,
          attemptedProviders: [`${req.providerId}:${req.modelId}`],
        };
      },
    }
  );

  assert.equal(calls.length, 2);
  assert.equal(calls[0], 'unorouter:qwen/qwen-2.5-72b-instruct:free');
  assert.equal(calls[1], 'gemini:gemini-2.5-flash');
  assert.equal(result.task, AiTask.SUMMARIZE);
  assert.equal(result.providerId, 'gemini');
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.overrideUsed, false);
  assert.equal(result.text, 'Summary complete.');
});

test('SecretKey manifest lists uppercase key names synced with .env.example and never leaks values', () => {
  const names = getSecretKeyNames();
  assert.ok(names.length >= 25);
  for (const name of names) {
    assert.match(name, /^[A-Z0-9_]+$/);
  }

  const envExample = fs.readFileSync('.env.example', 'utf8');
  for (const name of names) {
    assert.match(envExample, new RegExp(`^${name}=`, 'm'), `${name} missing from .env.example`);
  }

  const previous = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
    assert.equal(readSecretValue(SecretKey.GEMINI_API_KEY), '');
    const presence = getSecretPresenceMap();
    assert.equal(typeof presence.GEMINI_API_KEY, 'boolean');
    assert.equal(presence.GEMINI_API_KEY, false);
  } finally {
    if (previous === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous;
  }
});
