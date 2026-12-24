import {
  BRAND_GUARDRAIL_MAP,
  enforceFacelessShots,
  type HeyGenAvailabilityStatus,
  type VideoAspectRatio,
  type VideoDiagnosisDraftOutput,
  type VideoFailureTag,
  type VideoLinkedBrand,
  type VideoPromptDraftInput,
  type VideoShotDraftInput,
  type VideoToolId,
} from '../src/packages/domains/videoStudio.ts';
import {
  extractSpokenTtsScript,
  stripMarkdownDelimiters,
  truncateCleanly,
} from '../src/packages/domains/ttsSanitizer.ts';
import type { AiCostTier, AiProviderId } from '../src/packages/domains/aiRouter.ts';
import type { VideoProductionPlan, VideoProductionScene } from '../src/packages/shared/types.ts';
import { AiRouterError, executeAiThroughRouter } from './aiRouterService.ts';

export async function checkHeyGenAvailability(): Promise<HeyGenAvailabilityStatus> {
  const checkedAt = new Date().toISOString();
  const apiKey = (process.env.HEYGEN_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      configured: false,
      available: false,
      creditsRemaining: 0,
      checkedAt,
      reason:
        'HeyGen API key not configured (or credits unavailable). Workers will plan faceless B-roll & image-led videos instead.',
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://api.heygen.com/v2/user/remaining_quota', {
      method: 'GET',
      headers: {
        'X-Api-Key': apiKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        configured: true,
        available: false,
        creditsRemaining: null,
        checkedAt,
        reason: `HeyGen quota check returned HTTP ${res.status}. Workers will plan a faceless video instead.`,
      };
    }
    const payload = (await res.json()) as { data?: { remaining_quota?: number } };
    const remaining =
      typeof payload?.data?.remaining_quota === 'number'
        ? payload.data.remaining_quota
        : null;
    const hasCredits = remaining === null ? true : remaining > 0;
    return {
      configured: true,
      available: hasCredits,
      creditsRemaining: remaining,
      checkedAt,
      reason: hasCredits
        ? `HeyGen available${remaining !== null ? ` (${remaining} quota remaining)` : ''}.`
        : 'HeyGen credits exhausted (0 remaining). Workers will plan a faceless video instead.',
    };
  } catch {
    return {
      configured: true,
      available: false,
      creditsRemaining: null,
      checkedAt,
      reason: 'Could not reach HeyGen to verify credits. Workers will default to a faceless video plan.',
    };
  }
}

export class GeminiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiUnavailableError';
  }
}

export interface VideoRoutingOptions {
  providerId?: AiProviderId;
  modelId?: string;
  tier?: AiCostTier;
  allowFreeFallback?: boolean;
  dailyPaidCap?: number;
  paidCallsToday?: number;
  workspaceKey?: string;
}

function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBracket = Math.min(
    trimmed.indexOf('[') >= 0 ? trimmed.indexOf('[') : Number.MAX_SAFE_INTEGER,
    trimmed.indexOf('{') >= 0 ? trimmed.indexOf('{') : Number.MAX_SAFE_INTEGER
  );
  if (firstBracket < Number.MAX_SAFE_INTEGER && firstBracket > 0) {
    return trimmed.slice(firstBracket).trim();
  }
  return trimmed;
}

function resolveVideoRouterParams(routing?: VideoRoutingOptions): {
  providerId: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  allowFreeFallback: boolean;
  dailyPaidCap: number;
  paidCallsToday: number;
  workspaceKey: string;
} {
  return {
    providerId: routing?.providerId ?? 'gemini',
    modelId: routing?.modelId?.trim() || 'gemini-helium',
    tier: routing?.tier ?? 'Free',
    allowFreeFallback: routing?.allowFreeFallback ?? true,
    dailyPaidCap: routing?.dailyPaidCap ?? 20,
    paidCallsToday: routing?.paidCallsToday ?? 0,
    workspaceKey: routing?.workspaceKey ?? 'default',
  };
}

