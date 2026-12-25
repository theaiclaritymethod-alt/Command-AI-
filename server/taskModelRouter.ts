import {
  defaultModelRouter,
  type AiTask,
  type ModelRoute,
  type ModelRouter,
} from '../src/packages/domains/modelRouter.ts';
import {
  AiRouterError,
  executeAiThroughRouter,
  type RouterExecuteInput,
  type RouterExecuteOutput,
} from './aiRouterService.ts';

export interface ExecuteAiTaskInput {
  task: AiTask;
  prompt: string;
  systemInstruction?: string;
  override?: ModelRoute | null;
  allowFreeFallback?: boolean;
  dailyPaidCap?: number;
  paidCallsToday?: number;
  workspaceKey?: string;
  jsonSchema?: Record<string, unknown>;
}

export interface ExecuteAiTaskOutput extends RouterExecuteOutput {
  task: AiTask;
  overrideUsed: boolean;
  routeUsed: ModelRoute;
}

export type RouteExecutorFn = (input: RouterExecuteInput) => Promise<RouterExecuteOutput>;

/**
 * Executes an AI request by resolving its AiTask through ModelRouter rather
 * than forcing callers to hardcode provider/model strings.
 *
 * When a primary route fails (missing key, upstream error, timeout), walks the
 * resolved fallbackRoute chain automatically. Paid routes never silently fall
 * back across providers unless the task's fallback chain explicitly points to a
 * Free route.
 */
export async function executeAiTask(
  input: ExecuteAiTaskInput,
  options?: {
    router?: ModelRouter;
    executor?: RouteExecutorFn;
  }
): Promise<ExecuteAiTaskOutput> {
  const router = options?.router ?? defaultModelRouter;
  const executor = options?.executor ?? executeAiThroughRouter;
  const chain = router.resolveChain(input.task, input.override);
  const overrideUsed = Boolean(input.override);
  const attemptedProviders: string[] = [];
  let lastError: Error | null = null;

  for (let i = 0; i < chain.length; i++) {
    const route = chain[i];
    const isFallback = i > 0;

    // Never silently retry a failed Paid route onto another Paid route
    if (isFallback && route.tier === 'Paid' && chain[i - 1]?.tier === 'Paid') {
      continue;
    }

    try {
      const output = await executor({
        providerId: route.provider,
        modelId: route.modelId,
        tier: route.tier,
        modality: route.modality,
        systemInstruction: input.systemInstruction,
        prompt: input.prompt,
        // Disable inner duplicate fallback when an explicit task chain exists
        allowFreeFallback: i === chain.length - 1 ? input.allowFreeFallback !== false : false,
        dailyPaidCap: input.dailyPaidCap,
        paidCallsToday: input.paidCallsToday,
        workspaceKey: input.workspaceKey,
        jsonSchema: input.jsonSchema,
      });

      return {
        ...output,
        task: input.task,
        overrideUsed,
        routeUsed: route,
        fallbackUsed: output.fallbackUsed || isFallback,
        attemptedProviders: [...attemptedProviders, ...output.attemptedProviders],
      };
    } catch (err) {
      const normalized =
        err instanceof Error ? err : new AiRouterError('Task route execution failed.', 502);
      lastError = normalized;
      attemptedProviders.push(`${route.provider}:${route.modelId} (failed: ${normalized.message.slice(0, 80)})`);
      if (route.tier === 'Paid' && !route.fallbackRoute) {
        break;
      }
    }
  }

  throw lastError ?? new AiRouterError(`All routes failed for AiTask "${input.task}".`, 503);
}
