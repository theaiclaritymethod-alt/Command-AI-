import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { authorizedFetch } from './firebase.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface BookPassageChunk {
  id: string;
  chapterTitle: string;
  order: number;
  text: string;
  wordCount: number;
}

export interface StoredBookManuscript {
  key: string; // matches authorBook.id or standalone id like `standalone-<slug>`
  bookTitle: string;
  authorName: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'epub' | 'txt' | 'md';
  totalWords: number;
  totalChars: number;
  chapters: string[];
  chunks: BookPassageChunk[];
  excerptPreview: string;
  uploadedAt: number;
  extractionMethod?: 'text' | 'ocr' | 'mixed';
  ocrPagesProcessed?: number;
  totalPdfPages?: number;
  readabilityNote?: string;
}

export interface TextReadabilityReport {
  isReadable: boolean;
  nonWhitespaceChars: number;
  letterRatio: number;
  symbolRatio: number;
  vowelWordRatio: number;
  replacementCharCount: number;
  reason?: string;
}

export interface BookPassageMatch {
  bookKey: string;
  bookTitle: string;
  chapterTitle: string;
  text: string;
  score: number;
}

const DB_NAME = 'commandai_book_vault_v1';
const DB_VERSION = 1;
const STORE_MANUSCRIPTS = 'manuscripts';

const listeners = new Set<() => void>();

export function subscribeBookVaultUpdates(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notifyBookVaultUpdates(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Never allow listener errors to interrupt storage.
    }
  });
}

function openBookVault(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MANUSCRIPTS)) {
        db.createObjectStore(STORE_MANUSCRIPTS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function saveBookManuscript(
  record: StoredBookManuscript
): Promise<StoredBookManuscript | null> {
  const db = await openBookVault();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MANUSCRIPTS, 'readwrite');
    tx.objectStore(STORE_MANUSCRIPTS).put(record);
    tx.oncomplete = () => {
      db.close();
      notifyBookVaultUpdates();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getAllBookManuscripts(): Promise<StoredBookManuscript[]> {
  const db = await openBookVault();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MANUSCRIPTS, 'readonly');
    const req = tx.objectStore(STORE_MANUSCRIPTS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as StoredBookManuscript[] | undefined) ?? [];
      rows.sort((a, b) => b.uploadedAt - a.uploadedAt);
      db.close();
      resolve(rows);
    };
    req.onerror = () => {
      db.close();
      resolve([]);
    };
  });
}