export async function analyzeScriptWithGemini(params: {
  title: string;
  linkedBrand: VideoLinkedBrand;
  platform: string;
  aspectRatio: VideoAspectRatio;
  tone: string;
  visualStyle: string;
  scriptText: string;
  referenceImageUrl?: string;
  heygenAvailable?: boolean;
  qaFeedback?: string;
  desiredSceneCount?: number;
  routing?: VideoRoutingOptions;
}): Promise<{
  plan: VideoProductionPlan;
  shots: VideoShotDraftInput[];
  heygenAvailable: boolean;
  facelessFallbackApplied: boolean;
  providerUsed: AiProviderId;
  modelUsed: string;
  tierUsed: AiCostTier;
  latencyMs: number;
}> {
  const route = resolveVideoRouterParams(params.routing);
  const guardrail = BRAND_GUARDRAIL_MAP[params.linkedBrand];
  const heygenAvailable =
    typeof params.heygenAvailable === 'boolean'
      ? params.heygenAvailable
      : (await checkHeyGenAvailability()).available;

  const toolRule = heygenAvailable
    ? `Allowed tool IDs ONLY: "heygen", "symphony", "vibes-ai", "google-flow", "arena-ai".
- Use "heygen" for presenter narration or camera-shy avatar intros/outros.
- Use "vibes-ai" for atmospheric B-roll, objects, landscapes, or editorial cutaways.
- Use "google-flow" when a recurring character needs wardrobe/facial continuity.
- Use "arena-ai" for centerpiece hero/climax shots.`
    : `HEYGEN IS UNAVAILABLE (OUT OF CREDITS). Do NOT use "heygen" or queue avatar presenter shots anywhere.
Plan a 100% FACELESS video using atmospheric B-roll, objects, silhouettes, and image-led voiceover beats (suitable for AI-generated or user-uploaded images).
Allowed tool IDs ONLY: "vibes-ai", "google-flow", "arena-ai".
- Use "vibes-ai" for opening hooks, B-roll objects, landscapes, and editorial cutaways.
- Use "google-flow" for object/environment visual continuity.
- Use "arena-ai" for hero centerpiece and closing CTA visuals.`;

  const wantsNoMusic =
    /\bno\s+music\b|\bno\s+background\s+music\b|\bambient\s+sound\s*(?:\+|and)\s*voice-?over\b|\bonly\s+natural\s+ambient\b/i.test(
      `${params.scriptText} ${params.visualStyle} ${params.tone}`
    );

  const cleanNegative = wantsNoMusic
    ? 'watermarks, logos, distorted faces, extra fingers, text, captions, music, background music, musical score'
    : 'watermarks, logos, distorted faces, extra fingers, text, captions';

  const sceneCountRule =
    params.desiredSceneCount && params.desiredSceneCount >= 2 && params.desiredSceneCount <= 8
      ? `Return exactly ${params.desiredSceneCount} sequential scenes matching the beats of the script.`
      : 'Return 3 to 8 sequential scenes matching the beats of the script (or exactly 5 scenes if a 5-scene / 40-second video was requested).';

  const systemInstruction = `You are the Video Producer for CommandAI.
Convert the user's video prompt or script into a validated, production-ready scene plan JSON object.
Return STRICT valid JSON only with NO markdown fences, NO asterisks (**), and NO headings.
Schema:
{
  "title": "${params.title.replace(/"/g, "'")}",
  "aspectRatio": "${params.aspectRatio}",
  "referenceImageUrl": "",
  "negativePrompt": "${cleanNegative}",
  "scenes": [
    {
      "id": 1,
      "durationSec": 8,
      "visualPrompt": "Pure detailed visual scene description in natural prose matching the EXACT story setting and era of the script. State subject, shot composition/framing, camera movement, lighting mood, color palette, and textures cleanly. Zero markdown.",
      "voiceOver": "Only the exact conversational spoken narration lines for text-to-speech. Never include timing, speaker labels, or brackets.",
      "ambientCue": "Specific concrete environment sound cue matching the scene action (e.g., coastal wind and creaking heavy timber; crackling bronze torches).",
      "overlayText": "Concise on-screen caption for final video editing."
    }
  ]
}
Rules:
1. visualPrompt MUST depict the exact historical era, objects, characters, or setting described in the script/title. Never invent modern offices, desks, notebooks, or unrelated props when the script is about another subject.
2. Each scene must advance visually with distinct shot composition and camera progression.
3. Never repeat spoken voiceOver verbatim as visualPrompt, and never copy internal instruction/guardrail labels into any field.
4. ambientCue must name concrete physical environmental sounds for that specific scene.
5. ${sceneCountRule}`;

  try {
    const out = await executeAiThroughRouter({
      ...route,
      modality: 'text',
      systemInstruction,
      prompt: `Title: ${params.title}
Platform: ${params.platform} (${params.aspectRatio})
Tone: ${params.tone}
Visual Style: ${params.visualStyle}
${params.qaFeedback ? `\nQA Director Rejection Feedback (MUST FIX ALL ITEMS):\n${params.qaFeedback}\n` : ''}
Script / Directive:
${params.scriptText}`,
      jsonSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'] },
          referenceImageUrl: { type: 'string' },
          negativePrompt: { type: 'string' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'integer' },
                durationSec: { type: 'integer' },
                visualPrompt: { type: 'string' },
                voiceOver: { type: 'string' },
                ambientCue: { type: 'string' },
                overlayText: { type: 'string' },
              },
              required: ['id', 'durationSec', 'visualPrompt', 'voiceOver', 'ambientCue', 'overlayText'],
            },
          },
        },
        required: ['title', 'aspectRatio', 'negativePrompt', 'scenes'],
      },
    });

    const parsedRaw = JSON.parse(extractJsonPayload(out.text)) as Record<string, unknown>;
    const rawScenes = Array.isArray(parsedRaw?.scenes)
      ? (parsedRaw.scenes as Array<Record<string, unknown>>)
      : Array.isArray(parsedRaw)
        ? (parsedRaw as Array<Record<string, unknown>>)
        : [];

    const candidateScenes: Array<Record<string, unknown>> =
      rawScenes.length > 0
        ? rawScenes
        : ([1, 2, 3, 4, 5].map((i) => ({ id: i })) as Array<Record<string, unknown>>);

    const planScenes: VideoProductionScene[] = candidateScenes.map(
      (item, idx) => {
        const id = Number(item.id) || idx + 1;
        const durationSec = Math.min(30, Math.max(2, Number(item.durationSec) || 8));
        const rawVis = String(item.visualPrompt ?? item.shotDescription ?? `Scene ${id} visual`);
        const visualPrompt = truncateCleanly(stripMarkdownDelimiters(rawVis), 2800);
        const rawVo = String(item.voiceOver ?? item.scriptExcerpt ?? '');
        const voiceOver = truncateCleanly(
          extractSpokenTtsScript(rawVo) || stripMarkdownDelimiters(rawVo),
          950
        );
        const ambientCue = stripMarkdownDelimiters(
          String(
            item.ambientCue ??
              (wantsNoMusic ? 'Natural room tone and environment ambience; no background music' : '')
          )
        ).slice(0, 250);
        const overlayText = stripMarkdownDelimiters(String(item.overlayText ?? '')).slice(0, 200);

        return {
          id,
          durationSec,
          visualPrompt,
          voiceOver,
          ambientCue,
          overlayText,
          status: 'PENDING' as const,
        };
      }
    );

    const plan = {
      title: String(parsedRaw?.title || params.title).slice(0, 200),
      aspectRatio: params.aspectRatio,
      referenceImageUrl: String(parsedRaw?.referenceImageUrl || ''),
      negativePrompt: String(parsedRaw?.negativePrompt || cleanNegative).slice(0, 500),
      scenes: planScenes,
    };

    const shots: VideoShotDraftInput[] = plan.scenes.map((scene, idx) => {
      const cleanCue = scene.ambientCue.trim().replace(/\.+$/, '');
      const cleanPrompt = scene.visualPrompt.trim().replace(/\.+$/, '');
      const audioDirective = cleanCue
        ? ` Audio cue: ${cleanCue}.`
        : wantsNoMusic
          ? ' Audio cue: ambient sound and voice-over only, no music.'
          : '';
      const total = plan.scenes.length;
      const isFirst = idx === 0;
      const isLast = idx === total - 1;
      const shotType = isFirst
        ? 'Wide 35mm establishing composition'
        : isLast
          ? 'Medium-wide closing frame'
          : idx % 2 === 1
            ? 'Medium 50mm three-quarter perspective'
            : 'Tight 85mm detail focus';
      const cameraMovement = isFirst
        ? 'Slow stabilized forward dolly push-in'
        : isLast
          ? 'Gentle pull-back settle'
          : idx % 2 === 1
            ? 'Slow lateral slider pan'
            : 'Subtle upward tilt with rack focus';
      const isNightOrDarkScene = /\b(?:night|nightfall|torchlight|dark|shadowed|candle|starry)\b/i.test(cleanPrompt);
      let styleBase = stripMarkdownDelimiters(String(params.visualStyle || 'Cinematic visual style'))
        .trim()
        .replace(/\.+$/, '');
      if (isNightOrDarkScene) {
        styleBase = styleBase.replace(/,?\s*golden-hour dust/gi, ', moody nocturnal contrast');
      }
      const styleWithCue = [
        styleBase ? `${styleBase}.` : '',
        cleanCue ? `Ambient cue: ${cleanCue}.` : '',
        wantsNoMusic ? 'No music — ambient sound + voice-over only.' : '',
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\.{2,}/g, '.');
      return {
        beatNumber: scene.id,
        scriptExcerpt: scene.voiceOver,
        visualGoal: truncateCleanly(cleanPrompt.slice(0, 250), 250),
        shotDescription: truncateCleanly(`${cleanPrompt}.${audioDirective}`.replace(/\.{2,}/g, '.'), 1450),
        shotType,
        durationSeconds: scene.durationSec,
        aspectRatio: params.aspectRatio,
        cameraMovement,
        mainSubject: truncateCleanly(cleanPrompt.split(/[.,;]/)[0] || cleanPrompt, 240),
        environment: truncateCleanly(styleBase, 300),
        lighting: isNightOrDarkScene
          ? 'Dramatic warm torchlight against deep nocturnal shadows'
          : isFirst
            ? 'Directional establishing key light'
            : 'Motivated directional contrast lighting',
        mood: stripMarkdownDelimiters(params.tone).slice(0, 190),
        styleNotes: truncateCleanly(styleWithCue, 390),
        negativePromptBase: plan.negativePrompt,
        recommendedToolId: 'vibes-ai',
        backupToolId: heygenAvailable ? 'heygen' : 'arena-ai',
      };
    });

    const enforced = heygenAvailable
      ? { shots, replacedCount: 0 }
      : enforceFacelessShots(shots);

    return {
      plan,
      shots: enforced.shots,
      heygenAvailable,
      facelessFallbackApplied: !heygenAvailable,
      providerUsed: out.providerId,
      modelUsed: out.modelId,
      tierUsed: out.tier,
      latencyMs: out.latencyMs,
    };
  } catch (err) {
    if (
      err instanceof AiRouterError &&
      (err.code === 'PROVIDER_NOT_CONFIGURED' || err.code === 'NO_PROVIDER_CONFIGURED')
    ) {
      throw new GeminiUnavailableError(err.message);
    }
    throw err;
  }
}

