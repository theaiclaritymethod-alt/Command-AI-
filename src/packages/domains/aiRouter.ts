export type AiProviderId =
  | 'unorouter'
  | 'cloudflare'
  | 'pollinations'
  | 'gemini'
  | 'qwen'
  | 'elevenlabs'
  | 'openai'
  | 'openrouter'
  | 'custom-1'
  | 'custom-2';

export type AiCostTier = 'Free' | 'Paid';

export type AiModality = 'text' | 'image' | 'audio';

export type AiTaskCategory =
  | 'Strategy & Mission'
  | 'Copy & Content'
  | 'Code & Trading'
  | 'Video & Creative'
  | 'Knowledge Audit'
  | 'Image & Visual'
  | 'Audio & Voice';

export interface AiModelOption {
  id: string;
  providerId: AiProviderId;
  modelId: string;
  label: string;
  tier: AiCostTier;
  modality: AiModality;
  specialty: string;
  description: string;
  isCustom?: boolean;
}

export interface AiProviderDescriptor {
  id: AiProviderId;
  label: string;
  envVarName: string;
  optionalUrlEnvVar?: string;
  modality: 'llm' | 'audio';
  supportsLiveSync: boolean;
  summary: string;
}

export const AI_TASK_CATEGORIES: AiTaskCategory[] = [
  'Strategy & Mission',
  'Copy & Content',
  'Code & Trading',
  'Video & Creative',
  'Knowledge Audit',
  'Image & Visual',
  'Audio & Voice',
];

export const AI_PROVIDERS: AiProviderDescriptor[] = [
  {
    id: 'unorouter',
    label: 'UnoRouter',
    envVarName: 'UNOROUTER_API_KEY',
    optionalUrlEnvVar: 'UNOROUTER_BASE_URL',
    modality: 'llm',
    supportsLiveSync: true,
    summary: 'Unified gateway for free-tier & pay-as-you-go models through one shared key.',
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    envVarName: 'CLOUDFLARE_API_TOKEN',
    optionalUrlEnvVar: 'CLOUDFLARE_ACCOUNT_ID',
    modality: 'llm',
    supportsLiveSync: false,
    summary: '$0 Free tier (10,000 Neurons/day, hard-stops at cap) for FLUX.1-schnell images.',
  },
  {
    id: 'pollinations',
    label: 'Pollinations Classic',
    envVarName: 'No API Key Needed ($0)',
    modality: 'llm',
    supportsLiveSync: false,
    summary: 'Zero-setup $0 image fallback (1 image / 45s per IP, up to 768x768, sana model).',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    envVarName: 'GEMINI_API_KEY',
    modality: 'llm',
    supportsLiveSync: false,
    summary: 'Free-tier Flash models plus Paid reasoning & image models.',
  },
  {
    id: 'qwen',
    label: 'Qwen (DashScope)',
    envVarName: 'QWEN_API_KEY',
    optionalUrlEnvVar: 'QWEN_BASE_URL',
    modality: 'llm',
    supportsLiveSync: true,
    summary: 'Fast Qwen text, coding, and multilingual reasoning models.',
  },
  {
    id: 'elevenlabs',
    label: 'ElevenLabs',
    envVarName: 'ELEVENLABS_API_KEY',
    modality: 'audio',
    supportsLiveSync: true,
    summary: 'Studio narration and voiceovers for Video Studio & training.',
  },
  {
    id: 'openai',
    label: 'OpenAI (Extra Slot)',
    envVarName: 'OPENAI_API_KEY',
    modality: 'llm',
    supportsLiveSync: true,
    summary: 'Optional slot if you add an OpenAI key in Settings > Secrets.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Extra Slot)',
    envVarName: 'OPENROUTER_API_KEY',
    modality: 'llm',
    supportsLiveSync: true,
    summary: 'Optional extra multi-model router key slot.',
  },
  {
    id: 'custom-1',
    label: 'Custom Provider 1',
    envVarName: 'CUSTOM_AI_API_KEY',
    optionalUrlEnvVar: 'CUSTOM_AI_BASE_URL',
    modality: 'llm',
    supportsLiveSync: true,
    summary: 'Any extra OpenAI-compatible API endpoint configured in Secrets.',
  },
  {
    id: 'custom-2',
    label: 'Custom Provider 2',
    envVarName: 'CUSTOM_AI_2_API_KEY',
    optionalUrlEnvVar: 'CUSTOM_AI_2_BASE_URL',
    modality: 'llm',
    supportsLiveSync: true,
    summary: 'Second extensible OpenAI-compatible endpoint slot in Secrets.',
  },
];