export async function deleteBookManuscript(key: string): Promise<void> {
  const db = await openBookVault();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MANUSCRIPTS, 'readwrite');
    tx.objectStore(STORE_MANUSCRIPTS).delete(key);
    tx.oncomplete = () => {
      db.close();
      notifyBookVaultUpdates();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const VALID_SHORT_WORDS = new Set([
  'a', 'i', 'to', 'of', 'in', 'is', 'it', 'on', 'be', 'as', 'at', 'so', 'we',
  'he', 'by', 'or', 'do', 'if', 'me', 'my', 'up', 'an', 'go', 'no', 'us', 'am',
]);

/**
 * Detects garbled/scrambled PDF text layers (such as missing ToUnicode CMaps
 * that output `!"#$%&'()*+` or shifted glyph indices instead of real words).
 */
export function assessExtractedTextReadability(rawText: string): TextReadabilityReport {
  const sample = (rawText || '').slice(0, 12000);
  const compact = sample.replace(/\s+/g, '');
  const nonWhitespaceChars = compact.length;

  if (nonWhitespaceChars < 20) {
    return {
      isReadable: false,
      nonWhitespaceChars,
      letterRatio: 0,
      symbolRatio: 0,
      vowelWordRatio: 0,
      replacementCharCount: 0,
      reason: 'Almost no text was found.',
    };
  }

  const letters = (compact.match(/[A-Za-z\u00C0-\u024F]/g) ?? []).length;
  const replacementCharCount = (compact.match(/\uFFFD/g) ?? []).length;
  // Exclude standard sentence punctuation slightly while counting raw ASCII symbol density
  const asciiSymbols = (compact.match(/[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~]/g) ?? []).length;

  const letterRatio = letters / nonWhitespaceChars;
  const symbolRatio = asciiSymbols / nonWhitespaceChars;

  const tokens = sample
    .split(/\s+/)
    .map((t) => t.replace(/^[^A-Za-z0-9\u00C0-\u024F]+|[^A-Za-z0-9\u00C0-\u024F]+$/g, ''))
    .filter((t) => t.length >= 1);

  const alphaWords = tokens.filter((t) => /^[A-Za-z\u00C0-\u024F]+$/.test(t));
  const vowelWords = alphaWords.filter((t) => {
    const low = t.toLowerCase();
    return low.length === 1
      ? VALID_SHORT_WORDS.has(low)
      : /[aeiouy\u00C0-\u024F]/i.test(low) || VALID_SHORT_WORDS.has(low);
  });
  const vowelWordRatio =
    alphaWords.length > 0 ? vowelWords.length / alphaWords.length : 0;

  if (replacementCharCount > nonWhitespaceChars * 0.05) {
    return {
      isReadable: false,
      nonWhitespaceChars,
      letterRatio,
      symbolRatio,
      vowelWordRatio,
      replacementCharCount,
      reason: 'Text contains corrupted font-encoding characters.',
    };
  }

  if (letterRatio < 0.45) {
    return {
      isReadable: false,
      nonWhitespaceChars,
      letterRatio,
      symbolRatio,
      vowelWordRatio,
      replacementCharCount,
      reason: 'Extracted text is mostly symbols/punctuation instead of readable words (common with print-ready PDF custom fonts).',
    };
  }

  if (symbolRatio > 0.3) {
    return {
      isReadable: false,
      nonWhitespaceChars,
      letterRatio,
      symbolRatio,
      vowelWordRatio,
      replacementCharCount,
      reason: 'Extracted text has too many punctuation symbols — likely a scrambled PDF text layer.',
    };
  }

  if (alphaWords.length >= 12 && vowelWordRatio < 0.5) {
    return {
      isReadable: false,
      nonWhitespaceChars,
      letterRatio,
      symbolRatio,
      vowelWordRatio,
      replacementCharCount,
      reason: 'Extracted words appear scrambled by missing font-encoding tables.',
    };
  }

  return {
    isReadable: true,
    nonWhitespaceChars,
    letterRatio,
    symbolRatio,
    vowelWordRatio,
    replacementCharCount,
  };
}

export function isManuscriptReadable(ms: StoredBookManuscript): boolean {
  const sampleText = [
    ms.excerptPreview,
    ...ms.chunks.slice(0, 3).map((c) => c.text.slice(0, 1200)),
  ]
    .filter(Boolean)
    .join('\n\n');
  return assessExtractedTextReadability(sampleText).isReadable;
}

async function extractTextFromDocx(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) {
    throw new Error('Could not find Word document content inside this .docx file.');
  }
  const paragraphs = docXml.split(/<\/w:p>/i);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const textMatches = para.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi);
    if (!textMatches) continue;
    const joined = textMatches
      .map((seg) => decodeXmlEntities(seg.replace(/<[^>]+>/g, '')))
      .join('');
    if (joined.trim()) lines.push(joined.trim());
  }
  return cleanExtractedText(lines.join('\n\n'));
}

