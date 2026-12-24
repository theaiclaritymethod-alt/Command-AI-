import {
  extractSpokenTtsScript,
  sanitizeSpokenExcerptForPrompt,
  stripMarkdownDelimiters,
  truncateCleanly,
} from './ttsSanitizer.ts';

export type VideoToolId = 'heygen' | 'symphony' | 'vibes-ai' | 'google-flow' | 'arena-ai';

export type VideoLinkedBrand =
  | 'General'
  | 'Ubuntu Addiction Recovery'
  | 'ProcessProof'
  | 'Author-Level'
  | 'Pipeline Studio';

export type VideoPlatform =
  | 'YouTube long-form'
  | 'YouTube Shorts'
  | 'TikTok'
  | 'Instagram Reels';

export type VideoAspectRatio = '16:9' | '9:16' | '1:1';

export type VideoProjectStatus = 'draft' | 'in_progress' | 'ready_to_edit' | 'completed';

export type VideoShotStatus =
  | 'idea'
  | 'prompt ready'
  | 'generated'
  | 'approved'
  | 'needs retry'
  | 'rejected';

export type HeyGenCreditsMode = 'auto' | 'unavailable' | 'available';

export interface HeyGenAvailabilityStatus {
  configured: boolean;
  available: boolean;
  creditsRemaining: number | null;
  checkedAt: string;
  reason: string;
}

const HEYGEN_MODE_STORAGE_KEY = 'commandai_heygen_credits_mode';

export function getSavedHeyGenMode(): HeyGenCreditsMode {
  try {
    const val = typeof localStorage !== 'undefined' ? localStorage.getItem(HEYGEN_MODE_STORAGE_KEY) : null;
    if (val === 'unavailable' || val === 'available' || val === 'auto') return val;
  } catch {
    // Ignore storage access errors in private browsing.
  }
  return 'auto';
}

export function saveHeyGenMode(mode: HeyGenCreditsMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HEYGEN_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage access errors.
  }
}

export function enforceFacelessShots(shots: VideoShotDraftInput[]): {
  shots: VideoShotDraftInput[];
  replacedCount: number;
} {
  let replacedCount = 0;
  const updated = shots.map((shot, idx) => {
    const needsSwap =
      shot.recommendedToolId === 'heygen' ||
      shot.backupToolId === 'heygen' ||
      /\bheygen\b|avatar presenter/i.test(`${shot.shotType} ${shot.mainSubject} ${shot.shotDescription}`);
    if (!needsSwap) return shot;
    replacedCount += 1;
    const isLast = idx === shots.length - 1;
    const altTool: VideoToolId = isLast ? 'arena-ai' : 'vibes-ai';
    const altBackup: VideoToolId = isLast ? 'vibes-ai' : 'google-flow';
    const cleanDesc = shot.shotDescription
      .replace(/Avatar narration \(HeyGen\)/gi, 'Faceless B-roll visual (image + voiceover)')
      .replace(/\bHeyGen\s+(?:custom\s+)?(?:presenter\s+)?avatar\b/gi, 'faceless editorial scene');
    return {
      ...shot,
      recommendedToolId: shot.recommendedToolId === 'heygen' ? altTool : shot.recommendedToolId,
      backupToolId: shot.backupToolId === 'heygen' ? altBackup : shot.backupToolId,
      shotType: /heygen|avatar/i.test(shot.shotType)
        ? isLast
          ? 'Faceless closing visual (image + voiceover)'
          : 'Faceless hook B-roll (image + voiceover)'
        : shot.shotType,
      mainSubject: /heygen|avatar/i.test(shot.mainSubject)
        ? isLast
          ? 'Wide hopeful sunrise horizon behind quiet sunlit workspace, no faces'
          : 'Clean sunlit desk with open notebook, ceramic mug, and drifting window light, no faces'
        : shot.mainSubject,
      cameraMovement: /presenter|close-up/i.test(shot.cameraMovement)
        ? 'Gentle slow push-in (Ken Burns motion)'
        : shot.cameraMovement,
      visualGoal: /heygen|avatar/i.test(shot.visualGoal)
        ? 'Deliver calm faceless storytelling over custom or generated imagery and voiceover.'
        : shot.visualGoal,
      shotDescription: cleanDesc,
    };
  });
  return { shots: updated, replacedCount };
}

export type VideoResultStatus = 'generated' | 'approved' | 'needs retry' | 'rejected';

export const VIDEO_FAILURE_TAGS = [
  'character changed',
  'face looked wrong',
  'hands looked wrong',
  'camera movement too strong',
  'motion looked unnatural',
  'style inconsistent',
  'prompt ignored',
  'background changed',
  'too many artifacts',
  'text/logo problem',
  'audio problem',
  'narration problem',
  'avatar looks unnatural',
  'not cinematic enough',
  'too generic',
  'distorted faces',
  'extra limbs',
  'bad lip sync',
  'blurry texture',
  'wrong aspect ratio',
  'incorrect motion',
  'inconsistent character',
  'morphing artifacts',
  'unwanted text',
  'lighting mismatch',
  'bad pacing',
] as const;

export type VideoFailureTag = (typeof VIDEO_FAILURE_TAGS)[number];

export const VIDEO_SHOT_TYPES = [
  'Avatar narration (HeyGen)',
  'Presenter intro / outro',
  'Realistic horizontal B-roll',
  'Atmospheric establishing shot',
  'Historical / editorial scene',
  'Character continuity shot',
  'Object / workbook close-up',
  'Slide / visual metaphor backdrop',
  'Hero centerpiece shot',
  'Symbolic finale shot',
] as const;

export interface VideoToolProfile {
  id: VideoToolId;
  name: string;
  category: string;
  officialUrl: string;
  bestFor: string[];
  avoidFor: string[];
  promptStyle: string[];
  workflowSteps: string[];
  recommendedShotTypes: string[];
}