export const BUILTIN_AI_MODELS: AiModelOption[] = [
  // UnoRouter Free Defaults
  {
    id: 'unorouter::deepseek/deepseek-chat:free',
    providerId: 'unorouter',
    modelId: 'deepseek/deepseek-chat:free',
    label: 'UnoRouter · DeepSeek Chat (Free)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Strategy, Text & Logic',
    description: 'Strong free workhorse for mission planning, SOPs, and general reasoning.',
  },
  {
    id: 'unorouter::qwen/qwen-2.5-72b-instruct:free',
    providerId: 'unorouter',
    modelId: 'qwen/qwen-2.5-72b-instruct:free',
    label: 'UnoRouter · Qwen 2.5 72B (Free)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Copy, Summaries & Structured Outputs',
    description: 'Great free model for book-aligned content, emails, and prompt rewrites.',
  },
  {
    id: 'unorouter::meta-llama/llama-3.3-70b-instruct:free',
    providerId: 'unorouter',
    modelId: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'UnoRouter · Llama 3.3 70B (Free)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Fast Text & Creative Drafts',
    description: 'Reliable free fallback for everyday copy and brainstorming.',
  },
  {
    id: 'unorouter::anthropic/claude-sonnet-4',
    providerId: 'unorouter',
    modelId: 'anthropic/claude-sonnet-4',
    label: 'UnoRouter · Claude Sonnet 4 (Paid)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Heavy Copy, Brand Voice & Strategy',
    description: 'High-nuance writing and long-form strategy via your UnoRouter balance.',
  },
  {
    id: 'unorouter::openai/gpt-4.1',
    providerId: 'unorouter',
    modelId: 'openai/gpt-4.1',
    label: 'UnoRouter · GPT-4.1 (Paid)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Heavy Coding, Logic & Compliance',
    description: 'Strong multi-step instruction following and code auditing via UnoRouter.',
  },

  // Gemini Models
  {
    id: 'gemini::gemini-helium',
    providerId: 'gemini',
    modelId: 'gemini-helium',
    label: 'Gemini Helium (Free/Default Fast)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Fast Missions, Video Beats & Everyday Tasks',
    description: 'Recommended default Gemini model with strong reliability and speed on the Free tier.',
  },
  {
    id: 'gemini::gemini-4-hydrogen',
    providerId: 'gemini',
    modelId: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Free/Flash)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Video Beats, JSON & Everyday Tasks',
    description: 'Balanced Gemini model available on the Free tier (auto-falls back during demand spikes).',
  },
  {
    id: 'gemini::gemini-3.5-flash-lite',
    providerId: 'gemini',
    modelId: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Free/Fast)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Rapid Audits & Short Replies',
    description: 'Lowest-latency Gemini option for quick knowledge checks and tagging.',
  },
  {
    id: 'gemini::gemini-4-neon',
    providerId: 'gemini',
    modelId: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Paid/Heavy)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Complex Reasoning & MQL5 Code',
    description: 'High-capability Gemini reasoning model (requires billing-enabled key).',
  },
  {
    id: 'gemini::gemini-4-carbon',
    providerId: 'gemini',
    modelId: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Paid/Deep Audit)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Deep Debugging & Compliance',
    description: 'Maximum depth for hard architectural and compliance reviews (Paid key).',
  },
  {
    id: 'gemini::gemini-3.1-flash-lite-image',
    providerId: 'gemini',
    modelId: 'gemini-3.1-flash-lite-image',
    label: 'Gemini Flash Image (Paid/Image)',
    tier: 'Paid',
    modality: 'image',
    specialty: 'Visual Concept & Thumbnail Gen',
    description: 'Generates visual reference images directly (requires Paid Gemini key).',
  },
  {
    id: 'gemini::gemini-nano-banana-3',
    providerId: 'gemini',
    modelId: 'gemini-nano-banana-3',
    label: 'Gemini Nano Banana 3 (Paid/Pro Image)',
    tier: 'Paid',
    modality: 'image',
    specialty: 'High-Resolution Editorial Images',
    description: 'High-resolution image generation for covers & brand assets (Paid key).',
  },

  // $0 Free Image Models
  {
    id: 'cloudflare::@cf/black-forest-labs/flux-1-schnell',
    providerId: 'cloudflare',
    modelId: '@cf/black-forest-labs/flux-1-schnell',
    label: 'Cloudflare · FLUX.1 Schnell ($0 Free Tier)',
    tier: 'Free',
    modality: 'image',
    specialty: 'Scene Keyframes, Portraits & Covers (~200/day Free)',
    description: '10,000 Neurons/day on Cloudflare Free Plan — hard-stops at cap with $0 overage.',
  },
  {
    id: 'pollinations::sana',
    providerId: 'pollinations',
    modelId: 'sana',
    label: 'Pollinations Classic · Sana ($0 No-Key)',
    tier: 'Free',
    modality: 'image',
    specialty: 'Zero-Setup $0 Image Fallback (1 / 45s per IP)',
    description: 'No API key or card needed; capped at 768x768 resolution.',
  },

  // Qwen Direct Models
  {
    id: 'qwen::qwen-turbo',
    providerId: 'qwen',
    modelId: 'qwen-turbo',
    label: 'Qwen Turbo (Free/Low-Cost)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Fast Text & Prompt Variants',
    description: 'Rapid Qwen model ideal for everyday drafts and comparisons.',
  },
  {
    id: 'qwen::qwen-plus',
    providerId: 'qwen',
    modelId: 'qwen-plus',
    label: 'Qwen Plus (Paid/Balanced)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Balanced Copy & Reasoning',
    description: 'Mid-tier Qwen model for stronger instruction adherence.',
  },
  {
    id: 'qwen::qwen-max',
    providerId: 'qwen',
    modelId: 'qwen-max',
    label: 'Qwen Max (Paid/Heavy)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Heavy Reasoning & Strategy',
    description: 'Flagship Qwen model for demanding analysis.',
  },
  {
    id: 'qwen::qwen-coder-plus',
    providerId: 'qwen',
    modelId: 'qwen-coder-plus',
    label: 'Qwen Coder Plus (Paid/Code)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'MQL5 Trading Bots & App Code',
    description: 'Code-specialized Qwen model for debugging and generating EAs.',
  },

  // Optional Extra Provider Slots
  {
    id: 'openai::gpt-4.1-mini',
    providerId: 'openai',
    modelId: 'gpt-4.1-mini',
    label: 'OpenAI · GPT-4.1 Mini (Paid)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Fast Structured Text',
    description: 'Available when OPENAI_API_KEY is added to Secrets.',
  },
  {
    id: 'openai::gpt-4.1',
    providerId: 'openai',
    modelId: 'gpt-4.1',
    label: 'OpenAI · GPT-4.1 (Paid)',
    tier: 'Paid',
    modality: 'text',
    specialty: 'Heavy Reasoning & Writing',
    description: 'Available when OPENAI_API_KEY is added to Secrets.',
  },
  {
    id: 'openrouter::openrouter/free',
    providerId: 'openrouter',
    modelId: 'openrouter/free',
    label: 'OpenRouter · Free Auto-Router (Free)',
    tier: 'Free',
    modality: 'text',
    specialty: 'Free Multi-Model Routing',
    description: 'Available when OPENROUTER_API_KEY is added to Secrets.',
  },

  // ElevenLabs Voiceovers
  {
    id: 'elevenlabs::eleven_flash_v2_5',
    providerId: 'elevenlabs',
    modelId: 'eleven_flash_v2_5',
    label: 'ElevenLabs Flash v2.5 (Fast TTS)',
    tier: 'Free',
    modality: 'audio',
    specialty: 'Low-Latency Script Voiceovers',
    description: 'Fast, low-credit voiceover generation for Video Studio script beats.',
  },
  {
    id: 'elevenlabs::eleven_multilingual_v2',
    providerId: 'elevenlabs',
    modelId: 'eleven_multilingual_v2',
    label: 'ElevenLabs Multilingual v2 (Studio TTS)',
    tier: 'Paid',
    modality: 'audio',
    specialty: 'High-Fidelity Narration & Books',
    description: 'Rich expressive narration for finished videos & course previews.',
  },
];

