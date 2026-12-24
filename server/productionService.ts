import { executeAiThroughRouter } from './aiRouterService.ts';
import type { AiProviderId } from '../src/packages/domains/aiRouter.ts';
import { extractSpokenTtsScript } from '../src/packages/domains/ttsSanitizer.ts';
import {
  applyVisualStyleToPrompt,
  createSkillRegistry,
  resolveVisualStyleProfile,
} from '../src/packages/production/skills.ts';
import type {
  CharacterBibleEntry,
  ContentCalendarItemRecord,
  CreativeBrief,
  ExecutiveProductionReport,
  ProductionOrchestrationStatus,
  ProductionQcResult,
  ProductionScript,
  ProductionSkillId,
  ShotlistItem,
} from '../src/packages/shared/types.ts';

export interface ProductionPlanRequest {
  productionProjectId: string;
  title: string;
  theme: string;
  campaignBrand?: string;
  platform?: string;
  contentFormat?: string;
  targetAudience?: string;
  publishDate?: string;
  creativeDirection?: string;
  requiredMessaging?: string;
  callToAction?: string;
  brandGuidelines?: string;
  visualStyle?: string;
  outputFormats?: string;
  customSkillsJson?: string;
  calendarScenes: Array<{
    id: string;
    day: number;
    scene: string;
    sceneOrder: number;
    scenePurpose: string;
    imagePrompt: string;
    animationPrompt: string;
    voiceover: string;
    onScreenText: string;
    notes?: string;
  }>;
  brandContext?: string;
  workspaceKey: string;
  providerId?: AiProviderId;
  modelId?: string;
  useRuleFallback?: boolean;
}

export interface GeneratedProductionPlan {
  creativeBrief: CreativeBrief;
  script: ProductionScript;
  characterBible: CharacterBibleEntry[];
  shotlist: ShotlistItem[];
  skillsApplied: ProductionSkillId[];
  source: 'ai' | 'structured-fallback';
  modelUsed: string;
}

function extractJsonObject(raw: string): string {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) return cleaned.slice(start, end + 1);
  return cleaned;
}

function estimateWordsDurationSec(text: string): number {
  const words = extractSpokenTtsScript(text).split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.min(45, Math.round(words / 2.3)));
}

function needsCharacterBible(req: ProductionPlanRequest): boolean {
  const corpus = [
    req.theme,
    req.creativeDirection ?? '',
    req.brandGuidelines ?? '',
    req.visualStyle ?? '',
    ...req.calendarScenes.map((s) => `${s.imagePrompt} ${s.animationPrompt} ${s.voiceover}`),
  ]
    .join(' ')
    .toLowerCase();
  if (/photorealistic human|anime|2d cartoon|3d animated|clay animation|character/i.test(corpus)) {
    return true;
  }
  return /\b(person|woman|man|presenter|speaker|host|founder|coach|actor|protagonist|client|she|he|portrait)\b/i.test(
    corpus
  );
}

