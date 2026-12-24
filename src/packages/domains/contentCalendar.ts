import type {
  ContentCalendarItemRecord,
  ContentProductionStatus,
} from '../shared/types.ts';

export const PROCESS_PROOF_CALENDAR_CSV_PATH =
  '/assets/aistudio/ProcessProof_Day10-30_Production_Prompts_FINAL_5e8ca99e.csv';

export const CONTENT_CALENDAR_HEADERS = [
  'Day',
  'Theme',
  'Scene',
  'Scene purpose',
  'Image prompt (copy/paste)',
  'Animation prompt (copy/paste)',
  'Voiceover (full day narration)',
  'On-screen text',
  'Production status',
] as const;

export const CONTENT_PRODUCTION_STATUSES: ContentProductionStatus[] = [
  'Prompt pack complete – image not generated',
  'Outstanding – prompt draft',
  'Image generated',
  'Animated clip ready',
  'Voiceover ready',
  'Stitched & ready to post',
  'Published',
];

export interface ParsedCalendarCsvRow {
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

export function normalizeProductionStatus(raw: string): ContentProductionStatus {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return 'Prompt pack complete – image not generated';
  if (cleaned.includes('published')) return 'Published';
  if (cleaned.includes('stitched') || cleaned.includes('ready to post')) {
    return 'Stitched & ready to post';
  }
  if (cleaned.includes('voiceover')) return 'Voiceover ready';
  if (cleaned.includes('animated') || cleaned.includes('clip ready')) {
    return 'Animated clip ready';
  }
  if (cleaned.includes('image generated') && !cleaned.includes('not generated')) {
    return 'Image generated';
  }
  if (cleaned.includes('draft') || cleaned.includes('idea')) {
    return 'Outstanding – prompt draft';
  }
  return 'Prompt pack complete – image not generated';
}

export function getStatusBucket(
  status: ContentProductionStatus
): 'outstanding' | 'in_progress' | 'ready' | 'published' {
  switch (status) {
    case 'Published':
      return 'published';
    case 'Stitched & ready to post':
      return 'ready';
    case 'Image generated':
    case 'Animated clip ready':
    case 'Voiceover ready':
      return 'in_progress';
    default:
      return 'outstanding';
  }
}

export function isStatusGenerated(status: ContentProductionStatus): boolean {
  const bucket = getStatusBucket(status);
  return bucket === 'in_progress' || bucket === 'ready' || bucket === 'published';
}

export function getStatusBadgeClass(status: ContentProductionStatus): string {
  const bucket = getStatusBucket(status);
  switch (bucket) {
    case 'published':
      return 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300';
    case 'ready':
      return 'border-blue-500/40 bg-blue-950/50 text-blue-300';
    case 'in_progress':
      return 'border-cyan-500/40 bg-cyan-950/50 text-cyan-300';
    default:
      return 'border-amber-500/40 bg-amber-950/40 text-amber-300';
  }
}

function parseSceneOrder(sceneLabel: string, fallback: number): number {
  const match = sceneLabel.match(/(\d+)/);
  if (match?.[1]) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n >= 1 && n <= 20) return Math.round(n);
  }
  return Math.min(20, Math.max(1, fallback));
}

/**
 * RFC-4180 compliant CSV parser (handles UTF-8 BOM, CRLF/LF, commas & newlines inside quotes, doubled quotes).
 */
