import * as React from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Clapperboard,
  Cpu,
  Download,
  FileJson,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Palette,
  PenTool,
  Pencil,
  Plus,
  Shapes,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../../packages/database/firebase.ts';
import type { VideoShotRecord } from '../../packages/shared/types.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';

type LabAspectRatio =
  | '1:1'
  | '2:3'
  | '3:2'
  | '3:4'
  | '4:3'
  | '4:5'
  | '5:4'
  | '9:16'
  | '16:9'
  | '21:9';
type LabImageModel =
  | 'free-auto'
  | '@cf/black-forest-labs/flux-1-schnell'
  | 'pollinations-sana'
  | 'gemini-3.1-flash-lite-image'
  | 'gemini-nano-banana-3';
type VisualStyleName =
  | 'Cartoon'
  | 'Caricature'
  | 'Photo-realistic'
  | 'Cyberpunk'
  | 'Anime'
  | 'Doodle'
  | 'Abstract'
  | 'Cinematic';

interface StoryboardSceneDraft {
  id: string;
  shotId?: string;
  title: string;
  setting: string;
  characters: string[];
  cues: string[];
  narration: string;
  duration: number;
  summary: string;
  visualDescription: string;
  continuityNote: string;
  stylesApplied: string[];
  isSplitValid: boolean;
}

const STYLE_TILES: Array<{
  name: VisualStyleName;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { name: 'Cinematic', icon: Clapperboard },
  { name: 'Photo-realistic', icon: Camera },
  { name: 'Cyberpunk', icon: Cpu },
  { name: 'Anime', icon: Film },
  { name: 'Cartoon', icon: Palette },
  { name: 'Caricature', icon: PenTool },
  { name: 'Doodle', icon: Pencil },
  { name: 'Abstract', icon: Shapes },
];

const ASPECT_OPTIONS: Array<{ id: LabAspectRatio; label: string }> = [
  { id: '16:9', label: '16:9 Widescreen' },
  { id: '9:16', label: '9:16 Vertical' },
  { id: '1:1', label: '1:1 Square' },
  { id: '4:3', label: '4:3 Classic' },
  { id: '3:4', label: '3:4 Portrait' },
  { id: '3:2', label: '3:2 Photo' },
  { id: '2:3', label: '2:3 Tall' },
  { id: '4:5', label: '4:5 Social' },
  { id: '5:4', label: '5:4 Print' },
  { id: '21:9', label: '21:9 Cinema' },
];

function extForMime(mime: string): string {
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  return 'png';
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(parts[1] ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read image data.'));
    reader.readAsDataURL(blob);
  });
}

// Supports both en-dash ("00:00–00:15") and regular hyphen ("00:00-00:15")
function parseDurationSeconds(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(120, Math.max(3, Math.round(raw)));
  }
  if (typeof raw !== 'string') return 6;
  const trimmed = raw.trim();
  const rangeParts = trimmed.split(/[–—-]/);
  if (rangeParts.length === 2 && trimmed.includes(':')) {
    const toSec = (seg: string) => {
      const bits = seg.trim().split(':').map((n) => Number(n));
      if (bits.length === 2 && bits.every((n) => Number.isFinite(n))) {
        return bits[0] * 60 + bits[1];
      }
      return NaN;
    };
    const start = toSec(rangeParts[0]);
    const end = toSec(rangeParts[1]);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      return Math.min(120, Math.max(3, Math.round(end - start)));
    }
  }
  const num = parseInt(trimmed, 10);
  return Number.isFinite(num) ? Math.min(120, Math.max(3, num)) : 6;
}

function downloadFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function shotToDraft(s: VideoShotRecord): StoryboardSceneDraft {
  return {
    id: `shot-${s.id}`,
    shotId: s.id,
    title: `Beat ${s.beatNumber}: ${s.visualGoal || s.shotType || 'Scene'}`,
    setting: [s.environment, s.lighting, s.mood].filter(Boolean).join(' · '),
    characters: s.mainSubject ? [s.mainSubject] : [],
    cues: [s.shotDescription, s.cameraMovement].filter(Boolean),
    narration: s.scriptExcerpt || '',
    duration: Math.max(3, Math.round(Number(s.durationSeconds) || 6)),
    summary: s.visualGoal || s.shotDescription || `Beat ${s.beatNumber}`,
    visualDescription: s.shotDescription || '',
    continuityNote: s.styleNotes || '',
    stylesApplied: [],
    isSplitValid: true,
  };
}

