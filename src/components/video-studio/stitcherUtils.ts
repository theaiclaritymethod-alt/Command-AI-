import type { VideoAspectRatio } from '../../packages/domains/videoStudio.ts';

export type StitchMediaType = 'empty' | 'image' | 'video';
export type KenBurnsMode = 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
export type SceneTransition = 'cut' | 'fade';
export type CaptionPosition = 'bottom' | 'center' | 'top';
export type CaptionSize = 'sm' | 'md' | 'lg';
export type CaptionBackdrop = 'pill' | 'bar' | 'shadow';

export interface StitchScene {
  id: string;
  shotId?: string;
  label: string;
  mediaType: StitchMediaType;
  mediaUrl?: string;
  mediaBlobKey?: string;
  fileName?: string;
  durationSeconds: number;
  mediaDurationSeconds?: number;
  caption: string;
  kenBurns: KenBurnsMode;
  transition: SceneTransition;
  promptHint?: string;
}

export interface CaptionStyle {
  enabled: boolean;
  position: CaptionPosition;
  size: CaptionSize;
  backdrop: CaptionBackdrop;
  color: string;
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  enabled: true,
  position: 'bottom',
  size: 'md',
  backdrop: 'pill',
  color: '#ffffff',
};

export interface CanvasDimensions {
  width: number;
  height: number;
}

export function getCanvasDimensions(aspectRatio: VideoAspectRatio): CanvasDimensions {
  if (aspectRatio === '9:16') return { width: 720, height: 1280 };
  if (aspectRatio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1280, height: 720 };
}

export function createSceneId(): string {
  return `sc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getTotalDuration(scenes: StitchScene[]): number {
  return scenes.reduce((sum, s) => sum + Math.max(0.5, Number(s.durationSeconds) || 0), 0);
}

export function getSceneAtTime(
  scenes: StitchScene[],
  timeSec: number
): { index: number; scene: StitchScene; localTime: number; sceneStart: number; sceneDuration: number } | null {
  if (scenes.length === 0) return null;
  let cursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(0.5, Number(scenes[i].durationSeconds) || 0);
    if (timeSec < cursor + dur || i === scenes.length - 1) {
      return {
        index: i,
        scene: scenes[i],
        localTime: Math.max(0, Math.min(dur, timeSec - cursor)),
        sceneStart: cursor,
        sceneDuration: dur,
      };
    }
    cursor += dur;
  }
  return null;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatSubtitleTimestamp(seconds: number, separator: ',' | '.'): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hrs = Math.floor(totalMs / 3_600_000);
  const mins = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs
    .toString()
    .padStart(2, '0')}${separator}${ms.toString().padStart(3, '0')}`;
}

export function buildSrt(scenes: StitchScene[]): string {
  let cursor = 0;
  let idx = 1;
  const blocks: string[] = [];
  for (const scene of scenes) {
    const dur = Math.max(0.5, Number(scene.durationSeconds) || 0);
    const text = scene.caption.trim();
    if (text) {
      blocks.push(
        `${idx}\n${formatSubtitleTimestamp(cursor, ',')} --> ${formatSubtitleTimestamp(
          cursor + dur,
          ','
        )}\n${text}`
      );
      idx += 1;
    }
    cursor += dur;
  }
  return blocks.join('\n\n') + (blocks.length ? '\n' : '');
}

