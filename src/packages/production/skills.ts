import type {
  ProductionSkillDefinition,
  ProductionSkillId,
  ProductionVisualStyle,
} from '../shared/types.ts';

export interface ProductionSkillModule extends ProductionSkillDefinition {
  order: number;
  departmentScope: string[];
  recommendedAgents: string[];
  purpose: string;
  systemDirective: string;
  outputContract: string;
  isCustom?: boolean;
}

export interface VisualStyleProfile {
  id: string;
  name: ProductionVisualStyle;
  label: ProductionVisualStyle;
  promptDirective: string;
  negativePromptAdditions: string;
  lightingGuidance: string;
  continuityRule: string;
}

export const BUILTIN_VISUAL_STYLES: VisualStyleProfile[] = [
  {
    id: 'photorealistic',
    name: 'Photorealistic human actors',
    label: 'Photorealistic human actors',
    promptDirective:
      'Photorealistic cinema photography, authentic human skin textures, natural optical depth of field, realistic fabric and architectural detail, live-action 35mm film aesthetic.',
    negativePromptAdditions: 'cartoon, anime, 3d render, plastic skin, doll-like, watermark, caption text',
    lightingGuidance: 'Naturalistic motivated key lighting with soft rim separation and calibrated filmic contrast.',
    continuityRule: 'Preserve exact actor facial structure, age, hair, wardrobe, and ambient color temperature across every shot.',
  },
  {
    id: 'anime',
    name: 'Anime',
    label: 'Anime',
    promptDirective:
      'High-craft Japanese anime feature film style, clean expressive line art, cel-shaded lighting layers, atmospheric painted backgrounds, dynamic perspective.',
    negativePromptAdditions: 'photorealistic live-action photo, 3d clay, blurry smudged linework, watermark, text',
    lightingGuidance: 'Crisp anime rim highlights, atmospheric bloom, expressive shadow shapes.',
    continuityRule: 'Keep identical character silhouette, eye shape, hair color/highlights, and cel-shading palette across all scenes.',
  },
  {
    id: '2d_cartoon',
    name: '2D cartoon',
    label: '2D cartoon',
    promptDirective:
      'Stylized 2D vector and hand-drawn editorial cartoon animation, bold clean silhouettes, cohesive limited color palette, expressive exaggeration.',
    negativePromptAdditions: 'photorealistic photo, uncanny valley 3d, muddy gradients, watermark, caption text',
    lightingGuidance: 'Graphic two-tone shading with bright readable foreground/background value separation.',
    continuityRule: 'Maintain consistent stroke weight, proportional character model sheet, and flat color swatches.',
  },
  {
    id: '3d_animated',
    name: '3D animated characters',
    label: '3D animated characters',
    promptDirective:
      'Feature-film 3D CGI character animation style, subsurface skin scattering, tactile stylized materials, physically based global illumination, expressive character rigs.',
    negativePromptAdditions: '2d flat sketch, live-action photo, broken topology, extra limbs, watermark, text',
    lightingGuidance: 'Three-point volumetric CGI studio lighting with warm key light and cool bounce fill.',
    continuityRule: 'Preserve character rig proportions, stylized facial geometry, outfit textures, and PBR material response.',
  },
  {
    id: 'clay_animation',
    name: 'Clay animation',
    label: 'Clay animation',
    promptDirective:
      'Tactile stop-motion claymation aesthetic, handcrafted plasticine figures with subtle fingerprint texture, miniature handcrafted set props, tilt-shift macro lens look.',
    negativePromptAdditions: 'glossy digital 3d, anime flat linework, live-action skin pores, watermark, text',
    lightingGuidance: 'Miniature practical studio spot lighting with soft physical tabletop shadows.',
    continuityRule: 'Preserve handcrafted clay sculpt textures, miniature prop scale, and warm stop-motion frame feel.',
  },
  {
    id: 'graphic_novel',
    name: 'Graphic novel',
    label: 'Graphic novel',
    promptDirective:
      'Modern illustrated graphic novel panel art, heavy ink chiaroscuro shadows, textured paper grain, dramatic inked cross-hatching and moody spot colors.',
    negativePromptAdditions: 'raw snapshot photography, glossy plastic 3d, blur, watermark, speech bubbles',
    lightingGuidance: 'High-contrast noir ink shadows with selective dramatic accent color washes.',
    continuityRule: 'Maintain consistent ink line weight, panel tone, paper grain texture, and character costume ink details.',
  },
];

