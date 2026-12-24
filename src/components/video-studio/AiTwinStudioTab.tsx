import * as React from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { authorizedFetch } from '../../packages/database/firebase.ts';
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

type TwinVoiceId = 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon';
type TwinTtsEngine = 'gemini' | 'elevenlabs' | 'upload';
type TwinPortraitMode = 'generate' | 'upload' | 'webcam';
type TwinImageModel =
  | 'free-auto'
  | '@cf/black-forest-labs/flux-1-schnell'
  | 'pollinations-sana'
  | 'gemini-3.1-flash-lite-image'
  | 'gemini-nano-banana-3';
type TwinTtsModel = 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
type TwinAspect = '1:1' | '9:16' | '16:9';
type TwinVideoAspect = '9:16' | '16:9';

interface ElevenLabsVoiceOption {
  voiceId: string;
  name: string;
  category?: string;
}

const GEMINI_VOICES: Array<{ id: TwinVoiceId; tone: string }> = [
  { id: 'Zephyr', tone: 'Bright, balanced presenter' },
  { id: 'Kore', tone: 'Clear, grounded narrator' },
  { id: 'Fenrir', tone: 'Warm, deep studio voice' },
  { id: 'Puck', tone: 'Energetic, conversational' },
  { id: 'Charon', tone: 'Calm, authoritative tone' },
];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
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
    reader.onerror = () => reject(new Error('Could not read portrait image data.'));
    reader.readAsDataURL(blob);
  });
}

