import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { DEFAULT_RESPONSES_CONFIG } from './src/packages/ai-core/index.ts';
import type { AiProviderId } from './src/packages/domains/aiRouter.ts';
import {
  AiRouterError,
  executeAiThroughRouter,
  fetchElevenLabsVoices,
  fetchLiveProviderModels,
  getRouterProviderStatuses,
  synthesizeElevenLabsSpeech,
} from './server/aiRouterService.ts';
import {
  createUserRateLimiter,
  requireVerifiedUser,
} from './server/authMiddleware.ts';
import {
  analyzeScriptWithGemini,
  checkHeyGenAvailability,
  diagnosePromptWithGemini,
  GeminiUnavailableError,
  generatePromptVariantsWithGemini,
} from './server/videoGeminiService.ts';
import {
  AiTwinServiceError,
  animateTwinPortrait,
  generateTwinPortrait,
  generateTwinSpeech,
} from './server/aiTwinService.ts';
import {
  expandCalendarPromptWithBlueprint,
  generateContentCalendarWithCreativeDirector,
} from './server/contentCalendarService.ts';
import { runQaGateReview } from './server/qaGateService.ts';
import {
  attachLiveDirectorWebSocket,
  CreativeStudioError,
  editLabImage,
  generateLabImage,
  runCreativeAssistantTurn,
  stylizeScenesWithAi,
} from './server/creativeStudioService.ts';
import {
  BookOcrError,
  extractTextFromBookPagesWithGemini,
} from './server/bookOcrService.ts';
import {
  generateSceneVisual,
  VisualGeneratorError,
} from './server/visualGeneratorService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_PROVIDERS = new Set<AiProviderId>([
  'unorouter',
  'gemini',
  'qwen',
  'elevenlabs',
  'openai',
  'openrouter',
  'custom-1',
  'custom-2',
]);

