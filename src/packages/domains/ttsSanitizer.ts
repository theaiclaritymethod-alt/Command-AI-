/**
 * Pure TypeScript sanitizer that extracts ONLY the natural spoken words
 * meant to be read aloud by TTS generators (Gemini 3.8 TTS, ElevenLabs).
 *
 * Strips prompt-template headers, stage directions, camera/visual/audio cues,
 * SSML tags, markdown formatting, speaker label prefixes, timestamps, and
 * Content Calendar placeholder lines so generators never record instructions.
 */

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^use the same continuous narration\b/i,
  /^align this scene to the corresponding sentence\b/i,
  /^same (?:continuous )?(?:narration|voiceover|vo|script) as\b/i,
  /^(?:no voiceover|no narration|no dialogue|none|n\/a|silent|music only|instrumental only|tbd)\.?$/i,
];

const SPOKEN_HEADER_RE =
  /^(?:spoken\s+(?:script|text|words|line|lines)(?:\s+with\s+[^:]{0,40})?|voice\s*-?\s*over(?:\s+script)?|vo(?:\s+script)?|narration(?:\s+script)?|narrator|host|presenter|speaker|dialogue|script)(?:\s*\*{0,2}\s*(?:\([^)]{0,80}\)|\[[^\]]{0,80}\])\s*\*{0,2})?\s*:\s*(.*)$/i;

const NON_SPOKEN_HEADER_RE =
  /^(?:visual(?:\s+framing|\s+direction|\s+cue|\s+style|\s+description|\s+prompt|\s+goal|\s+notes?)?|b-?roll|scene\s*(?:\d+|purpose|description|direction|visual|notes?)?|shot\s*(?:\d+|description|type|notes?)?|beat\s*(?:\d+|notes?)?|cut\s+to|fade\s+(?:in|out)|transition|camera(?:\s+movement|\s+angle|\s+shot|\s+notes?)?|framing|composition|lighting|mood|tone|style|environment|setting|wardrobe|audio(?:\s*\/?\s*ambient(?:\s+cue|\s+sound)?|\s+notes?|\s+cue|\s+direction)?|ambient(?:\s+audio|\s+sound|\s+cue)?|sound(?:\s+effects?|\s+design|\s+cue)?|sfx|fx|music(?:\s+cue|\s+bed)?|bgm|background\s+music|delivery(?:\s+direction|\s+notes?)?|pacing|direction(?:s)?|stage\s+direction(?:s)?|instruction(?:s)?|prompt|image\s+prompt|animation\s+prompt|video\s+prompt|negative\s+prompt|on-?\s*screen\s+text|overlay|text\s+overlay|caption(?:s)?|subtitle(?:s)?|editor(?:'s)?\s+note(?:s)?|production\s+(?:note|status)(?:s)?|director(?:'s)?\s+note(?:s)?|note(?:s)?|duration|timing|timecode|timestamp|aspect\s+ratio|platform|continuity(?:\s+anchor|\s+notes?)?|voice\s+style|tts\s+style|persona|motion(?:\s+notes?)?|avatar(?:\s+framing|\s+notes?)?|lip-?\s*sync)(?:\s*\*{0,2}\s*(?:\([^)]{0,80}\)|\[[^\]]{0,80}\])\s*\*{0,2})?\s*:\s*.*$/i;

const INLINE_STAGE_CUE_INNER_RE =
  /^(?:pause|beat|breath|breathe|inhale|exhale|sigh|sighs|laugh|laughs|chuckle|chuckles|giggle|gasp|whisper|whispers|whispering|smile|smiles|smiling|nod|nods|nodding|look|looks|looking|warm|warmly|calm|calmly|soft|softly|gentle|gently|slow|slowly|fast|quick|serious|seriously|empathetic|empathetically|confident|confidently|bright|cheerful|energetic|quiet|quietly|loud|loudly|emphasis|emphasize|tone|style|pace|pacing|sfx|fx|music|bgm|audio|sound|ambient|fade|cut|zoom|pan|tilt|dolly|camera|visual|shot|scene|on-?\s*screen|overlay|caption|text|note|v\.?\s*o\.?|o\.?\s*s\.?|s\.?\s*o\.?\s*t\.?|silently|\d+(?:\.\d+)?\s*(?:s|sec|secs|second|seconds|ms|words?)\b.*)\b/i;

