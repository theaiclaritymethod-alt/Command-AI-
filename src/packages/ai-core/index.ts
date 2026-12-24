import type { WorkflowStage } from '../shared/types.ts';

/**
 * OpenAI Responses API Integration Boundary (Prepared Architecture Only).
 *
 * AI orchestration is intentionally deferred to Phase 2.
 * All user commands route exclusively through the Executive Director interface,
 * which will invoke `ResponsesOrchestrator` on the server API layer.
 */
export interface ResponsesClientConfig {
  provider: 'openai-responses-api';
  model: string;
  storeResponses: boolean;
  reasoningEffort: 'low' | 'medium' | 'high';
}

export interface ExecutivePlanRequest {
  missionId: string;
  organizationId: string;
  goal: string;
  businessContext: {
    businessName: string;
    industry: string;
    brandVoice: string;
    primaryGoal: string;
  };
}

export interface AgentDelegationSpec {
  roleKey: string;
  stage: WorkflowStage;
  objective: string;
  expectedDeliverable: string;
}

export interface ExecutivePlanResponse {
  missionId: string;
  executiveSummary: string;
  delegations: AgentDelegationSpec[];
  orchestrationEnabled: false;
}

export const DEFAULT_RESPONSES_CONFIG: ResponsesClientConfig = {
  provider: 'openai-responses-api',
  model: 'gpt-4.1',
  storeResponses: true,
  reasoningEffort: 'medium',
};

export interface ResponsesOrchestratorPort {
  readonly isConfigured: boolean;
  preparePlanEnvelope(request: ExecutivePlanRequest): ExecutivePlanResponse;
}

export const aiCorePort: ResponsesOrchestratorPort = {
  isConfigured: false,
  preparePlanEnvelope(request) {
    return {
      missionId: request.missionId,
      executiveSummary:
        'Mission logged in Planning status. Executive Director orchestration will activate in the Responses API phase.',
      delegations: [],
      orchestrationEnabled: false,
    };
  },
};
