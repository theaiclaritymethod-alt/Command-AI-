import { GoogleGenAI } from '@google/genai';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PAGES_PER_REQUEST = 6;
const MAX_IMAGE_BASE64_CHARS = 3_500_000; // ~2.5 MB per rendered page

export class BookOcrError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'BOOK_OCR_ERROR') {
    super(message);
    this.name = 'BookOcrError';
    this.status = status;
    this.code = code;
  }
}

let cachedKey = '';
let cachedAi: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new BookOcrError(
      'GEMINI_API_KEY is not configured in Settings > Secrets, so visual PDF reading is unavailable right now.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

export interface OcrPageInput {
  pageNumber: number;
  imageBase64: string;
  mimeType: string;
}

export interface OcrPageResult {
  pageNumber: number;
  text: string;
}

export async function extractTextFromBookPagesWithGemini(params: {
  pages: OcrPageInput[];
  bookTitle?: string;
}): Promise<{ pages: OcrPageResult[]; modelUsed: string; latencyMs: number }> {
  const rawPages = Array.isArray(params.pages) ? params.pages : [];
  if (rawPages.length === 0) {
    throw new BookOcrError('Provide at least one rendered PDF page image.', 400, 'VALIDATION_ERROR');
  }
  if (rawPages.length > MAX_PAGES_PER_REQUEST) {
    throw new BookOcrError(
      `Send at most ${MAX_PAGES_PER_REQUEST} pages per OCR request.`,
      400,
      'VALIDATION_ERROR'
    );
  }

  const normalized: OcrPageInput[] = rawPages.map((p, idx) => {
    const pageNumber = Number.isFinite(Number(p.pageNumber))
      ? Math.max(1, Math.round(Number(p.pageNumber)))
      : idx + 1;
    const mimeType = typeof p.mimeType === 'string' && ALLOWED_MIMES.has(p.mimeType)
      ? p.mimeType
      : 'image/jpeg';
    const rawData = typeof p.imageBase64 === 'string' ? p.imageBase64 : '';
    const clean = rawData.includes(',') ? rawData.slice(rawData.indexOf(',') + 1) : rawData;
    const compact = clean.replace(/\s+/g, '');
    if (!compact || compact.length > MAX_IMAGE_BASE64_CHARS || !/^[A-Za-z0-9+/=]+$/.test(compact)) {
      throw new BookOcrError(
        `Invalid or oversized image data for page ${pageNumber}.`,
        400,
        'VALIDATION_ERROR'
      );
    }
    return { pageNumber, imageBase64: compact, mimeType };
  });

  const ai = getGeminiClient();
  const modelUsed = 'gemini-helium';
  const started = Date.now();
  const safeTitle = typeof params.bookTitle === 'string' ? params.bookTitle.trim().slice(0, 140) : '';

  const userContent: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: `Transcribe the exact readable text printed on each book page below${safeTitle ? ` from "${safeTitle}"` : ''}.
Formatting rules:
- Put EVERY chapter heading, part title, front/back matter heading (Introduction, Preface, Conclusion, Afterword, About the Author, Dedication, Contents, etc.), or major section heading on its own line starting with "## " (for example: "## Chapter 1: Title" or "## Introduction"), separated by a blank line before and after.
- Keep normal paragraph breaks intact with blank lines between paragraphs.
- Ignore decorative page borders, running book-title headers/footers, and lone page numbers.
- Transcribe every word of body text faithfully. Never summarize or invent words.
- If a page is blank or cover art with no body text, return an empty string for that page.
Return strictly JSON matching the schema.`,
    },
  ];

  for (const page of normalized) {
    userContent.push({ type: 'text', text: `Page ${page.pageNumber}:` });
    userContent.push({
      type: 'image',
      mime_type: page.mimeType,
      data: page.imageBase64,
    });
  }

  try {
    const interaction = await ai.interactions.create({
      model: modelUsed,
      system_instruction:
        'You are a high-accuracy book OCR transcriber. Read printed text verbatim from page images, preserving every paragraph and marking every chapter/major section heading on its own standalone line starting with "## " without summarizing or hallucinating.',
      input: [
        {
          type: 'user_input',
          content: userContent,
        },
      ] as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              pageNumber: { type: 'integer' },
              text: { type: 'string' },
            },
            required: ['pageNumber', 'text'],
          },
        },
      } as never,
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '[]';
    const parsed = JSON.parse(rawText) as Array<{ pageNumber?: number; text?: string }>;
    const byPage = new Map<number, string>();
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        const pn = Number(entry?.pageNumber);
        const text = typeof entry?.text === 'string' ? entry.text.trim() : '';
        if (Number.isFinite(pn) && pn > 0) {
          byPage.set(pn, text);
        }
      }
    }

    const pages: OcrPageResult[] = normalized.map((p, idx) => ({
      pageNumber: p.pageNumber,
      text:
        byPage.get(p.pageNumber) ??
        (Array.isArray(parsed) && typeof parsed[idx]?.text === 'string'
          ? parsed[idx].text.trim()
          : ''),
    }));

    return {
      pages,
      modelUsed,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    if (err instanceof BookOcrError) throw err;
    const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
    if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
      throw new BookOcrError(
        'Gemini API key was rejected for visual PDF reading. Please verify it in Settings > Secrets.',
        403,
        'PERMISSION_DENIED'
      );
    }
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
      throw new BookOcrError(
        'Visual PDF OCR hit a rate limit. Please wait a moment and try again, or upload a .docx/.txt version.',
        429,
        'RESOURCE_EXHAUSTED'
      );
    }
    throw new BookOcrError(
      `Visual PDF reading failed: ${raw.slice(0, 220)}`,
      502,
      'OCR_UPSTREAM_FAILED'
    );
  }
}