const ACTION_VERBS_PARENTHETICAL_RE =
  /^(?:speak(?:ing)?|read(?:ing)?|deliver(?:ing)?|say(?:ing)?|keep(?:ing)?|hold(?:ing)?|take(?:ing)?|add(?:ing)?|let|fade|cut|show|display|transition|shift|lean|glance|gesture|blink|pause|wait|drop|raise|lower)\b/i;

const TIMING_METADATA_PREFIX_RE =
  /^\s*(?:\*{0,2}\s*)?\(\s*(?:~?\d+\s*words?\b[^)]*|[^)]*\|\s*~?\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?)\b[^)]*)\)\s*\*{0,2}\s*:?\s*\*{0,2}\s*/i;

function unwrapQuotes(text: string): string {
  let out = text.trim();
  if (
    (out.startsWith('"') && out.endsWith('"') && out.length >= 2) ||
    (out.startsWith('\u201C') && out.endsWith('\u201D') && out.length >= 2)
  ) {
    out = out.slice(1, -1).trim();
  }
  return out;
}

/**
 * Strips raw markdown formatting (**, __, `, ~~, headings, divider lines) from visual prompts
 * and scene copy while preserving natural prose and punctuation.
 */
export function stripMarkdownDelimiters(text: string): string {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^\s*---+\s*$/gm, ' ')
    .replace(/^\s*#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Truncates text cleanly without ending mid-word or mid-sentence whenever possible.
 */
export function truncateCleanly(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean || clean.length <= maxLength) return clean;

  const candidate = clean.slice(0, maxLength);
  const lastSentenceEnd = Math.max(
    candidate.lastIndexOf('. '),
    candidate.lastIndexOf('! '),
    candidate.lastIndexOf('? ')
  );
  if (lastSentenceEnd >= Math.floor(maxLength * 0.45)) {
    return candidate.slice(0, lastSentenceEnd + 1).trim();
  }
  const lastPeriod = candidate.lastIndexOf('.');
  if (lastPeriod >= Math.floor(maxLength * 0.5)) {
    return candidate.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = candidate.lastIndexOf(' ');
  const wordCut = lastSpace > Math.floor(maxLength * 0.4) ? candidate.slice(0, lastSpace) : candidate;
  const trimmed = wordCut.replace(/[,;:\-\u2014\s]+$/, '').trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function stripSceneAndSpeakerPrefixes(line: string): string {
  let s = line;
  // Strip leading scene/beat/shot/act markers like "Scene 7:", "Beat 1:", "Shot 3 - "
  s = s.replace(/^\s*(?:scene|beat|shot|act|sequence)\s*\d+[\s:–—-]*\s*/i, '');
  // Strip speaker prefixes like "Barbie:", "Ken:", "Narrator:", "Host:", "Speaker 1:"
  s = s.replace(/^\s*(?:barbie|ken|narrator|host|presenter|speaker\s*\d*|[a-z][a-zA-Z\s]{1,18})\s*:\s*/i, '');
  return s.trim();
}

function stripInlineMarkupAndCues(line: string): string {
  let s = stripSceneAndSpeakerPrefixes(line);

  // Replace SSML <break .../> tags with a brief pause space (punctuation usually precedes them).
  s = s.replace(/<break\b[^>]*\/?>/gi, ' ');
  // Strip any remaining SSML / XML / HTML tags.
  s = s.replace(/<\/?[a-zA-Z][^>]*>/g, ' ');

  // Remove leading timing/word-count metadata such as "(15 words | ~6.5 sec):**"
  s = s.replace(TIMING_METADATA_PREFIX_RE, '');

  // Remove leading timecode prefixes like "00:05 - " or "0:12 "
  s = s.replace(/^\s*\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?\s*(?:[-–—:]\s*)?/, '');

  // Strip all bracketed cues like [pause], [warm tone], [SFX: chime], [00:12]
  s = s.replace(/\[[^\]]*\]/g, ' ');

  // Strip parenthetical cues that look like stage/delivery/audio/timing directions
  s = s.replace(/\(([^()]{1,120})\)/g, (match, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed) return ' ';
    if (INLINE_STAGE_CUE_INNER_RE.test(trimmed)) return ' ';
    if (ACTION_VERBS_PARENTHETICAL_RE.test(trimmed)) return ' ';
    if (/\b\d+\s*words?\b/i.test(trimmed)) return ' ';
    if (/^~?\d+(?:\.\d+)?\s*(?:s|sec|secs|second|seconds|words?)\b/i.test(trimmed)) return ' ';
    if (/\|\s*~?\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?)\b/i.test(trimmed)) return ' ';
    if (/^(?:e\.g\.|i\.e\.|or\s|not\s|including\s|like\s)/i.test(trimmed)) return match;
    return match;
  });

  // Strip markdown formatting delimiters while preserving spoken words inside
  s = s.replace(/(\*\*|__|~~|`)/g, '');
  s = s.replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, '$1$2');
  s = s.replace(/(^|\s)_([^_\n]+)_(?=\s|[.,!?;:]|$)/g, '$1$2');
  s = s.replace(/^\s*[:*\-]+\s*(?=["'\u201C\w])/, '');

  // Convert caption pipe separators to natural sentence breaks
  s = s.replace(/\s*\|\s*/g, '. ');

  // Collapse whitespace and tidy punctuation spacing
  s = s.replace(/\s+([,.;!?])/g, '$1');
  s = s.replace(/([.!?])\s*\./g, '$1');
  s = s.replace(/\s{2,}/g, ' ').trim();

  return unwrapQuotes(s);
}

const TEMPLATE_SPOKEN_HEADER_RE =
  /^(?:spoken\s+(?:script|text|words|line|lines)(?:\s+with\s+[^:]{0,40})?)(?:\s*(?:\([^)]{0,80}\)|\[[^\]]{0,80}\]))?\s*:/i;

/**
 * Extract pure spoken-only narration text suitable for TTS synthesis.
 * Returns an empty string if the input contains only instructions or placeholders.
 */
export function extractSpokenTtsScript(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/```[a-zA-Z0-9_-]*\n?/g, '\n')
    .replace(/```/g, '\n');

  const lines = normalized.split('\n');
  const spokenLines: string[] = [];

  let sawTemplateSpokenHeader = false;
  let inTemplateBlock = false;
  const templateBlockLines: string[] = [];

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    // Strip markdown heading / bullet / blockquote prefixes
    line = line.replace(/^(?:#{1,6}\s+|[-*•+]\s+|>\s*)+/, '').trim();
    // Strip markdown bold wrapping around label prefixes, e.g. "**Spoken Script:**"
    const unbolded = line.replace(/\*\*/g, '').replace(/__/g, '').trim();
    if (!unbolded) continue;

    // Skip lines that are solely placeholder instructions
    if (PLACEHOLDER_PATTERNS.some((re) => re.test(unwrapQuotes(unbolded)))) {
      inTemplateBlock = false;
      continue;
    }

    // Check for pure bracketed line like [HeyGen Custom Avatar Presenter — 9:16] Keep...
    if (/^\[[^\]]+\]\s*(?:keep|maintain|use|frame|stay|lock)\b.*$/i.test(unbolded)) {
      inTemplateBlock = false;
      continue;
    }

    // Check for explicit spoken script header (keep text after the colon, or enter spoken block)
    const spokenMatch = unbolded.match(SPOKEN_HEADER_RE);
    if (spokenMatch) {
      const isTemplateHeader = TEMPLATE_SPOKEN_HEADER_RE.test(unbolded);
      if (isTemplateHeader) {
        sawTemplateSpokenHeader = true;
        inTemplateBlock = true;
      }
      const remainder = stripInlineMarkupAndCues(spokenMatch[1] ?? '');
      if (remainder && !PLACEHOLDER_PATTERNS.some((re) => re.test(remainder))) {
        if (isTemplateHeader) templateBlockLines.push(remainder);
        spokenLines.push(remainder);
      }
      continue;
    }

    // Check for mid-line spoken script marker (e.g. "Medium static shot... Spoken Script: \"Hello.\"")
    const inlineSpokenMatch = unbolded.match(
      /\b(?:spoken\s+(?:script|text|words|line)|voice\s*-?\s*over|narration|deliver\s+calmly)\s*:\s*["\u201C]([^"\u201D]+)["\u201D]/i
    );
    if (inlineSpokenMatch) {
      const extracted = stripInlineMarkupAndCues(inlineSpokenMatch[1] ?? '');
      if (extracted && !PLACEHOLDER_PATTERNS.some((re) => re.test(extracted))) {
        sawTemplateSpokenHeader = true;
        templateBlockLines.push(extracted);
        spokenLines.push(extracted);
      }
      inTemplateBlock = false;
      continue;
    }

    // Check for known non-spoken metadata/instruction header
    if (NON_SPOKEN_HEADER_RE.test(unbolded)) {
      inTemplateBlock = false;
      continue;
    }

    // Skip standalone bracket-only lines
    if (/^\[[^\]]+\]$/.test(unbolded)) {
      continue;
    }

    // Skip standalone parenthetical stage-direction lines
    if (/^\([^()]+\)$/.test(unbolded)) {
      continue;
    }

    // Skip lines that look like raw framing/camera instructions starting with prompt verbs
    if (
      /^(?:medium|wide|close-?up|static|locked|editorial|hero)\s+(?:static\s+|waist|shoulders-?up|chest-?up|presenter|tripod|b-?roll|centerpiece|shot|portrait|camera)/i.test(
        unbolded
      ) &&
      !unbolded.includes('"')
    ) {
      inTemplateBlock = false;
      continue;
    }

    // Skip HeyGen-style "Keep chest-up studio framing..." lines
    if (/^(?:keep|lock|maintain)\s+(?:chest-?up|shoulders-?up|medium|wide|static|wardrobe|subject|camera)\b/i.test(unbolded)) {
      inTemplateBlock = false;
      continue;
    }

    const cleaned = stripInlineMarkupAndCues(unbolded);
    if (!cleaned) continue;
    if (PLACEHOLDER_PATTERNS.some((re) => re.test(cleaned))) continue;

    if (inTemplateBlock) {
      templateBlockLines.push(cleaned);
    }
    spokenLines.push(cleaned);
  }

  const chosen = sawTemplateSpokenHeader && templateBlockLines.length > 0
    ? templateBlockLines
    : spokenLines;

  return chosen
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
}

/**
 * Multi-character dialogue voice assignment helper for multi-speaker scenes (e.g. Barbie and Ken).
 */
export function assignVoiceForSpeaker(speakerName: string): 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon' {
  const name = speakerName.trim().toLowerCase();
  if (/barbie|woman|female|lead|heroine/i.test(name)) return 'Kore';
  if (/ken|man|male|counterpart|friend/i.test(name)) return 'Fenrir';
  if (/narrator|host|presenter|voiceover/i.test(name)) return 'Zephyr';
  return 'Zephyr';
}

/**
 * Parses multi-character dialogue lines into structured speaker turns.
 */
export function parseMultiCharacterDialogue(text: string): Array<{ speaker: string; text: string; voice: 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon' }> {
  if (!text || typeof text !== 'string') return [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const turns: Array<{ speaker: string; text: string; voice: 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon' }> = [];

  for (const line of lines) {
    const match = line.match(/^([A-Z][a-zA-Z\s]{1,20})\s*:\s*(["'\u201C]?)([\s\S]*?)\2?$/);
    if (match) {
      const speaker = match[1].trim();
      const spoken = stripInlineMarkupAndCues(match[3]);
      if (spoken) {
        turns.push({
          speaker,
          text: spoken,
          voice: assignVoiceForSpeaker(speaker),
        });
      }
    } else {
      const cleaned = stripInlineMarkupAndCues(line);
      if (cleaned) {
        turns.push({
          speaker: 'Narrator',
          text: cleaned,
          voice: 'Zephyr',
        });
      }
    }
  }
  return turns;
}

/**
 * Returns true if the raw text appears to contain non-spoken instructions,
 * stage directions, SSML tags, or metadata that will be stripped before TTS.
 */
export function hasNonSpokenDirections(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const cleaned = extractSpokenTtsScript(raw);
  const normalizedRaw = raw.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
  if (!normalizedRaw) return false;
  return cleaned !== unwrapQuotes(normalizedRaw);
}

/**
 * Sanitize a prompt-level narration snippet strictly for video/avatar tool cards
 * (HeyGen, Symphony, etc.) so it contains clean spoken English only.
 */
export function sanitizeSpokenExcerptForPrompt(raw: string): string {
  return extractSpokenTtsScript(raw).replace(/"/g, "'").trim();
}

