import * as React from 'react';
import {
  AlertCircle,
  AudioLines,
  Download,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Users,
  X,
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
import {
  BUILT_IN_RITUALS,
  DEFAULT_CHORUS_SETTINGS,
  renderChorusMix,
  sanitizeAudioFilename,
  type ChorusSettings,
  type RitualScript,
} from './chorusAudioEngine.ts';

type StudioVoice = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir' | 'Charon';
type TtsModel = 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';

const VOICE_OPTIONS: Array<{ id: StudioVoice; hint: string }> = [
  { id: 'Kore', hint: 'Clear, grounded (Leader default)' },
  { id: 'Puck', hint: 'Warm, expressive (Group default)' },
  { id: 'Zephyr', hint: 'Balanced, calm studio tone' },
  { id: 'Fenrir', hint: 'Deep, steady resonance' },
  { id: 'Charon', hint: 'Rich, reflective authority' },
];

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function ZenChorusTab({ onOpenStitchTab }: { onOpenStitchTab?: () => void }) {
  const [customRituals, setCustomRituals] = React.useState<RitualScript[]>([]);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string>(BUILT_IN_RITUALS[0].id);
  const [showCustomModal, setShowCustomModal] = React.useState(false);

  // New custom ritual form
  const [newTitle, setNewTitle] = React.useState('');
  const [newLeaderLines, setNewLeaderLines] = React.useState('');
  const [newGroupLines, setNewGroupLines] = React.useState('');

  // Voice & TTS settings (Gemini 3.8 TTS via CommandAI server route)
  const [ttsModel, setTtsModel] = React.useState<TtsModel>('gemini-3.8-flash-lite-tts');
  const [leaderVoice, setLeaderVoice] = React.useState<StudioVoice>('Kore');
  const [groupVoice, setGroupVoice] = React.useState<StudioVoice>('Puck');
  const [speechStyle, setSpeechStyle] = React.useState('Calm, unhurried, reflective spoken pace');
  const [language, setLanguage] = React.useState('en-US');

  // Optional offline upload override (works with zero API calls!)
  const [leaderUploadFile, setLeaderUploadFile] = React.useState<File | null>(null);
  const [groupUploadFile, setGroupUploadFile] = React.useState<File | null>(null);

  // Acoustic DSP controls
  const [settings, setSettings] = React.useState<ChorusSettings>(DEFAULT_CHORUS_SETTINGS);

  // Generation & export state
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusLabel, setStatusLabel] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [output, setOutput] = React.useState<{
    wavUrl: string;
    mp3Url: string;
    durationSeconds: number;
    ritualTitle: string;
  } | null>(null);

  const blobUrlsRef = React.useRef<Set<string>>(new Set());
  const abortRef = React.useRef<AbortController | null>(null);

  const registerBlobUrl = React.useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeOutputUrls = React.useCallback(() => {
    for (const u of blobUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    blobUrlsRef.current.clear();
  }, []);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokeOutputUrls();
    };
  }, [revokeOutputUrls]);

  const allRituals = React.useMemo(
    () => [...customRituals, ...BUILT_IN_RITUALS],
    [customRituals]
  );

  const filteredRituals = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allRituals;
    return allRituals.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.leader.some((l) => l.toLowerCase().includes(q)) ||
        r.group.some((g) => g.toLowerCase().includes(q))
    );
  }, [allRituals, searchTerm]);

  const activeRitual = React.useMemo(
    () => allRituals.find((r) => r.id === selectedId) ?? allRituals[0],
    [allRituals, selectedId]
  );

  const synthesizeVoice = async (
    text: string,
    voice: StudioVoice,
    signal: AbortSignal
  ): Promise<ArrayBuffer> => {
    const res = await authorizedFetch('/api/v1/ai-twin/generate-speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        text: text.slice(0, 4000),
        voice,
        style: speechStyle,
        language,
        modelId: ttsModel,
      }),
    });
    const data = (await res.json()) as { audioDataUrl?: string; error?: string };
    if (!res.ok || !data.audioDataUrl) {
      throw new Error(data.error || `Voice synthesis failed for ${voice}.`);
    }
    return dataUrlToArrayBuffer(data.audioDataUrl);
  };

  const handleGenerate = async () => {
    if (!activeRitual) return;
    setErrorMsg(null);
    setBusy(true);
    setProgress(10);
    setStatusLabel('Preparing dual-voice audio session...');

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let leaderBytes: ArrayBuffer;
      if (leaderUploadFile) {
        setStatusLabel(`Loading uploaded leader audio (${leaderUploadFile.name})...`);
        leaderBytes = await leaderUploadFile.arrayBuffer();
      } else {
        setStatusLabel(`Synthesizing Leader voice (${leaderVoice})...`);
        leaderBytes = await synthesizeVoice(
          activeRitual.leader.join(' '),
          leaderVoice,
          controller.signal
        );
      }
      setProgress(45);

      let groupBytes: ArrayBuffer;
      if (groupUploadFile) {
        setStatusLabel(`Loading uploaded group audio (${groupUploadFile.name})...`);
        groupBytes = await groupUploadFile.arrayBuffer();
      } else {
        setStatusLabel(`Synthesizing Group base voice (${groupVoice})...`);
        groupBytes = await synthesizeVoice(
          activeRitual.group.join(' '),
          groupVoice,
          controller.signal
        );
      }
      setProgress(75);
      setStatusLabel('Rendering 3-voice stereo chorus, dynamics compression, WAV & MP3...');

      const rendered = await renderChorusMix({
        leaderBytes,
        groupBytes,
        settings,
      });

      if (controller.signal.aborted) return;

      revokeOutputUrls();
      const wavUrl = registerBlobUrl(rendered.wavBlob);
      const mp3Url = registerBlobUrl(rendered.mp3Blob);
      setOutput({
        wavUrl,
        mp3Url,
        durationSeconds: rendered.durationSeconds,
        ritualTitle: activeRitual.title,
      });
      setProgress(100);
      setStatusLabel('Ritual track ready for playback and WAV / MP3 export.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusLabel('Generation cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to generate ritual audio.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setBusy(false);
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    revokeOutputUrls();
    setOutput(null);
    setProgress(0);
    setStatusLabel('');
    setErrorMsg(null);
    setSettings(DEFAULT_CHORUS_SETTINGS);
    setLeaderUploadFile(null);
    setGroupUploadFile(null);
  };

  const handleCreateCustomRitual = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    const leader = newLeaderLines
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const group = newGroupLines
      .split('\n')
      .map((g) => g.trim())
      .filter(Boolean);
    if (!title || leader.length === 0 || group.length === 0) return;
    const item: RitualScript = {
      id: `custom-${Date.now()}`,
      title,
      leader,
      group,
      isCustom: true,
    };
    setCustomRituals((prev) => [item, ...prev]);
    setSelectedId(item.id);
    setNewTitle('');
    setNewLeaderLines('');
    setNewGroupLines('');
    setShowCustomModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-lg font-semibold text-white">
            Chorus & Audio Lab
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Generate call-and-response leader + stereo 3-voice group chorus tracks with Gemini 3.8 TTS (or your own uploaded tracks), full acoustic DSP controls, and lossless WAV + 128 kbps MP3 export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setShowCustomModal(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>Custom Ritual</span>
          </Button>
          {onOpenStitchTab ? (
            <Button size="sm" variant="secondary" onClick={onOpenStitchTab}>
              <AudioLines className="h-3.5 w-3.5" />
              <span>7. Stitch & Export</span>
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={handleReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Searchable Ritual Catalog (12 built-in + custom) */}
        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader className="border-b border-slate-800 pb-4">
            <CardTitle className="text-sm">Ritual Library ({allRituals.length})</CardTitle>
            <CardDescription className="text-xs">
              12 paradoxical call-and-response starter scripts plus your custom rituals.
            </CardDescription>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search titles or lines..."
                className="h-9 pl-8 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="max-h-[540px] space-y-2 overflow-y-auto pt-4">
            {filteredRituals.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <p>No rituals match &ldquo;{searchTerm}&rdquo;.</p>
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="mt-2 text-blue-400 hover:underline"
                >
                  Clear filter
                </button>
              </div>
            ) : (
              filteredRituals.map((ritual) => {
                const active = activeRitual?.id === ritual.id;
                return (
                  <button
                    key={ritual.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(ritual.id);
                      setErrorMsg(null);
                    }}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-600/15'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-white">{ritual.title}</p>
                      {ritual.isCustom ? (
                        <button
                          type="button"
                          aria-label={`Delete ${ritual.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCustomRituals((prev) => prev.filter((r) => r.id !== ritual.id));
                          }}
                          className="rounded p-0.5 text-slate-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">
                      Leader: {ritual.leader[0]}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-emerald-300/80">
                      Group: {ritual.group[0]}
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Right: Script Preview, Voice Casting, Acoustic DSP & Export */}
        <div className="space-y-5 xl:col-span-8">
          {activeRitual ? (
            <Card>
              <CardHeader className="border-b border-slate-800 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-blue-400">
                      Active Script · {activeRitual.leader.length} Leader / {activeRitual.group.length} Group Lines
                    </span>
                    <CardTitle className="mt-1 text-base">{activeRitual.title}</CardTitle>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
                    <span>WAV (24 kHz 16-bit)</span>
                    <span>·</span>
                    <span>MP3 (128 kbps)</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-300">
                      <Mic className="h-3.5 w-3.5" />
                      Leader Lines
                    </span>
                    <label className="cursor-pointer inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-white">
                      <Upload className="h-3 w-3" />
                      <span>{leaderUploadFile ? 'Replace WAV/MP3' : 'Upload own'}</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          setLeaderUploadFile(e.target.files?.[0] ?? null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {leaderUploadFile ? (
                    <div className="flex items-center justify-between rounded bg-blue-950/40 px-2.5 py-1.5 text-[11px] text-blue-200">
                      <span className="truncate">{leaderUploadFile.name}</span>
                      <button
                        type="button"
                        onClick={() => setLeaderUploadFile(null)}
                        className="ml-2 text-slate-400 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}
                  <ul className="space-y-1 text-xs leading-relaxed text-slate-300">
                    {activeRitual.leader.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                      <Users className="h-3.5 w-3.5" />
                      Group Chorus Response
                    </span>
                    <label className="cursor-pointer inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-white">
                      <Upload className="h-3 w-3" />
                      <span>{groupUploadFile ? 'Replace WAV/MP3' : 'Upload own'}</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          setGroupUploadFile(e.target.files?.[0] ?? null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {groupUploadFile ? (
                    <div className="flex items-center justify-between rounded bg-emerald-950/40 px-2.5 py-1.5 text-[11px] text-emerald-200">
                      <span className="truncate">{groupUploadFile.name}</span>
                      <button
                        type="button"
                        onClick={() => setGroupUploadFile(null)}
                        className="ml-2 text-slate-400 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}
                  <ul className="space-y-1 text-xs leading-relaxed text-slate-300">
                    {activeRitual.group.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Voice Casting + Acoustic DSP Panel */}
          <Card>
            <CardHeader className="border-b border-slate-800 pb-4">
              <CardTitle className="flex items-center gap-2 text-sm">
                <SlidersHorizontal className="h-4 w-4 text-blue-400" />
                <span>Voice Casting & Stereo Chorus Acoustic Controls</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Synthesizes via Gemini 3.8 TTS on the server. Chorus doubles hold full level across the entire group response and decay smoothly afterward.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="zc-leader-voice" className="text-[11px] text-slate-400">
                    Leader Voice
                  </Label>
                  <select
                    id="zc-leader-voice"
                    value={leaderVoice}
                    disabled={busy}
                    onChange={(e) => setLeaderVoice(e.target.value as StudioVoice)}
                    className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-100"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} — {v.hint}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="zc-group-voice" className="text-[11px] text-slate-400">
                    Group Base Voice
                  </Label>
                  <select
                    id="zc-group-voice"
                    value={groupVoice}
                    disabled={busy}
                    onChange={(e) => setGroupVoice(e.target.value as StudioVoice)}
                    className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-100"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} — {v.hint}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="zc-tts-model" className="text-[11px] text-slate-400">
                    TTS Model
                  </Label>
                  <select
                    id="zc-tts-model"
                    value={ttsModel}
                    disabled={busy}
                    onChange={(e) => setTtsModel(e.target.value as TtsModel)}
                    className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-100"
                  >
                    <option value="gemini-3.8-flash-lite-tts">3.8 Flash Lite TTS</option>
                    <option value="gemini-3.8-flash-tts">3.8 Flash TTS</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="zc-lang" className="text-[11px] text-slate-400">
                    Language
                  </Label>
                  <select
                    id="zc-lang"
                    value={language}
                    disabled={busy}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-100"
                  >
                    <option value="en-US">English (US)</option>
                    <option value="en-GB">English (UK)</option>
                    <option value="en-ZA">English (SA)</option>
                    <option value="af-ZA">Afrikaans (SA)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="zc-style" className="text-[11px] text-slate-400">
                  Delivery tone
                </Label>
                <Input
                  id="zc-style"
                  value={speechStyle}
                  disabled={busy}
                  onChange={(e) => setSpeechStyle(e.target.value)}
                  className="text-xs"
                />
              </div>

              {/* 6 Acoustic Sliders + Pause Control */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Leader Pitch</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {(settings.leaderPitch / 100).toFixed(0)} ST
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1200}
                    max={1200}
                    step={100}
                    disabled={busy}
                    value={settings.leaderPitch}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderPitch: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Group Pitch</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {(settings.groupPitch / 100).toFixed(0)} ST
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1200}
                    max={1200}
                    step={100}
                    disabled={busy}
                    value={settings.groupPitch}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, groupPitch: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Chorus Intensity</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {settings.chorusIntensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={busy}
                    value={settings.chorusIntensity}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, chorusIntensity: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Stereo Width</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {settings.stereoSpread}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={busy}
                    value={settings.stereoSpread}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, stereoSpread: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Voice Variation</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {settings.voiceVariation}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={busy}
                    value={settings.voiceVariation}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, voiceVariation: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Chorus Decay Tail</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {settings.chorusDecay.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={2.0}
                    step={0.1}
                    disabled={busy}
                    value={settings.chorusDecay}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, chorusDecay: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>

                <label className="space-y-1.5 text-xs sm:col-span-2 lg:col-span-3">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Pause Between Leader &amp; Group</span>
                    <span className="font-mono text-[11px] text-blue-300 tabular-nums">
                      {settings.pauseSeconds.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={4.0}
                    step={0.1}
                    disabled={busy}
                    value={settings.pauseSeconds}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, pauseSeconds: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>
              </div>

              {/* Generate Action & Progress */}
              <div className="flex flex-wrap items-center gap-3">
                <Button disabled={busy || !activeRitual} onClick={() => void handleGenerate()}>
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Rendering Ritual Audio ({progress}%)...</span>
                    </>
                  ) : (
                    <>
                      <AudioLines className="h-4 w-4" />
                      <span>Generate Ritual Audio</span>
                    </>
                  )}
                </Button>
                {busy ? (
                  <Button variant="outline" onClick={() => abortRef.current?.abort()}>
                    <Square className="h-3.5 w-3.5" />
                    <span>Cancel</span>
                  </Button>
                ) : null}
                {statusLabel && !errorMsg ? (
                  <span className="text-xs text-slate-400">{statusLabel}</span>
                ) : null}
              </div>

              {busy ? (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-[#2563EB] transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              ) : null}

              {errorMsg ? (
                <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              {/* Rendered Player & Dual WAV/MP3 Export */}
              {output ? (
                <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-emerald-300">
                      Mastered: {output.ritualTitle} ({formatDuration(output.durationSeconds)})
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={output.wavUrl}
                        download={sanitizeAudioFilename(output.ritualTitle, 'wav')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-900/40 px-3 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-800/50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download WAV</span>
                      </a>
                      <a
                        href={output.mp3Url}
                        download={sanitizeAudioFilename(output.ritualTitle, 'mp3')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download MP3</span>
                      </a>
                    </div>
                  </div>
                  <audio controls src={output.wavUrl} className="w-full" />
                  <p className="text-[11px] text-slate-400">
                    Tip: Download the WAV or MP3 and drop it into 7. Stitch &amp; Export as your voiceover track to pair with visuals, music, and captions.
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Custom Ritual Composer Modal */}
      {showCustomModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setShowCustomModal(false)}
            aria-hidden="true"
          />
          <Card className="relative z-10 w-full max-w-xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 pb-4">
              <CardTitle className="text-base">Create Custom Call-and-Response Ritual</CardTitle>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowCustomModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateCustomRitual} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="zc-new-title" className="text-xs">
                    Ritual Title
                  </Label>
                  <Input
                    id="zc-new-title"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g., Morning Grounding – Steady Breath"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="zc-new-leader" className="text-xs">
                    Leader Lines (one per line)
                  </Label>
                  <Textarea
                    id="zc-new-leader"
                    required
                    rows={4}
                    value={newLeaderLines}
                    onChange={(e) => setNewLeaderLines(e.target.value)}
                    placeholder={'Take one slow breath.\nNotice your feet on the floor.'}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="zc-new-group" className="text-xs">
                    Group Chorus Lines (one per line)
                  </Label>
                  <Textarea
                    id="zc-new-group"
                    required
                    rows={4}
                    value={newGroupLines}
                    onChange={(e) => setNewGroupLines(e.target.value)}
                    placeholder={'We arrive right here.\nWe begin again in peace.'}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setShowCustomModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Add Ritual</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