export async function generatePromptVariantsWithGemini(params: {
  shot: VideoShotDraftInput;
  linkedBrand: VideoLinkedBrand;
  tone: string;
  routing?: VideoRoutingOptions;
}): Promise<{
  variants: VideoPromptDraftInput[];
  providerUsed: AiProviderId;
  modelUsed: string;
  tierUsed: AiCostTier;
  latencyMs: number;
}> {
  const route = resolveVideoRouterParams(params.routing);
  const guardrail = BRAND_GUARDRAIL_MAP[params.linkedBrand];

  try {
    const out = await executeAiThroughRouter({
      ...route,
      modality: 'text',
      systemInstruction: `You are an AI Video Prompt Engineer. Create 5 prompt variants for one beat — strictly one each for toolProfileId: "heygen", "symphony", "vibes-ai", "google-flow", and "arena-ai".
Brand guardrail (${params.linkedBrand}): ${guardrail}
CRITICAL FORMATTING RULES:
- Write clean, complete plain prose with ZERO raw markdown syntax ("**", "*", "__", "\`", "#").
- Complete every motion, texture, and lighting sentence fully — never cut off mid-sentence.
- If the shot specifies ambient audio cues or "no music", include that explicit ambient audio + "No music" instruction in audioNotes and include "music, background music, musical score" in negativePrompt.
Set isApproved=true ONLY on the variant matching recommendedToolId (${params.shot.recommendedToolId}).
For "heygen", optimize spoken dialogue clarity, natural pauses, and calm presenter studio framing.
Return a JSON array of 5 objects with: toolProfileId, versionLabel, fullPrompt, negativePrompt, cameraNotes, motionNotes, audioNotes, continuityNotes, isApproved.`,
      prompt: JSON.stringify(params.shot),
      jsonSchema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            toolProfileId: {
              type: 'string',
              enum: ['heygen', 'symphony', 'vibes-ai', 'google-flow', 'arena-ai'],
            },
            versionLabel: { type: 'string' },
            fullPrompt: { type: 'string' },
            negativePrompt: { type: 'string' },
            cameraNotes: { type: 'string' },
            motionNotes: { type: 'string' },
            audioNotes: { type: 'string' },
            continuityNotes: { type: 'string' },
            isApproved: { type: 'boolean' },
          },
          required: [
            'toolProfileId',
            'versionLabel',
            'fullPrompt',
            'negativePrompt',
            'cameraNotes',
            'motionNotes',
            'audioNotes',
            'continuityNotes',
            'isApproved',
          ],
        },
      },
    });

    const parsedRaw = JSON.parse(extractJsonPayload(out.text)) as
      | VideoPromptDraftInput[]
      | { variants?: VideoPromptDraftInput[] };
    const list = Array.isArray(parsedRaw)
      ? parsedRaw
      : Array.isArray(parsedRaw?.variants)
        ? parsedRaw.variants
        : [];

    const wantsNoMusic = /\bno\s+music\b|\bmusic\b/i.test(
      `${params.shot.styleNotes} ${params.shot.negativePromptBase} ${params.shot.shotDescription}`
    );

    const variants = list.slice(0, 5).map((v) => {
      const cleanNeg = stripMarkdownDelimiters(
        String(v.negativePrompt ?? params.shot.negativePromptBase)
      );
      const cleanAudio = stripMarkdownDelimiters(String(v.audioNotes ?? ''));
      return {
        toolProfileId: v.toolProfileId,
        versionLabel: stripMarkdownDelimiters(String(v.versionLabel ?? 'v1.0')).slice(0, 75),
        fullPrompt: truncateCleanly(stripMarkdownDelimiters(String(v.fullPrompt ?? '')), 3900),
        negativePrompt: truncateCleanly(
          wantsNoMusic && !/\bmusic\b/i.test(cleanNeg)
            ? `${cleanNeg}, music, background music, musical score`
            : cleanNeg,
          950
        ),
        cameraNotes: truncateCleanly(stripMarkdownDelimiters(String(v.cameraNotes ?? '')), 380),
        motionNotes: truncateCleanly(stripMarkdownDelimiters(String(v.motionNotes ?? '')), 380),
        audioNotes: truncateCleanly(
          wantsNoMusic && !/\bno\s+music\b/i.test(cleanAudio)
            ? `${cleanAudio ? `${cleanAudio.replace(/[.\s]+$/, '')}. ` : ''}No music — ambient sound + spoken voice-over only.`
            : cleanAudio,
          380
        ),
        continuityNotes: truncateCleanly(stripMarkdownDelimiters(String(v.continuityNotes ?? '')), 380),
        isApproved: Boolean(v.isApproved),
      };
    });

    return {
      variants,
      providerUsed: out.providerId,
      modelUsed: out.modelId,
      tierUsed: out.tier,
      latencyMs: out.latencyMs,
    };
  } catch (err) {
    if (
      err instanceof AiRouterError &&
      (err.code === 'PROVIDER_NOT_CONFIGURED' || err.code === 'NO_PROVIDER_CONFIGURED')
    ) {
      throw new GeminiUnavailableError(err.message);
    }
    throw err;
  }
}

