import type { AiCostTier, AiModality, AiProviderId } from './aiRouter.ts';

/**
 * Task-based AI use cases. Call sites pass an AiTask instead of hardcoding
 * a provider or model string directly inside screens or feature services.
 */
export enum AiTask {
  SUMMARIZE = 'SUMMARIZE',
  CODE_DEBUG = 'CODE_DEBUG',
  IMAGE_CAPTION = 'IMAGE_CAPTION',
  TRANSLATE = 'TRANSLATE',
  FAST_CHAT = 'FAST_CHAT',
  DEEP_REASONING = 'DEEP_REASONING',
  VISION_OCR = 'VISION_OCR',
  COPY_CONTENT = 'COPY_CONTENT',
  IMAGE_GENERATION = 'IMAGE_GENERATION',
  AUDIO_TTS = 'AUDIO_TTS',
}

/**
 * Provider/model routing configuration for an AiTask.
 *
 * Security boundary: API keys are intentionally NOT stored on ModelRoute in
 * shared code so credentials can never leak into client bundles. Server-side
 * execution resolves credentials dynamically via `server/secretKeys.ts`.
 */
export interface ModelRoute {
  provider: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  modality: AiModality;
  temperature?: number;
  maxTokens?: number;
  fallbackRoute?: ModelRoute;
}

export const ALL_AI_TASKS: AiTask[] = Object.values(AiTask);

export const DEFAULT_TASK_ROUTES: Record<AiTask, ModelRoute> = {
  [AiTask.SUMMARIZE]: {
    provider: 'unorouter',
    modelId: 'qwen/qwen-2.5-72b-instruct:free',
    tier: 'Free',
    modality: 'text',
    temperature: 0.25,
    maxTokens: 1200,
    fallbackRoute: {
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      tier: 'Free',
      modality: 'text',
      temperature: 0.25,
      maxTokens: 1200,
    },
  },
  [AiTask.CODE_DEBUG]: {
    provider: 'unorouter',
    modelId: 'deepseek/deepseek-chat:free',
    tier: 'Free',
    modality: 'text',
    temperature: 0.1,
    maxTokens: 2500,
    fallbackRoute: {
      provider: 'qwen',
      modelId: 'qwen2.5-coder-32b-instruct',
      tier: 'Free',
      modality: 'text',
      temperature: 0.1,
      maxTokens: 2500,
      fallbackRoute: {
        provider: 'gemini',
        modelId: 'gemini-2.5-flash',
        tier: 'Free',
        modality: 'text',
        temperature: 0.1,
        maxTokens: 2500,
      },
    },
  },
  [AiTask.IMAGE_CAPTION]: {
    provider: 'gemini',
    modelId: 'gemini-2.5-flash',
    tier: 'Free',
    modality: 'text',
    temperature: 0.3,
    maxTokens: 600,
    fallbackRoute: {
      provider: 'unorouter',
      modelId: 'meta-llama/llama-3.3-70b-instruct:free',
      tier: 'Free',
      modality: 'text',
      temperature: 0.3,
      maxTokens: 600,
    },
  },
  [AiTask.TRANSLATE]: {
    provider: 'qwen',
    modelId: 'qwen-plus',
    tier: 'Free',
    modality: 'text',
    temperature: 0.15,
    maxTokens: 2000,
    fallbackRoute: {
      provider: 'unorouter',
      modelId: 'qwen/qwen-2.5-72b-instruct:free',
      tier: 'Free',
      modality: 'text',
      temperature: 0.15,
      maxTokens: 2000,
    },
  },
  [AiTask.FAST_CHAT]: {
    provider: 'unorouter',
    modelId: 'meta-llama/llama-3.3-70b-instruct:free',
    tier: 'Free',
    modality: 'text',
    temperature: 0.6,
    maxTokens: 900,
    fallbackRoute: {
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      tier: 'Free',
      modality: 'text',
      temperature: 0.6,
      maxTokens: 900,
    },
  },
  [AiTask.DEEP_REASONING]: {
    provider: 'unorouter',
    modelId: 'deepseek/deepseek-chat:free',
    tier: 'Free',
    modality: 'text',
    temperature: 0.2,
    maxTokens: 4000,
    fallbackRoute: {
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      tier: 'Free',
      modality: 'text',
      temperature: 0.2,
      maxTokens: 4000,
    },
  },
  [AiTask.VISION_OCR]: {
    provider: 'gemini',
    modelId: 'gemini-2.5-flash',
    tier: 'Free',
    modality: 'text',
    temperature: 0.0,
    maxTokens: 4000,
  },
  [AiTask.COPY_CONTENT]: {
    provider: 'unorouter',
    modelId: 'qwen/qwen-2.5-72b-instruct:free',
    tier: 'Free',
    modality: 'text',
    temperature: 0.7,
    maxTokens: 2200,
    fallbackRoute: {
      provider: 'unorouter',
      modelId: 'meta-llama/llama-3.3-70b-instruct:free',
      tier: 'Free',
      modality: 'text',
      temperature: 0.7,
      maxTokens: 2200,
      fallbackRoute: {
        provider: 'gemini',
        modelId: 'gemini-2.5-flash',
        tier: 'Free',
        modality: 'text',
        temperature: 0.7,
        maxTokens: 2200,
      },
    },
  },
  [AiTask.IMAGE_GENERATION]: {
    provider: 'cloudflare',
    modelId: '@cf/black-forest-labs/flux-1-schnell',
    tier: 'Free',
    modality: 'image',
    fallbackRoute: {
      provider: 'pollinations',
      modelId: 'sana',
      tier: 'Free',
      modality: 'image',
    },
  },
  [AiTask.AUDIO_TTS]: {
    provider: 'elevenlabs',
    modelId: 'eleven_flash_v2_5',
    tier: 'Free',
    modality: 'audio',
  },
};

export function isAiTask(value: unknown): value is AiTask {
  return typeof value === 'string' && value in AiTask;
}

/**
 * Central task-based AI model router. Resolves an AiTask to its default
 * ModelRoute while allowing an explicit manual override for testing/debugging.
 */
export class ModelRouter {
  private readonly routes: Map<AiTask, ModelRoute>;

  constructor(routes: Partial<Record<AiTask, ModelRoute>> = DEFAULT_TASK_ROUTES) {
    this.routes = new Map<AiTask, ModelRoute>();
    for (const [task, route] of Object.entries(routes) as Array<[AiTask, ModelRoute | undefined]>) {
      if (route) {
        this.routes.set(task, route);
      }
    }
  }

  resolve(task: AiTask, override?: ModelRoute | null): ModelRoute {
    if (override) return override;
    const configured = this.routes.get(task);
    if (!configured) {
      throw new Error(`No ModelRoute configured for AiTask "${task}".`);
    }
    return configured;
  }

  /**
   * Returns the ordered primary -> fallback chain with cycle protection.
   */
  resolveChain(task: AiTask, override?: ModelRoute | null): ModelRoute[] {
    const start = this.resolve(task, override);
    const chain: ModelRoute[] = [];
    const seen = new Set<string>();
    let current: ModelRoute | undefined = start;

    while (current) {
      const signature = `${current.provider}::${current.modelId}::${current.modality}`;
      if (seen.has(signature)) break;
      seen.add(signature);
      chain.push(current);
      current = current.fallbackRoute;
    }

    return chain;
  }

  listRoutes(): Record<AiTask, ModelRoute> {
    const out = {} as Record<AiTask, ModelRoute>;
    for (const [task, route] of this.routes.entries()) {
      out[task] = route;
    }
    return out;
  }
}

export const defaultModelRouter = new ModelRouter();