async function extractTextFromEpub(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  // Try reading OPF spine order for correct chapter sequence
  let orderedPaths: string[] = [];
  const opfEntry = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf'));
  if (opfEntry) {
    const opfXml = await zip.files[opfEntry].async('string');
    const baseDir = opfEntry.includes('/') ? opfEntry.slice(0, opfEntry.lastIndexOf('/') + 1) : '';
    const manifest = new Map<string, string>();
    const itemRe = /<item\b[^>]*id="([^"]+)"[^>]*href="([^"]+)"[^>]*>/gi;
    let match: RegExpExecArray | null;
    while ((match = itemRe.exec(opfXml)) !== null) {
      manifest.set(match[1], baseDir + decodeXmlEntities(match[2]));
    }
    const spineRe = /<itemref\b[^>]*idref="([^"]+)"[^>]*>/gi;
    while ((match = spineRe.exec(opfXml)) !== null) {
      const target = manifest.get(match[1]);
      if (target) orderedPaths.push(target);
    }
  }
  if (orderedPaths.length === 0) {
    orderedPaths = Object.keys(zip.files)
      .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/toc|nav/i.test(k))
      .sort();
  }

  const sections: string[] = [];
  for (const path of orderedPaths) {
    const entry = zip.file(path);
    if (!entry) continue;
    const html = await entry.async('string');
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(?:p|div|h[1-6]|li|br|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    const decoded = decodeXmlEntities(stripped)
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim();
    if (decoded.length > 40) sections.push(decoded);
  }
  if (sections.length === 0) {
    throw new Error('Could not extract readable chapter text from this .epub file.');
  }
  return cleanExtractedText(sections.join('\n\n'));
}

const OCR_BATCH_SIZE = 4;
const MAX_AUTO_OCR_PAGES = 96;