export const VIDEO_TOOL_PROFILES: VideoToolProfile[] = [
  {
    id: 'heygen',
    name: 'HeyGen',
    category: 'Custom Avatar Presenter (Camera-Shy Ready)',
    officialUrl: 'https://app.heygen.com',
    bestFor: [
      'Your existing custom HeyGen avatar for on-screen intros, teachings, and course explainers without filming yourself',
      'Clean spoken clarity, calm empathetic pacing, and direct-to-audience narration',
      'Consistent presenter framing across YouTube, Ubuntu lessons, and ProcessProof explainers',
    ],
    avoidFor: [
      'Pure scenic B-roll, crowd action, or dramatic landscape cutaways',
      'Complex two-person dialogue or fast camera pans',
    ],
    promptStyle: [
      'Write spoken script cleanly with <break time="0.5s" /> pauses instead of visual camera jargon',
      'Specify warm natural studio backdrop, shoulders-up framing, and calm steady cadence',
      'Can also be triggered via HeyGen MCP connector (mcp.heygen.com) or HeyGen API with your avatar ID',
    ],
    workflowSteps: [
      'Select your saved Melanie Koen / Brand Avatar in HeyGen',
      'Paste the spoken beat script and set neutral soft-lit background',
      'Render 1080p MP4 clip and log the URL in Results Lab',
    ],
    recommendedShotTypes: ['Avatar narration (HeyGen)', 'Presenter intro / outro'],
  },
  {
    id: 'symphony',
    name: 'Symphony',
    category: 'Secondary Avatar Narration',
    officialUrl: 'https://symphony.tv',
    bestFor: [
      'Alternative direct-to-camera AI avatar narration tests',
      'Quick talking-head explainer drafts',
    ],
    avoidFor: [
      'Cinematic B-roll, action scenes, and large outdoor environments',
    ],
    promptStyle: [
      'Keep visual prompt minimal (framed torso-up presenter, static studio lighting)',
      'Front-load vocal tone, pause timing, and eye-line instructions',
    ],
    workflowSteps: [
      'Paste presenter script and select matching aspect ratio',
      'Keep camera static and verify lip-sync accuracy',
    ],
    recommendedShotTypes: ['Presenter intro / outro'],
  },
  {
    id: 'vibes-ai',
    name: 'Vibes AI',
    category: 'Cinematic B-Roll & Stock-Style Cutaways',
    officialUrl: 'https://vibes.ai',
    bestFor: [
      'Standard 16:9 realistic horizontal B-roll and moody establishing shots',
      'Object close-ups (journals, paperwork, coffee mug, morning light through window)',
      'Voice-over friendly visual plates for camera-shy videos',
    ],
    avoidFor: [
      'Talking avatars or recurring character faces across multiple beats',
      'Readable text on signs, papers, or whiteboards',
    ],
    promptStyle: [
      'Front-load main subject and action in the first 10 words',
      'Describe concrete camera movement (slow push-in, locked tripod, gentle tilt)',
      'Avoid hands holding small objects or dense crowds',
    ],
    workflowSteps: [
      'Copy the Vibes AI prompt + negative prompt',
      'Generate 4–6 second B-roll cutaways matching aspect ratio',
      'Use for voice-over or HeyGen picture-in-picture overlays',
    ],
    recommendedShotTypes: [
      'Realistic horizontal B-roll',
      'Atmospheric establishing shot',
      'Historical / editorial scene',
      'Object / workbook close-up',
      'Slide / visual metaphor backdrop',
      'Symbolic finale shot',
    ],
  },
  {
    id: 'google-flow',
    name: 'Google Flow',
    category: 'Scene & Character Continuity',
    officialUrl: 'https://flow.google',
    bestFor: [
      'Keeping a recurring character or workspace look identical across multiple beats',
      'Structured two-shot or three-shot story sequences',
    ],
    avoidFor: [
      'Direct-to-camera spoken avatar monologues (use HeyGen instead)',
      'Abstract one-off transitions',
    ],
    promptStyle: [
      'Include fixed character anchors (age, wardrobe, hair, lighting palette) identically on every beat',
      'Lock environment details and subtle motion cues',
    ],
    workflowSteps: [
      'Attach reference frame or reuse exact character anchor wording',
      'Generate sequential scene beats and verify wardrobe/face consistency',
    ],
    recommendedShotTypes: ['Character continuity shot'],
  },
  {
    id: 'arena-ai',
    name: 'Arena AI',
    category: 'Hero Centerpiece & Benchmarking',
    officialUrl: 'https://chat.lmsys.org',
    bestFor: [
      'High-impact hero shots, emotional turning points, and visual metaphors',
      'Side-by-side comparison of top video models on one critical beat',
    ],
    avoidFor: [
      'Routine B-roll cutaways or repetitive avatar intros',
    ],
    promptStyle: [
      'Use rich lighting, silhouette/wide framing, and atmospheric texture cues',
      'Keep motion singular and deliberate to prevent morphing artifacts',
    ],
    workflowSteps: [
      'Run the centerpiece prompt across two candidate models side-by-side',
      'Log the winning URL and rating in Results Lab',
    ],
    recommendedShotTypes: ['Hero centerpiece shot'],
  },
];

export const BRAND_GUARDRAIL_MAP: Record<VideoLinkedBrand, string> = {
  General: 'Clear, grounded storytelling without hype or unverified claims.',
  'Ubuntu Addiction Recovery':
    'Terminology: "recovery" names the process/search term; "restoration" names the outcome in voice. Compassion, shame-free Ubuntu community ("I am because we are"). Strictly educational reflection — NEVER frame as medical advice, clinical treatment, or emergency therapy. Avoid graphic substance depictions.',
  ProcessProof:
    'Tagline: "Every step recorded." Plain South African English, calm evidence-led voice. Palette: Navy #0F2E4A, Teal #09B3B7, Gold #D6B648 highlights. Hard limits: NEVER imply CCMA representation, disciplinary hearing help, legal/tax/accounting advice, or guaranteed outcomes. Use clean workplace/folder visuals (no warning/disciplinary docs).',
  'Author-Level':
    'Melanie Koen author voice: warm, practical, encouraging, authentic. Keep standalone books distinct from brand-specific clinical or SME rules.',
  'Pipeline Studio':
    'Structured content operations voice: clear step-by-step teaching, clean slides/B-roll + off-camera voiceover or HeyGen presenter.',
};

export interface VideoShotDraftInput {
  beatNumber: number;
  scriptExcerpt: string;
  visualGoal: string;
  shotDescription: string;
  shotType: string;
  durationSeconds: number;
  aspectRatio: VideoAspectRatio;
  cameraMovement: string;
  mainSubject: string;
  environment: string;
  lighting: string;
  mood: string;
  styleNotes: string;
  negativePromptBase: string;
  recommendedToolId: VideoToolId;
  backupToolId: VideoToolId;
}

export interface VideoPromptDraftInput {
  toolProfileId: VideoToolId;
  versionLabel: string;
  fullPrompt: string;
  negativePrompt: string;
  cameraNotes: string;
  motionNotes: string;
  audioNotes: string;
  continuityNotes: string;
  isApproved: boolean;
}

export interface VideoDiagnosisDraftOutput {
  diagnosis: string;
  revisedPrompt: string;
  revisedNegativePrompt: string;
  saferVersion: string;
  cinematicVersion: string;
  changeNotes: string;
  toolSpecificTips: string;
}

export interface VideoSamplePreset {
  id: string;
  label: string;
  linkedBrand: VideoLinkedBrand;
  title: string;
  videoTopic: string;
  platform: VideoPlatform;
  aspectRatio: VideoAspectRatio;
  targetDuration: string;
  targetAudience: string;
  tone: string;
  visualStyle: string;
  scriptText: string;
  creatorNotes: string;
}

export const VIDEO_SAMPLE_PRESETS: VideoSamplePreset[] = [
  {
    id: 'ubuntu-hhh-intro',
    label: 'Ubuntu HHH 90-Day Welcome (HeyGen + B-Roll)',
    linkedBrand: 'Ubuntu Addiction Recovery',
    title: 'Ubuntu Addiction Recovery — Days 1–30 Welcome',
    videoTopic: 'Introducing Phase 1 (Awareness & Foundations) without shame',
    platform: 'YouTube long-form',
    aspectRatio: '16:9',
    targetDuration: '90 seconds',
    targetAudience: 'Individuals seeking daily shame-free recovery support',
    tone: 'Compassionate, warm, steady, grounded in restoration',
    visualStyle: 'Warm morning natural light, clean editorial photography, HeyGen avatar presenter',
    scriptText:
      'Welcome to Phase 1 of Hurts, Habits & Hang-ups: Awareness and Foundations. Recovery is a daily walk — and restoration happens when we stop carrying shame alone. "I am because we are." Over the next 30 days inside the Ubuntu Addiction Recovery companion, you will check in honestly each morning, use practical grounding exercises when cravings rise, and reflect privately at your own pace. Remember, this space supports personal growth alongside real community — never as a substitute for medical care. Take one steady step today.',
    creatorNotes:
      'Use Melanie Koen HeyGen avatar for opening/closing presenter beats and Vibes AI calm morning B-roll in the middle so Mel stays completely off camera.',
  },
  {
    id: 'processproof-compliance-check',
    label: 'ProcessProof — Compliance Check Explainer',
    linkedBrand: 'ProcessProof',
    title: 'ProcessProof Compliance Check — Construction SMEs',
    videoTopic: 'How a once-off Compliance Check highlights employee file gaps',
    platform: 'YouTube Shorts',
    aspectRatio: '9:16',
    targetDuration: '45 seconds',
    targetAudience: 'South African construction & security SME owners',
    tone: 'Calm, practical, evidence-led, plain South African English',
    visualStyle: 'Deep Navy #0F2E4A, crisp white binder/file B-roll, Teal highlights, HeyGen avatar',
    scriptText:
      'Running a small site means paperwork falls behind fast. ProcessProof gives you a simple Compliance Check — a one-time review of your employee files against a clear checklist. You receive a written report showing what is present, what is missing, and which certificates are expiring soon. Every step recorded, with zero legal jargon. Ready to see your gaps clearly? Book your Compliance Check today.',
    creatorNotes:
      'Strictly present/missing checklist framing — never show warning letters or mention CCMA.',
  },
  {
    id: 'trojan-horse-demo',
    label: 'The Trojan Horse — Multi-Tool Demo',
    linkedBrand: 'General',
    title: 'The Trojan Horse — AI Video Demo',
    videoTopic: 'Historical micro-documentary mixing presenter, B-roll, continuity, and hero shot',
    platform: 'YouTube long-form',
    aspectRatio: '16:9',
    targetDuration: '60 seconds',
    targetAudience: 'Documentary & history viewers on YouTube',
    tone: 'Dramatic, measured, cinematic',
    visualStyle: '35mm historical film look, golden-hour dust, muted bronze palette',
    scriptText:
      'For ten long years, Troy withstood every assault. Then one morning the Greek camp vanished, leaving only a towering wooden horse outside the gates. Inside that hollow frame waited silent warriors, listening to the city celebrate its false peace until nightfall opened the gates from within.',
    creatorNotes: 'Reference showcase demonstrating HeyGen/Symphony + Vibes AI + Google Flow + Arena AI.',
  },
];