export function parseContentCalendarCsv(rawCsv: string): ParsedCalendarCsvRow[] {
  const input = rawCsv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length < 2) {
    throw new Error('CSV must include a header row and at least one content row.');
  }

  const headers = nonEmpty[0].map((h) => h.trim().toLowerCase());
  const findCol = (matchers: string[], fallbackIdx: number): number => {
    const idx = headers.findIndex((h) => matchers.some((m) => h.includes(m)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const dayIdx = findCol(['day'], 0);
  const themeIdx = findCol(['theme'], 1);
  const sceneIdx = findCol(['scene'], 2);
  const purposeIdx = findCol(['purpose'], 3);
  const imageIdx = findCol(['image prompt', 'image'], 4);
  const animIdx = findCol(['animation prompt', 'animation'], 5);
  const voIdx = findCol(['voiceover', 'narration'], 6);
  const textIdx = findCol(['on-screen', 'on screen', 'caption'], 7);
  const statusIdx = findCol(['production status', 'status'], 8);

  const parsed: ParsedCalendarCsvRow[] = [];
  let runningDayCount = 1;
  let lastDay = -1;
  let sceneCounter = 0;

  for (let r = 1; r < nonEmpty.length; r++) {
    const cols = nonEmpty[r];
    const rawDay = Number(String(cols[dayIdx] ?? '').replace(/[^\d]/g, ''));
    const day = Number.isFinite(rawDay) && rawDay >= 1 ? Math.min(365, rawDay) : runningDayCount;
    if (day !== lastDay) {
      lastDay = day;
      sceneCounter = 1;
    } else {
      sceneCounter++;
    }
    const theme = String(cols[themeIdx] ?? '').trim().slice(0, 240);
    if (!theme) continue;
    const sceneRaw = String(cols[sceneIdx] ?? `Scene ${sceneCounter}`).trim().slice(0, 60);
    const scene = sceneRaw || `Scene ${sceneCounter}`;
    const sceneOrder = parseSceneOrder(scene, sceneCounter);

    parsed.push({
      day,
      theme,
      scene,
      sceneOrder,
      scenePurpose: String(cols[purposeIdx] ?? '').trim().slice(0, 200),
      imagePrompt: String(cols[imageIdx] ?? '').trim().slice(0, 3000),
      animationPrompt: String(cols[animIdx] ?? '').trim().slice(0, 3000),
      voiceover: String(cols[voIdx] ?? '').trim().slice(0, 4000),
      onScreenText: String(cols[textIdx] ?? '').trim().slice(0, 500),
      productionStatus: normalizeProductionStatus(String(cols[statusIdx] ?? '')),
    });
    runningDayCount = day;
  }

  if (parsed.length === 0) {
    throw new Error('No valid content calendar rows were found in the CSV file.');
  }

  return parsed;
}

function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Mitigate CSV formula injection in spreadsheet tools.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeContentCalendarToCsv(items: ContentCalendarItemRecord[]): string {
  const sorted = sortCalendarItems(items);
  const headerLine = CONTENT_CALENDAR_HEADERS.map((h) => escapeCsvCell(h)).join(',');
  const lines = sorted.map((item) =>
    [
      item.day,
      item.theme,
      item.scene,
      item.scenePurpose,
      item.imagePrompt,
      item.animationPrompt,
      item.voiceover,
      item.onScreenText,
      item.productionStatus,
    ]
      .map((cell) => escapeCsvCell(cell))
      .join(',')
  );
  // Prepend UTF-8 BOM for clean Excel opening with en-dashes and smart quotes.
  return `\uFEFF${[headerLine, ...lines].join('\r\n')}\r\n`;
}

export function sortCalendarItems(items: ContentCalendarItemRecord[]): ContentCalendarItemRecord[] {
  return [...items].sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.sceneOrder !== b.sceneOrder) return a.sceneOrder - b.sceneOrder;
    return a.scene.localeCompare(b.scene);
  });
}

export interface ProjectCalendarStats {
  totalScenes: number;
  totalDays: number;
  outstanding: number;
  inProgress: number;
  ready: number;
  published: number;
  generatedCount: number;
  completionPct: number;
  nextSuggestedDay: number;
}

export function computeCalendarStats(items: ContentCalendarItemRecord[]): ProjectCalendarStats {
  const days = new Set<number>();
  let outstanding = 0;
  let inProgress = 0;
  let ready = 0;
  let published = 0;
  let maxDay = 0;

  for (const item of items) {
    days.add(item.day);
    if (item.day > maxDay) maxDay = item.day;
    const bucket = getStatusBucket(item.productionStatus);
    if (bucket === 'published') published++;
    else if (bucket === 'ready') ready++;
    else if (bucket === 'in_progress') inProgress++;
    else outstanding++;
  }

  const totalScenes = items.length;
  const generatedCount = inProgress + ready + published;
  const completionPct =
    totalScenes === 0 ? 0 : Math.round((generatedCount / totalScenes) * 100);

  return {
    totalScenes,
    totalDays: days.size,
    outstanding,
    inProgress,
    ready,
    published,
    generatedCount,
    completionPct,
    nextSuggestedDay: maxDay > 0 ? maxDay + 1 : 1,
  };
}