export const VISUAL_STYLE_PRESETS = BUILTIN_VISUAL_STYLES;

export const CORE_FILMMAKING_SKILLS: ProductionSkillModule[] = [
  {
    id: 'story_architect',
    order: 1,
    name: 'Story Architect',
    department: 'Creative',
    defaultAgent: 'Executive Director',
    departmentScope: ['Creative', 'Executive Office'],
    recommendedAgents: ['Executive Director', 'Creative Director'],
    summary: 'Translates approved calendar objectives into a cohesive narrative arc, emotional journey, and creative brief.',
    purpose: 'Translates approved calendar objectives into a cohesive narrative arc, emotional journey, and creative brief.',
    systemDirective:
      'Define the central dramatic tension, transformation arc, intended emotional response, audience resonance, and platform pacing before any script or visual asset is produced.',
    executionGuidelines: [
      'Define the central dramatic tension, transformation arc, intended emotional response, audience resonance, and platform pacing before any script or visual asset is produced.',
    ],
    outputContract: 'CreativeBrief JSON (creativeConcept, objective, targetAudience, intendedEmotionalResponse, platformRequirements, visualDirection).',
    qualityChecklist: [
      'Aligns directly with campaign brand guidelines and required messaging.',
      'Establishes a single clear viewer transformation and measurable CTA.',
      'Matches target platform attention curve and duration constraints.',
    ],
    isBuiltin: true,
  },
  {
    id: 'character_bible_continuity',
    order: 2,
    name: 'Character Bible and Continuity',
    department: 'Creative',
    defaultAgent: 'Brand Strategist',
    departmentScope: ['Creative', 'Visual', 'Quality Control'],
    recommendedAgents: ['Brand Strategist', 'Graphic Designer'],
    summary: 'Establishes immutable character identity, wardrobe, voice traits, and cross-scene continuity anchors.',
    purpose: 'Establishes immutable character identity, wardrobe, voice traits, and cross-scene continuity anchors.',
    systemDirective:
      'Whenever recurring human actors, animated characters, or brand spokespersons appear, define exact physical traits, wardrobe swatches, personality cues, voice profile, and reference anchors.',
    executionGuidelines: [
      'Whenever recurring human actors, animated characters, or brand spokespersons appear, define exact physical traits, wardrobe swatches, personality cues, voice profile, and reference anchors.',
    ],
    outputContract: 'CharacterBibleEntry[] (characterId, identity, physicalAppearance, clothing, personality, voiceCharacteristics, referenceImages, continuityRequirements).',
    qualityChecklist: [
      'Wardrobe, hairstyle, age, and distinctive props are explicitly locked.',
      'Continuity rules specify left/right screen positioning and lighting lock.',
      'If product-only or faceless, marks continuity anchors for setting and motif.',
    ],
    isBuiltin: true,
  },
  {
    id: 'scriptwriting',
    order: 3,
    name: 'Scriptwriting',
    department: 'Creative',
    defaultAgent: 'Copy Chief',
    departmentScope: ['Creative', 'Audio'],
    recommendedAgents: ['Copy Chief', 'Creative Director'],
    summary: 'Crafts an attention-grabbing opening hook, spoken narration/dialogue, scene-by-scene beats, and clear CTA.',
    purpose: 'Crafts an attention-grabbing opening hook, spoken narration/dialogue, scene-by-scene beats, and clear CTA.',
    systemDirective:
      'Write clean, speakable narration free of markdown headings, word-count tags, or bracketed production cues inside spoken lines. Time every beat accurately (~2.2–2.5 words/sec).',
    executionGuidelines: [
      'Write clean, speakable narration free of markdown headings, word-count tags, or bracketed production cues inside spoken lines. Time every beat accurately (~2.2–2.5 words/sec).',
    ],
    outputContract: 'ProductionScript (openingHook, narrative, dialogueOrNarration, sceneDescriptions, callToAction, estimatedDurationSec).',
    qualityChecklist: [
      'Opening hook lands within the first 2–3 seconds.',
      'Zero markdown (** or #) or leaked timing notes inside spoken dialogue/narration.',
      'CTA reflects exact campaign objective without generic filler.',
    ],
    isBuiltin: true,
  },
  {
    id: 'shotlist_director',
    order: 4,
    name: 'Shotlist Director',
    department: 'Creative',
    defaultAgent: 'Creative Director',
    departmentScope: ['Creative', 'Video Studio'],
    recommendedAgents: ['Creative Director', 'Video Producer'],
    summary: 'Breaks the narrative into a structured, uniquely-identified 18-field production shotlist.',
    purpose: 'Breaks the narrative into a structured, uniquely-identified 18-field production shotlist.',
    systemDirective:
      'Specify every shot with unique shotId, scene/shot numbers, framing, camera angle/distance/movement, character blocking, facial expression, body motion, lighting, environment, dialogue, SFX, duration, image prompt, video prompt, required assets, and continuity instructions.',
    executionGuidelines: [
      'Specify every shot with unique shotId, scene/shot numbers, framing, camera angle/distance/movement, character blocking, facial expression, body motion, lighting, environment, dialogue, SFX, duration, image prompt, video prompt, required assets, and continuity instructions.',
    ],
    outputContract: 'ShotlistItem[] where every shot has a unique shotId and complete downstream image/video prompts.',
    qualityChecklist: [
      'Every shot has a unique identifier and positive duration.',
      'Image-generation prompts describe pure visual scene details only.',
      'Video-generation prompts describe physical camera and subject motion cleanly.',
    ],
    isBuiltin: true,
  },
  {
    id: 'visual_composition_director',
    order: 5,
    name: 'Visual Composition Director',
    department: 'Visual',
    defaultAgent: 'Graphic Designer',
    departmentScope: ['Visual'],
    recommendedAgents: ['Graphic Designer'],
    summary: 'Governs rule-of-thirds balance, focal depth, aspect-ratio safe zones, and selected visual style fidelity.',
    purpose: 'Governs rule-of-thirds balance, focal depth, aspect-ratio safe zones, and selected visual style fidelity.',
    systemDirective:
      'Compose every still frame with clear foreground/midground/background hierarchy, negative space for captions when required, and strict enforcement of the chosen visual production style.',
    executionGuidelines: [
      'Compose every still frame with clear foreground/midground/background hierarchy, negative space for captions when required, and strict enforcement of the chosen visual production style.',
    ],
    outputContract: 'Composed scene image prompts & reference image specifications.',
    qualityChecklist: [
      'Visual style matches project visualStyle across 100% of frames.',
      'Text/caption safe-zones preserved for platform aspect ratio (9:16, 16:9, or 1:1).',
      'No unwanted text, watermarks, or off-brief generic filler.',
    ],
    isBuiltin: true,
  },
  {
    id: 'cinematography',
    order: 6,
    name: 'Cinematography',
    department: 'Visual',
    defaultAgent: 'Graphic Designer',
    departmentScope: ['Visual', 'Video Studio'],
    recommendedAgents: ['Graphic Designer', 'Video Producer'],
    summary: 'Controls lens focal length, camera angles, lighting ratios, color temperature, and visual atmosphere.',
    purpose: 'Controls lens focal length, camera angles, lighting ratios, color temperature, and visual atmosphere.',
    systemDirective:
      'Apply cinematic camera language (wide establishing, medium two-shot, tight close-up, over-the-shoulder, low-angle) and cohesive key/fill/rim lighting continuity across adjacent cuts.',
    executionGuidelines: [
      'Apply cinematic camera language (wide establishing, medium two-shot, tight close-up, over-the-shoulder, low-angle) and cohesive key/fill/rim lighting continuity across adjacent cuts.',
    ],
    outputContract: 'Shot lighting, camera angle, distance, and focal tone specifications.',
    qualityChecklist: [
      'Adjacent shots follow the 180-degree spatial continuity rule.',
      'Color temperature and time-of-day lighting remain consistent within each scene.',
    ],
    isBuiltin: true,
  },
  {
    id: 'animation_direction',
    order: 7,
    name: 'Animation Direction',
    department: 'Video Studio',
    defaultAgent: 'Video Producer',
    departmentScope: ['Video Studio'],
    recommendedAgents: ['Video Producer'],
    summary: 'Directs image-to-video motion arcs, subtle facial/body acting, physics realism, and anti-morphing constraints.',
    purpose: 'Directs image-to-video motion arcs, subtle facial/body acting, physics realism, and anti-morphing constraints.',
    systemDirective:
      'Design controlled, physically believable motion prompts (subtle dolly, gentle parallax, natural eye-blinks and gestures) avoiding chaotic camera sweeps or limb morphing.',
    executionGuidelines: [
      'Design controlled, physically believable motion prompts (subtle dolly, gentle parallax, natural eye-blinks and gestures) avoiding chaotic camera sweeps or limb morphing.',
    ],
    outputContract: 'Image-to-video generation specs and motion continuity constraints.',
    qualityChecklist: [
      'Motion speed stays gentle enough to avoid morphing artifacts.',
      'Respects paid-media gates cleanly and documents fallback Ken Burns motion cues if I2V is disabled.',
    ],
    isBuiltin: true,
  },
  {
    id: 'audio_direction',
    order: 8,
    name: 'Audio Direction',
    department: 'Audio',
    defaultAgent: 'Video Producer',
    departmentScope: ['Audio'],
    recommendedAgents: ['Video Producer'],
    summary: 'Directs voiceover pacing, vocal timbre, dialogue clarity, ambient soundscape cues, and music/no-music rules.',
    purpose: 'Directs voiceover pacing, vocal timbre, dialogue clarity, ambient soundscape cues, and music/no-music rules.',
    systemDirective:
      'Prepare clean spoken TTS script tracks matched to character/brand vocal traits and define subtle SFX / ambient beds honoring any explicit "no music" constraints.',
    executionGuidelines: [
      'Prepare clean spoken TTS script tracks matched to character/brand vocal traits and define subtle SFX / ambient beds honoring any explicit "no music" constraints.',
    ],
    outputContract: 'Synthesized narration audio reference + SFX/ambient cue sheet.',
    qualityChecklist: [
      'Spoken voiceover contains zero stage directions or timing leaks.',
      'Audio duration aligns cleanly with combined shot durations.',
    ],
    isBuiltin: true,
  },
  {
    id: 'directors_cut',
    order: 9,
    name: "Director's Cut",
    department: 'Post-production',
    defaultAgent: 'Creative Director',
    departmentScope: ['Post-Production', 'Creative'],
    recommendedAgents: ['Creative Director', 'Video Producer'],
    summary: 'Evaluates pacing, hook strength, emotional beat cadence, and editorial rhythm prior to final assembly.',
    purpose: 'Evaluates pacing, hook strength, emotional beat cadence, and editorial rhythm prior to final assembly.',
    systemDirective:
      'Trim dead air, verify scene-to-scene narrative momentum, ensure shot transitions amplify the core message, and align narration beat markers to visual cuts.',
    executionGuidelines: [
      'Trim dead air, verify scene-to-scene narrative momentum, ensure shot transitions amplify the core message, and align narration beat markers to visual cuts.',
    ],
    outputContract: 'Approved beat timing table & editorial cut order.',
    qualityChecklist: [
      'Opening shot delivers immediate visual + narrative hook.',
      'Cut durations match spoken script cadence without rushed or dead beats.',
    ],
    isBuiltin: true,
  },
  {
    id: 'post_production',
    order: 10,
    name: 'Post-Production',
    department: 'Post-production',
    defaultAgent: 'Video Producer',
    departmentScope: ['Post-Production'],
    recommendedAgents: ['Video Producer'],
    summary: 'Assembles approved stills/clips, narration audio, transitions, timed SRT/VTT captions, and export manifests.',
    purpose: 'Assembles approved stills/clips, narration audio, transitions, timed SRT/VTT captions, and export manifests.',
    systemDirective:
      'Synchronize visual beats, Ken Burns/video motion transforms, voiceover audio, and frame-accurate SRT + WebVTT captions into a reproducible timeline manifest and Video Studio project.',
    executionGuidelines: [
      'Synchronize visual beats, Ken Burns/video motion transforms, voiceover audio, and frame-accurate SRT + WebVTT captions into a reproducible timeline manifest and Video Studio project.',
    ],
    outputContract: 'Final assembled timeline JSON, SRT/VTT captions, platform copy, and synced Video Studio assets.',
    qualityChecklist: [
      'Every scene has a verified visual ref and timed caption block.',
      'Timeline total duration matches audio/scene schedule cleanly.',
    ],
    isBuiltin: true,
  },
  {
    id: 'production_qa',
    order: 11,
    name: 'Production Quality Assurance',
    department: 'Quality Control',
    defaultAgent: 'QA Director',
    departmentScope: ['Quality Control'],
    recommendedAgents: ['QA Director'],
    summary: 'Performs strict multi-point inspection of deliverables for brief compliance, visual/character consistency, and completeness.',
    purpose: 'Performs strict multi-point inspection of deliverables for brief compliance, visual/character consistency, and completeness.',
    systemDirective:
      'Inspect creative brief alignment, format/aspect ratio compliance, character & visual style consistency, narration cleanliness, audio/visual completeness, and missing/broken refs. Output PASS, PASS WITH WARNINGS, or FAIL with actionable fix feedback.',
    executionGuidelines: [
      'Inspect creative brief alignment, format/aspect ratio compliance, character & visual style consistency, narration cleanliness, audio/visual completeness, and missing/broken refs. Output PASS, PASS WITH WARNINGS, or FAIL with actionable fix feedback.',
    ],
    outputContract: 'ProductionQcResult (verdict, score, summary, notes, warnings, checks).',
    qualityChecklist: [
      'Rejects empty outputRefs, unreplaced placeholders, leaked markdown, or style drift.',
      'Routes failures back to responsible department with specific corrective instructions.',
      'Blocks final delivery unless resolved or explicitly overridden by authorized human.',
    ],
    isBuiltin: true,
  },
];