export function buildStructuredProductionPlan(req: ProductionPlanRequest): GeneratedProductionPlan {
  const styleProfile = resolveVisualStyleProfile(req.visualStyle);
  const orderedScenes = [...req.calendarScenes].sort((a, b) => a.sceneOrder - b.sceneOrder);
  const skillsApplied: ProductionSkillId[] = [
    'story_architect',
    'character_bible_continuity',
    'scriptwriting',
    'shotlist_director',
    'visual_composition_director',
    'cinematography',
    'animation_direction',
    'audio_direction',
    'directors_cut',
    'post_production',
    'production_qa',
  ];

  const platform = req.platform?.trim() || 'Short-form Social Video (9:16)';
  const audience = req.targetAudience?.trim() || 'Growth-focused founders and operators';
  const cta = req.callToAction?.trim() || 'Follow the link in bio to explore the workflow';
  const messaging =
    req.requiredMessaging?.trim() ||
    orderedScenes.map((s) => s.onScreenText).filter(Boolean).join(' · ') ||
    req.theme;

  const creativeBrief: CreativeBrief = {
    creativeConcept: `${req.title} — ${req.theme}. Crafted in ${styleProfile.label} style with unified narrative pacing.`,
    objective: `Deliver a complete, QC-verified ${req.contentFormat || 'multi-scene production'} for ${req.campaignBrand || 'CommandAI'} on ${platform}.`,
    targetAudience: audience,
    intendedEmotionalResponse: 'Clarity, trust, and decisive momentum toward the core call to action.',
    platformRequirements: `${platform}${req.outputFormats ? ` · Formats: ${req.outputFormats}` : ''}`,
    visualDirection: req.creativeDirection?.trim()
      ? `${req.creativeDirection.trim()} (${styleProfile.promptDirective})`
      : styleProfile.promptDirective,
    visualStyle: styleProfile.label,
    requiredMessaging: messaging,
    callToAction: cta,
    brandGuidelines: req.brandGuidelines?.trim() || 'Clean editorial framing, no watermarks, zero embedded caption artifacts.',
    skillsApplied,
  };

  const narrationLines = orderedScenes.map((s) => extractSpokenTtsScript(s.voiceover)).filter(Boolean);
  const openingHook =
    narrationLines[0]?.split(/[.!?]/)[0]?.trim() ||
    orderedScenes[0]?.onScreenText ||
    req.theme;
  const fullNarration = narrationLines.join(' ').trim() || `${req.theme}. ${cta}.`;
  const estimatedDurationSec = orderedScenes.reduce(
    (sum, s) => sum + estimateWordsDurationSec(s.voiceover || s.scenePurpose),
    0
  );

  const script: ProductionScript = {
    openingHook,
    narrative: `${req.theme} structured across ${orderedScenes.length} continuous beat(s) moving from hook to proof and CTA.`,
    dialogueOrNarration: fullNarration,
    sceneDescriptions: orderedScenes.map(
      (s) => `${s.scene} (${s.scenePurpose || 'Beat'}): ${s.imagePrompt || req.theme}`
    ),
    callToAction: cta,
    estimatedDurationSec: Math.max(8, estimatedDurationSec),
  };

  const characterBible: CharacterBibleEntry[] = needsCharacterBible(req)
    ? [
        {
          characterId: `${req.productionProjectId}_lead_01`,
          identity: `${req.campaignBrand || 'Brand'} Lead Subject / Presenter`,
          physicalAppearance: `Consistent recurring lead subject rendered strictly in ${styleProfile.label} visual grammar.`,
          clothing: 'Clean editorial wardrobe matching the brand color palette across all scenes.',
          personality: 'Grounded, credible, calm, and articulate.',
          voiceCharacteristics: 'Warm, conversational, steady editorial pacing.',
          referenceImages: [],
          continuityRequirements: styleProfile.continuityRule,
        },
      ]
    : [];

  const shotlist: ShotlistItem[] = orderedScenes.map((s, idx) => {
    const durationSec = Math.min(12, Math.max(5, estimateWordsDurationSec(s.voiceover)));
    const rawImage = s.imagePrompt?.trim() || `${s.scenePurpose || req.theme}, clear focal subject`;
    const styledImagePrompt = applyVisualStyleToPrompt(rawImage, styleProfile.label);
    const animMotion =
      s.animationPrompt?.trim() ||
      'Subtle slow dolly-in camera motion, soft natural ambient light movement, zero sudden distortion.';
    const hasCharacter = characterBible.length > 0;
    return {
      shotId: `${req.productionProjectId}_shot_${idx + 1}`,
      sceneNumber: idx + 1,
      shotNumber: 1,
      sceneDescription: s.scenePurpose
        ? `${s.scene} — ${s.scenePurpose}: ${rawImage}`
        : `${s.scene}: ${rawImage}`,
      cameraAngle: idx === 0 ? 'Eye-level hero angle' : idx % 2 === 0 ? 'Slightly low editorial angle' : 'Medium eye-level',
      cameraDistance: idx === 0 ? 'Medium shot' : idx === orderedScenes.length - 1 ? 'Medium close-up' : 'Medium wide',
      cameraMovement: animMotion.slice(0, 140),
      characterPositioning: hasCharacter ? 'Subject positioned on left-third facing slight right toward lens' : 'Product/subject centered with caption safe zone',
      facialExpressions: hasCharacter ? 'Calm confident focus with subtle natural expression' : 'N/A (environment / object focus)',
      bodyMovements: hasCharacter ? 'Controlled, grounded posture and subtle natural gesture' : 'Ambient environmental micro-motion',
      lighting: styleProfile.lightingGuidance,
      environment: s.notes?.trim() || `Cohesive setting aligned to "${req.theme}"`,
      dialogue: extractSpokenTtsScript(s.voiceover),
      soundEffects: idx === 0 ? 'Subtle room tone and gentle editorial whoosh' : 'Natural ambient room tone',
      sceneDurationSec: durationSec,
      imageGenerationPrompt: styledImagePrompt,
      videoGenerationPrompt: `${animMotion} Style lock: ${styleProfile.label}. ${styleProfile.continuityRule}`,
      requiredAssets: [
        ...(hasCharacter ? [`character_ref:${characterBible[0].characterId}`] : []),
        `scene_image:${req.productionProjectId}_shot_${idx + 1}`,
      ],
      continuityInstructions: `${styleProfile.continuityRule} Maintain consistent palette and direction from Scene ${Math.max(1, idx)} to Scene ${idx + 1}.`,
      visualStyle: styleProfile.label,
    };
  });

  return {
    creativeBrief,
    script,
    characterBible,
    shotlist,
    skillsApplied,
    source: 'structured-fallback',
    modelUsed: 'rule-planner-v1',
  };
}