export function AiTwinStudioTab({
  defaultAspectRatio = '9:16',
  initialPrompt = '',
  initialScript = '',
  initialMotion = '',
  onOpenStitchTab,
}: {
  defaultAspectRatio?: '16:9' | '9:16' | '1:1';
  initialPrompt?: string;
  initialScript?: string;
  initialMotion?: string;
  onOpenStitchTab?: () => void;
}) {
  // Blob URL lifecycle tracking to prevent memory leaks across retries and unmounts
  const blobUrlsRef = React.useRef<Set<string>>(new Set());
  const registerBlobUrl = React.useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.add(url);
    return url;
  }, []);
  const revokeBlobUrl = React.useCallback((url: string | null) => {
    if (!url) return;
    if (blobUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      blobUrlsRef.current.delete(url);
    }
  }, []);

  // Stage 01: Portrait state
  const [portraitMode, setPortraitMode] = React.useState<TwinPortraitMode>(
    initialPrompt ? 'generate' : 'upload'
  );
  const [personaPrompt, setPersonaPrompt] = React.useState(
    initialPrompt ||
      'Confident South African business mentor in her early 40s, wearing a navy blazer over a crisp teal blouse, warm studio softbox lighting, calm approachable expression, clean neutral office backdrop.'
  );
  const [portraitModel, setPortraitModel] = React.useState<TwinImageModel>('free-auto');
  const [portraitAspect, setPortraitAspect] = React.useState<TwinAspect>(defaultAspectRatio);
  const [portraitSize, setPortraitSize] = React.useState<'1K' | '2K' | '4K'>('1K');
  const [portraitUrl, setPortraitUrl] = React.useState<string | null>(null);
  const [portraitBlob, setPortraitBlob] = React.useState<Blob | null>(null);
  const [portraitMeta, setPortraitMeta] = React.useState<{
    source: string;
    mimeType: string;
    width: number;
    height: number;
    latencyMs: number | null;
  } | null>(null);
  const [portraitBusy, setPortraitBusy] = React.useState(false);
  const [portraitError, setPortraitError] = React.useState<string | null>(null);

  // Webcam state
  const webcamVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = React.useRef<MediaStream | null>(null);
  const [webcamActive, setWebcamActive] = React.useState(false);

  // Stage 02: Neural Speech state
  const [ttsEngine, setTtsEngine] = React.useState<TwinTtsEngine>('gemini');
  const [speechScript, setSpeechScript] = React.useState(
    initialScript ||
      'Before you spend another week fixing the same bottleneck, ask one simple question: where does the handoff break first?'
  );
  const [geminiTtsModel, setGeminiTtsModel] = React.useState<TwinTtsModel>(
    'gemini-3.8-flash-lite-tts'
  );
  const [geminiVoice, setGeminiVoice] = React.useState<TwinVoiceId>('Zephyr');
  const [speechStyle, setSpeechStyle] = React.useState('Warm, clear, natural presenter tone');
  const [speechLanguage, setSpeechLanguage] = React.useState('en-US');
  const [elVoices, setElVoices] = React.useState<ElevenLabsVoiceOption[]>([]);
  const [elVoicesLoaded, setElVoicesLoaded] = React.useState(false);
  const [elVoiceId, setElVoiceId] = React.useState('');
  const [audioUrl, setAudioUrl] = React.useState<string | null>(null);
  const [audioMeta, setAudioMeta] = React.useState<{
    source: string;
    mimeType: string;
    ext: string;
    latencyMs: number | null;
  } | null>(null);
  const [audioBusy, setAudioBusy] = React.useState(false);
  const [audioError, setAudioError] = React.useState<string | null>(null);

  // Genuine audio playback scrubber state
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = React.useState(false);
  const [audioTime, setAudioTime] = React.useState(0);
  const [audioDuration, setAudioDuration] = React.useState(0);

  // Stage 03: Animation state
  const [motionPrompt, setMotionPrompt] = React.useState(
    initialMotion ||
      'Subtle natural head nods, steady eye contact with the camera, relaxed breathing, soft studio lighting held consistent throughout.'
  );
  const [videoAspect, setVideoAspect] = React.useState<TwinVideoAspect>(
    defaultAspectRatio === '16:9' ? '16:9' : '9:16'
  );
  const [videoDuration, setVideoDuration] = React.useState(6);
  const [videoResolution, setVideoResolution] = React.useState<'720p' | '1080p'>('720p');
  const [videoUrl, setVideoUrl] = React.useState<string | null>(null);
  const [videoMeta, setVideoMeta] = React.useState<{
    modelUsed: string;
    resolution: string;
    aspectRatio: string;
    durationLabel: string;
    latencyMs: number | null;
  } | null>(null);
  const [videoBusy, setVideoBusy] = React.useState(false);
  const [videoError, setVideoError] = React.useState<string | null>(null);
  const animateAbortRef = React.useRef<AbortController | null>(null);
  const outputVideoRef = React.useRef<HTMLVideoElement | null>(null);

  // Prefill from Content Calendar query params if they arrive/change
  React.useEffect(() => {
    if (initialPrompt) {
      setPersonaPrompt(initialPrompt);
      setPortraitMode('generate');
    }
  }, [initialPrompt]);

  React.useEffect(() => {
    if (initialScript) setSpeechScript(initialScript);
  }, [initialScript]);

  React.useEffect(() => {
    if (initialMotion) setMotionPrompt(initialMotion);
  }, [initialMotion]);

  // Stop webcam helper
  const stopWebcam = React.useCallback(() => {
    if (webcamStreamRef.current) {
      for (const track of webcamStreamRef.current.getTracks()) {
        track.stop();
      }
      webcamStreamRef.current = null;
    }
    if (webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = null;
    }
    setWebcamActive(false);
  }, []);

  // Cleanup on unmount
  React.useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      stopWebcam();
      animateAbortRef.current?.abort();
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.clear();
    };
  }, [stopWebcam]);

  // Stop webcam when switching away from webcam mode
  React.useEffect(() => {
    if (portraitMode !== 'webcam' && webcamActive) {
      stopWebcam();
    }
  }, [portraitMode, webcamActive, stopWebcam]);

  const setPortraitFromBlob = (
    blob: Blob,
    source: string,
    latencyMs: number | null = null
  ) => {
    const nextUrl = registerBlobUrl(blob);
    setPortraitUrl((prev) => {
      revokeBlobUrl(prev);
      return nextUrl;
    });
    setPortraitBlob(blob);
    setPortraitMeta({
      source,
      mimeType: blob.type || 'image/png',
      width: 0,
      height: 0,
      latencyMs,
    });
  };

  const handleGeneratePortrait = async () => {
    setPortraitError(null);
    setPortraitBusy(true);
    try {
      const res = await authorizedFetch('/api/v1/ai-twin/generate-portrait', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: personaPrompt,
          aspectRatio: portraitAspect,
          modelId: portraitModel,
          imageSize: portraitModel === 'gemini-nano-banana-3' ? portraitSize : undefined,
        }),
      });
      const data = (await res.json()) as {
        imageDataUrl?: string;
        modelUsed?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || 'Could not generate portrait.');
      }
      const blob = dataUrlToBlob(data.imageDataUrl);
      setPortraitFromBlob(blob, data.modelUsed ?? portraitModel, data.latencyMs ?? null);
    } catch (err) {
      setPortraitError(err instanceof Error ? err.message : 'Portrait generation failed.');
    } finally {
      setPortraitBusy(false);
    }
  };

  const handleUploadPortrait = (file: File | undefined) => {
    if (!file) return;
    setPortraitError(null);
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowed.has(file.type)) {
      setPortraitError('Please upload a PNG, JPEG, or WebP portrait image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setPortraitError('Portrait image must be 6 MB or smaller.');
      return;
    }
    setPortraitFromBlob(file, `Uploaded: ${file.name}`, null);
  };

  const handleStartWebcam = async () => {
    setPortraitError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1080 } },
        audio: false,
      });
      webcamStreamRef.current = stream;
      setWebcamActive(true);
      requestAnimationFrame(() => {
        if (webcamVideoRef.current) {
          webcamVideoRef.current.srcObject = stream;
          void webcamVideoRef.current.play();
        }
      });
    } catch (err) {
      setPortraitError(
        err instanceof Error ? `Camera unavailable: ${err.message}` : 'Camera permission denied.'
      );
    }
  };

  const handleCaptureWebcam = () => {
    const vid = webcamVideoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) {
      setPortraitError('Camera feed is not ready yet.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setPortraitError('Unable to capture frame.');
      return;
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setPortraitError('Could not encode captured portrait.');
          return;
        }
        setPortraitFromBlob(blob, 'Webcam capture', null);
        stopWebcam();
      },
      'image/png',
      0.92
    );
  };

  const handleLoadElevenLabsVoices = async () => {
    setAudioError(null);
    setAudioBusy(true);
    try {
      const res = await authorizedFetch('/api/v1/ai-router/elevenlabs/voices');
      const data = (await res.json()) as { voices?: ElevenLabsVoiceOption[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load ElevenLabs voices.');
      const list = Array.isArray(data.voices) ? data.voices : [];
      setElVoices(list);
      setElVoicesLoaded(true);
      if (list.length > 0 && !elVoiceId) {
        setElVoiceId(list[0].voiceId);
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to fetch ElevenLabs voices.');
    } finally {
      setAudioBusy(false);
    }
  };

  const handleGenerateSpeech = async () => {
    setAudioError(null);
    const trimmed = speechScript.trim();
    if (!trimmed) {
      setAudioError('Enter a script before generating speech.');
      return;
    }
    setAudioBusy(true);
    setIsPlayingAudio(false);
    setAudioTime(0);
    setAudioDuration(0);

    try {
      if (ttsEngine === 'gemini') {
        const res = await authorizedFetch('/api/v1/ai-twin/generate-speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            voice: geminiVoice,
            style: speechStyle,
            language: speechLanguage,
            modelId: geminiTtsModel,
          }),
        });
        const data = (await res.json()) as {
          audioDataUrl?: string;
          mimeType?: string;
          modelUsed?: string;
          latencyMs?: number;
          error?: string;
        };
        if (!res.ok || !data.audioDataUrl) {
          throw new Error(data.error || 'Speech synthesis failed.');
        }
        const blob = dataUrlToBlob(data.audioDataUrl);
        const nextUrl = registerBlobUrl(blob);
        setAudioUrl((prev) => {
          revokeBlobUrl(prev);
          return nextUrl;
        });
        const mime = data.mimeType || blob.type || 'audio/wav';
        setAudioMeta({
          source: `${data.modelUsed ?? geminiTtsModel} (${geminiVoice})`,
          mimeType: mime,
          ext: mime.includes('mpeg') ? 'mp3' : 'wav',
          latencyMs: data.latencyMs ?? null,
        });
      } else if (ttsEngine === 'elevenlabs') {
        const res = await authorizedFetch('/api/v1/ai-router/elevenlabs/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed.slice(0, 2500),
            voiceId: elVoiceId || undefined,
            modelId: 'eleven_flash_v2_5',
          }),
        });
        const data = (await res.json()) as { audioDataUrl?: string; error?: string };
        if (!res.ok || !data.audioDataUrl) {
          throw new Error(data.error || 'ElevenLabs speech synthesis failed.');
        }
        const blob = dataUrlToBlob(data.audioDataUrl);
        const nextUrl = registerBlobUrl(blob);
        setAudioUrl((prev) => {
          revokeBlobUrl(prev);
          return nextUrl;
        });
        const picked = elVoices.find((v) => v.voiceId === elVoiceId);
        setAudioMeta({
          source: `ElevenLabs (${picked?.name ?? 'Default'})`,
          mimeType: 'audio/mpeg',
          ext: 'mp3',
          latencyMs: null,
        });
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to synthesize speech.');
    } finally {
      setAudioBusy(false);
    }
  };

  const handleUploadAudio = (file: File | undefined) => {
    if (!file) return;
    setAudioError(null);
    if (!file.type.startsWith('audio/')) {
      setAudioError('Please upload a valid audio file (WAV, MP3, M4A, or OGG).');
      return;
    }
    const nextUrl = registerBlobUrl(file);
    setAudioUrl((prev) => {
      revokeBlobUrl(prev);
      return nextUrl;
    });
    const ext = file.name.split('.').pop()?.toLowerCase() || 'wav';
    setAudioMeta({
      source: `Uploaded: ${file.name}`,
      mimeType: file.type,
      ext,
      latencyMs: null,
    });
    setIsPlayingAudio(false);
    setAudioTime(0);
    setAudioDuration(0);
  };

  const toggleAudioPlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  const handleAnimate = async () => {
    if (!portraitBlob) {
      setVideoError('Create, upload, or capture a portrait in Stage 01 first.');
      return;
    }
    setVideoError(null);
    setVideoBusy(true);
    animateAbortRef.current?.abort();
    const controller = new AbortController();
    animateAbortRef.current = controller;

    try {
      const imageBase64 = await blobToBase64(portraitBlob);
      const res = await authorizedFetch('/api/v1/ai-twin/animate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64,
          imageMimeType: portraitBlob.type || 'image/png',
          prompt: motionPrompt,
          aspectRatio: videoAspect,
          durationSeconds: videoDuration,
          resolution: videoResolution,
        }),
      });
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Animation failed (HTTP ${res.status}).`);
      }
      const videoBlob = await res.blob();
      const nextUrl = registerBlobUrl(videoBlob);
      setVideoUrl((prev) => {
        revokeBlobUrl(prev);
        return nextUrl;
      });
      const latencyHeader = Number(res.headers.get('X-Twin-Latency-Ms'));
      setVideoMeta({
        modelUsed: res.headers.get('X-Twin-Model') || 'gemini-omni-1.2-flash',
        resolution: res.headers.get('X-Twin-Resolution') || videoResolution,
        aspectRatio: res.headers.get('X-Twin-Aspect') || videoAspect,
        durationLabel: res.headers.get('X-Twin-Duration') || `${videoDuration}s`,
        latencyMs: Number.isFinite(latencyHeader) && latencyHeader > 0 ? latencyHeader : null,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setVideoError('Animation cancelled.');
      } else {
        setVideoError(err instanceof Error ? err.message : 'Animation failed.');
      }
    } finally {
      if (animateAbortRef.current === controller) {
        animateAbortRef.current = null;
      }
      setVideoBusy(false);
    }
  };

  const handleSyncedPlay = () => {
    const vid = outputVideoRef.current;
    const aud = audioRef.current;
    if (vid) {
      vid.currentTime = 0;
      vid.muted = Boolean(aud && audioUrl);
      void vid.play();
    }
    if (aud && audioUrl) {
      aud.currentTime = 0;
      void aud.play();
    }
  };

  const handleResetAll = () => {
    stopWebcam();
    animateAbortRef.current?.abort();
    revokeBlobUrl(portraitUrl);
    revokeBlobUrl(audioUrl);
    revokeBlobUrl(videoUrl);
    setPortraitUrl(null);
    setPortraitBlob(null);
    setPortraitMeta(null);
    setPortraitError(null);
    setAudioUrl(null);
    setAudioMeta(null);
    setAudioError(null);
    setIsPlayingAudio(false);
    setAudioTime(0);
    setAudioDuration(0);
    setVideoUrl(null);
    setVideoMeta(null);
    setVideoError(null);
    setVideoBusy(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-lg font-semibold text-white">
            AI Twin Studio
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Define a persona portrait, synthesize studio speech (Gemini 3.8 TTS WAV or ElevenLabs), and animate with Gemini Omni 1.2 Flash—all through authenticated CommandAI server routes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenStitchTab ? (
            <Button size="sm" variant="secondary" onClick={onOpenStitchTab}>
              <Layers className="h-3.5 w-3.5" />
              <span>7. Stitch & Export</span>
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={handleResetAll}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Session</span>
          </Button>
        </div>
      </div>

      {/* 3-Stage Pipeline */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Stage 01: Persona Portrait */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-slate-800 pb-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-400">
                01 Define Persona
              </span>
              {portraitUrl ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : null}
            </div>
            <CardTitle className="mt-1 text-base">Twin Portrait</CardTitle>
            <CardDescription className="text-xs">
              Upload your own photo, capture via webcam, or generate via Gemini image models.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4 pt-4">
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
              {(
                [
                  { id: 'upload', label: 'Upload', icon: Upload },
                  { id: 'webcam', label: 'Webcam', icon: Camera },
                  { id: 'generate', label: 'AI Gen', icon: Wand2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPortraitMode(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    portraitMode === id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {portraitMode === 'upload' ? (
              <div className="space-y-2">
                <Label htmlFor="twin-portrait-file" className="text-xs">
                  Upload portrait (PNG, JPEG, or WebP, max 6 MB)
                </Label>
                <Input
                  id="twin-portrait-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleUploadPortrait(e.target.files?.[0])}
                />
              </div>
            ) : null}

            {portraitMode === 'webcam' ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  {!webcamActive ? (
                    <Button size="sm" variant="secondary" onClick={() => void handleStartWebcam()}>
                      <Camera className="h-3.5 w-3.5" />
                      <span>Start Camera</span>
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" onClick={handleCaptureWebcam}>
                        Capture Frame
                      </Button>
                      <Button size="sm" variant="outline" onClick={stopWebcam}>
                        Stop
                      </Button>
                    </>
                  )}
                </div>
                {webcamActive ? (
                  <video
                    ref={webcamVideoRef}
                    playsInline
                    muted
                    className="mx-auto block aspect-square max-h-[min(45vh,320px)] w-full max-w-[min(100%,45vh,320px)] rounded-lg border border-slate-800 bg-black object-cover"
                  />
                ) : null}
              </div>
            ) : null}

            {portraitMode === 'generate' ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="twin-persona-prompt" className="text-xs">
                    Persona description
                  </Label>
                  <Textarea
                    id="twin-persona-prompt"
                    rows={3}
                    value={personaPrompt}
                    onChange={(e) => setPersonaPrompt(e.target.value)}
                    placeholder="Describe clothing, lighting, framing, expression, and background..."
                    className="text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="twin-img-model" className="text-[11px] text-slate-400">
                      Model
                    </Label>
                    <select
                      id="twin-img-model"
                      value={portraitModel}
                      onChange={(e) => setPortraitModel(e.target.value as TwinImageModel)}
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
                    <Label htmlFor="twin-img-aspect" className="text-[11px] text-slate-400">
                      Aspect
                    </Label>
                    <select
                      id="twin-img-aspect"
                      value={portraitAspect}
                      onChange={(e) => setPortraitAspect(e.target.value as TwinAspect)}
                      className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
                    >
                      <option value="9:16">9:16 Portrait</option>
                      <option value="1:1">1:1 Square</option>
                      <option value="16:9">16:9 Landscape</option>
                    </select>
                  </div>
                </div>
                {portraitModel === 'gemini-nano-banana-3' ? (
                  <div className="space-y-1">
                    <Label htmlFor="twin-img-size" className="text-[11px] text-slate-400">
                      Resolution
                    </Label>
                    <select
                      id="twin-img-size"
                      value={portraitSize}
                      onChange={(e) => setPortraitSize(e.target.value as '1K' | '2K' | '4K')}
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
                  disabled={portraitBusy || personaPrompt.trim().length < 5}
                  onClick={() => void handleGeneratePortrait()}
                  className="w-full"
                >
                  {portraitBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Generating portrait...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>Generate Portrait</span>
                    </>
                  )}
                </Button>
                <p className="text-[11px] text-slate-500">
                  Auto $0 Free uses Cloudflare Workers AI Free (10k Neurons/day) or Pollinations Classic (no key needed). Gemini options require paid billing. Upload/webcam works anytime.
                </p>
              </div>
            ) : null}

            {portraitError ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{portraitError}</span>
              </div>
            ) : null}

            {/* Preview Frame */}
            <div className="mt-auto overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
              {portraitUrl ? (
                <img
                  src={portraitUrl}
                  alt="AI twin portrait preview"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setPortraitMeta((prev) =>
                      prev
                        ? { ...prev, width: img.naturalWidth, height: img.naturalHeight }
                        : prev
                    );
                  }}
                  className="max-h-72 w-full object-contain"
                />
              ) : (
                <div className="flex h-44 flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <ImageIcon className="h-6 w-6 opacity-50" />
                  <span>No portrait loaded yet</span>
                </div>
              )}
              {portraitMeta ? (
                <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-3 py-2 font-mono text-[10px] text-slate-400 tabular-nums">
                  <span className="truncate">{portraitMeta.source}</span>
                  <span className="shrink-0">
                    {portraitMeta.width > 0 ? `${portraitMeta.width}×${portraitMeta.height}` : '—'}
                    {portraitMeta.latencyMs ? ` · ${portraitMeta.latencyMs}ms` : ''}
                  </span>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Stage 02: Neural Speech */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-slate-800 pb-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-400">
                02 Neural Speech
              </span>
              {audioUrl ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : null}
            </div>
            <CardTitle className="mt-1 text-base">Voiceover Track</CardTitle>
            <CardDescription className="text-xs">
              Gemini 3.8 TTS outputs complete WAV audio with all 5 voices and delivery style control.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4 pt-4">
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
              {(
                [
                  { id: 'gemini', label: 'Gemini 3.8', icon: Mic },
                  { id: 'elevenlabs', label: 'ElevenLabs', icon: Volume2 },
                  { id: 'upload', label: 'Upload', icon: Upload },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTtsEngine(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    ttsEngine === id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {ttsEngine !== 'upload' ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="twin-speech-script" className="text-xs">
                      Narration script
                    </Label>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {speechScript.length}/{ttsEngine === 'gemini' ? 4000 : 2500}
                    </span>
                  </div>
                  <Textarea
                    id="twin-speech-script"
                    rows={4}
                    value={speechScript}
                    onChange={(e) => setSpeechScript(e.target.value)}
                    placeholder="Enter the exact words your twin should speak..."
                    className="text-xs"
                  />
                </div>

                {ttsEngine === 'gemini' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="twin-tts-model" className="text-[11px] text-slate-400">
                          TTS Model
                        </Label>
                        <select
                          id="twin-tts-model"
                          value={geminiTtsModel}
                          onChange={(e) => setGeminiTtsModel(e.target.value as TwinTtsModel)}
                          className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
                        >
                          <option value="gemini-3.8-flash-lite-tts">3.8 Flash Lite TTS</option>
                          <option value="gemini-3.8-flash-tts">3.8 Flash TTS</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="twin-tts-lang" className="text-[11px] text-slate-400">
                          Language
                        </Label>
                        <select
                          id="twin-tts-lang"
                          value={speechLanguage}
                          onChange={(e) => setSpeechLanguage(e.target.value)}
                          className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
                        >
                          <option value="en-US">English (US)</option>
                          <option value="en-GB">English (UK)</option>
                          <option value="en-ZA">English (SA)</option>
                          <option value="af-ZA">Afrikaans (SA)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="twin-voice-select" className="text-[11px] text-slate-400">
                        Voice (all 5 studio voices)
                      </Label>
                      <select
                        id="twin-voice-select"
                        value={geminiVoice}
                        onChange={(e) => setGeminiVoice(e.target.value as TwinVoiceId)}
                        className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-100"
                      >
                        {GEMINI_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.id} — {v.tone}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="twin-speech-style" className="text-[11px] text-slate-400">
                        Delivery style direction
                      </Label>
                      <Input
                        id="twin-speech-style"
                        value={speechStyle}
                        onChange={(e) => setSpeechStyle(e.target.value)}
                        placeholder="e.g., Warm, steady pace, gentle emphasis"
                        className="text-xs"
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="twin-el-voice" className="text-[11px] text-slate-400">
                        ElevenLabs voice
                      </Label>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={audioBusy}
                        onClick={() => void handleLoadElevenLabsVoices()}
                      >
                        {elVoicesLoaded ? 'Refresh Voices' : 'Load Voices'}
                      </Button>
                    </div>
                    {elVoicesLoaded ? (
                      <select
                        id="twin-el-voice"
                        value={elVoiceId}
                        onChange={(e) => setElVoiceId(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-100"
                      >
                        {elVoices.map((v) => (
                          <option key={v.voiceId} value={v.voiceId}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Uses ELEVENLABS_API_KEY from Settings &gt; Secrets. Load voices or synthesize with the default voice.
                      </p>
                    )}
                  </div>
                )}

                <Button
                  size="sm"
                  disabled={audioBusy || !speechScript.trim()}
                  onClick={() => void handleGenerateSpeech()}
                  className="w-full"
                >
                  {audioBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Synthesizing audio...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      <span>
                        Generate {ttsEngine === 'gemini' ? 'Gemini WAV Speech' : 'ElevenLabs MP3'}
                      </span>
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="twin-audio-file" className="text-xs">
                  Upload voiceover audio (WAV, MP3, M4A, or OGG)
                </Label>
                <Input
                  id="twin-audio-file"
                  type="file"
                  accept="audio/*"
                  onChange={(e) => handleUploadAudio(e.target.files?.[0])}
                />
              </div>
            )}

            {audioError ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{audioError}</span>
              </div>
            ) : null}

            {/* Real Audio Scrubber */}
            <div className="mt-auto rounded-lg border border-slate-800 bg-slate-950 p-3.5">
              {audioUrl ? (
                <div className="space-y-3">
                  <audio
                    ref={audioRef}
                    src={audioUrl}
                    preload="metadata"
                    onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
                    onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime || 0)}
                    onPlay={() => setIsPlayingAudio(true)}
                    onPause={() => setIsPlayingAudio(false)}
                    onEnded={() => setIsPlayingAudio(false)}
                    className="hidden"
                  />
                  <div className="flex items-center gap-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={toggleAudioPlay}
                      aria-label={isPlayingAudio ? 'Pause speech' : 'Play speech'}
                    >
                      {isPlayingAudio ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <input
                      type="range"
                      aria-label="Audio progress"
                      min={0}
                      max={audioDuration || 1}
                      step={0.05}
                      value={audioTime}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        if (audioRef.current) audioRef.current.currentTime = t;
                        setAudioTime(t);
                      }}
                      className="h-1.5 flex-1 cursor-pointer accent-blue-500"
                    />
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {formatSeconds(audioTime)} / {formatSeconds(audioDuration)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-2 font-mono text-[10px] text-slate-400">
                    <span className="truncate">
                      {audioMeta?.source}
                      {audioMeta?.latencyMs ? ` · ${audioMeta.latencyMs}ms` : ''}
                    </span>
                    <a
                      href={audioUrl}
                      download={`ai-twin-speech.${audioMeta?.ext || 'wav'}`}
                      className="inline-flex shrink-0 items-center gap-1 text-blue-400 hover:text-blue-300"
                    >
                      <Download className="h-3 w-3" />
                      <span>.{audioMeta?.ext || 'wav'}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex h-20 flex-col items-center justify-center gap-1.5 text-xs text-slate-500">
                  <Volume2 className="h-5 w-5 opacity-50" />
                  <span>No voiceover track generated yet</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Stage 03: Animate Twin */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-slate-800 pb-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-400">
                03 Animate Twin
              </span>
              {videoUrl ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : null}
            </div>
            <CardTitle className="mt-1 text-base">Motion Clip</CardTitle>
            <CardDescription className="text-xs">
              Powered by Gemini Omni 1.2 Flash with cancellable generation and synced audio preview.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4 pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="twin-motion-prompt" className="text-xs">
                Animation direction
              </Label>
              <Textarea
                id="twin-motion-prompt"
                rows={3}
                value={motionPrompt}
                onChange={(e) => setMotionPrompt(e.target.value)}
                placeholder="Describe head motion, eye contact, gestures, and camera stability..."
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label htmlFor="twin-vid-aspect" className="text-[11px] text-slate-400">
                  Aspect
                </Label>
                <select
                  id="twin-vid-aspect"
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value as TwinVideoAspect)}
                  className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
                >
                  <option value="9:16">9:16</option>
                  <option value="16:9">16:9</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="twin-vid-res" className="text-[11px] text-slate-400">
                  Resolution
                </Label>
                <select
                  id="twin-vid-res"
                  value={videoResolution}
                  onChange={(e) => setVideoResolution(e.target.value as '720p' | '1080p')}
                  className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-100"
                >
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="twin-vid-dur" className="text-[11px] text-slate-400">
                  Length ({videoDuration}s)
                </Label>
                <Input
                  id="twin-vid-dur"
                  type="number"
                  min={3}
                  max={15}
                  value={videoDuration}
                  onChange={(e) =>
                    setVideoDuration(Math.min(15, Math.max(3, Number(e.target.value) || 6)))
                  }
                  className="h-9 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={videoBusy || !portraitBlob || motionPrompt.trim().length < 3}
                onClick={() => void handleAnimate()}
                className="flex-1"
              >
                {videoBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Animating (up to 2 min)...</span>
                  </>
                ) : (
                  <>
                    <Film className="h-3.5 w-3.5" />
                    <span>Animate Portrait</span>
                  </>
                )}
              </Button>
              {videoBusy ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => animateAbortRef.current?.abort()}
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </Button>
              ) : null}
            </div>

            <p className="text-[11px] text-slate-500">
              Video animation requires a billing-enabled Gemini key. To stitch external clips with your voiceover, music, and captions, download your audio and open 7. Stitch & Export.
            </p>

            {videoError ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{videoError}</span>
              </div>
            ) : null}

            {/* Output Video */}
            <div className="mt-auto overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
              {videoUrl ? (
                <>
                  <video
                    ref={outputVideoRef}
                    src={videoUrl}
                    controls
                    playsInline
                    className="block max-h-[min(45vh,320px)] w-full max-w-full bg-black object-contain"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-3 py-2">
                    <div className="flex items-center gap-2">
                      {audioUrl ? (
                        <Button size="sm" variant="secondary" onClick={handleSyncedPlay}>
                          <Play className="h-3 w-3" />
                          <span>Play with Speech</span>
                        </Button>
                      ) : null}
                      <a
                        href={videoUrl}
                        download={`ai-twin-${videoMeta?.resolution || '720p'}.mp4`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download MP4</span>
                      </a>
                    </div>
                    {videoMeta ? (
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {videoMeta.modelUsed} · {videoMeta.resolution} · {videoMeta.durationLabel}
                        {videoMeta.latencyMs ? ` · ${Math.round(videoMeta.latencyMs / 1000)}s` : ''}
                      </span>
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="flex h-44 flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Film className="h-6 w-6 opacity-50" />
                  <span>Animated clip will appear here</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Live Pipeline Diagnostics Footer (real measured values only) */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 font-mono text-[11px] sm:grid-cols-4">
        <div>
          <p className="text-slate-500">Portrait Source</p>
          <p className="mt-0.5 truncate text-slate-200">
            {portraitMeta ? portraitMeta.source : 'Not loaded'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Voice Track</p>
          <p className="mt-0.5 truncate text-slate-200">
            {audioMeta ? `${audioMeta.mimeType} (${audioMeta.ext.toUpperCase()})` : 'Not loaded'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Animation Output</p>
          <p className="mt-0.5 truncate text-slate-200 tabular-nums">
            {videoMeta
              ? `${videoMeta.aspectRatio} · ${videoMeta.resolution} · ${videoMeta.durationLabel}`
              : 'Not rendered'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Final Assembly</p>
          <p className="mt-0.5 truncate text-slate-200">
            {onOpenStitchTab ? (
              <button
                type="button"
                onClick={onOpenStitchTab}
                className="text-blue-400 hover:underline"
              >
                Mux clip + audio + captions in 7. Stitch
              </button>
            ) : (
              'Use 7. Stitch & Export to mux final MP4/WebM'
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