function extractPageTextWithLayout(
  items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>
): string {
  let out = '';
  let lastY: number | null = null;

  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    if (!str && !item.hasEOL) continue;

    const y = Array.isArray(item.transform) && item.transform.length >= 6
      ? item.transform[5]
      : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 16) {
      out += '\n\n';
    } else if (lastY !== null && y !== null && Math.abs(y - lastY) > 5) {
      out += '\n';
    } else if (out && !/\s$/.test(out) && str && !/^\s/.test(str)) {
      out += ' ';
    }

    out += str;
    if (item.hasEOL && !out.endsWith('\n')) {
      out += '\n';
    }
    if (y !== null) {
      lastY = y;
    }
  }

  return out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function renderPdfPageToJpegBase64(page: pdfjsLib.PDFPageProxy): Promise<string> {
  const baseViewport = page.getViewport({ scale: 1 });
  const maxWidth = 1150;
  const targetScale = Math.min(1.5, Math.max(1.0, maxWidth / Math.max(1, baseViewport.width)));
  const viewport = page.getViewport({ scale: targetScale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for visual PDF reading.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

interface PdfExtractionResult {
  text: string;
  extractionMethod: 'text' | 'ocr' | 'mixed';
  ocrPagesProcessed: number;
  totalPdfPages: number;
  readabilityNote?: string;
}

async function extractTextFromPdf(
  file: File,
  bookTitle: string,
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExtractionResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
  });
  const pdf = await loadingTask.promise;
  const totalPdfPages = pdf.numPages;

  const pageTexts = new Array<string>(totalPdfPages).fill('');
  const unreadablePageNumbers: number[] = [];
  let readableCount = 0;

  for (let p = 1; p <= totalPdfPages; p++) {
    onProgress?.(
      Math.round((p / Math.max(1, totalPdfPages)) * 45),
      `Reading PDF page ${p} of ${totalPdfPages}...`
    );
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = extractPageTextWithLayout(
      content.items as Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>
    );
    const check = assessExtractedTextReadability(text);
    if (check.isReadable) {
      pageTexts[p - 1] = text;
      readableCount += 1;
    } else {
      // Mark for visual OCR (covers blank/image scans and scrambled custom-font CMap pages)
      unreadablePageNumbers.push(p);
    }
  }

  const combinedTextLayer = cleanExtractedText(pageTexts.filter(Boolean).join('\n\n'));
  const overallCheck = assessExtractedTextReadability(combinedTextLayer);

  // If the text layer is clean and almost every page extracted properly, we're done!
  if (overallCheck.isReadable && readableCount >= Math.max(1, totalPdfPages * 0.5)) {
    return {
      text: combinedTextLayer,
      extractionMethod: 'text',
      ocrPagesProcessed: 0,
      totalPdfPages,
    };
  }

  // Otherwise, visually read the scrambled/image PDF pages with Gemini Vision OCR
  const pagesToOcr = (
    unreadablePageNumbers.length > 0
      ? unreadablePageNumbers
      : Array.from({ length: totalPdfPages }, (_, i) => i + 1)
  ).slice(0, MAX_AUTO_OCR_PAGES);

  if (typeof document === 'undefined' || pagesToOcr.length === 0) {
    return {
      text: combinedTextLayer,
      extractionMethod: 'text',
      ocrPagesProcessed: 0,
      totalPdfPages,
    };
  }

  let ocrPagesProcessed = 0;
  let lastOcrError = '';

  for (let i = 0; i < pagesToOcr.length; i += OCR_BATCH_SIZE) {
    const batchNums = pagesToOcr.slice(i, i + OCR_BATCH_SIZE);
    const batchEnd = batchNums[batchNums.length - 1];
    const pct = 45 + Math.round(((i + batchNums.length) / pagesToOcr.length) * 43);
    onProgress?.(
      pct,
      `Custom PDF font detected — reading pages visually (OCR) ${batchNums[0]}–${batchEnd} of ${pagesToOcr.length}...`
    );

    const renderedPages: Array<{ pageNumber: number; imageBase64: string; mimeType: string }> = [];
    for (const pageNumber of batchNums) {
      const page = await pdf.getPage(pageNumber);
      const jpegDataUrl = await renderPdfPageToJpegBase64(page);
      renderedPages.push({
        pageNumber,
        imageBase64: jpegDataUrl,
        mimeType: 'image/jpeg',
      });
    }

    try {
      const res = await authorizedFetch('/api/v1/books/ocr-pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle,
          pages: renderedPages,
        }),
      });
      const data = (await res.json()) as {
        pages?: Array<{ pageNumber: number; text: string }>;
        error?: string;
      };
      if (!res.ok) {
        lastOcrError = data.error || `OCR request failed (${res.status}).`;
        // Stop retrying if API key missing/invalid or unauthorized
        if (res.status === 401 || res.status === 403 || res.status === 503) {
          break;
        }
        continue;
      }
      if (Array.isArray(data.pages)) {
        for (const item of data.pages) {
          const pn = Number(item.pageNumber);
          if (pn >= 1 && pn <= totalPdfPages && typeof item.text === 'string' && item.text.trim()) {
            pageTexts[pn - 1] = item.text.trim();
            ocrPagesProcessed += 1;
          }
        }
      }
    } catch (err) {
      lastOcrError = err instanceof Error ? err.message : 'Network error during visual PDF reading.';
    }
  }

  const finalText = cleanExtractedText(pageTexts.filter(Boolean).join('\n\n'));
  const finalCheck = assessExtractedTextReadability(finalText);
  if (!finalCheck.isReadable) {
    const suffix = lastOcrError ? ` (${lastOcrError})` : '';
    throw new Error(
      `This PDF uses a scrambled/non-selectable font layer (e.g., print-ready paperback formatting) and automatic visual reading could not extract clean words${suffix}. Please upload the manuscript as .docx, .epub, or .txt instead.`
    );
  }

  const wasTruncated = unreadablePageNumbers.length > MAX_AUTO_OCR_PAGES;
  return {
    text: finalText,
    extractionMethod: readableCount > 0 ? 'mixed' : 'ocr',
    ocrPagesProcessed,
    totalPdfPages,
    readabilityNote: wasTruncated
      ? `Visual OCR read the first ${MAX_AUTO_OCR_PAGES} of ${totalPdfPages} pages from this print-ready PDF (${unreadablePageNumbers.length - MAX_AUTO_OCR_PAGES} pages left). Upload .docx/.epub/.txt to index 100% of pages instantly.`
      : ocrPagesProcessed < totalPdfPages * 0.7 && readableCount === 0
        ? `Visual OCR captured text on ${ocrPagesProcessed} of ${totalPdfPages} pages (remaining pages may be blank, art, or timed out). Check chapters inside to verify.`
        : undefined,
  };
}