export async function generateProductionPlanWithDirector(
  req: ProductionPlanRequest
): Promise<GeneratedProductionPlan> {
  const baseline = buildStructuredProductionPlan(req);
  if (req.useRuleFallback || req.calendarScenes.length === 0) {
    return baseline;
  }

  const registry = createSkillRegistry(req.customSkillsJson);
  const planningSkillsPrompt = registry.buildSkillPromptBlock(
    ['story_architect', 'character_bible_continuity', 'scriptwriting', 'shotlist_director'],
    req.visualStyle
  );

  try {
    const out = await executeAiThroughRouter({
      providerId: req.providerId ?? 'gemini',
      modelId: req.modelId?.trim() || 'gemini-helium',
      tier: 'Free',
      modality: 'text',
      allowFreeFallback: true,
      dailyPaidCap: 20,
      paidCallsToday: 0,
      workspaceKey: req.workspaceKey,
      systemInstruction: `You are the Executive Director & Creative Production Planner inside CommandAI.
Apply these modular filmmaking skills strictly:
${planningSkillsPrompt}

RULES:
- Maintain the selected Visual Style ("${baseline.creativeBrief.visualStyle}") identically across every shot's imageGenerationPrompt and videoGenerationPrompt.
- Never leak markdown (** or #), bracketed placeholders, or word-count notes inside spoken dialogue lines.
- Produce exactly ${req.calendarScenes.length} shots matching the calendar scenes in order, preserving every required field.
- Return strictly valid JSON matching the requested schema.`,
      prompt: [
        `Project Title: ${req.title}`,
        `Theme: ${req.theme}`,
        `Campaign/Brand: ${req.campaignBrand || 'CommandAI'}`,
        `Platform: ${req.platform || 'Short-form Social Video'}`,
        `Content Format: ${req.contentFormat || 'Multi-scene Reel'}`,
        `Target Audience: ${req.targetAudience || 'Founders & creators'}`,
        `Visual Style (LOCKED): ${baseline.creativeBrief.visualStyle}`,
        req.creativeDirection ? `Creative Direction: ${req.creativeDirection}` : '',
        req.requiredMessaging ? `Required Messaging: ${req.requiredMessaging}` : '',
        req.callToAction ? `Call To Action: ${req.callToAction}` : '',
        req.brandGuidelines ? `Brand Guidelines: ${req.brandGuidelines}` : '',
        req.brandContext ? `Workspace Knowledge Context:\n${req.brandContext.slice(0, 2000)}` : '',
        `Calendar Scenes:\n${req.calendarScenes
          .map(
            (s) =>
              `- Day ${s.day} ${s.scene} (${s.scenePurpose}): Image="${s.imagePrompt}" | Anim="${s.animationPrompt}" | VO="${s.voiceover}" | Text="${s.onScreenText}"`
          )
          .join('\n')}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      jsonSchema: {
        type: 'object',
        properties: {
          creativeBrief: {
            type: 'object',
            properties: {
              creativeConcept: { type: 'string' },
              objective: { type: 'string' },
              targetAudience: { type: 'string' },
              intendedEmotionalResponse: { type: 'string' },
              platformRequirements: { type: 'string' },
              visualDirection: { type: 'string' },
            },
            required: [
              'creativeConcept',
              'objective',
              'targetAudience',
              'intendedEmotionalResponse',
              'platformRequirements',
              'visualDirection',
            ],
          },
          script: {
            type: 'object',
            properties: {
              openingHook: { type: 'string' },
              narrative: { type: 'string' },
              dialogueOrNarration: { type: 'string' },
              callToAction: { type: 'string' },
              estimatedDurationSec: { type: 'number' },
            },
            required: ['openingHook', 'narrative', 'dialogueOrNarration', 'callToAction'],
          },
          characterBible: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                identity: { type: 'string' },
                physicalAppearance: { type: 'string' },
                clothing: { type: 'string' },
                personality: { type: 'string' },
                voiceCharacteristics: { type: 'string' },
                continuityRequirements: { type: 'string' },
              },
              required: ['identity', 'physicalAppearance', 'clothing', 'continuityRequirements'],
            },
          },
          shots: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sceneNumber: { type: 'number' },
                shotNumber: { type: 'number' },
                sceneDescription: { type: 'string' },
                cameraAngle: { type: 'string' },
                cameraDistance: { type: 'string' },
                cameraMovement: { type: 'string' },
                characterPositioning: { type: 'string' },
                facialExpressions: { type: 'string' },
                bodyMovements: { type: 'string' },
                lighting: { type: 'string' },
                environment: { type: 'string' },
                dialogue: { type: 'string' },
                soundEffects: { type: 'string' },
                sceneDurationSec: { type: 'number' },
                imageGenerationPrompt: { type: 'string' },
                videoGenerationPrompt: { type: 'string' },
                continuityInstructions: { type: 'string' },
              },
              required: [
                'sceneDescription',
                'cameraAngle',
                'cameraDistance',
                'cameraMovement',
                'lighting',
                'environment',
                'imageGenerationPrompt',
                'videoGenerationPrompt',
                'continuityInstructions',
              ],
            },
          },
        },
        required: ['creativeBrief', 'script', 'shots'],
      },
    });

    const parsed = JSON.parse(extractJsonObject(out.text)) as {
      creativeBrief?: Partial<CreativeBrief>;
      script?: Partial<ProductionScript>;
      characterBible?: Array<Partial<CharacterBibleEntry>>;
      shots?: Array<Partial<ShotlistItem>>;
    };

    const styleLabel = baseline.creativeBrief.visualStyle;
    const creativeBrief: CreativeBrief = {
      ...baseline.creativeBrief,
      creativeConcept: String(parsed.creativeBrief?.creativeConcept || baseline.creativeBrief.creativeConcept).slice(0, 600),
      objective: String(parsed.creativeBrief?.objective || baseline.creativeBrief.objective).slice(0, 500),
      targetAudience: String(parsed.creativeBrief?.targetAudience || baseline.creativeBrief.targetAudience).slice(0, 300),
      intendedEmotionalResponse: String(parsed.creativeBrief?.intendedEmotionalResponse || baseline.creativeBrief.intendedEmotionalResponse).slice(0, 300),
      platformRequirements: String(parsed.creativeBrief?.platformRequirements || baseline.creativeBrief.platformRequirements).slice(0, 300),
      visualDirection: String(parsed.creativeBrief?.visualDirection || baseline.creativeBrief.visualDirection).slice(0, 800),
      visualStyle: styleLabel,
    };

    const script: ProductionScript = {
      ...baseline.script,
      openingHook: extractSpokenTtsScript(String(parsed.script?.openingHook || baseline.script.openingHook)) || baseline.script.openingHook,
      narrative: String(parsed.script?.narrative || baseline.script.narrative).slice(0, 1200),
      dialogueOrNarration:
        extractSpokenTtsScript(String(parsed.script?.dialogueOrNarration || baseline.script.dialogueOrNarration)) ||
        baseline.script.dialogueOrNarration,
      callToAction: extractSpokenTtsScript(String(parsed.script?.callToAction || baseline.script.callToAction)) || baseline.script.callToAction,
      estimatedDurationSec: Math.max(
        5,
        Math.min(300, Number(parsed.script?.estimatedDurationSec) || baseline.script.estimatedDurationSec)
      ),
    };

    const characterBible: CharacterBibleEntry[] =
      Array.isArray(parsed.characterBible) && parsed.characterBible.length > 0
        ? parsed.characterBible.slice(0, 6).map((c, idx) => ({
            characterId: `${req.productionProjectId}_char_${idx + 1}`,
            identity: String(c.identity || `Character ${idx + 1}`).slice(0, 160),
            physicalAppearance: String(c.physicalAppearance || 'Matches project visual style').slice(0, 400),
            clothing: String(c.clothing || 'Brand-consistent attire').slice(0, 300),
            personality: String(c.personality || 'Grounded and clear').slice(0, 240),
            voiceCharacteristics: String(c.voiceCharacteristics || 'Warm natural tone').slice(0, 240),
            referenceImages: [],
            continuityRequirements: String(c.continuityRequirements || resolveVisualStyleProfile(styleLabel).continuityRule).slice(0, 400),
          }))
        : baseline.characterBible;

    const rawShots = Array.isArray(parsed.shots) && parsed.shots.length > 0 ? parsed.shots : baseline.shotlist;
    const shotlist: ShotlistItem[] = baseline.shotlist.map((fallbackShot, idx) => {
      const aiShot = rawShots[idx] ?? {};
      const imgPrompt = applyVisualStyleToPrompt(
        String(aiShot.imageGenerationPrompt || fallbackShot.imageGenerationPrompt),
        styleLabel
      );
      const vidPrompt = applyVisualStyleToPrompt(
        String(aiShot.videoGenerationPrompt || fallbackShot.videoGenerationPrompt),
        styleLabel
      );
      return {
        shotId: `${req.productionProjectId}_shot_${idx + 1}`,
        sceneNumber: Number(aiShot.sceneNumber) || idx + 1,
        shotNumber: Number(aiShot.shotNumber) || 1,
        sceneDescription: String(aiShot.sceneDescription || fallbackShot.sceneDescription).slice(0, 800),
        cameraAngle: String(aiShot.cameraAngle || fallbackShot.cameraAngle).slice(0, 140),
        cameraDistance: String(aiShot.cameraDistance || fallbackShot.cameraDistance).slice(0, 140),
        cameraMovement: String(aiShot.cameraMovement || fallbackShot.cameraMovement).slice(0, 160),
        characterPositioning: String(aiShot.characterPositioning || fallbackShot.characterPositioning).slice(0, 240),
        facialExpressions: String(aiShot.facialExpressions || fallbackShot.facialExpressions).slice(0, 240),
        bodyMovements: String(aiShot.bodyMovements || fallbackShot.bodyMovements).slice(0, 240),
        lighting: String(aiShot.lighting || fallbackShot.lighting).slice(0, 240),
        environment: String(aiShot.environment || fallbackShot.environment).slice(0, 300),
        dialogue: extractSpokenTtsScript(String(aiShot.dialogue || fallbackShot.dialogue)) || fallbackShot.dialogue,
        soundEffects: String(aiShot.soundEffects || fallbackShot.soundEffects).slice(0, 240),
        sceneDurationSec: Math.min(20, Math.max(3, Number(aiShot.sceneDurationSec) || fallbackShot.sceneDurationSec)),
        imageGenerationPrompt: imgPrompt.slice(0, 1800),
        videoGenerationPrompt: vidPrompt.slice(0, 1800),
        requiredAssets: fallbackShot.requiredAssets,
        continuityInstructions: String(aiShot.continuityInstructions || fallbackShot.continuityInstructions).slice(0, 400),
        visualStyle: styleLabel,
      };
    });

    return {
      creativeBrief,
      script,
      characterBible,
      shotlist,
      skillsApplied: baseline.skillsApplied,
      source: 'ai',
      modelUsed: `${out.providerId}:${out.modelId}`,
    };
  } catch {
    return baseline;
  }
}

export function buildExecutiveProductionReport(params: {
  productionProjectId: string;
  title: string;
  status: ProductionOrchestrationStatus;
  deliverablesCompleted: number;
  deliverablesTotal: number;
  revisionsExecuted: number;
  failuresOrBlocks: string[];
  qcOutcome: ProductionQcResult;
}): ExecutiveProductionReport {
  const ready = params.status === 'COMPLETED' || params.status === 'APPROVED FOR DELIVERY';
  return {
    reportId: `exec_rep_${params.productionProjectId}_${Date.now()}`,
    productionProjectId: params.productionProjectId,
    generatedBy: 'Executive Director',
    generatedAt: Date.now(),
    projectTitle: params.title,
    status: params.status,
    deliverablesCompleted: params.deliverablesCompleted,
    deliverablesTotal: params.deliverablesTotal,
    revisionsExecuted: params.revisionsExecuted,
    failuresOrBlocks: params.failuresOrBlocks,
    qcOutcome: params.qcOutcome,
    executiveSummary: ready
      ? `Production completed for "${params.title}" with ${params.deliverablesCompleted}/${params.deliverablesTotal} work orders approved (QC ${params.qcOutcome.verdict}, ${params.qcOutcome.score}/100). Package assembled inside Command AI and ready for manual founder publication.`
      : `Production for "${params.title}" paused or stopped in status ${params.status} (${params.deliverablesCompleted}/${params.deliverablesTotal} deliverables complete). Review blockers below to recover without restarting completed departments.`,
    externalPublishNotice:
      'External publishing is disabled by Command AI governance. Assets are assembled locally and in Firestore for manual review before publishing.',
    recommendations: ready
      ? [
          'Inspect assembled visuals, audio narration, and SRT/VTT captions in Production Pipeline or Video Studio Stitcher.',
          'Approve Final Publication checkpoint if enabled, then publish to target social channel.',
        ]
      : [
          ...params.failuresOrBlocks.map((b) => `Resolve blocker: ${b}`),
          'Use "Retry Failed Tasks" to resume only incomplete/blocked work orders without repeating approved work.',
        ],
  };
}

export function summarizeCalendarEntriesForPlan(
  items: ContentCalendarItemRecord[]
): ProductionPlanRequest['calendarScenes'] {
  return [...items]
    .sort((a, b) => a.sceneOrder - b.sceneOrder)
    .map((item) => ({
      id: item.id,
      day: item.day,
      scene: item.scene,
      sceneOrder: item.sceneOrder,
      scenePurpose: item.scenePurpose,
      imagePrompt: item.imagePrompt,
      animationPrompt: item.animationPrompt,
      voiceover: item.voiceover,
      onScreenText: item.onScreenText,
      notes: item.notes,
    }));
}