export async function diagnosePromptWithGemini(params: {
  shot: VideoShotDraftInput;
  originalPrompt: string;
  toolUsed: VideoToolId;
  failureTags: VideoFailureTag[];
  failureDescription: string;
  whatWorked: string;
  routing?: VideoRoutingOptions;
}): Promise<{
  diagnosis: VideoDiagnosisDraftOutput;
  providerUsed: AiProviderId;
  modelUsed: string;
  tierUsed: AiCostTier;
  latencyMs: number;
}> {
  const route = resolveVideoRouterParams(params.routing);

  try {
    const out = await executeAiThroughRouter({
      ...route,
      modality: 'text',
      systemInstruction: `You are Prompt Doctor, a clinical AI video failure troubleshooter.
Diagnose why the external clip failed and return a JSON object with:
1. diagnosis
2. revisedPrompt
3. revisedNegativePrompt
4. saferVersion
5. cinematicVersion
6. changeNotes
7. toolSpecificTips tailored to ${params.toolUsed}`,
      prompt: JSON.stringify({
        shot: params.shot,
        originalPrompt: params.originalPrompt,
        toolUsed: params.toolUsed,
        failureTags: params.failureTags,
        failureDescription: params.failureDescription,
        whatWorked: params.whatWorked,
      }),
      jsonSchema: {
        type: 'object',
        properties: {
          diagnosis: { type: 'string' },
          revisedPrompt: { type: 'string' },
          revisedNegativePrompt: { type: 'string' },
          saferVersion: { type: 'string' },
          cinematicVersion: { type: 'string' },
          changeNotes: { type: 'string' },
          toolSpecificTips: { type: 'string' },
        },
        required: [
          'diagnosis',
          'revisedPrompt',
          'revisedNegativePrompt',
          'saferVersion',
          'cinematicVersion',
          'changeNotes',
          'toolSpecificTips',
        ],
      },
    });

    const parsed = JSON.parse(extractJsonPayload(out.text)) as VideoDiagnosisDraftOutput;
    return {
      diagnosis: {
        diagnosis: String(parsed.diagnosis ?? '').slice(0, 1950),
        revisedPrompt: String(parsed.revisedPrompt ?? '').slice(0, 3900),
        revisedNegativePrompt: String(parsed.revisedNegativePrompt ?? '').slice(0, 950),
        saferVersion: String(parsed.saferVersion ?? '').slice(0, 3900),
        cinematicVersion: String(parsed.cinematicVersion ?? '').slice(0, 3900),
        changeNotes: String(parsed.changeNotes ?? '').slice(0, 1450),
        toolSpecificTips: String(parsed.toolSpecificTips ?? '').slice(0, 1450),
      },
      providerUsed: out.providerId,
      modelUsed: out.modelId,
      tierUsed: out.tier,
      latencyMs: out.latencyMs,
    };
  } catch (err) {
    if (
      err instanceof AiRouterError &&
      (err.code === 'PROVIDER_NOT_CONFIGURED' || err.code === 'NO_PROVIDER_CONFIGURED')
    ) {
      throw new GeminiUnavailableError(err.message);
    }
    throw err;
  }
}