export const BUILTIN_PRODUCTION_SKILLS = CORE_FILMMAKING_SKILLS;

export function resolveVisualStyleProfile(style?: string): VisualStyleProfile {
  const normalized = (style ?? '').trim().toLowerCase();
  if (!normalized) return BUILTIN_VISUAL_STYLES[0];
  const exact = BUILTIN_VISUAL_STYLES.find(
    (s) =>
      s.label.toLowerCase() === normalized ||
      s.name.toLowerCase() === normalized ||
      s.id.toLowerCase() === normalized ||
      s.promptDirective.toLowerCase() === normalized
  );
  if (exact) return exact;
  const partial = BUILTIN_VISUAL_STYLES.find(
    (s) =>
      normalized.includes(s.id) ||
      normalized.includes(s.label.toLowerCase()) ||
      normalized.includes(s.promptDirective.toLowerCase())
  );
  if (partial) return partial;
  const customLabel = style!.trim().slice(0, 200);
  return {
    id: 'custom',
    name: customLabel,
    label: customLabel,
    promptDirective: `Consistent custom visual production style: ${customLabel}. Maintain identical rendering medium, color palette, and texture treatment across every scene.`,
    negativePromptAdditions: 'style drift, inconsistent rendering medium, watermark, caption text',
    lightingGuidance: 'Lighting calibrated harmoniously with the chosen custom visual style.',
    continuityRule: `Preserve exact visual grammar of "${customLabel}" across all shots without drifting into unrelated mediums.`,
  };
}