const NUMBER_WORD_RE =
  '(?:\\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[-\\s](?:one|two|three|four|five|six|seven|eight|nine))?|thirty(?:[-\\s](?:one|two|three|four|five|six|seven|eight|nine))?)';

const NAMED_CHAPTER_RE = new RegExp(
  `^(?:chapter|part|section|day|week|lesson|module|step|unit|appendix)\\s+${NUMBER_WORD_RE}(?:\\s*[:\\-–—.|]?\\s*.*)?$`,
  'i'
);

const LONE_CHAPTER_LABEL_RE = new RegExp(
  `^(?:chapter|part|section|day|week|lesson|module|step|unit|appendix)\\s+${NUMBER_WORD_RE}\\s*[:\\-–—.]?$`,
  'i'
);

const FRONT_BACK_MATTER_RE =
  /^(?:introduction|intro|preface|foreword|prologue|epilogue|conclusion|afterword|about the author|acknowledg(?:e)?ments|table of contents|contents|dedication|author'?s note|a note (?:to|from) the reader|final thoughts|next steps|summary|references|bibliography|resources|bonus(?: chapter)?|copyright)\s*[:\-–—]?$/i;

const NUMBERED_SECTION_HEADING_RE =
  /^(?:0?[1-9]|[1-4]\d)\s*[.)|–—:-]\s+[A-Z][^\n]{2,72}$/;

const INLINE_CHAPTER_START_RE = new RegExp(
  `^(?:#{1,4}\\s+)?((?:chapter|part)\\s+${NUMBER_WORD_RE}(?:\\s*[:\\-–—.]\\s+[^\\n]{2,70})?)\\s+(?=[A-Z])`,
  'i'
);

