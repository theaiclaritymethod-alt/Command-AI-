import type { AiCostTier, AiProviderId } from '../src/packages/domains/aiRouter.ts';
import type { ContentProductionStatus } from '../src/packages/shared/types.ts';
import {
  extractSpokenTtsScript,
  stripMarkdownDelimiters,
  truncateCleanly,
} from '../src/packages/domains/ttsSanitizer.ts';
import { executeAiThroughRouter } from './aiRouterService.ts';

export interface GeneratedCalendarRow {
  day: number;
  theme: string;
  scene: string;
  sceneOrder: number;
  scenePurpose: string;
  imagePrompt: string;
  animationPrompt: string;
  voiceover: string;
  onScreenText: string;
  productionStatus: ContentProductionStatus;
}

export interface ContentCalendarRoutingOptions {
  providerId?: AiProviderId;
  modelId?: string;
  tier?: AiCostTier;
  allowFreeFallback?: boolean;
  dailyPaidCap?: number;
  paidCallsToday?: number;
  workspaceKey?: string;
}

function extractJsonArray(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() || trimmed;
  const start = candidate.indexOf('[');
  const objStart = candidate.indexOf('{');
  if (objStart >= 0 && (start === -1 || objStart < start)) {
    return candidate.slice(objStart).trim();
  }
  if (start > 0) {
    return candidate.slice(start).trim();
  }
  return candidate;
}

export interface BlueprintExcerptInput {
  bookTitle: string;
  chapterTitle: string;
  text: string;
}

export interface MasterPromptInput {
  name: string;
  category?: string;
  projectScope?: string;
  prompt: string;
}

function formatMasterPromptsBlock(masterPrompts?: MasterPromptInput[]): string {
  if (!Array.isArray(masterPrompts) || masterPrompts.length === 0) return '';
  const cleaned = masterPrompts
    .filter((p) => typeof p?.prompt === 'string' && p.prompt.trim().length > 10)
    .slice(0, 6)
    .map(
      (p, idx) =>
        `[Master Prompt ${idx + 1} — "${String(p.name || 'Template').slice(0, 120)}"${p.category ? ` · ${String(p.category).slice(0, 60)}` : ''}${p.projectScope ? ` · ${String(p.projectScope).slice(0, 60)}` : ''}]\n${p.prompt.trim().slice(0, 4500)}`
    );
  return cleaned.join('\n\n');
}

function formatExcerptBlock(heading: string, excerpts?: BlueprintExcerptInput[]): string {
  if (!Array.isArray(excerpts) || excerpts.length === 0) return '';
  const cleaned = excerpts
    .filter((e) => typeof e?.text === 'string' && e.text.trim().length > 20)
    .slice(0, 6)
    .map(
      (e, idx) =>
        `[${heading} ${idx + 1} — "${String(e.bookTitle || 'Book').slice(0, 140)}", ${String(e.chapterTitle || 'Section').slice(0, 90)}]\n${e.text.trim().slice(0, 1500)}`
    );
  if (cleaned.length === 0) return '';
  return cleaned.join('\n\n');
}

