import {
  isManuscriptReadable,
  searchBookPassages,
  type StoredBookManuscript,
} from '../database/bookVault.ts';
import type { KnowledgeDocRecord } from '../shared/types.ts';

export interface BlueprintExcerptPayload {
  bookTitle: string;
  chapterTitle: string;
  text: string;
}

export interface BlueprintTrainingStatus {
  found: boolean;
  sourceType: 'manuscript' | 'knowledge' | 'none';
  bookKey?: string;
  title: string;
  chapterCount: number;
  wordCount: number;
  excerpts: BlueprintExcerptPayload[];
}

const BLUEPRINT_TITLE_RE =
  /30[-\s]?day\s+content\s+system|content\s+system|pipeline\s+studio\s+blueprint/i;

export function findBlueprintManuscript(
  manuscripts: StoredBookManuscript[]
): StoredBookManuscript | null {
  const readable = manuscripts.filter((m) => isManuscriptReadable(m));
  return (
    readable.find((m) => BLUEPRINT_TITLE_RE.test(m.bookTitle)) ??
    readable.find((m) => BLUEPRINT_TITLE_RE.test(m.fileName)) ??
    null
  );
}

export function resolveBlueprintTraining(params: {
  manuscripts: StoredBookManuscript[];
  knowledgeDocs: KnowledgeDocRecord[];
  preferredBookKey?: string;
  queryText?: string;
  limit?: number;
}): BlueprintTrainingStatus {
  const limit = params.limit ?? 5;
  const queryText =
    params.queryText?.trim() ||
    '30 day content calendar blueprint framework pillars hooks prompts video structure strategy';

  const readableManuscripts = params.manuscripts.filter((m) => isManuscriptReadable(m));

  // If the user explicitly disabled blueprint training
  if (params.preferredBookKey === 'none') {
    return {
      found: false,
      sourceType: 'none',
      title: 'None',
      chapterCount: 0,
      wordCount: 0,
      excerpts: [],
    };
  }

  // If the user picked a specific blueprint manuscript
  const chosenMs =
    params.preferredBookKey && params.preferredBookKey !== 'auto'
      ? readableManuscripts.find((m) => m.key === params.preferredBookKey) ?? null
      : findBlueprintManuscript(readableManuscripts);

  if (chosenMs) {
    const matches = searchBookPassages([chosenMs], queryText, {
      bookKey: chosenMs.key,
      limit,
    });
    // Ensure we always supply representative passages even if keywords miss
    const finalMatches =
      matches.length > 0
        ? matches
        : chosenMs.chunks.slice(0, limit).map((c) => ({
            bookKey: chosenMs.key,
            bookTitle: chosenMs.bookTitle,
            chapterTitle: c.chapterTitle,
            text: c.text,
            score: 1,
          }));

    return {
      found: true,
      sourceType: 'manuscript',
      bookKey: chosenMs.key,
      title: chosenMs.bookTitle,
      chapterCount: chosenMs.chapters.length,
      wordCount: chosenMs.totalWords,
      excerpts: finalMatches.map((m) => ({
        bookTitle: m.bookTitle,
        chapterTitle: m.chapterTitle,
        text: m.text.slice(0, 1400),
      })),
    };
  }

  // Fallback: check synced cloud Knowledge docs if the book outline/notes were synced
  const blueprintDoc = params.knowledgeDocs.find((d) =>
    BLUEPRINT_TITLE_RE.test(d.title)
  );
  if (blueprintDoc && blueprintDoc.content.trim().length > 80) {
    return {
      found: true,
      sourceType: 'knowledge',
      title: blueprintDoc.title,
      chapterCount: 0,
      wordCount: blueprintDoc.content.trim().split(/\s+/).length,
      excerpts: [
        {
          bookTitle: blueprintDoc.title,
          chapterTitle: 'Knowledge Blueprint',
          text: blueprintDoc.content.slice(0, 3500),
        },
      ],
    };
  }

  return {
    found: false,
    sourceType: 'none',
    title: 'AI-Powered 30-Day Content System',
    chapterCount: 0,
    wordCount: 0,
    excerpts: [],
  };
}