export function buildVtt(scenes: StitchScene[]): string {
  let cursor = 0;
  const cues: string[] = [];
  for (const scene of scenes) {
    const dur = Math.max(0.5, Number(scene.durationSeconds) || 0);
    const text = scene.caption.trim();
    if (text) {
      cues.push(
        `${formatSubtitleTimestamp(cursor, '.')} --> ${formatSubtitleTimestamp(
          cursor + dur,
          '.'
        )}\n${text}`
      );
    }
    cursor += dur;
  }
  return `WEBVTT\n\n${cues.join('\n\n')}${cues.length ? '\n' : ''}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function dataUrlToBlobUrl(dataUrl: string): string {
  const parts = dataUrl.split(',');
  if (parts.length !== 2) {
    throw new Error('Invalid audio data URL returned from server.');
  }
  const mimeMatch = parts[0].match(/data:([^;]+);base64/);
  const mime = mimeMatch?.[1] || 'audio/mpeg';
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}

export function pickSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function fileExtensionForMime(mimeType: string): 'mp4' | 'webm' {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}

export function probeVideoDuration(blobUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.muted = true;
    const done = (val: number) => {
      vid.removeAttribute('src');
      vid.load();
      resolve(val);
    };
    const timer = window.setTimeout(() => done(5), 4000);
    vid.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const d = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 5;
      done(Math.round(d * 10) / 10);
    };
    vid.onerror = () => {
      window.clearTimeout(timer);
      done(5);
    };
    vid.src = blobUrl;
  });
}

export function probeAudioDuration(blobUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const aud = document.createElement('audio');
    aud.preload = 'metadata';
    const done = (val: number) => {
      aud.removeAttribute('src');
      aud.load();
      resolve(val);
    };
    const timer = window.setTimeout(() => done(0), 4000);
    aud.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const d = Number.isFinite(aud.duration) && aud.duration > 0 ? aud.duration : 0;
      done(Math.round(d * 10) / 10);
    };
    aud.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    aud.src = blobUrl;
  });
}

export function getKenBurnsTransform(
  mode: KenBurnsMode,
  progress: number
): { scale: number; panX: number; panY: number } {
  const p = Math.max(0, Math.min(1, progress));
  // Gentle eased progress
  const eased = p * p * (3 - 2 * p);
  switch (mode) {
    case 'zoom-in':
      return { scale: 1 + 0.14 * eased, panX: 0, panY: 0 };
    case 'zoom-out':
      return { scale: 1.14 - 0.14 * eased, panX: 0, panY: 0 };
    case 'pan-left':
      return { scale: 1.12, panX: 0.04 - 0.08 * eased, panY: 0 };
    case 'pan-right':
      return { scale: 1.12, panX: -0.04 + 0.08 * eased, panY: 0 };
    case 'none':
    default:
      return { scale: 1, panX: 0, panY: 0 };
  }
}

export function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  scale: number,
  panX: number,
  panY: number,
  alpha: number
): void {
  if (!srcW || !srcH || alpha <= 0) return;
  const coverScale = Math.max(dstW / srcW, dstH / srcH) * scale;
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const offsetX = (dstW - drawW) / 2 + panX * dstW;
  const offsetY = (dstH - drawH) / 2 + panY * dstH;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

export function drawPlaceholderCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
  subtitle: string
): void {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.25)';
  ctx.lineWidth = 2;
  const inset = Math.round(Math.min(width, height) * 0.06);
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  const titleSize = Math.round(Math.min(width, height) * 0.048);
  ctx.font = `600 ${titleSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height / 2 - titleSize * 0.45);

  const subSize = Math.round(Math.min(width, height) * 0.025);
  ctx.font = `400 ${subSize}px "Public Sans", system-ui, sans-serif`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(subtitle, width / 2, height / 2 + titleSize * 0.65);
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(`${clipped}...`).width > maxWidth) {
          clipped = clipped.slice(0, -1).trim();
        }
        lines.push(clipped === rest ? rest : `${clipped}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

export function drawWrappedCaption(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  style: CaptionStyle
): void {
  if (!style.enabled) return;
  const clean = text.trim();
  if (!clean) return;

  const baseScale = Math.min(width, height);
  const sizeFactor = style.size === 'sm' ? 0.033 : style.size === 'lg' ? 0.052 : 0.042;
  const fontSize = Math.max(18, Math.round(baseScale * sizeFactor));
  const lineHeight = Math.round(fontSize * 1.28);
  const maxWidth = Math.round(width * 0.84);

  ctx.save();
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = wrapTextLines(ctx, clean, maxWidth, 3);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const blockH = lines.length * lineHeight;
  const padX = Math.round(fontSize * 0.72);
  const padY = Math.round(fontSize * 0.4);
  let widest = 0;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }

  let centerY: number;
  if (style.position === 'top') {
    centerY = Math.round(height * 0.1 + blockH / 2);
  } else if (style.position === 'center') {
    centerY = Math.round(height / 2);
  } else {
    centerY = Math.round(height * 0.9 - blockH / 2);
  }

  const boxTop = centerY - blockH / 2 - padY;
  const boxHeight = blockH + padY * 2;

  if (style.backdrop === 'bar') {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
    ctx.fillRect(0, boxTop, width, boxHeight);
  } else if (style.backdrop === 'pill') {
    const boxW = Math.min(width * 0.92, widest + padX * 2);
    const boxLeft = (width - boxW) / 2;
    const radius = Math.round(fontSize * 0.42);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
    ctx.beginPath();
    ctx.moveTo(boxLeft + radius, boxTop);
    ctx.lineTo(boxLeft + boxW - radius, boxTop);
    ctx.quadraticCurveTo(boxLeft + boxW, boxTop, boxLeft + boxW, boxTop + radius);
    ctx.lineTo(boxLeft + boxW, boxTop + boxHeight - radius);
    ctx.quadraticCurveTo(
      boxLeft + boxW,
      boxTop + boxHeight,
      boxLeft + boxW - radius,
      boxTop + boxHeight
    );
    ctx.lineTo(boxLeft + radius, boxTop + boxHeight);
    ctx.quadraticCurveTo(boxLeft, boxTop + boxHeight, boxLeft, boxTop + boxHeight - radius);
    ctx.lineTo(boxLeft, boxTop + radius);
    ctx.quadraticCurveTo(boxLeft, boxTop, boxLeft + radius, boxTop);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = Math.round(fontSize * 0.35);
    ctx.shadowOffsetY = 2;
  }

  ctx.fillStyle = style.color || '#ffffff';
  lines.forEach((line, idx) => {
    const y = centerY - blockH / 2 + lineHeight * (idx + 0.5);
    ctx.fillText(line, width / 2, y);
  });

  ctx.restore();
}