function normalizeHeadingLine(line: string): string {
  return line
    .replace(/^#{1,4}\s+/, '')
    .replace(/^\*{1,2}(.+?)\*{1,2}$/, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 95);
}

function isLikelyHeadingLine(rawLine: string): { isHeading: boolean; isLoneLabel: boolean; text: string } {
  const cleaned = normalizeHeadingLine(rawLine);
  if (!cleaned || cleaned.length > 95) {
    return { isHeading: false, isLoneLabel: false, text: '' };
  }
  // Never mistake a full sentence ending in a period (with > 9 words) for a heading
  const words = cleaned.split(/\s+/);
  const startsWithMarkdown = /^#{1,4}\s+/.test(rawLine.trim());

  if (startsWithMarkdown && words.length <= 14) {
    const isLone = LONE_CHAPTER_LABEL_RE.test(cleaned);
    return { isHeading: true, isLoneLabel: isLone, text: cleaned };
  }

  if (LONE_CHAPTER_LABEL_RE.test(cleaned)) {
    return { isHeading: true, isLoneLabel: true, text: cleaned };
  }

  if (NAMED_CHAPTER_RE.test(cleaned) && words.length <= 14 && !/[.!?]\s+[A-Z]/.test(cleaned)) {
    return { isHeading: true, isLoneLabel: false, text: cleaned };
  }

  if (FRONT_BACK_MATTER_RE.test(cleaned)) {
    return { isHeading: true, isLoneLabel: false, text: cleaned };
  }

  if (
    NUMBERED_SECTION_HEADING_RE.test(cleaned) &&
    words.length <= 11 &&
    !/[.!?,;]$/.test(cleaned)
  ) {
    return { isHeading: true, isLoneLabel: false, text: cleaned };
  }

  return { isHeading: false, isLoneLabel: false, text: '' };
}

function isPossibleSubtitleLine(line: string): boolean {
  const cleaned = normalizeHeadingLine(line);
  if (!cleaned || cleaned.length < 3 || cleaned.length > 78) return false;
  if (isLikelyHeadingLine(line).isHeading) return false;
  const words = cleaned.split(/\s+/);
  if (words.length > 11) return false;
  if (/[.!?,;]$/.test(cleaned)) return false;
  return /^[A-Z0-9"“'‘]/.test(cleaned);
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function chunkManuscriptText(fullText: string): {
  chapters: string[];
  chunks: BookPassageChunk[];
} {
  // Split into individual lines so headings separated by a single \n are never swallowed!
  const rawLines = fullText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const chunks: BookPassageChunk[] = [];
  const chapterList: string[] = [];
  const seenChapters = new Set<string>();
  let currentChapter = 'Opening';
  let buffer = '';
  let order = 0;

  const pushChapterName = (name: string) => {
    const clean = name.trim().slice(0, 95);
    if (!clean) return;
    if (!seenChapters.has(clean.toLowerCase())) {
      seenChapters.add(clean.toLowerCase());
      chapterList.push(clean);
    }
  };

  const flush = () => {
    const clean = buffer.trim();
    if (!clean) return;
    order += 1;
    chunks.push({
      id: `ch-${order}`,
      chapterTitle: currentChapter,
      order,
      text: clean,
      wordCount: countWords(clean),
    });
    pushChapterName(currentChapter);
    buffer = '';
  };

  const appendBodyBlock = (para: string) => {
    if (!para) return;
    if (para.length > 2200) {
      flush();
      let cursor = 0;
      while (cursor < para.length) {
        let end = Math.min(para.length, cursor + 1700);
        if (end < para.length) {
          const periodIdx = para.lastIndexOf('. ', end);
          if (periodIdx > cursor + 700) {
            end = periodIdx + 1;
          } else {
            const spaceIdx = para.lastIndexOf(' ', end);
            if (spaceIdx > cursor + 700) end = spaceIdx;
          }
        }
        const slice = para.slice(cursor, end).trim();
        if (slice) {
          order += 1;
          chunks.push({
            id: `ch-${order}`,
            chapterTitle: currentChapter,
            order,
            text: slice,
            wordCount: countWords(slice),
          });
          pushChapterName(currentChapter);
        }
        cursor = end;
      }
      return;
    }

    if (buffer.length + para.length + 2 > 1800 && buffer.length > 200) {
      flush();
    }
    buffer = buffer ? `${buffer}\n\n${para}` : para;
  };

  let pendingParaLines: string[] = [];
  const flushParaLines = () => {
    if (pendingParaLines.length === 0) return;
    const joined = pendingParaLines.join(' ').replace(/\s{2,}/g, ' ').trim();
    pendingParaLines = [];
    if (joined) appendBodyBlock(joined);
  };

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) {
      flushParaLines();
      continue;
    }
    // Skip lone page numbers
    if (/^\d{1,4}$/.test(trimmed)) {
      continue;
    }

    // Check if line starts directly with a heading followed by a body paragraph on same line
    const headingCheck = isLikelyHeadingLine(trimmed);
    if (headingCheck.isHeading) {
      flushParaLines();
      flush();
      let nextChapter = headingCheck.text;
      // Merge lone "CHAPTER 1" label with its subtitle on the next non-blank line
      if (headingCheck.isLoneLabel) {
        let j = i + 1;
        while (j < rawLines.length && !rawLines[j].trim()) j++;
        if (j < rawLines.length && isPossibleSubtitleLine(rawLines[j])) {
          nextChapter = `${headingCheck.text.replace(/[:\-–—.]+$/, '')}: ${normalizeHeadingLine(rawLines[j])}`.slice(0, 95);
          i = j;
        }
      }
      currentChapter = nextChapter;
      continue;
    }

    // Check for inline "Chapter 1: Title Body sentence starts..." compressed onto one long line
    if (trimmed.length > 95) {
      const inlineMatch = trimmed.match(INLINE_CHAPTER_START_RE);
      if (inlineMatch?.[1]) {
        const headingPart = normalizeHeadingLine(inlineMatch[1]);
        const restPart = trimmed.slice(inlineMatch[0].length).trim();
        if (restPart.length > 20) {
          flushParaLines();
          flush();
          currentChapter = headingPart;
          pendingParaLines.push(restPart);
          continue;
        }
      }
    }

    pendingParaLines.push(trimmed);
  }
  flushParaLines();
  flush();

  return {
    chapters: chapterList.slice(0, 120),
    chunks,
  };
}

/**
 * Re-runs chapter detection on an already-stored manuscript without re-uploading
 * or re-running OCR, upgrading legacy single-chapter ("Opening") records instantly.
 */
export function rechunkStoredManuscript(ms: StoredBookManuscript): StoredBookManuscript {
  const joined = ms.chunks.map((c) => c.text).join('\n\n');
  const { chapters, chunks } = chunkManuscriptText(joined);
  return {
    ...ms,
    chapters,
    chunks,
    totalWords: countWords(joined),
    totalChars: joined.length,
  };
}

export async function parseAndStoreBookFile(params: {
  key: string;
  bookTitle: string;
  authorName: string;
  file: File;
  onProgress?: (pct: number, label: string) => void;
}): Promise<StoredBookManuscript> {
  const { file } = params;
  const lower = file.name.toLowerCase();
  let fileType: StoredBookManuscript['fileType'];
  let rawText = '';
  let extractionMethod: StoredBookManuscript['extractionMethod'] = 'text';
  let ocrPagesProcessed = 0;
  let totalPdfPages: number | undefined;
  let readabilityNote: string | undefined;

  params.onProgress?.(10, `Opening ${file.name}...`);

  if (lower.endsWith('.pdf')) {
    fileType = 'pdf';
    const pdfOut = await extractTextFromPdf(file, params.bookTitle, params.onProgress);
    rawText = pdfOut.text;
    extractionMethod = pdfOut.extractionMethod;
    ocrPagesProcessed = pdfOut.ocrPagesProcessed;
    totalPdfPages = pdfOut.totalPdfPages;
    readabilityNote = pdfOut.readabilityNote;
  } else if (lower.endsWith('.docx')) {
    fileType = 'docx';
    params.onProgress?.(35, 'Extracting Word manuscript...');
    rawText = await extractTextFromDocx(file);
  } else if (lower.endsWith('.epub')) {
    fileType = 'epub';
    params.onProgress?.(35, 'Extracting EPUB chapters...');
    rawText = await extractTextFromEpub(file);
  } else if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    fileType = 'md';
    rawText = cleanExtractedText(await file.text());
  } else if (lower.endsWith('.txt')) {
    fileType = 'txt';
    rawText = cleanExtractedText(await file.text());
  } else {
    throw new Error('Please upload a .pdf, .docx, .epub, .txt, or .md book file.');
  }

  const readability = assessExtractedTextReadability(rawText);
  if (!readability.isReadable) {
    throw new Error(
      readability.reason
        ? `${readability.reason} Please upload a .docx, .epub, or .txt version of this book so CommandAI can read every word accurately.`
        : 'No readable text found inside that file. Please upload a .docx, .epub, .txt, or OCR-processed PDF.'
    );
  }

  params.onProgress?.(90, 'Indexing chapters and searchable passages...');
  const { chapters, chunks } = chunkManuscriptText(rawText);
  const record: StoredBookManuscript = {
    key: params.key,
    bookTitle: params.bookTitle.trim() || file.name.replace(/\.[^/.]+$/, ''),
    authorName: params.authorName.trim() || 'Melanie Koen',
    fileName: file.name,
    fileType,
    totalWords: countWords(rawText),
    totalChars: rawText.length,
    chapters,
    chunks,
    excerptPreview: rawText.slice(0, 420),
    uploadedAt: Date.now(),
    extractionMethod,
    ocrPagesProcessed,
    totalPdfPages,
    readabilityNote,
  };

  const saved = await saveBookManuscript(record);
  if (!saved) {
    throw new Error('Browser storage could not save this book manuscript.');
  }
  params.onProgress?.(100, extractionMethod === 'ocr' || extractionMethod === 'mixed' ? 'Book read with OCR & indexed!' : 'Book indexed and ready!');
  return saved;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'your', 'about',
  'into', 'over', 'what', 'when', 'where', 'which', 'will', 'would', 'could',
  'should', 'there', 'their', 'they', 'them', 'then', 'than', 'just', 'like',
  'make', 'some', 'more', 'very', 'been', 'were', 'also', 'only', 'book',
  'content', 'create', 'write', 'video', 'post', 'mission', 'draft', 'script',
]);

