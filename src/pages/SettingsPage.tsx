import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
} from '../packages/ui/components.tsx';
import {
  businessSettingsSchema,
  type BusinessSettingsInput,
} from '../packages/shared/schemas.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { useRouter } from '../packages/shared/router.tsx';
import {
  useDepartmentBriefing,
  type BriefingVoiceMode,
} from '../components/DepartmentBriefingOverlay.tsx';
import {
  DIRECTOR_VOICE_OPTIONS,
  DIRECTOR_VOICE_PROFILES,
  DIRECTOR_VOICE_ROSTER,
  type DirectorVoiceName,
} from '../packages/domains/departmentBriefings.ts';
import { authorizedFetch } from '../packages/database/firebase.ts';
import { cn } from '../packages/ui/utils.ts';

export function SettingsPage() {
  const { settings, authorBooks, saveSettings } = useWorkspace();
  const { navigate } = useRouter();
  const {
    autoEnabled,
    voiceMode,
    voiceOverrides,
    toggleAutoEnabled,
    setVoiceMode,
    setDirectorVoice,
    resetDirectorVoices,
  } = useDepartmentBriefing();

  const [saving, setSaving] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = React.useState<string | null>(null);
  const [previewing, setPreviewing] = React.useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const stopPreview = React.useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPreviewing(null);
    setLoadingPreview(null);
  }, []);

  React.useEffect(() => () => stopPreview(), [stopPreview]);

  const previewWorkerVoice = async (
    directorName: string,
    voiceName: DirectorVoiceName,
    pitch: number,
    rate: number
  ) => {
    if (previewing === directorName || loadingPreview === directorName) {
      stopPreview();
      return;
    }
    stopPreview();
    setVoiceNotice(null);
    const sample = `Hello, this is your ${directorName} reporting for duty.`;

    if (voiceMode === 'studio') {
      setLoadingPreview(directorName);
      try {
        const profile = DIRECTOR_VOICE_PROFILES[directorName];
        const res = await authorizedFetch('/api/v1/ai-twin/generate-speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: sample,
            voice: voiceName,
            style: profile?.speechStyle ?? 'Clear, warm, professional tone',
            language: 'en-US',
            modelId: 'gemini-3.8-flash-lite-tts',
          }),
        });
        const data = (await res.json()) as { audioDataUrl?: string };
        if (!res.ok || !data.audioDataUrl) throw new Error('Studio voice unavailable');
        const audio = new Audio(data.audioDataUrl);
        audioRef.current = audio;
        audio.onplay = () => {
          setLoadingPreview(null);
          setPreviewing(directorName);
        };
        audio.onended = () => setPreviewing(null);
        audio.onerror = () => setPreviewing(null);
        await audio.play();
        return;
      } catch {
        setLoadingPreview(null);
        setVoiceNotice('Studio AI preview unavailable — playing instant browser voice.');
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utt = new SpeechSynthesisUtterance(sample);
      utt.pitch = pitch;
      utt.rate = rate;
      utt.lang = 'en-US';
      utt.onstart = () => setPreviewing(directorName);
      utt.onend = () => setPreviewing(null);
      utt.onerror = () => setPreviewing(null);
      window.speechSynthesis.speak(utt);
    } else {
      setVoiceNotice('Voice preview is unavailable on this browser.');
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BusinessSettingsInput>({
    resolver: zodResolver(businessSettingsSchema),
    defaultValues: {
      businessName: settings.businessName,
      industry: settings.industry,
      website: settings.website,
      brandVoice: settings.brandVoice,
      primaryGoal: settings.primaryGoal,
    },
  });

  React.useEffect(() => {
    reset({
      businessName: settings.businessName,
      industry: settings.industry,
      website: settings.website,
      brandVoice: settings.brandVoice,
      primaryGoal: settings.primaryGoal,
    });
  }, [settings, reset]);

  const onSubmit = async (data: BusinessSettingsInput) => {
    setSaving(true);
    setSavedNotice(false);
    setSaveError(null);
    try {
      await saveSettings(data);
      setSavedNotice(true);
    } catch {
      setSaveError('Failed to save business profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const voiceModeOptions: Array<{
    value: BriefingVoiceMode;
    label: string;
    detail: string;
  }> = [
    {
      value: 'instant',
      label: 'Instant Voice (Free)',
      detail: 'Uses your device voice immediately with zero API latency.',
    },
    {
      value: 'studio',
      label: 'Studio AI Voices',
      detail: 'Uses each worker’s selected neural voice below.',
    },
    {
      value: 'off',
      label: 'Voice Off',
      detail: 'Show briefing text silently when entering departments.',
    },
  ];

  const hasCustomVoices = Object.keys(voiceOverrides).length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Settings
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Configure your Business Profile and choose voices for every department director.
        </p>
      </div>

      {/* Director & Worker Voices */}
      <Card className="max-w-3xl">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Director &amp; Worker Voices</CardTitle>
            <CardDescription className="mt-1">
              Changes save automatically and apply the next time you enter any department.
            </CardDescription>
          </div>
          {hasCustomVoices ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                stopPreview();
                resetDirectorVoices();
                setVoiceNotice('All worker voices reset to defaults.');
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Global Briefing Voice Mode */}
          <div className="space-y-2">
            <Label>Briefing Voice Mode</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {voiceModeOptions.map((opt) => {
                const active = voiceMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      stopPreview();
                      setVoiceMode(opt.value);
                      setVoiceNotice(`Voice mode updated to ${opt.label}.`);
                    }}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left transition cursor-pointer',
                      active
                        ? 'border-sky-400/70 bg-sky-500/12 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700 hover:text-white'
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {opt.value === 'off' ? (
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <Volume2
                          className={cn('h-3.5 w-3.5', active ? 'text-sky-300' : 'text-slate-400')}
                        />
                      )}
                      <span>{opt.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-400">{opt.detail}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-Briefing Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-white">Auto-briefings on department entry</p>
              <p className="text-xs text-slate-400">
                Automatically pop up each director&apos;s live status card when you switch sections.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoEnabled}
              onClick={toggleAutoEnabled}
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition cursor-pointer',
                autoEnabled
                  ? 'border-sky-400/70 bg-sky-500/35'
                  : 'border-slate-700 bg-slate-900'
              )}
            >
              <span
                className={cn(
                  'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform',
                  autoEnabled ? 'translate-x-6' : 'translate-x-1'
                )}
              />
            </button>
          </div>

          {/* Per-Department / Worker Voice Assignments */}
          <div className="space-y-2">
            <Label>Worker Studio AI Voices</Label>
            <div className="divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/55">
              {DIRECTOR_VOICE_ROSTER.map((director) => {
                const selectedVoice = voiceOverrides[director.directorName] ?? director.defaultVoice;
                const isCustom = Boolean(
                  voiceOverrides[director.directorName] &&
                    voiceOverrides[director.directorName] !== director.defaultVoice
                );
                const isPlaying = previewing === director.directorName;
                const isLoading = loadingPreview === director.directorName;
                return (
                  <div
                    key={director.directorName}
                    className="flex flex-col gap-2.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={director.avatarUrl}
                        alt={director.directorName}
                        className="h-9 w-9 shrink-0 rounded-full border border-slate-700 object-cover object-top"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {director.directorName}
                          {isCustom ? (
                            <span className="ml-2 text-[10px] font-medium uppercase tracking-wider text-sky-300">
                              Custom
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-xs text-slate-400">{director.department}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:shrink-0">
                      <select
                        aria-label={`Voice for ${director.directorName}`}
                        value={selectedVoice}
                        onChange={(e) => {
                          const next = e.target.value as DirectorVoiceName;
                          setDirectorVoice(director.directorName, next);
                          setVoiceNotice(`${director.directorName} voice set to ${next}.`);
                        }}
                        className="h-9 min-w-[190px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none sm:flex-none"
                      >
                        {DIRECTOR_VOICE_OPTIONS.map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label} — {v.tone}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          void previewWorkerVoice(
                            director.directorName,
                            selectedVoice,
                            director.speechPitch,
                            director.speechRate
                          )
                        }
                        title={isPlaying ? 'Stop preview' : `Preview ${director.directorName}`}
                        aria-label={isPlaying ? 'Stop preview' : `Preview ${director.directorName}`}
                        className={cn(
                          'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer',
                          isPlaying || isLoading
                            ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                        )}
                      >
                        {isLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isPlaying ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {voiceNotice ? (
            <div className="flex items-center gap-2 text-xs text-sky-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{voiceNotice}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Business Profile</CardTitle>
          <CardDescription>
            Core organization context stored for your workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="businessName">Business Name</Label>
                <Input
                  id="businessName"
                  placeholder="Acme Recovery Coaching"
                  {...register('businessName')}
                />
                {errors.businessName ? (
                  <p className="text-xs text-red-400">{errors.businessName.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="industry">Industry</Label>
                <Input
                  id="industry"
                  placeholder="Health & Performance Coaching"
                  {...register('industry')}
                />
                {errors.industry ? (
                  <p className="text-xs text-red-400">{errors.industry.message}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                placeholder="https://example.com"
                {...register('website')}
              />
              {errors.website ? (
                <p className="text-xs text-red-400">{errors.website.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brandVoice">Brand Voice</Label>
              <Textarea
                id="brandVoice"
                rows={3}
                placeholder="Direct, authoritative, practical, and empathetic without hype."
                {...register('brandVoice')}
              />
              {errors.brandVoice ? (
                <p className="text-xs text-red-400">{errors.brandVoice.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="primaryGoal">Primary Goal</Label>
              <Textarea
                id="primaryGoal"
                rows={3}
                placeholder="Launch flagship coaching cohort and reach $25k MRR within 90 days."
                {...register('primaryGoal')}
              />
              {errors.primaryGoal ? (
                <p className="text-xs text-red-400">{errors.primaryGoal.message}</p>
              ) : null}
            </div>

            {saveError ? <p className="text-xs text-red-400">{saveError}</p> : null}
            {savedNotice ? (
              <div className="flex items-center gap-2 text-xs text-blue-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Business Profile saved.</span>
              </div>
            ) : null}

            <div className="flex justify-end border-t border-slate-800 pt-5">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Business Profile'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="max-w-3xl">
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Author Profile & Book Catalog</CardTitle>
            <CardDescription className="mt-1">
              Melanie Koen · <span className="font-mono tabular-nums">{authorBooks.length}</span>{' '}
              {authorBooks.length === 1 ? 'book' : 'books'} indexed across author-level and venture knowledge bases.
            </CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/knowledge')}>
            <BookOpen className="h-4 w-4" />
            <span>Manage Books</span>
          </Button>
        </CardHeader>
      </Card>
    </div>
  );
}