export function resolveSourceBookExcerpts(params: {
  manuscripts: StoredBookManuscript[];
  bookKey?: string;
  queryText: string;
  limit?: number;
}): BlueprintExcerptPayload[] {
  if (!params.bookKey || params.bookKey === 'none') return [];
  const limit = params.limit ?? 4;
  const readable = params.manuscripts.filter((m) => isManuscriptReadable(m));
  if (readable.length === 0) return [];

  if (params.bookKey === 'auto') {
    // Exclude the blueprint book itself from content auto-match so content stays specific to the project
    const blueprint = findBlueprintManuscript(readable);
    const contentPool = blueprint ? readable.filter((m) => m.key !== blueprint.key) : readable;
    if (contentPool.length === 0) return [];
    const matches = searchBookPassages(contentPool, params.queryText, { limit });
    // Only return keyword-relevant auto matches (score > 1)
    return matches
      .filter((m) => m.score > 1)
      .slice(0, limit)
      .map((m) => ({
        bookTitle: m.bookTitle,
        chapterTitle: m.chapterTitle,
        text: m.text.slice(0, 1200),
      }));
  }

  const chosen = readable.find((m) => m.key === params.bookKey);
  if (!chosen) return [];
  const matches = searchBookPassages([chosen], params.queryText, {
    bookKey: chosen.key,
    limit,
  });
  return (matches.length > 0 ? matches : chosen.chunks.slice(0, limit).map((c) => ({
    bookTitle: chosen.bookTitle,
    chapterTitle: c.chapterTitle,
    text: c.text,
  }))).map((m) => ({
    bookTitle: m.bookTitle,
    chapterTitle: m.chapterTitle,
    text: m.text.slice(0, 1200),
  }));
}

export interface MasterPromptTrainingPayload {
  id: string;
  name: string;
  category: string;
  projectScope: string;
  prompt: string;
}

const CREATIVE_PROMPT_CATEGORY_RE =
  /marketing|advertising|content|video|writing|editing|brand|book|design|creative|social|story|script|painting|artwork|art-history|educational|standalone/i;

export function resolveMasterPromptReferences(params: {
  savedPrompts: Array<{
    id: string;
    name: string;
    prompt: string;
    category: string;
    tags: string;
    projectScope: string;
    status: string;
    effectiveness: string;
  }>;
  preferredPromptId?: string;
  projectTitle?: string;
  queryText?: string;
  limit?: number;
}): MasterPromptTrainingPayload[] {
  if (params.preferredPromptId === 'none') return [];
  const active = params.savedPrompts.filter(
    (p) => p.status !== 'Archived' && p.prompt.trim().length > 10
  );
  if (active.length === 0) return [];

  if (params.preferredPromptId && params.preferredPromptId !== 'auto') {
    const chosen = active.find((p) => p.id === params.preferredPromptId);
    if (chosen) {
      return [
        {
          id: chosen.id,
          name: chosen.name,
          category: chosen.category,
          projectScope: chosen.projectScope,
          prompt: chosen.prompt.slice(0, 4500),
        },
      ];
    }
  }

  const limit = params.limit ?? 4;
  const projectLower = (params.projectTitle ?? '').toLowerCase();
  const terms = Array.from(
    new Set(
      `${params.projectTitle ?? ''} ${params.queryText ?? ''}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3)
    )
  );

  const scored = active.map((p) => {
    let score = 0;
    const scopeLower = (p.projectScope || '').toLowerCase();
    const haystack = `${p.name} ${p.category} ${p.tags} ${p.prompt}`.toLowerCase();

    if (p.status === 'Master Template') score += 3;
    if (p.effectiveness === '5 Stars') score += 2;
    else if (p.effectiveness === '4 Stars') score += 1;

    if (CREATIVE_PROMPT_CATEGORY_RE.test(`${p.category} ${p.tags} ${p.name}`)) {
      score += 4;
    }
    if (
      scopeLower &&
      scopeLower !== 'general' &&
      projectLower &&
      (projectLower.includes(scopeLower) || scopeLower.includes(projectLower))
    ) {
      score += 6;
    }
    for (const term of terms) {
      if (haystack.includes(term)) score += 1.5;
    }
    // Always slightly favor core voice/guardrail/video structure prompts for Creative Director
    if (/guardrail|video script|voice compiler|story writer|content|painting video/i.test(p.name)) {
      score += 3;
    }
    return { p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored
    .filter((entry) => entry.score > 0)
    .slice(0, limit)
    .map(({ p }) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      projectScope: p.projectScope,
      prompt: p.prompt.slice(0, 4500),
    }));
}

export const THIRTY_DAY_BATCHES: Array<{
  label: string;
  startDay: number;
  dayCount: number;
  phaseFocus: string;
}> = [
  {
    label: 'Days 1–10',
    startDay: 1,
    dayCount: 10,
    phaseFocus: 'Phase 1 (Days 1–10): Audience awareness, core problems, myths busted, and relatable opening hooks.',
  },
  {
    label: 'Days 11–20',
    startDay: 11,
    dayCount: 10,
    phaseFocus: 'Phase 2 (Days 11–20): Practical education, frameworks, quick wins, proof, and step-by-step teaching.',
  },
  {
    label: 'Days 21–30',
    startDay: 21,
    dayCount: 10,
    phaseFocus: 'Phase 3 (Days 21–30): Deeper mindset shifts, objections handled, case-style lessons, and soft conversion CTAs.',
  },
];