export function parseCustomModelsJson(raw: string): AiModelOption[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: AiModelOption[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const providerId = String(obj.providerId ?? '').trim() as AiProviderId;
      const modelId = String(obj.modelId ?? '').trim();
      const label = String(obj.label ?? modelId).trim();
      const tier: AiCostTier = obj.tier === 'Paid' ? 'Paid' : 'Free';
      const modality: AiModality =
        obj.modality === 'image' || obj.modality === 'audio' ? obj.modality : 'text';
      const specialty = String(obj.specialty ?? 'Custom Model').trim();
      if (!providerId || !modelId) continue;
      out.push({
        id: `${providerId}::${modelId}`,
        providerId,
        modelId,
        label: label || modelId,
        tier,
        modality,
        specialty,
        description: String(obj.description ?? 'Custom model added for comparison.').trim(),
        isCustom: true,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeCustomModels(models: AiModelOption[]): string {
  const compact = models.slice(0, 25).map((m) => ({
    providerId: m.providerId,
    modelId: m.modelId,
    label: m.label.slice(0, 80),
    tier: m.tier,
    modality: m.modality,
    specialty: m.specialty.slice(0, 60),
    description: m.description.slice(0, 120),
  }));
  const json = JSON.stringify(compact);
  if (json.length <= 7900) return json;
  return JSON.stringify(compact.slice(0, 12));
}