export function buildRuleBasedShots(params: {
  scriptText: string;
  aspectRatio: VideoAspectRatio;
  linkedBrand: VideoLinkedBrand;
  tone: string;
  visualStyle: string;
  heygenAvailable?: boolean;
}): VideoShotDraftInput[] {
  const heygenAvailable = params.heygenAvailable ?? true;
  const cleanScript = params.scriptText.trim();
  const combinedBrief = `${cleanScript} ${params.visualStyle} ${params.tone}`;
  const isPainting = /painting|brushwork|artwork|artist|canvas|painterly/i.test(combinedBrief);
  const wantsNoMusic =
    /\bno\s+music\b|\bno\s+background\s+music\b|\bambient\s+sound\s*(?:\+|and)\s*voice-?over\b|\bonly\s+natural\s+ambient\b/i.test(
      combinedBrief
    );

  const rawPaintingMatch = cleanScript.match(/Painting Title:\s*\*?\*?([^\n*]+)\*?\*?/i);
  const rawArtistMatch = cleanScript.match(/Artist:\s*\*?\*?([^\n*]+)\*?\*?/i);
  const paintingTitle =
    rawPaintingMatch && !/^\[.*\]$/.test(rawPaintingMatch[1].trim())
      ? stripMarkdownDelimiters(rawPaintingMatch[1])
      : '';
  const artistName =
    rawArtistMatch && !/^\[.*\]$/.test(rawArtistMatch[1].trim())
      ? stripMarkdownDelimiters(rawArtistMatch[1])
      : '';
  const artworkLabel = paintingTitle
    ? artistName
      ? `${paintingTitle} by ${artistName}`
      : paintingTitle
    : '';

  const baseNoMusicNegatives = wantsNoMusic
    ? ', music, background music, musical score, soundtrack'
    : '';

  // 1. Structured scene-template parser (e.g., "### SCENE 1 (0:00 – 0:08) ... **Animation Prompt:** ... **Voice-Over:** ...")
  const sceneBlockRe =
    /(?:^|\n)\s*(?:[-*•]\s*|\d+\.\s*)?(?:#{1,4}\s*)?(?:\*{1,2})?SCENE\s+(\d+)(?:[^\n]*)/gi;
  const sceneMatches = Array.from(cleanScript.matchAll(sceneBlockRe));
  if (sceneMatches.length >= 2) {
    return sceneMatches.slice(0, 8).map((match, idx) => {
      const start = match.index ?? 0;
      const end =
        idx + 1 < sceneMatches.length
          ? (sceneMatches[idx + 1].index ?? cleanScript.length)
          : cleanScript.length;
      const rawBlock = cleanScript
        .slice(start, end)
        .replace(/\*{0,2}Post-Production Instructions[\s\S]*$/i, '')
        .trim();
      const beatNumber = Number(match[1]) || idx + 1;

      const animMatch = rawBlock.match(
        /(?:^|\n)\s*(?:[-*•]\s*)?\*{0,2}(?:(?:Animation|Visual|Image|Camera|Video)(?:\s*\/\s*(?:Animation|Visual|Image))?\s+Prompt|Scene\s+Prompt|Visual\s+Description)(?:\s*\*{0,2}\s*(?:\([^)]*\)|\[[^\]]*\])\s*\*{0,2})?\*{0,2}\s*:?\s*\*{0,2}\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?\*{0,2}(?:Audio\s*\/?\s*Ambient(?:\s+Cue|\s+Sound)?|Ambient(?:\s+Audio|\s+Sound)?(?:\s+Cue)?|Voice[-\s]?Over|Spoken\s+(?:Script|Narration)|Narration)\b|---|$)/i
      );
      const audioCueMatch = rawBlock.match(
        /(?:^|\n)\s*(?:[-*•]\s*)?\*{0,2}(?:Audio\s*\/?\s*Ambient(?:\s+Cue|\s+Sound)?|Ambient(?:\s+Audio|\s+Sound)?(?:\s+Cue)?)(?:\s*\*{0,2}\s*(?:\([^)]*\)|\[[^\]]*\])\s*\*{0,2})?\*{0,2}\s*:?\s*\*{0,2}\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?\*{0,2}(?:Voice[-\s]?Over|Spoken\s+(?:Script|Narration)|Narration|Animation\s+Prompt|Visual\s+Prompt|Post-Production)\b|---|$)/i
      );
      const voMatch = rawBlock.match(
        /(?:^|\n)\s*(?:[-*•]\s*)?\*{0,2}(?:Voice[-\s]?Over|Spoken\s+(?:Script|Narration)|Narration)(?:\s*\*{0,2}\s*(?:\([^)]*\)|\[[^\]]*\])\s*\*{0,2})?\*{0,2}\s*:?\s*\*{0,2}\s*([\s\S]*?)(?=---|\*{0,2}Post-Production|$)/i
      );

      const durationMatch = match[0].match(/(\d+)\s*:\s*(\d+)\s*[–—-]\s*(\d+)\s*:\s*(\d+)/);
      const parsedDuration = durationMatch
        ? Math.max(
            4,
            Math.min(
              15,
              Number(durationMatch[3]) * 60 +
                Number(durationMatch[4]) -
                (Number(durationMatch[1]) * 60 + Number(durationMatch[2]))
            )
          )
        : /8\s*seconds?/i.test(cleanScript)
          ? 8
          : 6;

      // Preserve ambient cues separately before stripping bracketed directions from spoken narration
      const inlineAmbientMatch = (voMatch?.[1] ?? rawBlock).match(/\[([^\]]*(?:ambient|sound|room tone|footsteps|hush|whisper|murmur|air|wind|crowd)[^\]]*)\]/i);
      const rawAmbientCue = (audioCueMatch?.[1] ?? inlineAmbientMatch?.[1] ?? '')
        .replace(/^\s*---+\s*/gm, '');
      const cleanAmbientCue = stripMarkdownDelimiters(rawAmbientCue)
        .replace(/[\[\]]+/g, '')
        .replace(/\bno\s+music\b[.,;\s-]*/gi, '')
        .replace(/[.,;:\-\u2014\s]+$/, '')
        .trim();

      const rawAnimPrompt = (animMatch?.[1] ?? '')
        .replace(/\[([^\]]*(?:ambient|sound)[^\]]*)\]/gi, '')
        .replace(/^\s*---+\s*/gm, '');
      let animPrompt = stripMarkdownDelimiters(rawAnimPrompt);
      if (animPrompt && !/[.!?]$/.test(animPrompt)) {
        animPrompt = `${animPrompt}.`;
      }

      const rawVo = (voMatch?.[1] ?? '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/^\s*---+\s*/gm, '');
      const cleanSpokenVo = extractSpokenTtsScript(rawVo);
      const fallbackText = stripMarkdownDelimiters(
        rawBlock.replace(/(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*\*)?SCENE\s+\d+[^\n]*/i, '')
      );
      const excerpt = truncateCleanly(cleanSpokenVo || fallbackText, 950);

      const audioSentence =
        cleanAmbientCue || wantsNoMusic
          ? `Audio cue: ${cleanAmbientCue || 'subtle natural room tone and environmental ambience'}${wantsNoMusic ? '; ambient sound and voice-over only, no music' : ''}.`
          : '';

      const baseVisual = animPrompt || `Scene ${beatNumber}: ${truncateCleanly(excerpt, 260)}`;
      const fullVisual = [
        baseVisual,
        audioSentence && !/ambient|no music/i.test(baseVisual) ? audioSentence : '',
      ]
        .filter(Boolean)
        .join(' ');
      const shotDescription = truncateCleanly(fullVisual, 1450);

      const rawVisualStyle = stripMarkdownDelimiters(
        params.visualStyle ||
          (isPainting
            ? 'Preserve original artwork medium, brushwork, palette, texture, and period features. Text overlays post-production only.'
            : 'Cohesive editorial visuals matching the prompt.')
      );
      const cleanVisualStyle =
        rawVisualStyle && !/[.!?]$/.test(rawVisualStyle)
          ? `${rawVisualStyle}.`
          : rawVisualStyle;

      const styleParts = [
        cleanVisualStyle,
        cleanAmbientCue ? `Ambient cue: ${cleanAmbientCue}.` : 'Ambient cue: natural quiet room tone with subtle environmental air.',
        wantsNoMusic ? 'No music — ambient sound + voice-over only.' : '',
      ].filter(Boolean);

      return {
        beatNumber,
        scriptExcerpt: excerpt,
        visualGoal: truncateCleanly(
          isPainting
            ? `Preserve ${artworkLabel || 'the original painting'}'s brushwork, palette, and period features with gentle natural motion in Scene ${beatNumber}.`
            : `Establish clear visual progression for Scene ${beatNumber} matching the brief.`,
          580
        ),
        shotDescription,
        shotType: isPainting
          ? 'Artwork immersion scene'
          : idx === 0
            ? 'Wide establishing composition'
            : idx === sceneMatches.length - 1
              ? 'Medium-wide closing frame'
              : 'Medium three-quarter eye-level shot',
        durationSeconds: parsedDuration,
        aspectRatio: params.aspectRatio,
        cameraMovement:
          idx === 0
            ? 'Slow stabilized forward dolly push-in'
            : idx === sceneMatches.length - 1
              ? 'Gentle pull-back settle into clean safe zone'
              : 'Smooth slow lateral slider pan',
        mainSubject: truncateCleanly(
          isPainting
            ? `${artworkLabel || 'Uploaded source painting'} preserved faithfully as painted (no modernization or photorealizing).`
            : animPrompt || `Primary visual subject grounded in Scene ${beatNumber} setting`,
          280
        ),
        environment: isPainting
          ? 'Original painted environment with soft volumetric lighting and organic motion'
          : `Grounded real-world location lighting & atmospheric depth for Scene ${beatNumber}`,
        lighting: isPainting
          ? 'Original painting lighting with soft volumetric depth'
          : idx === 0
            ? 'Warm directional morning key light with soft natural fill'
            : idx === sceneMatches.length - 1
              ? 'Balanced golden-hour studio rim separation and soft key'
              : 'Crisp motivated three-point daylight with subtle shadows',
        mood: stripMarkdownDelimiters(
          params.tone || (isPainting ? 'Contemplative, atmospheric, authentic' : 'Clear, grounded')
        ),
        styleNotes: truncateCleanly(styleParts.join(' '), 390),
        negativePromptBase: isPainting
          ? `modernizing, photorealizing, smoothing brushstrokes, distorted artwork, on-screen text during animation, watermarks${baseNoMusicNegatives}`
          : `readable text, watermarks, distorted faces, extra fingers, rapid zoom, morphing artifacts${baseNoMusicNegatives}`,
        recommendedToolId: 'vibes-ai',
        backupToolId: 'google-flow',
      };
    });
  }

  // 2. General script parser (strip markdown dividers/headings so templates don't become gibberish beats)
  const sanitizedScript = stripMarkdownDelimiters(
    cleanScript
      .replace(/^---+\s*$/gm, '')
      .replace(/^#{1,6}\s+.*$/gm, '')
      .replace(/\*\*(PROJECT BRIEF|Input|Core Style Instructions[^*]*|Post-Production Instructions)\*\*/gi, '')
  );

  const sentences = sanitizedScript
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => extractSpokenTtsScript(s) || stripMarkdownDelimiters(s))
    .filter((s) => s.length > 3);

  const chunks: string[] = [];
  if (sentences.length <= 5) {
    sentences.forEach((s) => chunks.push(s));
  } else {
    const step = Math.ceil(sentences.length / 5);
    for (let i = 0; i < sentences.length; i += step) {
      chunks.push(sentences.slice(i, i + step).join(' '));
    }
  }

  if (chunks.length === 0) {
    chunks.push('Opening scene introducing the core topic clearly.');
    chunks.push('Supporting scene illustrating the key idea from your brief.');
    chunks.push('Closing scene reinforcing the main takeaway.');
  }

  const totalBeats = Math.min(8, chunks.length);
  const styleText = stripMarkdownDelimiters(
    params.visualStyle || 'Natural cinematic editorial film photography with realistic textures.'
  );

  const toInlineClause = (text: string): string =>
    text
      .trim()
      .replace(
        /^(?!(?:Troy|Trojan|Greek|Mediterranean|South\s+African|HeyGen|Ubuntu|ProcessProof|I\b))([A-Z][a-z]+)/,
        (_, w: string) => w.toLowerCase()
      );

  const trimPeriods = (s: string) => s.trim().replace(/\.+$/, '');

  const inferTopicVisual = (excerptText: string, beatIndex: number): {
    subject: string;
    environment: string;
    ambient: string;
    lighting?: string;
    visualLookOverride?: string;
  } => {
    const excerptLower = excerptText.toLowerCase();
    const combinedLower = combinedBrief.toLowerCase();

    if (isPainting || /\b(?:painting|brushwork|canvas|gallery|museum|oil paint)\b/i.test(combinedLower)) {
      const cues = [
        'quiet museum gallery hush with faint acoustic resonance',
        'soft atmospheric coastal air and quiet room stillness',
        'calm gallery room tone with subtle distant ambient depth',
      ];
      return {
        subject: `${artworkLabel || 'a classical framed oil painting'} showing rich tactile impasto brushwork and period palette`,
        environment: 'a quiet warm museum gallery lit by soft architectural gallery light',
        ambient: cues[beatIndex % cues.length],
        lighting: 'soft museum gallery illumination revealing natural canvas texture without harsh glare',
      };
    }

    if (
      /\b(?:troy|trojan|wooden horse|greek camp|siege|warriors|hollow frame|gates from within|ramparts|citadel|ancient)\b/i.test(
        combinedLower
      )
    ) {
      if (beatIndex === 0 && !/\bwooden horse\b/i.test(excerptLower)) {
        return {
          subject:
            'weathered stone ramparts and bronze-reinforced walls of ancient Troy holding firm against distant Greek siege lines and drifting campfire smoke',
          environment: 'a rugged Mediterranean coastal plain beneath the fortified stone walls of ancient Troy',
          ambient: 'sweeping open coastal wind over sandy earth, distant timber creaks, and faint bronze shield echoes',
          lighting: 'hazy natural Mediterranean daylight slanting across weathered stone battlements',
        };
      }
      if (
        /\bwooden horse\b|\bvanished\b|\bgreek camp\b/i.test(excerptLower) ||
        (beatIndex === 1 && beatIndex < totalBeats - 1)
      ) {
        return {
          subject:
            'the deserted Greek beachhead giving way to a towering handcrafted timber horse standing monumental outside the closed wooden gates of ancient Troy',
          environment: 'the sunlit cobblestone plaza outside Troy’s massive city walls under open coastal sky',
          ambient: 'gusting morning wind through deserted tents, heavy oak planks settling, and quiet amazed crowd murmurs',
          lighting: 'crisp low early morning sunlight casting long dramatic shadows from the colossal wooden horse',
        };
      }
      return {
        subject:
          'armored Greek warriors emerging silently from the hollow timber belly of the wooden horse beside flaring bronze torches to unbar Troy’s colossal city gates from within',
        environment: 'the shadowed torchlit stone gateway courtyard inside ancient Troy under a deep starry night sky',
        ambient: 'crackle of pitch torches, heavy iron gate bars grinding open, and hushed bronze-clad footsteps',
        lighting: 'dramatic warm flickering torchlight contrasting sharply against deep nocturnal shadows',
        visualLookOverride: '35mm historical film look, moody nocturnal shadows, muted bronze and ember tones',
      };
    }

    if (/\b(?:construction|site|helmet|compliance|binder|checklist|safety|employee files|certificate|audit)\b/i.test(combinedLower)) {
      const cues = [
        'subtle outdoor morning breeze across a quiet site office and soft paper page turn',
        'clean pen-on-clipboard texture inside calm architectural office room tone',
        'quiet crisp folder tab snap with subtle indoor air movement',
      ];
      return {
        subject:
          beatIndex === 0
            ? 'an operations manager in a high-visibility vest reviewing a structured compliance binder beside timber framing'
            : beatIndex === totalBeats - 1
              ? 'neatly organized labeled compliance folders stacked on a clean workbench beside an audit tablet'
              : 'close-up hands verifying printed worker safety certificates inside a structured checklist binder',
        environment:
          beatIndex === 0
            ? 'a bright site office with blueprint shelves and tidy inspection tables'
            : 'an organized architectural desk illuminated by clean daylight windows',
        ambient: cues[beatIndex % cues.length],
        lighting: 'clean bright architectural daylight across workspace and binders',
      };
    }

    if (
      params.linkedBrand === 'Ubuntu Addiction Recovery' ||
      /\b(?:ubuntu|addiction|recovery companion|hurts,\s*habits|restoration|sobriety|cravings)\b/i.test(combinedLower)
    ) {
      const cues = [
        'early quiet dawn room tone with faint distant birdsong',
        'soft linen fabric movement and calm steady indoor air',
        'peaceful open veranda stillness with soft morning wind through trees',
      ];
      return {
        subject:
          beatIndex === 0
            ? 'a calm person seated beside a sunlit window taking a steady morning breath in stillness'
            : beatIndex === totalBeats - 1
              ? 'a warm silhouette stepping onto a sunlit veranda facing tranquil trees'
              : 'two companions seated in warm natural light engaged in supportive conversation',
        environment: 'a quiet warm home interior bathed in soft morning window light',
        ambient: cues[beatIndex % cues.length],
      };
    }

    const coreClause = excerptText
      .replace(/["'“”]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 14)
      .join(' ');
    const narrativePhrase = toInlineClause(coreClause || styleText);
    const defaultEnvs = [
      'an authentic architectural setting matched directly to the opening action of the story',
      'a textured real-world environment framed cleanly around the central subject without distracting props',
      'an atmospheric location bathed in natural dramatic light reinforcing the turning point',
      'a balanced wide architectural space with clean foreground depth and caption safe zone',
    ];
    const defaultAmbients = [
      'subtle atmospheric wind and grounded natural environment tone matched to the opening location',
      'soft tactile environmental texture and quiet spatial resonance beneath spoken narration',
      'gentle dramatic room hush with faint physical movement cues aligned to the scene action',
      'clean steady atmospheric air settling gently beneath the closing narration cadence',
    ];
    return {
      subject: `cinematic visual portrayal centered on ${narrativePhrase}, rendered with coherent real-world physical detail`,
      environment: defaultEnvs[beatIndex % defaultEnvs.length],
      ambient: defaultAmbients[beatIndex % defaultAmbients.length],
    };
  };

  return chunks.slice(0, 8).map((excerpt, idx) => {
    const beatNumber = idx + 1;
    const isFirst = idx === 0;
    const isLast = idx === totalBeats - 1;
    const recommendedToolId: VideoToolId = isFirst && heygenAvailable ? 'heygen' : 'vibes-ai';
    const backupToolId: VideoToolId = isFirst && heygenAvailable ? 'symphony' : 'google-flow';

    const visual = inferTopicVisual(excerpt, idx);

    const shotType =
      isFirst && heygenAvailable
        ? 'Avatar narration · Medium wide opener'
        : isPainting
          ? 'Artwork immersion scene'
          : isFirst
            ? 'Wide 35mm establishing hook'
            : isLast
              ? 'Medium-wide symmetrical closing frame'
              : idx % 2 === 1
                ? 'Medium 50mm three-quarter perspective'
                : 'Tight 85mm shallow-DOF detail cut';

    const cameraMovement = isFirst
      ? 'Slow stabilized forward dolly push-in'
      : isLast
        ? 'Gentle calm pull-back into clean caption safe-zone'
        : idx % 2 === 1
          ? 'Smooth slow lateral slider pan left-to-right'
          : 'Subtle slow upward tilt with gentle rack focus';

    const lighting =
      visual.lighting ||
      (isFirst
        ? 'Soft directional daylight key with gentle rim separation'
        : isLast
          ? 'Balanced warm-key and cool-fill illumination'
          : idx % 2 === 1
            ? 'Motivated directional side-light casting crisp dramatic depth shadows'
            : 'Atmospheric accent illumination with rich natural contrast');

    const sceneLook = trimPeriods(visual.visualLookOverride || styleText);
    const cleanExcerpt = truncateCleanly(excerpt, 950);
    const envClause = toInlineClause(trimPeriods(visual.environment));
    const subjClause = toInlineClause(trimPeriods(visual.subject));
    const ambientClause = toInlineClause(trimPeriods(visual.ambient));
    const descriptionBase = `${shotType}: ${subjClause} set inside ${envClause}. Camera: ${toInlineClause(trimPeriods(cameraMovement))}. Lighting: ${toInlineClause(trimPeriods(lighting))}. Visual look: ${sceneLook}. Audio cue: ${ambientClause}${wantsNoMusic ? '; natural ambient sound and spoken voice-over only, no music' : ''}.`;

    return {
      beatNumber,
      scriptExcerpt: cleanExcerpt,
      visualGoal: isFirst
        ? 'Open with wide visual context and clean subject focus for the hook.'
        : isLast
          ? 'Resolve visual progression cleanly with uncluttered framing for CTA captions.'
          : 'Advance visual perspective with concrete environment detail and motion continuity.',
      shotDescription: truncateCleanly(descriptionBase.replace(/\.{2,}/g, '.'), 1450),
      shotType,
      durationSeconds: Math.min(15, Math.max(4, Math.round(cleanExcerpt.split(/\s+/).length / 2.4))),
      aspectRatio: params.aspectRatio,
      cameraMovement,
      mainSubject: truncateCleanly(visual.subject, 260),
      environment: truncateCleanly(visual.environment, 380),
      lighting,
      mood: stripMarkdownDelimiters(params.tone || 'Clear, authentic, grounded'),
      styleNotes: truncateCleanly(
        [
          `${sceneLook}.`,
          `Ambient cue: ${ambientClause}.`,
          wantsNoMusic ? 'No music — ambient sound + voice-over only.' : '',
        ]
          .filter(Boolean)
          .join(' ')
          .replace(/\.{2,}/g, '.'),
        390
      ),
      negativePromptBase: `readable text, watermarks, distorted faces, extra fingers, rapid zoom, morphing artifacts${baseNoMusicNegatives}`,
      recommendedToolId,
      backupToolId,
    };
  });
}

/**
 * Repairs stale, markdown-polluted, timing-leaked, or mid-sentence-truncated shots
 * in-place against the project brief & scriptText so QA Director and Approvals
 * always receive clean, complete scenes.
 */
export function repairVideoShotsFromProject(params: {
  project: {
    scriptText: string;
    aspectRatio: VideoAspectRatio;
    linkedBrand: VideoLinkedBrand;
    tone: string;
    visualStyle: string;
  };
  shots: Array<VideoShotDraftInput & { id: string }>;
  heygenAvailable?: boolean;
}): Array<{
  shotId: string;
  nextShot: VideoShotDraftInput & { id: string };
  patch: Partial<VideoShotDraftInput>;
}> {
  const { project, shots } = params;
  if (shots.length === 0) return [];

  const combinedBrief = `${project.scriptText} ${project.visualStyle} ${project.tone}`;
  const wantsNoMusic =
    /\bno\s+music\b|\bno\s+background\s+music\b|\bambient\s+sound\s*(?:\+|and)\s*voice-?over\b|\bonly\s+natural\s+ambient\b/i.test(
      combinedBrief
    );

  const baselineShots =
    project.scriptText.trim().length > 20
      ? buildRuleBasedShots({
          scriptText: project.scriptText,
          aspectRatio: project.aspectRatio,
          linkedBrand: project.linkedBrand,
          tone: project.tone,
          visualStyle: project.visualStyle,
          heygenAvailable: params.heygenAvailable,
        })
      : [];

  const updates: Array<{
    shotId: string;
    nextShot: VideoShotDraftInput & { id: string };
    patch: Partial<VideoShotDraftInput>;
  }> = [];

  shots.forEach((shot, idx) => {
    const baseline =
      baselineShots.find((b) => b.beatNumber === shot.beatNumber) ?? baselineShots[idx];

    const cleanedRawVo = extractSpokenTtsScript(shot.scriptExcerpt);
    const cleanedExcerpt = truncateCleanly(
      cleanedRawVo && cleanedRawVo.length >= 8
        ? cleanedRawVo
        : baseline?.scriptExcerpt || stripMarkdownDelimiters(shot.scriptExcerpt),
      950
    );

    const rawDescTrimmed = (shot.shotDescription || '').trim();
    const cleanedDesc = stripMarkdownDelimiters(rawDescTrimmed)
      .replace(/Guardrail:\s*[^.\n]+(?:\.|$)/gi, '')
      .trim();
    const LIFESTYLE_FILLER_RE =
      /\b(?:linen journal|handwritten notebook|indoor plants|sunlit terrace|morning trees|storyboard cards|wood desk|keystroke hush|wooden floorboards|Serene warm living space)\b/i;
    const isOffTopicLifestyleFiller =
      LIFESTYLE_FILLER_RE.test(`${cleanedDesc} ${shot.styleNotes ?? ''} ${shot.mainSubject ?? ''} ${shot.environment ?? ''}`) &&
      !LIFESTYLE_FILLER_RE.test(project.scriptText);
    const hasAwkwardCapsConcat = /\bset inside [A-Z]/.test(cleanedDesc);
    const looksTemplatedOrNarrationEcho =
      /\billustrating:\s*/i.test(cleanedDesc) ||
      /^(?:Opening|Supporting|Closing) visual scene\b/i.test(cleanedDesc) ||
      cleanedDesc.length < 75 ||
      isOffTopicLifestyleFiller ||
      hasAwkwardCapsConcat ||
      (cleanedExcerpt.length >= 20 &&
        cleanedDesc.toLowerCase().includes(cleanedExcerpt.toLowerCase().slice(0, 32)));
    const looksTruncated =
      cleanedDesc.length === 0 ||
      !/[.!?)"'\]]$/.test(cleanedDesc) ||
      (/\*{2}|^\s*#{1,6}\s/m.test(rawDescTrimmed) && Boolean(baseline)) ||
      (cleanedDesc.length >= 560 &&
        cleanedDesc.length <= 610 &&
        Boolean(baseline && baseline.shotDescription.length > cleanedDesc.length + 25));

    let nextDescription =
      (looksTruncated || looksTemplatedOrNarrationEcho) && baseline?.shotDescription
        ? baseline.shotDescription
        : cleanedDesc;
    if (!/\b(?:Audio cue|Ambient cue)\b/i.test(nextDescription)) {
      const prefix = nextDescription.replace(/[.\s]+$/, '');
      const cue =
        baseline?.styleNotes.match(/Ambient cue:\s*([^.]+)/i)?.[1] ||
        'subtle natural room tone and gentle environment air';
      nextDescription = prefix
        ? `${prefix}. Audio cue: ${cue}${wantsNoMusic ? '; ambient sound and spoken voice-over only, no music' : ''}.`
        : `Audio cue: ${cue}${wantsNoMusic ? '; ambient sound and spoken voice-over only, no music' : ''}.`;
    } else if (wantsNoMusic && !/\bno\s+music\b|\bambient\b/i.test(nextDescription)) {
      const prefix = nextDescription.replace(/[.\s]+$/, '');
      nextDescription = `${prefix}. Audio cue: subtle natural ambient sound and spoken voice-over only, no music.`;
    }
    nextDescription = truncateCleanly(nextDescription, 1450);

    const cleanedGoal = truncateCleanly(
      stripMarkdownDelimiters(
        looksTemplatedOrNarrationEcho && baseline?.visualGoal
          ? baseline.visualGoal
          : shot.visualGoal || baseline?.visualGoal || ''
      ),
      580
    );
    const cleanedSubject = truncateCleanly(
      stripMarkdownDelimiters(
        looksTemplatedOrNarrationEcho && baseline?.mainSubject
          ? baseline.mainSubject
          : shot.mainSubject || baseline?.mainSubject || ''
      ),
      290
    );
    const cleanedEnv = truncateCleanly(
      stripMarkdownDelimiters(
        looksTemplatedOrNarrationEcho && baseline?.environment
          ? baseline.environment
          : shot.environment || baseline?.environment || ''
      ),
      390
    );
    const strippedStyle = stripMarkdownDelimiters(shot.styleNotes || '')
      .replace(/Guardrail:\s*[^.\n]+(?:\.|$)/gi, '')
      .trim();
    const hasAmbientInStyle = /Ambient cue:/i.test(strippedStyle);
    const baseStyle =
      hasAmbientInStyle && !/Guardrail:/i.test(shot.styleNotes || '')
        ? strippedStyle
        : baseline?.styleNotes || strippedStyle;
    const nextStyleNotes = truncateCleanly(
      wantsNoMusic && !/\bno\s+music\b/i.test(baseStyle)
        ? `${baseStyle ? `${baseStyle.replace(/[.\s]+$/, '')}. ` : ''}No music — ambient sound + voice-over only.`
        : baseStyle,
      390
    );
    const rawNeg = stripMarkdownDelimiters(
      shot.negativePromptBase || baseline?.negativePromptBase || ''
    );
    const nextNeg = truncateCleanly(
      wantsNoMusic && !/\bmusic\b/i.test(rawNeg)
        ? `${rawNeg ? `${rawNeg}, ` : ''}music, background music, musical score`
        : rawNeg,
      580
    );

    const patch: Partial<VideoShotDraftInput> = {};
    if (cleanedExcerpt !== shot.scriptExcerpt) patch.scriptExcerpt = cleanedExcerpt;
    if (nextDescription !== shot.shotDescription) patch.shotDescription = nextDescription;
    if (cleanedGoal && cleanedGoal !== shot.visualGoal) patch.visualGoal = cleanedGoal;
    if (cleanedSubject && cleanedSubject !== shot.mainSubject) patch.mainSubject = cleanedSubject;
    if (cleanedEnv && cleanedEnv !== shot.environment) patch.environment = cleanedEnv;
    if (looksTemplatedOrNarrationEcho && baseline?.shotType && baseline.shotType !== shot.shotType) {
      patch.shotType = baseline.shotType;
    }
    if (
      looksTemplatedOrNarrationEcho &&
      baseline?.cameraMovement &&
      baseline.cameraMovement !== shot.cameraMovement
    ) {
      patch.cameraMovement = baseline.cameraMovement;
    }
    if (looksTemplatedOrNarrationEcho && baseline?.lighting && baseline.lighting !== shot.lighting) {
      patch.lighting = baseline.lighting;
    }
    if (nextStyleNotes !== shot.styleNotes) patch.styleNotes = nextStyleNotes;
    if (nextNeg && nextNeg !== shot.negativePromptBase) patch.negativePromptBase = nextNeg;

    if (Object.keys(patch).length > 0) {
      updates.push({
        shotId: shot.id,
        nextShot: { ...shot, ...patch },
        patch,
      });
    }
  });

  return updates;
}

export function buildRuleBasedPromptVariants(params: {
  shot: VideoShotDraftInput;
  linkedBrand: VideoLinkedBrand;
  tone: string;
  heygenAvailable?: boolean;
}): VideoPromptDraftInput[] {
  const { shot, linkedBrand, tone } = params;
  const heygenAvailable = params.heygenAvailable ?? true;

  const tools: VideoToolId[] = ['heygen', 'symphony', 'vibes-ai', 'google-flow', 'arena-ai'];
  const effectiveRecommended: VideoToolId =
    !heygenAvailable && shot.recommendedToolId === 'heygen' ? 'vibes-ai' : shot.recommendedToolId;

  const cleanDescription = stripMarkdownDelimiters(shot.shotDescription)
    .replace(/Guardrail:\s*[^.\n]+(?:\.|$)/gi, '')
    .trim();
  const cleanMainSubject = stripMarkdownDelimiters(shot.mainSubject);
  const cleanEnvironment = stripMarkdownDelimiters(shot.environment);
  const cleanStyleNotes = stripMarkdownDelimiters(shot.styleNotes)
    .replace(/Guardrail:\s*[^.\n]+(?:\.|$)/gi, '')
    .trim();
  const wantsNoMusic = /\bno\s+music\b|\bmusic\b/i.test(
    `${cleanStyleNotes} ${cleanDescription} ${shot.negativePromptBase}`
  );
  const ambientMatch = `${cleanStyleNotes} ${cleanDescription}`.match(
    /(?:Ambient cue|Audio cue):\s*([^.;]+(?:[.;]|$))/i
  );
  const fallbackAmbients = [
    'soft natural morning room tone with faint outdoor air movement',
    'subtle tactile desk & paper movement with calm indoor room stillness',
    'warm natural indoor resonance with soft environmental micro-ambience',
  ];
  const ambientDetail =
    ambientMatch?.[1]?.replace(/[.;]+$/, '').trim() ||
    fallbackAmbients[(Math.max(1, shot.beatNumber) - 1) % fallbackAmbients.length];

  const baseNegatives = wantsNoMusic && !/\bmusic\b/i.test(shot.negativePromptBase)
    ? `${shot.negativePromptBase}, music, background music, musical score`
    : shot.negativePromptBase;

  return tools.map((toolId) => {
    const isRecommended = effectiveRecommended === toolId;
    let fullPrompt = '';
    let cameraNotes = shot.cameraMovement;
    let motionNotes = 'Controlled, natural motion at realistic real-time speed.';
    let audioNotes = wantsNoMusic
      ? `Ambient cue: ${ambientDetail}. Spoken voice-over track mixed at -14 LUFS over natural ambience only (no music).`
      : `Ambient cue: ${ambientDetail}. Spoken voice-over mixed cleanly at -14 LUFS with gentle -26 dB ambient bed.`;
    let continuityNotes = truncateCleanly(
      `Keep visual style, lighting temperature, and subject proportions consistent for ${linkedBrand} across Beat ${shot.beatNumber}.`,
      380
    );

    const spokenOnly = sanitizeSpokenExcerptForPrompt(shot.scriptExcerpt) || stripMarkdownDelimiters(shot.scriptExcerpt);
    if (toolId === 'heygen') {
      fullPrompt = `Spoken Script:\n"${spokenOnly}"\n\nDelivery Direction: ${tone || 'Calm, compassionate, steady pace'}. Add brief natural pauses between sentences.\nVisual Framing: Medium shoulders-up portrait of saved presenter avatar against ${cleanEnvironment}. ${shot.lighting}.`;
      cameraNotes = 'Static waist/shoulders-up studio camera, eye-level lens.';
      motionNotes = 'Minimal natural head nods and subtle hand stillness for clean lip-sync.';
      audioNotes = heygenAvailable
        ? wantsNoMusic
          ? `Ambient cue: ${ambientDetail}. Primary avatar spoken track + subtle room tone only, NO music.`
          : `Ambient cue: ${ambientDetail}. Primary avatar spoken track with clean -26 dB environmental bed.`
        : `Ambient cue: ${ambientDetail}. HeyGen currently unavailable (no credits/key) — use faceless Vibes AI / uploaded image instead.`;
    } else if (toolId === 'symphony') {
      fullPrompt = `Medium static presenter shot in ${shot.aspectRatio}. ${cleanMainSubject} in ${cleanEnvironment}, ${shot.lighting}. Spoken Script: "${spokenOnly}". Clean lip-sync, natural blink cadence.`;
      cameraNotes = 'Locked tripod, 50mm equivalent.';
      audioNotes = wantsNoMusic
        ? `Ambient cue: ${ambientDetail}. Direct narration track + natural ambience only, NO music.`
        : `Ambient cue: ${ambientDetail}. Direct narration track with gentle -26 dB ambient bed.`;
    } else if (toolId === 'vibes-ai') {
      fullPrompt =
        cleanDescription.length >= 60
          ? `${cleanDescription} Aspect ratio: ${shot.aspectRatio}. Camera: ${shot.cameraMovement}. No on-screen text during animation.`
          : `${cleanMainSubject} in ${cleanEnvironment}. ${shot.cameraMovement}, ${shot.lighting}, ${shot.mood}. Editorial ${shot.aspectRatio} B-roll shot: ${shot.visualGoal}. No on-screen text.`;
      motionNotes = 'Subtle ambient motion (drifting light, soft breeze); preserve authentic subject geometry.';
    } else if (toolId === 'google-flow') {
      fullPrompt =
        cleanDescription.length >= 60
          ? `Continuity Anchor: Keep visual medium, subject fidelity, and lighting identical across scenes. ${cleanDescription} Aspect ratio: ${shot.aspectRatio}.`
          : `Continuity Anchor: Keep subject identity, wardrobe, and palette identical across beats. ${cleanMainSubject}, positioned inside ${cleanEnvironment}. ${shot.cameraMovement}. ${shot.lighting}. Mood: ${shot.mood}.`;
      continuityNotes = truncateCleanly(
        `Lock visual style, lighting continuity, and subject proportions across sequence (${linkedBrand}).`,
        380
      );
    } else {
      fullPrompt =
        cleanDescription.length >= 60
          ? `Hero centerpiece shot in ${shot.aspectRatio}: ${cleanDescription}`
          : `Hero centerpiece shot in ${shot.aspectRatio}: ${cleanMainSubject} inside ${cleanEnvironment}. ${shot.cameraMovement}, dramatic natural illumination (${shot.lighting}), refined editorial depth, ${shot.mood}.`;
      motionNotes = 'Single deliberate camera sweep, zero abrupt cuts.';
    }

    return {
      toolProfileId: toolId,
      versionLabel:
        toolId === 'heygen' && !heygenAvailable
          ? 'v1.0 (Paused — no credits)'
          : isRecommended
            ? 'v1.0 (Recommended)'
            : 'v1.0 (Alt)',
      fullPrompt: truncateCleanly(fullPrompt, 3900),
      negativePrompt: truncateCleanly(baseNegatives, 950),
      cameraNotes: truncateCleanly(cameraNotes, 380),
      motionNotes: truncateCleanly(motionNotes, 380),
      audioNotes: truncateCleanly(audioNotes, 380),
      continuityNotes,
      isApproved: isRecommended,
    };
  });
}

export function buildRuleBasedDiagnosis(params: {
  shot: VideoShotDraftInput;
  originalPrompt: string;
  toolUsed: VideoToolId;
  failureTags: VideoFailureTag[];
  failureDescription: string;
  whatWorked: string;
}): VideoDiagnosisDraftOutput {
  const { shot, originalPrompt, toolUsed, failureTags, failureDescription, whatWorked } = params;
  const tagText = failureTags.length > 0 ? failureTags.join(', ') : 'general instability';

  const hasHandsOrFace =
    failureTags.includes('hands looked wrong') ||
    failureTags.includes('face looked wrong') ||
    failureTags.includes('distorted faces') ||
    failureTags.includes('extra limbs');
  const hasMotionOrCamera =
    failureTags.includes('camera movement too strong') ||
    failureTags.includes('motion looked unnatural') ||
    failureTags.includes('incorrect motion') ||
    failureTags.includes('morphing artifacts');
  const hasAvatar =
    toolUsed === 'heygen' ||
    toolUsed === 'symphony' ||
    failureTags.includes('avatar looks unnatural') ||
    failureTags.includes('bad lip sync');

  const diagnosisParts: string[] = [
    `Observed tags (${tagText}) on ${toolUsed} for Beat ${shot.beatNumber}.`,
  ];
  if (hasHandsOrFace) {
    diagnosisParts.push(
      'Close-up faces or open hands trigger anatomical instability. Switching to wide/silhouette framing or keeping hands out of frame removes the artifact.'
    );
  }
  if (hasMotionOrCamera) {
    diagnosisParts.push(
      'Camera travel and subject motion competed in the same clip. Locking to one subtle motion cue prevents morphing.'
    );
  }
  if (hasAvatar) {
    diagnosisParts.push(
      'Long unbroken sentences reduce presenter lip-sync quality. Split clauses with natural punctuation (periods and commas) rather than SSML tags or stage directions.'
    );
  }
  if (failureDescription.trim()) {
    diagnosisParts.push(`Creator observation: "${failureDescription.trim()}".`);
  }
  if (whatWorked.trim()) {
    diagnosisParts.push(`Preserving what worked: ${whatWorked.trim()}.`);
  }

  const revisedNegativePrompt = [
    shot.negativePromptBase,
    hasHandsOrFace ? 'close-up hands, extra fingers, asymmetrical eyes' : '',
    hasMotionOrCamera ? 'whip pan, shaky handheld, fast zoom, morphing blur' : '',
    'floating text, distorted logos, watermarks',
  ]
    .filter(Boolean)
    .join(', ')
    .slice(0, 950);

  const cleanExcerpt = sanitizeSpokenExcerptForPrompt(shot.scriptExcerpt) || shot.scriptExcerpt.trim();
  const revisedPrompt = hasAvatar
    ? `Spoken Script:\n"${cleanExcerpt.replace(/,\s+/g, '. ')}"\n\nVisual Framing: Chest-up studio framing with calm stillness against ${shot.environment}, soft even studio key light.`
    : `${shot.mainSubject} framed from a clean three-quarter wide angle in ${shot.environment}. Locked tripod with minimal slow push-in. ${shot.lighting}, ${shot.mood}. Single clear focal subject, no open hands near lens.`;

  const saferVersion = hasAvatar
    ? `Static medium presenter frame in ${shot.aspectRatio}. Spoken Script: "${cleanExcerpt}". Soft neutral studio background.`
    : `Minimal static wide shot of ${shot.environment}, gentle ambient daylight, silhouette or object-only focus without close-up faces or hands.`;

  const cinematicVersion = `${shot.mainSubject} inside ${shot.environment}, shot on 35mm cinema lens with shallow depth of field, golden natural rim lighting (${shot.lighting}), ultra-slow stabilized dolly move, crisp atmospheric contrast in ${shot.aspectRatio}.`;

  return {
    diagnosis: diagnosisParts.join(' ').slice(0, 1950),
    revisedPrompt: revisedPrompt.slice(0, 3900),
    revisedNegativePrompt,
    saferVersion: saferVersion.slice(0, 3900),
    cinematicVersion: cinematicVersion.slice(0, 3900),
    changeNotes:
      `Simplified scene complexity, locked camera stabilization, reinforced negative constraints for [${tagText}], and kept original intent: "${originalPrompt.slice(0, 140)}..."`.slice(0, 1450),
    toolSpecificTips:
      toolUsed === 'heygen'
        ? 'In HeyGen, break scripts into 1–2 short sentences per scene, avoid all-caps acronyms, and preview audio speed at 0.95x.'
        : toolUsed === 'vibes-ai'
          ? 'Front-load the subject in the first 8 words and keep clip length to 5–6 seconds.'
          : toolUsed === 'google-flow'
            ? 'Reuse the exact wardrobe and hair descriptor verbatim across every beat.'
            : 'Lock single motion axis and compare 2 seeds side-by-side before approving.',
  };
}

export function buildProductionPackMarkdown(params: {
  project: {
    title: string;
    linkedBrand: VideoLinkedBrand;
    platform: VideoPlatform;
    aspectRatio: VideoAspectRatio;
    targetDuration: string;
    tone: string;
    visualStyle: string;
    creatorNotes: string;
  };
  shots: Array<VideoShotDraftInput & { id: string; status: VideoShotStatus; editorNotes: string }>;
  promptsByShotId: Record<string, Array<VideoPromptDraftInput & { id: string }>>;
  resultsByShotId: Record<string, Array<{ toolProfileId: VideoToolId; resultUrl: string; rating: number; status: VideoResultStatus }>>;
  onlyApproved: boolean;
}): { markdownContent: string; approvedShotCount: number; totalShotCount: number } {
  const { project, shots, promptsByShotId, resultsByShotId, onlyApproved } = params;
  const sorted = [...shots].sort((a, b) => a.beatNumber - b.beatNumber);
  const included = onlyApproved ? sorted.filter((s) => s.status === 'approved') : sorted;
  const approvedCount = sorted.filter((s) => s.status === 'approved').length;

  const lines: string[] = [
    `# Production Pack — ${project.title}`,
    '',
    `- **Linked Brand / Guardrail:** ${project.linkedBrand}`,
    `- **Platform & Aspect Ratio:** ${project.platform} (${project.aspectRatio})`,
    `- **Target Duration:** ${project.targetDuration || 'Not set'}`,
    `- **Tone & Visual Style:** ${project.tone} · ${project.visualStyle}`,
    `- **Approved Shots:** ${approvedCount} / ${sorted.length}`,
    '',
    `## Brand Guardrail Active`,
    BRAND_GUARDRAIL_MAP[project.linkedBrand],
    '',
    '## Shot Beats & Assets',
  ];

  if (included.length === 0) {
    lines.push('_No shots match the current filter (approve at least one shot or turn off "Approved Only")._');
  } else {
    included.forEach((shot, index) => {
      const idxLabel = String(index + 1).padStart(2, '0');
      const beatLabel = `BEAT${String(shot.beatNumber).padStart(2, '0')}`;
      const toolLabel = shot.recommendedToolId.replace(/[^a-z0-9]/gi, '');
      const typeSlug = shot.shotType
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 22);
      const fileName = `${idxLabel}_${beatLabel}_${toolLabel}_${typeSlug}_${shot.durationSeconds}s.mp4`;

      const prompts = promptsByShotId[shot.id] || [];
      const chosenPrompt =
        prompts.find((p) => p.isApproved) ||
        prompts.find((p) => p.toolProfileId === shot.recommendedToolId) ||
        prompts[0];
      const shotResults = resultsByShotId[shot.id] || [];
      const bestResult =
        shotResults.find((r) => r.status === 'approved') || shotResults[0];

      const cleanSpokenVo = extractSpokenTtsScript(shot.scriptExcerpt) || stripMarkdownDelimiters(shot.scriptExcerpt);
      lines.push('');
      lines.push(`### Beat ${shot.beatNumber} — ${shot.shotType} (${shot.status})`);
      lines.push(`- **Export Filename:** \`${fileName}\``);
      lines.push(`- **Tool:** ${shot.recommendedToolId} (Backup: ${shot.backupToolId}) · ${shot.durationSeconds}s · ${shot.aspectRatio}`);
      lines.push(`- **Script / VO Line:** "${cleanSpokenVo}"`);
      if (shot.styleNotes) {
        lines.push(`- **Style & Audio Rules:** ${stripMarkdownDelimiters(shot.styleNotes)}`);
      }
      if (chosenPrompt) {
        lines.push(`- **Approved Prompt (${chosenPrompt.toolProfileId} · ${chosenPrompt.versionLabel}):**`);
        lines.push('```text');
        lines.push(stripMarkdownDelimiters(chosenPrompt.fullPrompt));
        lines.push('```');
        if (chosenPrompt.audioNotes) {
          lines.push(`- **Audio Notes:** ${chosenPrompt.audioNotes}`);
        }
        if (chosenPrompt.negativePrompt) {
          lines.push(`- **Negative Prompt:** ${chosenPrompt.negativePrompt}`);
        }
      }
      if (bestResult?.resultUrl) {
        lines.push(`- **Clip URL (${bestResult.rating}/5):** ${bestResult.resultUrl}`);
      }
      if (shot.editorNotes) {
        lines.push(`- **Editor Notes:** ${shot.editorNotes}`);
      }
    });
  }

  lines.push('');
  lines.push('## 10-Step Post-Production NLE Checklist');
  [
    'Download and rename all clips using the standardized filenames above.',
    'Drop HeyGen presenter narration beats onto Track V1 / A1 first to lock pacing.',
    'Layer Vibes AI / Google Flow B-roll cutaways on Track V2 over explanatory segments.',
    'Match colour temperature and LUT contrast across external tools.',
    'Add gentle cross-dissolves (6–10 frames) or clean J-cuts between narrator and B-roll.',
    'Normalize spoken dialogue to -14 LUFS and duck music bed under -24 dB.',
    'Add burned-in captions styled cleanly with >= 4.5:1 contrast.',
    'Verify no banned brand terms, medical/legal advice claims, or unwanted AI watermarks appear.',
    'Export master H.264 / MP4 matching project aspect ratio.',
    'Submit Production Pack to CommandAI Approval Center before publishing.',
  ].forEach((step, idx) => {
    lines.push(`${idx + 1}. ${step}`);
  });

  if (project.creatorNotes) {
    lines.push('');
    lines.push('## Creator Notes');
    lines.push(project.creatorNotes);
  }

  return {
    markdownContent: lines.join('\n').slice(0, 29500),
    approvedShotCount: approvedCount,
    totalShotCount: sorted.length,
  };
}