export function searchBookPassages(
  manuscripts: StoredBookManuscript[],
  query: string,
  options?: { bookKey?: string; limit?: number; includeUnreadable?: boolean }
): BookPassageMatch[] {
  const limit = options?.limit ?? 5;
  const scoped = manuscripts.filter((m) => {
    if (options?.bookKey && m.key !== options.bookKey) return false;
    if (!options?.includeUnreadable && !isManuscriptReadable(m)) return false;
    return true;
  });
  if (scoped.length === 0) return [];

  const q = query.trim().toLowerCase();
  const terms = Array.from(
    new Set(
      q
        .split(/[^a-z0-9]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    )
  );

  const usableChunks = (m: StoredBookManuscript) =>
    options?.includeUnreadable
      ? m.chunks
      : m.chunks.filter((ch) => assessExtractedTextReadability(ch.text).isReadable);

  // If no specific query keywords, return representative opening excerpts
  if (terms.length === 0) {
    return scoped
      .flatMap((m) =>
        usableChunks(m)
          .slice(0, Math.max(1, Math.ceil(limit / scoped.length)))
          .map((ch) => ({
            bookKey: m.key,
            bookTitle: m.bookTitle,
            chapterTitle: ch.chapterTitle,
            text: ch.text,
            score: 1,
          }))
      )
      .slice(0, limit);
  }

  const scored: BookPassageMatch[] = [];
  for (const m of scoped) {
    const titleBoost = terms.some((t) => m.bookTitle.toLowerCase().includes(t)) ? 1.5 : 0;
    for (const chunk of usableChunks(m)) {
      const lower = chunk.text.toLowerCase();
      const chLower = chunk.chapterTitle.toLowerCase();
      let score = titleBoost;
      for (const term of terms) {
        if (chLower.includes(term)) score += 3;
        const occurrences = lower.split(term).length - 1;
        if (occurrences > 0) {
          score += Math.min(4, occurrences) * 1.4;
        }
      }
      if (q.length >= 8 && lower.includes(q)) score += 6;
      if (score > titleBoost) {
        scored.push({
          bookKey: m.key,
          bookTitle: m.bookTitle,
          chapterTitle: chunk.chapterTitle,
          text: chunk.text,
          score,
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function buildBookSummaryKnowledgeText(ms: StoredBookManuscript): string {
  const chapterList = ms.chapters.slice(0, 40).map((c, i) => `${i + 1}. ${c}`).join('\n');
  const samplePassages = ms.chunks
    .filter((_, i) => i === 0 || i === Math.floor(ms.chunks.length / 3) || i === Math.floor((ms.chunks.length * 2) / 3) || i === ms.chunks.length - 1)
    .slice(0, 6)
    .map((ch) => `### ${ch.chapterTitle}\n${ch.text.slice(0, 1200)}`)
    .join('\n\n');

  return [
    `# ${ms.bookTitle}`,
    `Author: ${ms.authorName}`,
    `Source file: ${ms.fileName} (${ms.totalWords.toLocaleString()} words · ${ms.chunks.length} indexed passages)`,
    `Note: The full searchable manuscript is stored in CommandAI's local Book Vault so workers can retrieve exact excerpts on demand without exceeding Firestore's 25,000-character document limit.`,
    '',
    '## Detected Chapters / Sections',
    chapterList || '1. Full manuscript indexed',
    '',
    '## Representative Excerpts',
    samplePassages,
  ]
    .join('\n')
    .slice(0, 24000);
}