export const resolveVisualStyle = resolveVisualStyleProfile;

export function applyVisualStyleToPrompt(prompt: string, visualStyle?: string): string {
  const profile = resolveVisualStyleProfile(visualStyle);
  const clean = prompt.trim();
  if (!clean) return profile.promptDirective;
  const lower = clean.toLowerCase();
  const labelLower = profile.label.toLowerCase();
  if (lower.includes(labelLower)) {
    return `${clean} ${profile.continuityRule}`.trim();
  }
  return `${clean} [Visual Style: ${profile.label}] ${profile.promptDirective}`.trim();
}

export function parseCustomSkillsJson(rawJson?: string): ProductionSkillModule[] {
  if (!rawJson || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const out: ProductionSkillModule[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = String(obj.id ?? '').trim();
      const name = String(obj.name ?? '').trim();
      const guidelines = Array.isArray(obj.executionGuidelines)
        ? obj.executionGuidelines.map((g) => String(g)).filter(Boolean)
        : [];
      const systemDirective = String(
        obj.systemDirective ?? (guidelines[0] || obj.summary || '')
      ).trim();
      if (!id || !name || !systemDirective) continue;
      const department = String(
        obj.department ??
          (Array.isArray(obj.departmentScope) && obj.departmentScope.length > 0
            ? obj.departmentScope[0]
            : 'Creative')
      );
      const defaultAgent = String(
        obj.defaultAgent ??
          (Array.isArray(obj.recommendedAgents) && obj.recommendedAgents.length > 0
            ? obj.recommendedAgents[0]
            : 'Executive Director')
      );
      const summary = String(obj.summary ?? obj.purpose ?? name).slice(0, 300);
      out.push({
        id,
        order: Number(obj.order) || 100 + out.length + 1,
        name: name.slice(0, 120),
        department,
        defaultAgent,
        departmentScope: Array.isArray(obj.departmentScope)
          ? obj.departmentScope.map((d) => String(d))
          : [department],
        recommendedAgents: Array.isArray(obj.recommendedAgents)
          ? obj.recommendedAgents.map((a) => String(a))
          : [defaultAgent],
        summary,
        purpose: summary,
        systemDirective: systemDirective.slice(0, 1500),
        executionGuidelines: guidelines.length > 0 ? guidelines : [systemDirective.slice(0, 1500)],
        outputContract: String(obj.outputContract ?? 'Structured output').slice(0, 300),
        qualityChecklist: Array.isArray(obj.qualityChecklist)
          ? obj.qualityChecklist.map((c) => String(c))
          : [],
        isBuiltin: Boolean(obj.isBuiltin ?? false),
        isCustom: !Boolean(obj.isBuiltin ?? false),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export class SkillRegistry {
  private skills: Map<string, ProductionSkillModule> = new Map();

  constructor(customSkills: ProductionSkillModule[] = []) {
    for (const s of CORE_FILMMAKING_SKILLS) {
      this.skills.set(s.id, s);
    }
    for (const c of customSkills) {
      this.registerSkill(c);
    }
  }

  registerSkill(skill: ProductionSkillModule): void {
    const id = skill.id.trim();
    if (!id) throw new Error('Skill id is required.');
    this.skills.set(id, { ...skill, id });
  }

  getSkill(id: ProductionSkillId): ProductionSkillModule | undefined {
    return this.skills.get(id);
  }

  get(id: ProductionSkillId): ProductionSkillModule | undefined {
    return this.getSkill(id);
  }

  listSkills(): ProductionSkillModule[] {
    return Array.from(this.skills.values()).sort((a, b) => a.order - b.order);
  }

  list(): ProductionSkillModule[] {
    return this.listSkills();
  }

  getSkillsForDepartment(department: string): ProductionSkillModule[] {
    const target = department.trim().toLowerCase();
    return this.listSkills().filter(
      (s) =>
        s.department.toLowerCase() === target ||
        s.departmentScope.some((d) => d.toLowerCase() === target)
    );
  }

  getSkillsForAgent(agentName: string): ProductionSkillModule[] {
    const target = agentName.trim().toLowerCase();
    return this.listSkills().filter(
      (s) =>
        s.defaultAgent.toLowerCase() === target ||
        s.recommendedAgents.some((a) => a.toLowerCase() === target)
    );
  }

  buildSkillPromptBlock(skillIds: ProductionSkillId[], visualStyle?: string): string {
    const modules = skillIds
      .map((id) => this.skills.get(id))
      .filter((m): m is ProductionSkillModule => Boolean(m));
    const styleProfile = resolveVisualStyleProfile(visualStyle);
    const lines = [
      `Active Visual Style: ${styleProfile.label}`,
      `Style Continuity Rule: ${styleProfile.continuityRule}`,
      ...modules.map(
        (m) =>
          `[Skill: ${m.name}] ${m.systemDirective} (Deliverable contract: ${m.outputContract})`
      ),
    ];
    return lines.join('\n');
  }
}

export function createSkillRegistry(customSkillsJson?: string): SkillRegistry {
  return new SkillRegistry(parseCustomSkillsJson(customSkillsJson));
}

export const buildSkillRegistry = createSkillRegistry;