export async function generateContentCalendarWithCreativeDirector(params: {
  projectTitle: string;
  projectDescription: string;
  brandVoice?: string;
  visualPalette?: string;
  campaignFocus?: string;
  aspectRatio?: '9:16' | '16:9' | '1:1';
  startDay: number;
  dayCount: number;
  scenesPerDay: number;
  blueprintExcerpts?: BlueprintExcerptInput[];
  sourceBookExcerpts?: BlueprintExcerptInput[];
  masterPrompts?: MasterPromptInput[];
  routing?: ContentCalendarRoutingOptions;
}): Promise<{
  items: GeneratedCalendarRow[];
  providerUsed: AiProviderId;
  modelUsed: string;
  tierUsed: AiCostTier;
  latencyMs: number;
  usedBlueprint: boolean;
  usedMasterPrompts: number;
}> {
  const startDay = Math.min(365, Math.max(1, Math.round(params.startDay || 1)));
  const dayCount = Math.min(14, Math.max(1, Math.round(params.dayCount || 5)));
  const scenesPerDay = Math.min(5, Math.max(1, Math.round(params.scenesPerDay || 3)));
  const aspectRatio =
    params.aspectRatio === '16:9' || params.aspectRatio === '1:1'
      ? params.aspectRatio
      : '9:16';

  const orientationWord =
    aspectRatio === '9:16' ? 'vertical 9:16' : aspectRatio === '16:9' ? 'horizontal 16:9' : 'square 1:1';

  const blueprintBlock = formatExcerptBlock('Blueprint', params.blueprintExcerpts);
  const sourceBlock = formatExcerptBlock('Source Book', params.sourceBookExcerpts);
  const masterPromptBlock = formatMasterPromptsBlock(params.masterPrompts);
  const usedMasterPrompts = masterPromptBlock
    ? Math.min(6, (params.masterPrompts ?? []).filter((p) => p?.prompt?.trim().length > 10).length)
    : 0;
  const usedBlueprint = blueprintBlock.length > 0;

  const systemInstruction = `You are the Creative Director for CommandAI, trained on the user's content-creation blueprint${usedBlueprint ? ' provided below' : ''}${usedMasterPrompts > 0 ? ' and saved Master Prompt Library templates' : ''}.
${usedBlueprint ? 'STRICT METHODOLOGY RULE: Structure the daily progression, themes, content pillars, hooks, CTAs, and prompt richness faithfully according to the BLUEPRINT EXCERPTS below. Adapt the blueprint directly to the target project — never copy unrelated examples verbatim.\n' : ''}${usedMasterPrompts > 0 ? 'MASTER PROMPT RULE: Apply the voice guardrails, banned phrases, storytelling pacing, hook structures, visual preservation rules, scene durations, audio rules (e.g., no music / natural ambient sound only), and overlay rules from the MASTER PROMPTS below across every generated row. If a Master Prompt explicitly specifies its own style (for example, preserving an original painting\'s medium, brushwork, color palette, and period features without photorealizing), or specifies spoken voice-over on EVERY scene (such as 5 continuous 8-second scenes = 40 seconds), follow the Master Prompt over the generic defaults below.\n' : ''}
Generate a production-ready multi-day social content calendar in the EXACT 9-column schema below:
1. day (integer, starting at ${startDay} through ${startDay + dayCount - 1})
2. theme (concise episode title for that day, aligned with the blueprint arc or Master Prompt topic)
3. scene ("Scene 1", "Scene 2", etc.)
4. scenePurpose (e.g., "Opening hook", "Core contrast / proof", "Call to action" — or the exact scene beat/timecode from a Master Prompt such as "0:00-0:08 First-person POV entry")
5. imagePrompt (detailed, copy/paste-ready visual reference prompt in plain prose with ZERO markdown like "**" or "#". Specify subject, setting, composition, lighting, ${orientationWord}, palette/style, "no readable text, no logos". Complete every sentence cleanly without cutting off mid-word. If a Master Prompt specifies painting/artwork preservation, instruct to use the uploaded painting as the exact visual reference and do NOT modernize, smooth, or photorealize it.)
6. animationPrompt (detailed, copy/paste-ready subtle, stable camera & natural organic motion prompt in plain prose with ZERO markdown syntax ("**", "__", "\`"). Complete all motion, lighting, and texture details cleanly without mid-sentence truncation. If a Master Prompt requires "no music / natural ambient sound only", append a clear audio directive at the end such as "Ambient audio cue: [natural environment sound]; no music, ambient sound and voice-over only.")
7. voiceover (ONLY the exact natural spoken words to be read aloud by a TTS voice generator — plain conversational sentences with natural punctuation. NEVER include timing/word-count notes like "(15 words | ~6.5 sec)", stage directions, [brackets], (parenthetical cues), speaker labels like "VO:" or "Voice-Over:", SSML/HTML tags, or markdown formatting. If a Master Prompt calls for per-scene voice-over — such as a 5-scene 40-second painting video — write a tailored spoken line for EACH scene 1..${scenesPerDay}. Otherwise, put the full voiceover on Scene 1 and leave Scene 2..${scenesPerDay} as an empty string "".)
8. onScreenText (concise overlay caption phrase for post-production only; use " | " to separate multi-line beats)
9. productionStatus (always set to "Prompt pack complete – image not generated")

Generate EXACTLY ${dayCount} days × ${scenesPerDay} scenes = ${dayCount * scenesPerDay} objects.
Return strictly a JSON array matching the schema.`;

  const prompt = [
    `Project: ${params.projectTitle}`,
    `Description: ${params.projectDescription || 'Brand content campaign'}`,
    `Brand Voice: ${params.brandVoice || 'Clear, practical, grounded, plain English'}`,
    `Visual Palette / Style: ${params.visualPalette || 'Cohesive realistic editorial photography, deep navy, teal and subtle gold accents, natural daylight'}`,
    `Campaign Focus / Topics: ${params.campaignFocus || 'Educational, problem-solution, practical tips, and soft CTA aligned to the project'}`,
    `Format: ${orientationWord}`,
    `Days: Day ${startDay} to Day ${startDay + dayCount - 1} (${scenesPerDay} scenes per day).`,
    blueprintBlock
      ? `--- BLUEPRINT EXCERPTS (HOW TO STRUCTURE & EXPAND PROMPTS) ---\n${blueprintBlock}`
      : '',
    masterPromptBlock
      ? `--- MASTER PROMPT TEMPLATES (FOLLOW VOICE, GUARDRAILS & STORY STRUCTURE) ---\n${masterPromptBlock}`
      : '',
    sourceBlock
      ? `--- PROJECT SOURCE BOOK EXCERPTS (REAL CONTENT TO TEACH) ---\n${sourceBlock}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const out = await executeAiThroughRouter({
    providerId: params.routing?.providerId ?? 'gemini',
    modelId: params.routing?.modelId?.trim() || 'gemini-helium',
    tier: params.routing?.tier ?? 'Free',
    modality: 'text',
    allowFreeFallback: params.routing?.allowFreeFallback ?? true,
    dailyPaidCap: params.routing?.dailyPaidCap ?? 20,
    paidCallsToday: params.routing?.paidCallsToday ?? 0,
    workspaceKey: params.routing?.workspaceKey ?? 'default',
    systemInstruction,
    prompt,
    jsonSchema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          day: { type: 'integer' },
          theme: { type: 'string' },
          scene: { type: 'string' },
          scenePurpose: { type: 'string' },
          imagePrompt: { type: 'string' },
          animationPrompt: { type: 'string' },
          voiceover: { type: 'string' },
          onScreenText: { type: 'string' },
          productionStatus: { type: 'string' },
        },
        required: [
          'day',
          'theme',
          'scene',
          'scenePurpose',
          'imagePrompt',
          'animationPrompt',
          'voiceover',
          'onScreenText',
          'productionStatus',
        ],
      },
    },
  });

  const parsedRaw = JSON.parse(extractJsonArray(out.text)) as
    | Array<Record<string, unknown>>
    | { items?: Array<Record<string, unknown>>; calendar?: Array<Record<string, unknown>> };

  const list = Array.isArray(parsedRaw)
    ? parsedRaw
    : Array.isArray(parsedRaw?.items)
      ? parsedRaw.items
      : Array.isArray(parsedRaw?.calendar)
        ? parsedRaw.calendar
        : [];

  const items: GeneratedCalendarRow[] = list
    .slice(0, dayCount * scenesPerDay)
    .map((raw, idx) => {
      const fallbackDay = startDay + Math.floor(idx / scenesPerDay);
      const fallbackOrder = (idx % scenesPerDay) + 1;
      const dayNum = Math.min(365, Math.max(1, Number(raw.day) || fallbackDay));
      const sceneStr = String(raw.scene ?? `Scene ${fallbackOrder}`).trim().slice(0, 60) || `Scene ${fallbackOrder}`;
      const matchNum = sceneStr.match(/(\d+)/);
      const sceneOrder = Math.min(20, Math.max(1, matchNum ? Number(matchNum[1]) : fallbackOrder));

      const rawVo = String(raw.voiceover ?? '').trim();
      const cleanedVo = extractSpokenTtsScript(rawVo) || stripMarkdownDelimiters(rawVo);
      return {
        day: dayNum,
        theme: stripMarkdownDelimiters(String(raw.theme ?? `Day ${dayNum} Episode`)).slice(0, 240) || `Day ${dayNum} Episode`,
        scene: sceneStr,
        sceneOrder,
        scenePurpose: stripMarkdownDelimiters(String(raw.scenePurpose ?? 'Scene beat')).slice(0, 200),
        imagePrompt: truncateCleanly(stripMarkdownDelimiters(String(raw.imagePrompt ?? '')), 2900),
        animationPrompt: truncateCleanly(stripMarkdownDelimiters(String(raw.animationPrompt ?? '')), 2900),
        voiceover: truncateCleanly(cleanedVo, 3900),
        onScreenText: stripMarkdownDelimiters(String(raw.onScreenText ?? '')).slice(0, 500),
        productionStatus: 'Prompt pack complete – image not generated',
      };
    });

  return {
    items,
    providerUsed: out.providerId,
    modelUsed: out.modelId,
    tierUsed: out.tier,
    latencyMs: out.latencyMs,
    usedBlueprint,
    usedMasterPrompts,
  };
}

export async function expandCalendarPromptWithBlueprint(params: {
  projectTitle: string;
  projectDescription?: string;
  brandVoice?: string;
  visualPalette?: string;
  aspectRatio?: '9:16' | '16:9' | '1:1';
  day: number;
  theme: string;
  scene: string;
  scenePurpose?: string;
  imagePrompt?: string;
  animationPrompt?: string;
  voiceover?: string;
  onScreenText?: string;
  expansionInstructions?: string;
  blueprintExcerpts?: BlueprintExcerptInput[];
  sourceBookExcerpts?: BlueprintExcerptInput[];
  masterPrompts?: MasterPromptInput[];
  routing?: ContentCalendarRoutingOptions;
}): Promise<{
  imagePrompt: string;
  animationPrompt: string;
  voiceover: string;
  onScreenText: string;
  blueprintNotes: string;
  providerUsed: AiProviderId;
  modelUsed: string;
  latencyMs: number;
  usedBlueprint: boolean;
  usedMasterPrompts: number;
}> {
  const aspectRatio =
    params.aspectRatio === '16:9' || params.aspectRatio === '1:1'
      ? params.aspectRatio
      : '9:16';
  const orientationWord =
    aspectRatio === '9:16' ? 'vertical 9:16' : aspectRatio === '16:9' ? 'horizontal 16:9' : 'square 1:1';

  const blueprintBlock = formatExcerptBlock('Blueprint', params.blueprintExcerpts);
  const sourceBlock = formatExcerptBlock('Source Book', params.sourceBookExcerpts);
  const masterPromptBlock = formatMasterPromptsBlock(params.masterPrompts);
  const usedMasterPrompts = masterPromptBlock
    ? Math.min(6, (params.masterPrompts ?? []).filter((p) => p?.prompt?.trim().length > 10).length)
    : 0;
  const usedBlueprint = blueprintBlock.length > 0;
  const isSceneOne = /(?:^|\D)1(?:\D|$)/.test(params.scene || 'Scene 1') || !params.scene;
  const keepVoiceover = isSceneOne || Boolean(params.voiceover && params.voiceover.trim().length > 0);

  const systemInstruction = `You are the Creative Director for CommandAI.
Your job is to EXPAND and ELEVATE an existing content calendar scene prompt into a rich, copy/paste-ready production prompt pack following ${usedBlueprint ? 'the exact blueprint provided below' : 'professional 30-day short-form content best practices'}${usedMasterPrompts > 0 ? ' and the user\'s saved Master Prompts' : ''}.

Rules:
1. imagePrompt: Expand into a vivid, copy/paste-ready visual reference prompt in plain prose with ZERO markdown ("**", "__", "\`", "#"). Complete every sentence cleanly with subject, environment, framing, depth of field, lighting mood, color palette, ${orientationWord}, and "no readable text, no logos". If a Master Prompt requires preserving an original painting/artwork's medium, brushwork, texture, and period features, honor that strictly — do NOT modernize, smooth, or photorealize it.
2. animationPrompt: Expand into a smooth, physically grounded camera & natural organic motion prompt in plain prose with ZERO markdown syntax, completing all motion and texture details without truncation. If a Master Prompt requires "no music / natural ambient sound only", append a clear audio directive at the end such as "Ambient audio cue: [natural environment sound]; no music, ambient sound and voice-over only."
3. voiceover: ${keepVoiceover ? 'Expand into clear, natural spoken words strictly ready for a TTS voice generator — plain conversational sentences with natural punctuation. NEVER include timing/word-count notes like "(15 words | ~6.5 sec)", stage directions, [brackets], (parenthetical notes), speaker labels like "VO:", SSML/HTML tags, or markdown.' : 'If an active Master Prompt explicitly requires voice-over on every scene (such as a 5×8s painting video), write a tailored spoken line matching this scene beat with zero timing metadata or markdown; otherwise return an empty string "" since voiceover normally lives on Scene 1.'}
4. onScreenText: Tighten into punchy post-production-only overlay caption beats separated by " | ".
5. blueprintNotes: Briefly (1–2 sentences) explain what blueprint principles or master prompt rules you applied.
Return strictly valid JSON matching the schema.`;

  const prompt = [
    `Project: ${params.projectTitle}`,
    params.projectDescription ? `Project Description: ${params.projectDescription}` : '',
    params.brandVoice ? `Brand Voice: ${params.brandVoice}` : '',
    params.visualPalette ? `Visual Palette / Style: ${params.visualPalette}` : '',
    `Scene: Day ${params.day} — ${params.scene} (${params.scenePurpose || 'Scene beat'})`,
    `Episode Theme: ${params.theme}`,
    `Current Image Prompt: ${params.imagePrompt || '(empty — draft from theme and scene purpose)'}`,
    `Current Animation Prompt: ${params.animationPrompt || '(empty — draft matching motion prompt)'}`,
    `Current Voiceover: ${params.voiceover || '(none)'}`,
    `Current On-Screen Text: ${params.onScreenText || '(none)'}`,
    params.expansionInstructions ? `Extra Focus: ${params.expansionInstructions}` : '',
    blueprintBlock ? `--- BLUEPRINT EXCERPTS (FOLLOW THIS METHODOLOGY) ---\n${blueprintBlock}` : '',
    masterPromptBlock
      ? `--- MASTER PROMPT TEMPLATES (FOLLOW VOICE, GUARDRAILS & STORY STRUCTURE) ---\n${masterPromptBlock}`
      : '',
    sourceBlock ? `--- SOURCE BOOK EXCERPTS (STAY FAITHFUL TO THIS CONTENT) ---\n${sourceBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const out = await executeAiThroughRouter({
    providerId: params.routing?.providerId ?? 'gemini',
    modelId: params.routing?.modelId?.trim() || 'gemini-helium',
    tier: params.routing?.tier ?? 'Free',
    modality: 'text',
    allowFreeFallback: params.routing?.allowFreeFallback ?? true,
    dailyPaidCap: params.routing?.dailyPaidCap ?? 20,
    paidCallsToday: params.routing?.paidCallsToday ?? 0,
    workspaceKey: params.routing?.workspaceKey ?? 'default',
    systemInstruction,
    prompt,
    jsonSchema: {
      type: 'object',
      properties: {
        imagePrompt: { type: 'string' },
        animationPrompt: { type: 'string' },
        voiceover: { type: 'string' },
        onScreenText: { type: 'string' },
        blueprintNotes: { type: 'string' },
      },
      required: ['imagePrompt', 'animationPrompt', 'voiceover', 'onScreenText', 'blueprintNotes'],
    },
  });

  const parsed = JSON.parse(extractJsonArray(out.text)) as Record<string, unknown>;
  const rawVo = String(parsed.voiceover ?? params.voiceover ?? '').trim();
  return {
    imagePrompt: truncateCleanly(stripMarkdownDelimiters(String(parsed.imagePrompt ?? params.imagePrompt ?? '')), 2900),
    animationPrompt: truncateCleanly(stripMarkdownDelimiters(String(parsed.animationPrompt ?? params.animationPrompt ?? '')), 2900),
    voiceover: truncateCleanly(extractSpokenTtsScript(rawVo) || stripMarkdownDelimiters(rawVo), 3900),
    onScreenText: stripMarkdownDelimiters(String(parsed.onScreenText ?? params.onScreenText ?? '')).slice(0, 500),
    blueprintNotes: stripMarkdownDelimiters(String(parsed.blueprintNotes ?? '')).slice(0, 600),
    providerUsed: out.providerId,
    modelUsed: out.modelId,
    latencyMs: out.latencyMs,
    usedBlueprint,
    usedMasterPrompts,
  };
}