function isValidProviderId(val: unknown): val is AiProviderId {
  return typeof val === 'string' && ALLOWED_PROVIDERS.has(val as AiProviderId);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const pdfjsStaticRoot = path.resolve(__dirname, 'node_modules/pdfjs-dist');
  app.use('/pdfjs/cmaps', express.static(path.join(pdfjsStaticRoot, 'cmaps')));
  app.use('/pdfjs/standard_fonts', express.static(path.join(pdfjsStaticRoot, 'standard_fonts')));
  app.use('/media', express.static(path.resolve(__dirname, 'public/media')));

  app.get('/api/v1/health', (_req, res) => {
    const status = getRouterProviderStatuses();
    res.json({
      service: 'commandai-api',
      status: 'operational',
      orchestrationReady: true,
      geminiConfigured: status.providers.some((p) => p.id === 'gemini' && p.configured),
      configuredProviders: status.providers.filter((p) => p.configured).map((p) => p.id),
    });
  });

  const readRateLimit = createUserRateLimiter({
    maxRequests: 180,
    windowMs: 60 * 1000,
    label: 'router',
  });
  const aiRateLimit = createUserRateLimiter({
    maxRequests: 20,
    windowMs: 60 * 1000,
    label: 'AI',
  });

  app.get('/api/v1/ai-core/contract', requireVerifiedUser, readRateLimit, (_req, res) => {
    res.json({
      provider: DEFAULT_RESPONSES_CONFIG.provider,
      model: DEFAULT_RESPONSES_CONFIG.model,
      orchestrationEnabled: true,
    });
  });

  // Shared Multi-Provider AI Router Endpoints (verified signed-in users only)
  app.get('/api/v1/ai-router/status', requireVerifiedUser, readRateLimit, (req, res) => {
    res.json(getRouterProviderStatuses(req.authUser!.uid));
  });

  app.get('/api/v1/ai-router/models', requireVerifiedUser, readRateLimit, async (req, res) => {
    try {
      const providerId = req.query.providerId;
      if (!isValidProviderId(providerId)) {
        res.status(400).json({ error: 'Valid providerId query parameter is required.' });
        return;
      }
      const models = await fetchLiveProviderModels(providerId);
      res.json({ providerId, models });
    } catch (err) {
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to fetch provider models.',
      });
    }
  });

  app.post('/api/v1/ai-router/execute', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const providerId = body.providerId;
      const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : '';
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      const systemInstruction =
        typeof body.systemInstruction === 'string' ? body.systemInstruction.slice(0, 12000) : undefined;
      const tier = body.tier === 'Paid' ? 'Paid' : 'Free';
      const modality =
        body.modality === 'image' || body.modality === 'audio' ? body.modality : 'text';

      if (!isValidProviderId(providerId)) {
        res.status(400).json({ error: 'Unsupported providerId.' });
        return;
      }
      if (!modelId || modelId.length > 160) {
        res.status(400).json({ error: 'Valid modelId is required.' });
        return;
      }
      if (!prompt || prompt.length > 40000) {
        res.status(400).json({ error: 'Prompt text (1..40,000 chars) is required.' });
        return;
      }

      const result = await executeAiThroughRouter({
        providerId,
        modelId,
        tier,
        modality,
        systemInstruction,
        prompt,
        allowFreeFallback: body.allowFreeFallback !== false,
        dailyPaidCap:
          typeof body.dailyPaidCap === 'number'
            ? Math.min(500, Math.max(0, body.dailyPaidCap))
            : 20,
        paidCallsToday:
          typeof body.paidCallsToday === 'number' ? Math.max(0, body.paidCallsToday) : 0,
        workspaceKey: req.authUser!.uid,
      });

      res.json(result);
    } catch (err) {
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to execute AI request.',
      });
    }
  });

  app.get('/api/v1/ai-router/elevenlabs/voices', requireVerifiedUser, readRateLimit, async (_req, res) => {
    try {
      const voices = await fetchElevenLabsVoices();
      res.json({ voices });
    } catch (err) {
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to list ElevenLabs voices.',
      });
    }
  });

  app.post('/api/v1/ai-router/elevenlabs/tts', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const text = typeof body.text === 'string' ? body.text : '';
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId : undefined;
      const modelId = typeof body.modelId === 'string' ? body.modelId : undefined;
      const tier = body.tier === 'Paid' ? 'Paid' : 'Free';

      const result = await synthesizeElevenLabsSpeech({
        text,
        voiceId,
        modelId,
        tier,
        dailyPaidCap:
          typeof body.dailyPaidCap === 'number'
            ? Math.min(500, Math.max(0, body.dailyPaidCap))
            : 20,
        paidCallsToday:
          typeof body.paidCallsToday === 'number' ? Math.max(0, body.paidCallsToday) : 0,
        workspaceKey: req.authUser!.uid,
      });

      res.json(result);
    } catch (err) {
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to synthesize voiceover.',
      });
    }
  });

  app.get('/api/v1/video-studio/heygen-status', requireVerifiedUser, async (_req, res) => {
    try {
      const status = await checkHeyGenAvailability();
      res.json(status);
    } catch (err) {
      res.status(500).json({
        configured: false,
        available: false,
        creditsRemaining: null,
        checkedAt: new Date().toISOString(),
        reason: err instanceof Error ? err.message : 'Unable to check HeyGen availability.',
      });
    }
  });

  // Video Studio Routes (powered by shared router, verified signed-in users only)
  app.post('/api/v1/video-studio/analyze-script', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      if (!body.scriptText || typeof body.scriptText !== 'string') {
        res.status(400).json({ error: 'scriptText is required.' });
        return;
      }
      const out = await analyzeScriptWithGemini({
        ...body,
        routing: {
          ...(body.routing && typeof body.routing === 'object' ? body.routing : {}),
          workspaceKey: req.authUser!.uid,
        },
      });
      res.json({
        plan: out.plan,
        shots: out.shots,
        heygenAvailable: out.heygenAvailable,
        facelessFallbackApplied: out.facelessFallbackApplied,
        source: out.providerUsed,
        modelUsed: out.modelUsed,
        tierUsed: out.tierUsed,
        latencyMs: out.latencyMs,
      });
    } catch (err) {
      if (err instanceof GeminiUnavailableError) {
        res.status(503).json({ error: err.message, code: 'GEMINI_UNAVAILABLE' });
        return;
      }
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to analyze script with AI.';
      res.status(500).json({ error: message });
    }
  });

  // Dedicated Visual Generator Worker Route (1 call per scene, real image/video APIs + FFmpeg)
  app.post('/api/v1/visual-generator/generate-scene', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const visualPrompt = typeof body.visualPrompt === 'string' ? body.visualPrompt : '';
      if (!visualPrompt.trim()) {
        res.status(400).json({ error: 'visualPrompt is required and must describe visual details only.' });
        return;
      }

      const out = await generateSceneVisual({
        projectId: typeof body.projectId === 'string' ? body.projectId : 'prj',
        sceneId: Number(body.sceneId) || 1,
        visualPrompt,
        negativePrompt: typeof body.negativePrompt === 'string' ? body.negativePrompt : undefined,
        referenceImageUrl: typeof body.referenceImageUrl === 'string' ? body.referenceImageUrl : undefined,
        aspectRatio: body.aspectRatio === '9:16' || body.aspectRatio === '1:1' ? body.aspectRatio : '16:9',
        durationSec: typeof body.durationSec === 'number' ? body.durationSec : 8,
        mode: body.mode === 'video' ? 'video' : 'image',
        modelId: typeof body.modelId === 'string' ? body.modelId : undefined,
        useReferenceAsStill: Boolean(body.useReferenceAsStill),
      });

      res.json(out);
    } catch (err) {
      if (err instanceof VisualGeneratorError) {
        res.status(err.status).json({
          error: err.message,
          code: err.code,
          status: 'FAILED',
        });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Visual generation failed.';
      res.status(500).json({
        error: msg,
        status: 'FAILED',
      });
    }
  });

  app.post('/api/v1/video-studio/generate-prompts', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      if (!body.shot) {
        res.status(400).json({ error: 'shot is required.' });
        return;
      }
      const out = await generatePromptVariantsWithGemini({
        ...body,
        routing: {
          ...(body.routing && typeof body.routing === 'object' ? body.routing : {}),
          workspaceKey: req.authUser!.uid,
        },
      });
      res.json({
        variants: out.variants,
        source: out.providerUsed,
        modelUsed: out.modelUsed,
        tierUsed: out.tierUsed,
        latencyMs: out.latencyMs,
      });
    } catch (err) {
      if (err instanceof GeminiUnavailableError) {
        res.status(503).json({ error: err.message, code: 'GEMINI_UNAVAILABLE' });
        return;
      }
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to generate prompt variants.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/v1/video-studio/diagnose-prompt', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      if (!body.shot) {
        res.status(400).json({ error: 'shot is required.' });
        return;
      }
      const out = await diagnosePromptWithGemini({
        ...body,
        routing: {
          ...(body.routing && typeof body.routing === 'object' ? body.routing : {}),
          workspaceKey: req.authUser!.uid,
        },
      });
      res.json({
        diagnosis: out.diagnosis,
        source: out.providerUsed,
        modelUsed: out.modelUsed,
        tierUsed: out.tierUsed,
        latencyMs: out.latencyMs,
      });
    } catch (err) {
      if (err instanceof GeminiUnavailableError) {
        res.status(503).json({ error: err.message, code: 'GEMINI_UNAVAILABLE' });
        return;
      }
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to run Prompt Doctor.';
      res.status(500).json({ error: message });
    }
  });

  // AI Twin Studio Routes (latest server-side @google/genai Interactions API)
  app.post('/api/v1/ai-twin/generate-portrait', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const out = await generateTwinPortrait({
        description: typeof body.description === 'string' ? body.description : '',
        aspectRatio: body.aspectRatio,
        modelId: body.modelId,
        imageSize: body.imageSize === '2K' || body.imageSize === '4K' ? body.imageSize : '1K',
      });
      res.json(out);
    } catch (err) {
      if (err instanceof AiTwinServiceError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to generate AI Twin portrait.',
      });
    }
  });

  app.post('/api/v1/ai-twin/generate-speech', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const out = await generateTwinSpeech({
        text: typeof body.text === 'string' ? body.text : '',
        voice: body.voice,
        style: typeof body.style === 'string' ? body.style : undefined,
        language: typeof body.language === 'string' ? body.language : undefined,
        modelId: body.modelId,
      });
      res.json(out);
    } catch (err) {
      if (err instanceof AiTwinServiceError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to synthesize AI Twin speech.',
      });
    }
  });

  app.post(
    '/api/v1/ai-twin/animate',
    express.json({ limit: '10mb' }),
    requireVerifiedUser,
    aiRateLimit,
    async (req, res) => {
      try {
        const body = req.body ?? {};
        const out = await animateTwinPortrait({
          imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : '',
          imageMimeType: typeof body.imageMimeType === 'string' ? body.imageMimeType : 'image/png',
          prompt: typeof body.prompt === 'string' ? body.prompt : '',
          aspectRatio: body.aspectRatio,
          durationSeconds: Number(body.durationSeconds),
          resolution: body.resolution,
        });
        res.setHeader('Content-Type', out.mimeType);
        res.setHeader('X-Twin-Model', out.modelUsed);
        res.setHeader('X-Twin-Latency-Ms', String(out.latencyMs));
        res.setHeader('X-Twin-Resolution', out.resolution);
        res.setHeader('X-Twin-Aspect', out.aspectRatio);
        res.setHeader('X-Twin-Duration', out.durationLabel);
        res.send(out.videoBuffer);
      } catch (err) {
        if (err instanceof AiTwinServiceError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to animate AI Twin portrait.',
        });
      }
    }
  );

  // Creative Director Content Calendar Generator (exact 9-column schema)
  app.post('/api/v1/content-calendar/generate', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const projectTitle = typeof body.projectTitle === 'string' ? body.projectTitle.trim() : '';
      if (!projectTitle) {
        res.status(400).json({ error: 'projectTitle is required.' });
        return;
      }
      const out = await generateContentCalendarWithCreativeDirector({
        projectTitle: projectTitle.slice(0, 200),
        projectDescription:
          typeof body.projectDescription === 'string' ? body.projectDescription.slice(0, 2000) : '',
        brandVoice: typeof body.brandVoice === 'string' ? body.brandVoice.slice(0, 1000) : undefined,
        visualPalette:
          typeof body.visualPalette === 'string' ? body.visualPalette.slice(0, 500) : undefined,
        campaignFocus:
          typeof body.campaignFocus === 'string' ? body.campaignFocus.slice(0, 1500) : undefined,
        aspectRatio: body.aspectRatio,
        startDay: Number(body.startDay) || 1,
        dayCount: Number(body.dayCount) || 5,
        scenesPerDay: Number(body.scenesPerDay) || 3,
        blueprintExcerpts: Array.isArray(body.blueprintExcerpts) ? body.blueprintExcerpts : undefined,
        sourceBookExcerpts: Array.isArray(body.sourceBookExcerpts) ? body.sourceBookExcerpts : undefined,
        masterPrompts: Array.isArray(body.masterPrompts) ? body.masterPrompts : undefined,
        routing: {
          ...(body.routing && typeof body.routing === 'object' ? body.routing : {}),
          workspaceKey: req.authUser!.uid,
        },
      });
      res.json(out);
    } catch (err) {
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to generate content calendar.',
      });
    }
  });

  app.post('/api/v1/content-calendar/expand-prompt', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const projectTitle = typeof body.projectTitle === 'string' ? body.projectTitle.trim() : '';
      const theme = typeof body.theme === 'string' ? body.theme.trim() : '';
      if (!projectTitle || !theme) {
        res.status(400).json({ error: 'projectTitle and theme are required.' });
        return;
      }
      const out = await expandCalendarPromptWithBlueprint({
        projectTitle: projectTitle.slice(0, 200),
        projectDescription:
          typeof body.projectDescription === 'string' ? body.projectDescription.slice(0, 1500) : undefined,
        brandVoice: typeof body.brandVoice === 'string' ? body.brandVoice.slice(0, 1000) : undefined,
        visualPalette:
          typeof body.visualPalette === 'string' ? body.visualPalette.slice(0, 500) : undefined,
        aspectRatio: body.aspectRatio,
        day: Number(body.day) || 1,
        theme: theme.slice(0, 240),
        scene: typeof body.scene === 'string' ? body.scene.slice(0, 60) : 'Scene 1',
        scenePurpose:
          typeof body.scenePurpose === 'string' ? body.scenePurpose.slice(0, 200) : undefined,
        imagePrompt:
          typeof body.imagePrompt === 'string' ? body.imagePrompt.slice(0, 3000) : undefined,
        animationPrompt:
          typeof body.animationPrompt === 'string' ? body.animationPrompt.slice(0, 3000) : undefined,
        voiceover: typeof body.voiceover === 'string' ? body.voiceover.slice(0, 4000) : undefined,
        onScreenText:
          typeof body.onScreenText === 'string' ? body.onScreenText.slice(0, 500) : undefined,
        expansionInstructions:
          typeof body.expansionInstructions === 'string'
            ? body.expansionInstructions.slice(0, 800)
            : undefined,
        blueprintExcerpts: Array.isArray(body.blueprintExcerpts) ? body.blueprintExcerpts : undefined,
        sourceBookExcerpts: Array.isArray(body.sourceBookExcerpts) ? body.sourceBookExcerpts : undefined,
        masterPrompts: Array.isArray(body.masterPrompts) ? body.masterPrompts : undefined,
        routing: {
          ...(body.routing && typeof body.routing === 'object' ? body.routing : {}),
          workspaceKey: req.authUser!.uid,
        },
      });
      res.json(out);
    } catch (err) {
      if (err instanceof AiRouterError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to expand scene prompts.',
      });
    }
  });

  // QA Director Gate — validates deliverables BEFORE flagging them for Approval Center
  app.post('/api/v1/qa/review', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const originalPrompt = typeof body.originalPrompt === 'string' ? body.originalPrompt.trim() : '';
      if (!title && !originalPrompt) {
        res.status(400).json({ error: 'title or originalPrompt is required.' });
        return;
      }
      const safeScenes = Array.isArray(body.scenes)
        ? body.scenes.slice(0, 12).map((s: Record<string, unknown>, idx: number) => ({
            beatNumber: Number(s?.beatNumber) || idx + 1,
            shotType: typeof s?.shotType === 'string' ? s.shotType.slice(0, 120) : undefined,
            scriptExcerpt:
              typeof s?.scriptExcerpt === 'string' ? s.scriptExcerpt.slice(0, 1000) : undefined,
            shotDescription:
              typeof s?.shotDescription === 'string' ? s.shotDescription.slice(0, 1500) : undefined,
            durationSeconds: Number.isFinite(Number(s?.durationSeconds))
              ? Number(s.durationSeconds)
              : undefined,
            styleNotes:
              typeof s?.styleNotes === 'string' ? s.styleNotes.slice(0, 400) : undefined,
            negativePromptBase:
              typeof s?.negativePromptBase === 'string'
                ? s.negativePromptBase.slice(0, 600)
                : undefined,
            audioNotes:
              typeof s?.audioNotes === 'string' ? s.audioNotes.slice(0, 400) : undefined,
          }))
        : undefined;
      const out = await runQaGateReview({
        title: (title || originalPrompt.slice(0, 80)).slice(0, 200),
        originalPrompt: originalPrompt.slice(0, 6000),
        outputType: body.outputType === 'video' ? 'video' : 'text',
        outputText: typeof body.outputText === 'string' ? body.outputText.slice(0, 6000) : undefined,
        scenes: safeScenes,
        workspaceKey: req.authUser!.uid,
        providerId: typeof body.providerId === 'string' ? (body.providerId as AiProviderId) : undefined,
        modelId: typeof body.modelId === 'string' ? body.modelId : undefined,
      });
      res.json(out);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to run QA review.',
      });
    }
  });

  // Creative Studio (VeloGen AI upgraded features) — server-side verified routes
  app.post('/api/v1/creative-studio/generate-image', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const out = await generateLabImage({
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
        aspectRatio: typeof body.aspectRatio === 'string' ? body.aspectRatio : undefined,
        modelId: typeof body.modelId === 'string' ? body.modelId : undefined,
        imageSize: body.imageSize === '2K' || body.imageSize === '4K' ? body.imageSize : '1K',
      });
      res.json(out);
    } catch (err) {
      if (err instanceof CreativeStudioError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to generate image.',
      });
    }
  });

  app.post(
    '/api/v1/creative-studio/edit-image',
    express.json({ limit: '10mb' }),
    requireVerifiedUser,
    aiRateLimit,
    async (req, res) => {
      try {
        const body = req.body ?? {};
        const out = await editLabImage({
          imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : '',
          imageMimeType: typeof body.imageMimeType === 'string' ? body.imageMimeType : 'image/png',
          editPrompt: typeof body.editPrompt === 'string' ? body.editPrompt : '',
          modelId: typeof body.modelId === 'string' ? body.modelId : undefined,
          aspectRatio: typeof body.aspectRatio === 'string' ? body.aspectRatio : undefined,
          imageSize: body.imageSize === '2K' || body.imageSize === '4K' ? body.imageSize : '1K',
        });
        res.json(out);
      } catch (err) {
        if (err instanceof CreativeStudioError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to edit image.',
        });
      }
    }
  );

  app.post('/api/v1/creative-studio/stylize-scenes', requireVerifiedUser, aiRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const out = await stylizeScenesWithAi({
        scenes: Array.isArray(body.scenes) ? body.scenes : [],
        styles: Array.isArray(body.styles) ? body.styles : [],
      });
      res.json(out);
    } catch (err) {
      if (err instanceof CreativeStudioError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to stylize scenes.',
      });
    }
  });

  app.post(
    '/api/v1/creative-studio/assistant-chat',
    express.json({ limit: '10mb' }),
    requireVerifiedUser,
    aiRateLimit,
    async (req, res) => {
      try {
        const body = req.body ?? {};
        const out = await runCreativeAssistantTurn({
          history: Array.isArray(body.history) ? body.history : [],
          prompt: typeof body.prompt === 'string' ? body.prompt : '',
          deepThinking: body.deepThinking === true,
          imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
          imageMimeType: typeof body.imageMimeType === 'string' ? body.imageMimeType : undefined,
        });
        res.json(out);
      } catch (err) {
        if (err instanceof CreativeStudioError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to run Script Doctor chat.',
        });
      }
    }
  );

  app.post(
    '/api/v1/books/ocr-pages',
    express.json({ limit: '14mb' }),
    requireVerifiedUser,
    aiRateLimit,
    async (req, res) => {
      try {
        const body = req.body ?? {};
        const out = await extractTextFromBookPagesWithGemini({
          pages: Array.isArray(body.pages) ? body.pages : [],
          bookTitle: typeof body.bookTitle === 'string' ? body.bookTitle : undefined,
        });
        res.json(out);
      } catch (err) {
        if (err instanceof BookOcrError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to OCR PDF pages.',
        });
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`CommandAI server listening on http://0.0.0.0:${port}`);
  });
  attachLiveDirectorWebSocket(httpServer);
}

void startServer();