export function ImageLabStylesTab({
  defaultAspectRatio = '16:9',
  shots = [],
  onApplyShotVisual,
}: {
  defaultAspectRatio?: '16:9' | '9:16' | '1:1';
  shots?: VideoShotRecord[];
  onApplyShotVisual?: (
    shotId: string,
    visualPrompt: string,
    styleNotes?: string
  ) => Promise<void>;
}) {
  // Blob URL lifecycle tracking
  const blobUrlsRef = React.useRef<Set<string>>(new Set());
  const registerBlobUrl = React.useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.add(url);
    return url;
  }, []);
  const revokeBlobUrl = React.useCallback((url: string | null) => {
    if (url && blobUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      blobUrlsRef.current.delete(url);
    }
  }, []);

  React.useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
      urls.clear();
    };
  }, []);

  // Image Lab State
  const [labMode, setLabMode] = React.useState<'generate' | 'edit'>('generate');
  const [labPrompt, setLabPrompt] = React.useState('');
  const [labModel, setLabModel] = React.useState<LabImageModel>('free-auto');
  const [labRatio, setLabRatio] = React.useState<LabAspectRatio>(defaultAspectRatio);
  const [labSize, setLabSize] = React.useState<'1K' | '2K' | '4K'>('1K');
  const [labBlob, setLabBlob] = React.useState<Blob | null>(null);
  const [labUrl, setLabUrl] = React.useState<string | null>(null);
  const [labMeta, setLabMeta] = React.useState<{
    source: string;
    mimeType: string;
    width: number;
    height: number;
    latencyMs: number | null;
  } | null>(null);
  const [labBusy, setLabBusy] = React.useState(false);
  const [labError, setLabError] = React.useState<string | null>(null);

  // Visual Style Engine State
  const [selectedStyles, setSelectedStyles] = React.useState<VisualStyleName[]>(['Cinematic']);
  const [viewMode, setViewMode] = React.useState<'storyboard' | 'technical' | 'json'>('storyboard');
  const [sceneDrafts, setSceneDrafts] = React.useState<StoryboardSceneDraft[]>(() => {
    if (shots.length > 0) {
      return [...shots].sort((a, b) => a.beatNumber - b.beatNumber).map(shotToDraft);
    }
    return [
      {
        id: 'draft-1',
        title: 'Scene 1: Opening Hook',
        setting: 'Clean modern South African office at warm morning light',
        characters: ['Founder reviewing a checklist tablet'],
        cues: ['Slow camera push-in', 'Calm confident expression'],
        narration: 'Most bottlenecks hide in the handoff, not the task itself.',
        duration: 6,
        summary: 'Establish the problem visually in a calm, relatable workspace.',
        visualDescription: '',
        continuityNote: '',
        stylesApplied: [],
        isSplitValid: true,
      },
    ];
  });
  const [styleBusy, setStyleBusy] = React.useState(false);
  const [styleError, setStyleError] = React.useState<string | null>(null);
  const [styleNotice, setStyleNotice] = React.useState<string | null>(null);
  const [applyingId, setApplyingId] = React.useState<string | null>(null);

  // Raw JSON Import Modal
  const [showJsonModal, setShowJsonModal] = React.useState(false);
  const [jsonInput, setJsonInput] = React.useState('');
  const [jsonError, setJsonError] = React.useState<string | null>(null);

  const setImageFromBlob = (blob: Blob, source: string, latencyMs: number | null) => {
    const nextUrl = registerBlobUrl(blob);
    setLabUrl((prev) => {
      revokeBlobUrl(prev);
      return nextUrl;
    });
    setLabBlob(blob);
    setLabMeta({
      source,
      mimeType: blob.type || 'image/png',
      width: 0,
      height: 0,
      latencyMs,
    });
  };

  const handleUploadSourceImage = (file: File | undefined) => {
    if (!file) return;
    setLabError(null);
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowed.has(file.type)) {
      setLabError('Please upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setLabError('Image must be 6 MB or smaller.');
      return;
    }
    setImageFromBlob(file, `Uploaded: ${file.name}`, null);
    setLabMode('edit');
  };

  const handleRunImageLab = async () => {
    setLabError(null);
    if (labPrompt.trim().length < 3) {
      setLabError('Enter a description or edit instruction first.');
      return;
    }
    if (labMode === 'edit' && !labBlob) {
      setLabError('Generate or upload an image first before running Edit mode.');
      return;
    }

    setLabBusy(true);
    try {
      if (labMode === 'generate') {
        const res = await authorizedFetch('/api/v1/creative-studio/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: labPrompt,
            aspectRatio: labRatio,
            modelId: labModel,
            imageSize: labModel === 'gemini-nano-banana-3' ? labSize : undefined,
          }),
        });
        const data = (await res.json()) as {
          imageDataUrl?: string;
          modelUsed?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!res.ok || !data.imageDataUrl) {
          throw new Error(data.error || 'Image generation failed.');
        }
        const blob = dataUrlToBlob(data.imageDataUrl);
        setImageFromBlob(blob, data.modelUsed ?? labModel, data.latencyMs ?? null);
      } else {
        const imageBase64 = await blobToBase64(labBlob!);
        const res = await authorizedFetch('/api/v1/creative-studio/edit-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64,
            imageMimeType: labBlob!.type || 'image/png',
            editPrompt: labPrompt,
            modelId: labModel,
            aspectRatio: labRatio,
            imageSize: labModel === 'gemini-nano-banana-3' ? labSize : undefined,
          }),
        });
        const data = (await res.json()) as {
          imageDataUrl?: string;
          modelUsed?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!res.ok || !data.imageDataUrl) {
          throw new Error(data.error || 'Image editing failed.');
        }
        const blob = dataUrlToBlob(data.imageDataUrl);
        setImageFromBlob(blob, `${data.modelUsed ?? labModel} (edited)`, data.latencyMs ?? null);
      }
    } catch (err) {
      setLabError(err instanceof Error ? err.message : 'Image Lab request failed.');
    } finally {
      setLabBusy(false);
    }
  };

  const toggleStyle = (name: VisualStyleName) => {
    setSelectedStyles((prev) => {
      if (prev.includes(name)) {
        return prev.length > 1 ? prev.filter((s) => s !== name) : prev;
      }
      return [...prev, name];
    });
  };

  const handleLoadFromShots = () => {
    if (shots.length === 0) {
      setStyleError('No beats in the active project Shot Deck yet.');
      return;
    }
    setStyleError(null);
    setSceneDrafts([...shots].sort((a, b) => a.beatNumber - b.beatNumber).map(shotToDraft));
    setStyleNotice(`Loaded ${shots.length} beat${shots.length === 1 ? '' : 's'} from Shot Deck.`);
  };

  const handleStylizeAll = async () => {
    if (sceneDrafts.length === 0) return;
    setStyleError(null);
    setStyleNotice(null);
    setStyleBusy(true);
    try {
      const res = await authorizedFetch('/api/v1/creative-studio/stylize-scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          styles: selectedStyles,
          scenes: sceneDrafts.map((s, idx) => ({
            id: s.id,
            sceneNumber: idx + 1,
            title: s.title,
            setting: s.setting,
            characters: s.characters,
            cues: s.cues,
          })),
        }),
      });
      const data = (await res.json()) as {
        stylized?: Array<{
          id: string;
          sceneNumber: number;
          stylesApplied: string[];
          visualDescription: string;
          continuityNote: string;
        }>;
        modelUsed?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.stylized)) {
        throw new Error(data.error || 'Could not stylize scenes.');
      }
      setSceneDrafts((prev) =>
        prev.map((scene, idx) => {
          const match =
            data.stylized?.find((row) => row.id === scene.id) ??
            data.stylized?.find((row) => row.sceneNumber === idx + 1);
          if (!match) return scene;
          return {
            ...scene,
            visualDescription: match.visualDescription,
            continuityNote: match.continuityNote,
            stylesApplied: match.stylesApplied,
          };
        })
      );
      setStyleNotice(
        `Applied ${selectedStyles.join(' + ')} styling across ${sceneDrafts.length} scene${
          sceneDrafts.length === 1 ? '' : 's'
        } (${data.modelUsed ?? 'gemini-helium'}${data.latencyMs ? ` · ${data.latencyMs}ms` : ''}).`
      );
    } catch (err) {
      setStyleError(err instanceof Error ? err.message : 'Stylization failed.');
    } finally {
      setStyleBusy(false);
    }
  };

  const handleImportJson = () => {
    setJsonError(null);
    try {
      const parsed = JSON.parse(jsonInput);
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object'
          ? Object.values(parsed)
          : [];
      if (!Array.isArray(list) || list.length === 0) {
        setJsonError('JSON must be a non-empty array or object of scenes.');
        return;
      }
      const next: StoryboardSceneDraft[] = list.slice(0, 40).map((item, idx) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const setting = String(rec.Setting ?? rec.setting ?? '').slice(0, 600);
        const chars = Array.isArray(rec.Characters)
          ? rec.Characters.map(String)
          : Array.isArray(rec.characters)
            ? rec.characters.map(String)
            : [];
        const cues = Array.isArray(rec.Cues)
          ? rec.Cues.map(String)
          : Array.isArray(rec.cues)
            ? rec.cues.map(String)
            : [];
        const dialogue = Array.isArray(rec.Dialogue)
          ? rec.Dialogue.map(String).join(' ')
          : String(rec.narration ?? rec.narrationPrompt ?? '');
        return {
          id: `json-${Date.now()}-${idx}`,
          title: String(rec.Title ?? rec.title ?? `Scene ${idx + 1}`).slice(0, 140),
          setting,
          characters: chars.slice(0, 10),
          cues: cues.slice(0, 12),
          narration: (dialogue || cues.join('. ')).slice(0, 2000),
          duration: parseDurationSeconds(rec.Duration ?? rec.duration),
          summary: String(rec.StoryboardSummary ?? rec.summary ?? setting).slice(0, 800),
          visualDescription: String(rec.visualDescription ?? rec.prompt ?? '').slice(0, 2000),
          continuityNote: String(rec.continuityNote ?? '').slice(0, 500),
          stylesApplied: [],
          isSplitValid: true,
        };
      });
      setSceneDrafts(next);
      setShowJsonModal(false);
      setJsonInput('');
      setStyleNotice(`Imported ${next.length} scene${next.length === 1 ? '' : 's'} from JSON.`);
    } catch {
      setJsonError('Invalid JSON syntax. Please check commas and quotes.');
    }
  };

  // Export clean JSON (strips any heavy image data URLs and ephemeral blob URLs)
  const cleanJsonOutput = React.useMemo(
    () =>
      JSON.stringify(
        sceneDrafts.map((s, idx) => ({
          sceneNumber: idx + 1,
          title: s.title,
          durationSeconds: s.duration,
          setting: s.setting,
          characters: s.characters,
          cues: s.cues,
          narration: s.narration,
          summary: s.summary,
          stylesApplied: s.stylesApplied,
          visualDescription: s.visualDescription,
          continuityNote: s.continuityNote,
          splitValid: s.isSplitValid,
        })),
        null,
        2
      ),
    [sceneDrafts]
  );

  const handleExportStoryboardTxt = () => {
    const text = sceneDrafts
      .map(
        (s, idx) =>
          `SCENE ${idx + 1}: ${s.title} (${s.duration}s)\nSUMMARY: ${s.summary}\nSTYLES: ${
            s.stylesApplied.join(', ') || 'None'
          }\nVISUAL PROMPT: ${s.visualDescription || s.setting}\nCONTINUITY: ${
            s.continuityNote || '—'
          }\nNARRATION: ${s.narration || '—'}\n---`
      )
      .join('\n\n');
    downloadFile(text, 'commandai-storyboard.txt', 'text/plain;charset=utf-8');
  };

  const handleApplyToShot = async (scene: StoryboardSceneDraft) => {
    if (!onApplyShotVisual || !scene.shotId || !scene.visualDescription.trim()) return;
    setApplyingId(scene.id);
    setStyleError(null);
    try {
      await onApplyShotVisual(
        scene.shotId,
        scene.visualDescription.trim(),
        [
          scene.stylesApplied.length > 0 ? `Styles: ${scene.stylesApplied.join(' + ')}` : '',
          scene.continuityNote,
        ]
          .filter(Boolean)
          .join(' | ') || undefined
      );
      setStyleNotice(`Updated "${scene.title}" in Shot Deck.`);
    } catch (err) {
      setStyleError(err instanceof Error ? err.message : 'Unable to update Shot Deck beat.');
    } finally {
      setApplyingId(null);
    }
  };

  const totalDraftDuration = sceneDrafts.reduce((acc, s) => acc + s.duration, 0);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Image Lab (Generate + Edit) */}
      <Card className="xl:col-span-5 flex flex-col">
        <CardHeader className="border-b border-slate-800 pb-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-400">
              Image Lab
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => document.getElementById('lab-upload-input')?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload</span>
            </Button>
            <input
              id="lab-upload-input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleUploadSourceImage(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <CardTitle className="mt-1 text-base">Generate & Edit Keyframes</CardTitle>
          <CardDescription className="text-xs">
            Create frames in all 10 aspect ratios (up to 4K on Nano Banana 3) or refine any uploaded/generated image.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-4 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
            {(
              [
                { id: 'generate', label: 'Generate New', icon: Sparkles },
                { id: 'edit', label: 'Edit Current', icon: Wand2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLabMode(id)}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  labMode === id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lab-prompt-input" className="text-xs">
              {labMode === 'generate' ? 'Image prompt' : 'Edit instruction'}
            </Label>
            <Textarea
              id="lab-prompt-input"
              rows={3}
              value={labPrompt}
              onChange={(e) => setLabPrompt(e.target.value)}
              placeholder={
                labMode === 'generate'
                  ? 'Describe subject, framing, lighting, palette, and environment...'
                  : 'e.g., Shift lighting to warm golden hour and remove clutter on the desk...'
              }
              className="text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="lab-model" className="text-[11px] text-slate-400">
                Model
              </Label>
              <select
                id="lab-model"
                value={labModel}
                onChange={(e) => setLabModel(e.target.value as LabImageModel)}
                className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
              >
                <option value="free-auto">Auto $0 Free (Cloudflare → Pollinations)</option>
                <option value="@cf/black-forest-labs/flux-1-schnell">Cloudflare FLUX.1 Schnell ($0 · 10k Neurons/day)</option>
                <option value="pollinations-sana">Pollinations Classic ($0 · No Key Needed)</option>
                <option value="gemini-3.1-flash-lite-image">Gemini 3.1 Flash Lite Image (Paid)</option>
                <option value="gemini-nano-banana-3">Gemini Nano Banana 3 (Paid)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="lab-ratio" className="text-[11px] text-slate-400">
                Aspect Ratio
              </Label>
              <select
                id="lab-ratio"
                value={labRatio}
                onChange={(e) => setLabRatio(e.target.value as LabAspectRatio)}
                className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
              >
                {ASPECT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {labModel === 'gemini-nano-banana-3' ? (
            <div className="space-y-1">
              <Label htmlFor="lab-size" className="text-[11px] text-slate-400">
                Output Resolution
              </Label>
              <select
                id="lab-size"
                value={labSize}
                onChange={(e) => setLabSize(e.target.value as '1K' | '2K' | '4K')}
                className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
              >
                <option value="1K">1K</option>
                <option value="2K">2K</option>
                <option value="4K">4K</option>
              </select>
            </div>
          ) : null}

          <Button
            size="sm"
            disabled={labBusy || labPrompt.trim().length < 3 || (labMode === 'edit' && !labBlob)}
            onClick={() => void handleRunImageLab()}
          >
            {labBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{labMode === 'generate' ? 'Generating...' : 'Applying edit...'}</span>
              </>
            ) : (
              <>
                {labMode === 'generate' ? (
                  <Sparkles className="h-3.5 w-3.5" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{labMode === 'generate' ? 'Generate Image' : 'Apply Image Edit'}</span>
              </>
            )}
          </Button>

          <p className="text-[11px] text-slate-500">
            Generate New uses $0 providers automatically (Cloudflare Workers AI Free if configured, otherwise Pollinations Classic). Image editing and Nano Banana 3 require a billing-enabled Gemini key; local upload works anytime.
          </p>

          {labError ? (
            <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{labError}</span>
            </div>
          ) : null}

          <div className="mt-auto overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
            {labUrl ? (
              <>
                <img
                  src={labUrl}
                  alt="Image Lab result"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setLabMeta((prev) =>
                      prev
                        ? { ...prev, width: img.naturalWidth, height: img.naturalHeight }
                        : prev
                    );
                  }}
                  className="max-h-72 w-full object-contain"
                />
                {labMeta ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-3 py-2 font-mono text-[10px] text-slate-400 tabular-nums">
                    <span className="truncate">{labMeta.source}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span>
                        {labMeta.width > 0 ? `${labMeta.width}×${labMeta.height}` : '—'}
                        {labMeta.latencyMs ? ` · ${labMeta.latencyMs}ms` : ''}
                      </span>
                      <a
                        href={labUrl}
                        download={`commandai-keyframe.${extForMime(labMeta.mimeType)}`}
                        className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                      >
                        <Download className="h-3 w-3" />
                        <span>.{extForMime(labMeta.mimeType)}</span>
                      </a>
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="flex h-48 flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <ImageIcon className="h-6 w-6 opacity-50" />
                <span>Generate or upload a keyframe to begin</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Right: Visual Style Engine & Storyboard Formatter */}
      <Card className="xl:col-span-7 flex flex-col">
        <CardHeader className="border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-400">
                Atmospheric Style Engine
              </span>
              <CardTitle className="mt-1 text-base">
                Multi-Style Scene Stylizer ({totalDraftDuration}s total)
              </CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {shots.length > 0 ? (
                <Button size="sm" variant="outline" onClick={handleLoadFromShots}>
                  Sync Shot Deck
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setShowJsonModal(true)}>
                <FileJson className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSceneDrafts((prev) => [
                    ...prev,
                    {
                      id: `draft-${Date.now()}`,
                      title: `Scene ${prev.length + 1}`,
                      setting: '',
                      characters: [],
                      cues: [],
                      narration: '',
                      duration: 6,
                      summary: '',
                      visualDescription: '',
                      continuityNote: '',
                      stylesApplied: [],
                      isSplitValid: true,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Scene</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {/* 8 Atmospheric Style Tiles */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-400">
                Select one or more styles (all selected styles blend together; first is dominant).
              </p>
              <span className="font-mono text-[10px] text-blue-300">
                {selectedStyles.join(' + ')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STYLE_TILES.map(({ name, icon: Icon }) => {
                const active = selectedStyles.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleStyle(name)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-600/15 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              size="sm"
              disabled={styleBusy || sceneDrafts.length === 0}
              onClick={() => void handleStylizeAll()}
            >
              {styleBusy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Rendering visual logic...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Stylize {sceneDrafts.length} Scene{sceneDrafts.length === 1 ? '' : 's'}</span>
                </>
              )}
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                {(['storyboard', 'technical', 'json'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                      viewMode === mode
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <Button size="sm" variant="ghost" onClick={handleExportStoryboardTxt}>
                <FileText className="h-3.5 w-3.5" />
                <span>.TXT</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  downloadFile(cleanJsonOutput, 'commandai-scenes.json', 'application/json')
                }
              >
                <Download className="h-3.5 w-3.5" />
                <span>.JSON</span>
              </Button>
            </div>
          </div>

          {styleError ? (
            <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300">
              {styleError}
            </div>
          ) : null}
          {styleNotice ? (
            <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-300">
              {styleNotice}
            </div>
          ) : null}

          {/* Scene Views */}
          {viewMode === 'json' ? (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-500">
                Clean production JSON (raw images and temporary media URLs are excluded for privacy and size).
              </p>
              <pre className="max-h-[420px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] text-slate-300">
                {cleanJsonOutput}
              </pre>
            </div>
          ) : (
            <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {sceneDrafts.map((scene, idx) => (
                <div
                  key={scene.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono text-[11px] text-blue-300">
                        {idx + 1}
                      </span>
                      <Input
                        value={scene.title}
                        onChange={(e) =>
                          setSceneDrafts((prev) =>
                            prev.map((s) => (s.id === scene.id ? { ...s, title: e.target.value } : s))
                          )
                        }
                        className="h-8 text-xs font-medium"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSceneDrafts((prev) =>
                            prev.map((s) =>
                              s.id === scene.id ? { ...s, isSplitValid: !s.isSplitValid } : s
                            )
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium ${
                          scene.isSplitValid
                            ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300'
                            : 'border-amber-800 bg-amber-950/40 text-amber-300'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                        <span>{scene.isSplitValid ? 'Split Valid' : 'Needs Review'}</span>
                      </button>
                      <Input
                        type="number"
                        min={3}
                        max={120}
                        aria-label="Scene duration seconds"
                        value={scene.duration}
                        onChange={(e) =>
                          setSceneDrafts((prev) =>
                            prev.map((s) =>
                              s.id === scene.id
                                ? { ...s, duration: Math.min(120, Math.max(3, Number(e.target.value) || 6)) }
                                : s
                            )
                          )
                        }
                        className="h-8 w-16 text-center text-xs tabular-nums"
                      />
                      <span className="text-[10px] text-slate-500">s</span>
                      <button
                        type="button"
                        aria-label="Remove scene"
                        onClick={() =>
                          setSceneDrafts((prev) => prev.filter((s) => s.id !== scene.id))
                        }
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {viewMode === 'storyboard' ? (
                    <div className="space-y-2 text-xs">
                      <p className="text-slate-400">
                        <span className="text-slate-500">Summary:</span>{' '}
                        {scene.summary || scene.setting || 'Add setting details in Technical view.'}
                      </p>
                      {scene.visualDescription ? (
                        <div className="rounded-lg border border-blue-900/50 bg-blue-950/20 p-3 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-blue-300">
                              Stylized Prompt ({scene.stylesApplied.join(' + ') || 'Custom'})
                            </span>
                            {scene.shotId && onApplyShotVisual ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={applyingId === scene.id}
                                onClick={() => void handleApplyToShot(scene)}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>
                                  {applyingId === scene.id ? 'Saving...' : 'Save to Shot Deck'}
                                </span>
                              </Button>
                            ) : null}
                          </div>
                          <p className="leading-relaxed text-slate-200">{scene.visualDescription}</p>
                          {scene.continuityNote ? (
                            <p className="text-[11px] text-slate-400">
                              Continuity: {scene.continuityNote}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-[10px] text-slate-500">Setting & Visual Direction</Label>
                        <Textarea
                          rows={2}
                          value={scene.setting}
                          onChange={(e) =>
                            setSceneDrafts((prev) =>
                              prev.map((s) =>
                                s.id === scene.id ? { ...s, setting: e.target.value } : s
                              )
                            )
                          }
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] text-slate-500">Narration / Dialogue</Label>
                        <Textarea
                          rows={2}
                          value={scene.narration}
                          onChange={(e) =>
                            setSceneDrafts((prev) =>
                              prev.map((s) =>
                                s.id === scene.id ? { ...s, narration: e.target.value } : s
                              )
                            )
                          }
                          className="text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Raw JSON Scene Import Modal */}
      {showJsonModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setShowJsonModal(false)}
            aria-hidden="true"
          />
          <Card className="relative z-10 w-full max-w-xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 pb-4">
              <CardTitle className="text-base">Import Scene JSON</CardTitle>
              <button
                type="button"
                aria-label="Close JSON modal"
                onClick={() => setShowJsonModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <p className="text-xs text-slate-400">
                Paste a JSON array of scenes. Supports duration ranges with either hyphens (00:00-00:15) or en-dashes (00:00–00:15).
              </p>
              <Textarea
                rows={8}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder={'[{"Title":"Opening","Setting":"Modern office","Characters":["Founder"],"Cues":["Wide shot"],"Duration":"00:00-00:08","Dialogue":["Welcome."]}]'}
                className="font-mono text-xs"
              />
              {jsonError ? (
                <p className="text-xs text-red-300">{jsonError}</p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setShowJsonModal(false)}>
                  Cancel
                </Button>
                <Button onClick={handleImportJson} disabled={!jsonInput.trim()}>
                  Import Scenes
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
