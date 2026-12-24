import * as React from 'react';
import {
  ArrowRight,
  Loader2,
  MessageSquareOff,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../packages/auth/AuthContext.tsx';
import { authorizedFetch } from '../packages/database/firebase.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import {
  buildDepartmentBriefing,
  DIRECTOR_VOICE_OPTIONS,
  type DepartmentBriefing,
  type DirectorVoiceName,
} from '../packages/domains/departmentBriefings.ts';
import { Button } from '../packages/ui/components.tsx';
import { cn } from '../packages/ui/utils.ts';

export type BriefingVoiceMode = 'instant' | 'studio' | 'off';

const AUTO_STORAGE_KEY = 'commandai.autoBriefings';
const VOICE_STORAGE_KEY = 'commandai.briefingVoiceMode';
const VOICE_OVERRIDES_KEY = 'commandai.directorVoiceOverrides';
const MAX_AUDIO_CACHE = 15;
const ALLOWED_VOICES = new Set<string>(DIRECTOR_VOICE_OPTIONS.map((v) => v.value));

interface DepartmentBriefingContextValue {
  autoEnabled: boolean;
  voiceMode: BriefingVoiceMode;
  voiceOverrides: Record<string, DirectorVoiceName>;
  activeBriefing: DepartmentBriefing | null;
  currentBriefing: DepartmentBriefing | null;
  replayBriefing: () => void;
  toggleAutoEnabled: () => void;
  setVoiceMode: (mode: BriefingVoiceMode) => void;
  setDirectorVoice: (directorName: string, voice: DirectorVoiceName) => void;
  resetDirectorVoices: () => void;
  dismissBriefing: () => void;
}

const DepartmentBriefingContext = React.createContext<DepartmentBriefingContextValue | null>(
  null
);

export function useDepartmentBriefing(): DepartmentBriefingContextValue {
  const ctx = React.useContext(DepartmentBriefingContext);
  if (!ctx) {
    throw new Error('useDepartmentBriefing must be used inside DepartmentBriefingProvider.');
  }
  return ctx;
}

function readStoredAutoPreference(): boolean {
  try {
    return window.localStorage.getItem(AUTO_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function readStoredVoiceMode(): BriefingVoiceMode {
  try {
    const raw = window.localStorage.getItem(VOICE_STORAGE_KEY);
    if (raw === 'studio' || raw === 'off' || raw === 'instant') return raw;
    return 'instant';
  } catch {
    return 'instant';
  }
}

function readStoredVoiceOverrides(): Record<string, DirectorVoiceName> {
  try {
    const raw = window.localStorage.getItem(VOICE_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, DirectorVoiceName> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'string' && ALLOWED_VOICES.has(val)) {
        clean[key] = val as DirectorVoiceName;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function DepartmentBriefingProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const { route, navigate } = useRouter();
  const workspace = useWorkspace();

  const [autoEnabled, setAutoEnabled] = React.useState<boolean>(() =>
    typeof window !== 'undefined' ? readStoredAutoPreference() : true
  );
  const [voiceMode, setVoiceModeState] = React.useState<BriefingVoiceMode>(() =>
    typeof window !== 'undefined' ? readStoredVoiceMode() : 'instant'
  );
  const [voiceOverrides, setVoiceOverridesState] = React.useState<
    Record<string, DirectorVoiceName>
  >(() => (typeof window !== 'undefined' ? readStoredVoiceOverrides() : {}));
  const [activeBriefing, setActiveBriefing] = React.useState<DepartmentBriefing | null>(null);
  const lastShownRouteRef = React.useRef<string | null>(null);
  const audioCacheRef = React.useRef<Map<string, string>>(new Map());

  const currentBriefing = React.useMemo(() => {
    const built = buildDepartmentBriefing(route, {
      missions: workspace.missions,
      projects: workspace.projects,
      tasks: workspace.tasks,
      approvals: workspace.approvals,
      activityLogs: workspace.activityLogs,
      knowledgeDocs: workspace.knowledgeDocs,
      authorBooks: workspace.authorBooks,
      videoProjects: workspace.videoProjects,
      videoShots: workspace.videoShots,
      videoExportPacks: workspace.videoExportPacks,
      tradingBots: workspace.tradingBots,
      savedPrompts: workspace.savedPrompts,
      contentCalendarItems: workspace.contentCalendarItems,
      aiRuns: workspace.aiRuns,
      settings: workspace.settings,
    });
    if (!built) return null;
    const customVoice = voiceOverrides[built.directorName];
    return customVoice ? { ...built, voiceName: customVoice } : built;
  }, [
    route,
    voiceOverrides,
    workspace.missions,
    workspace.projects,
    workspace.tasks,
    workspace.approvals,
    workspace.activityLogs,
    workspace.knowledgeDocs,
    workspace.authorBooks,
    workspace.videoProjects,
    workspace.videoShots,
    workspace.videoExportPacks,
    workspace.tradingBots,
    workspace.savedPrompts,
    workspace.contentCalendarItems,
    workspace.aiRuns,
    workspace.settings,
  ]);

  // Trigger once per department route visit after auth and workspace data are ready.
  React.useEffect(() => {
    if (!authReady || !user || !currentBriefing) {
      lastShownRouteRef.current = null;
      setActiveBriefing(null);
      return;
    }
    if (workspace.loading) return;
    if (!autoEnabled) {
      lastShownRouteRef.current = route;
      return;
    }
    if (lastShownRouteRef.current === route) return;

    lastShownRouteRef.current = route;
    setActiveBriefing(currentBriefing);
  }, [authReady, user, route, workspace.loading, autoEnabled, currentBriefing]);

  const dismissBriefing = React.useCallback(() => {
    setActiveBriefing(null);
  }, []);

  const replayBriefing = React.useCallback(() => {
    if (currentBriefing) {
      setActiveBriefing(currentBriefing);
    }
  }, [currentBriefing]);

  const persistAuto = React.useCallback((next: boolean) => {
    setAutoEnabled(next);
    try {
      window.localStorage.setItem(AUTO_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
    if (!next) {
      setActiveBriefing(null);
    }
  }, []);

  const setVoiceMode = React.useCallback((mode: BriefingVoiceMode) => {
    setVoiceModeState(mode);
    try {
      window.localStorage.setItem(VOICE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage restrictions.
    }
  }, []);

  const setDirectorVoice = React.useCallback((directorName: string, voice: DirectorVoiceName) => {
    setVoiceOverridesState((prev) => {
      const next = { ...prev, [directorName]: voice };
      try {
        window.localStorage.setItem(VOICE_OVERRIDES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
  }, []);

  const resetDirectorVoices = React.useCallback(() => {
    setVoiceOverridesState({});
    try {
      window.localStorage.removeItem(VOICE_OVERRIDES_KEY);
    } catch {
      // Ignore storage restrictions.
    }
  }, []);

  const toggleAutoEnabled = React.useCallback(() => {
    persistAuto(!autoEnabled);
  }, [autoEnabled, persistAuto]);

  const value = React.useMemo<DepartmentBriefingContextValue>(
    () => ({
      autoEnabled,
      voiceMode,
      voiceOverrides,
      activeBriefing,
      currentBriefing,
      replayBriefing,
      toggleAutoEnabled,
      setVoiceMode,
      setDirectorVoice,
      resetDirectorVoices,
      dismissBriefing,
    }),
    [
      autoEnabled,
      voiceMode,
      voiceOverrides,
      activeBriefing,
      currentBriefing,
      replayBriefing,
      toggleAutoEnabled,
      setVoiceMode,
      setDirectorVoice,
      resetDirectorVoices,
      dismissBriefing,
    ]
  );

  return (
    <DepartmentBriefingContext.Provider value={value}>
      {children}
      {activeBriefing ? (
        <DepartmentBriefingOverlay
          briefing={activeBriefing}
          voiceMode={voiceMode}
          audioCache={audioCacheRef.current}
          onOpenSettings={() => {
            dismissBriefing();
            navigate('/settings');
          }}
          onDismiss={dismissBriefing}
          onDisableAuto={() => persistAuto(false)}
        />
      ) : null}
    </DepartmentBriefingContext.Provider>
  );
}

function speakWithBrowser(
  briefing: DepartmentBriefing,
  onStart: () => void,
  onEnd: () => void,
  onBlocked: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(briefing.bubbleMessage);
    utterance.pitch = briefing.speechPitch;
    utterance.rate = briefing.speechRate;
    utterance.lang = 'en-US';
    utterance.onstart = onStart;
    utterance.onend = onEnd;
    utterance.onerror = (event) => {
      if (event.error === 'not-allowed') {
        onBlocked();
      } else {
        onEnd();
      }
    };
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function DepartmentBriefingOverlay({
  briefing,
  voiceMode,
  audioCache,
  onOpenSettings,
  onDismiss,
  onDisableAuto,
}: {
  briefing: DepartmentBriefing;
  voiceMode: BriefingVoiceMode;
  audioCache: Map<string, string>;
  onOpenSettings?: () => void;
  onDismiss: () => void;
  onDisableAuto: () => void;
}) {
  const [speechState, setSpeechState] = React.useState<'idle' | 'loading' | 'playing' | 'blocked'>(
    'idle'
  );
  const [voiceNote, setVoiceNote] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const hasAutoSpokenRef = React.useRef<string>('');

  const stopSpeech = React.useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState('idle');
  }, []);

  const playStudioAudio = React.useCallback(
    async (dataUrl: string) => {
      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      audio.onplay = () => setSpeechState('playing');
      audio.onended = () => setSpeechState('idle');
      audio.onerror = () => setSpeechState('idle');
      try {
        await audio.play();
      } catch {
        // Browser blocked autoplay until user clicks Listen.
        setSpeechState('blocked');
      }
    },
    []
  );

  const startSpeaking = React.useCallback(
    async (modeOverride?: BriefingVoiceMode) => {
      const activeMode = modeOverride ?? voiceMode;
      stopSpeech();
      setVoiceNote(null);

      if (activeMode === 'off') {
        return;
      }

      if (activeMode === 'instant') {
        const started = speakWithBrowser(
          briefing,
          () => setSpeechState('playing'),
          () => setSpeechState('idle'),
          () => setSpeechState('blocked')
        );
        if (!started) {
          setVoiceNote('Browser voice unavailable on this device.');
        }
        return;
      }

      // Studio AI voice via authenticated server endpoint (Gemini 3.8 TTS), cached in memory.
      const cacheKey = `${briefing.route}::${briefing.voiceName}::${briefing.bubbleMessage}`;
      const cached = audioCache.get(cacheKey);
      if (cached) {
        await playStudioAudio(cached);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setSpeechState('loading');

      try {
        const res = await authorizedFetch('/api/v1/ai-twin/generate-speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: briefing.bubbleMessage.slice(0, 1200),
            voice: briefing.voiceName,
            style: briefing.speechStyle,
            language: 'en-US',
            modelId: 'gemini-3.8-flash-lite-tts',
          }),
        });
        const data = (await res.json()) as { audioDataUrl?: string; error?: string };
        if (controller.signal.aborted) return;
        if (!res.ok || !data.audioDataUrl) {
          throw new Error(data.error || 'Studio voice unavailable.');
        }

        if (audioCache.size >= MAX_AUDIO_CACHE) {
          const oldestKey = audioCache.keys().next().value;
          if (oldestKey) audioCache.delete(oldestKey);
        }
        audioCache.set(cacheKey, data.audioDataUrl);
        await playStudioAudio(data.audioDataUrl);
      } catch {
        if (controller.signal.aborted) return;
        setVoiceNote('Studio voice unavailable — using instant voice instead.');
        speakWithBrowser(
          briefing,
          () => setSpeechState('playing'),
          () => setSpeechState('idle'),
          () => setSpeechState('blocked')
        );
      }
    },
    [audioCache, briefing, playStudioAudio, stopSpeech, voiceMode]
  );

  // Speak automatically once when a briefing opens (unless muted).
  React.useEffect(() => {
    const key = `${briefing.route}::${voiceMode}::${briefing.bubbleMessage}`;
    if (hasAutoSpokenRef.current === key) return;
    hasAutoSpokenRef.current = key;
    if (voiceMode !== 'off') {
      void startSpeaking(voiceMode);
    } else {
      stopSpeech();
    }
  }, [briefing.route, briefing.bubbleMessage, voiceMode, startSpeaking, stopSpeech]);

  // Cleanup speech and keyboard listeners on close/unmount.
  React.useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        stopSpeech();
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('keydown', handleKey);
      stopSpeech();
    };
  }, [onDismiss, stopSpeech]);

  const handleClose = () => {
    stopSpeech();
    onDismiss();
  };

  const handleDisable = () => {
    stopSpeech();
    onDisableAuto();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${briefing.directorName} briefing for ${briefing.department}`}
      onClick={handleClose}
      className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-slate-950/88 p-4 py-8 backdrop-blur-md sm:items-center sm:py-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-briefing-pop relative my-auto w-full max-w-2xl"
      >
        <div className="flex flex-col items-center gap-4 md:flex-row md:items-center md:gap-8">
          {/* Director Portrait */}
          <div className="flex shrink-0 flex-col items-center text-center">
            <div
              className={cn(
                'relative h-24 w-24 overflow-hidden rounded-full border-2 border-slate-800 bg-slate-900 shadow-2xl ring-4 transition-transform sm:h-36 sm:w-36 md:h-44 md:w-44',
                briefing.ringClass,
                speechState === 'playing' ? 'scale-[1.03]' : ''
              )}
            >
              <img
                src={briefing.avatarUrl}
                alt={briefing.directorName}
                className="h-full w-full object-cover object-top"
              />
            </div>
            <p
              className={cn(
                'mt-3 text-[11px] font-semibold uppercase tracking-[0.18em]',
                briefing.accentClass
              )}
            >
              {briefing.department}
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-white">
              {briefing.directorName}
            </h2>
            <p className="text-xs text-slate-400">{briefing.directorRole}</p>
          </div>

          {/* Speech Bubble */}
          <div className="relative flex-1 w-full">
            {/* Desktop left-pointing tail */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rotate-45 border-b border-l border-slate-700 bg-slate-900"
            />
            {/* Mobile up-pointing tail */}
            <div
              aria-hidden="true"
              className="md:hidden absolute -top-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rotate-45 border-l border-t border-slate-700 bg-slate-900"
            />

            <div className="relative overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
              <div className="p-4 sm:p-6 md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Live Status Briefing
                  </p>
                  <div className="flex items-center gap-1.5">
                    {speechState === 'playing' || speechState === 'loading' ? (
                      <button
                        type="button"
                        onClick={stopSpeech}
                        title="Stop reading"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-blue-500/40 bg-blue-950/40 px-2 text-[11px] font-medium text-blue-200 hover:bg-blue-950/60 cursor-pointer"
                      >
                        {speechState === 'loading' ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Square className="h-3 w-3 fill-current" />
                        )}
                        <span>{speechState === 'loading' ? 'Loading...' : 'Stop'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void startSpeaking(voiceMode === 'off' ? 'instant' : voiceMode)
                        }
                        title="Read briefing aloud"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 text-[11px] font-medium text-slate-200 hover:border-slate-600 hover:text-white cursor-pointer"
                      >
                        {voiceMode === 'off' ? (
                          <VolumeX className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                        <span>Listen</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 font-display text-lg font-medium leading-relaxed text-white md:text-xl">
                  &ldquo;{briefing.bubbleMessage}&rdquo;
                </p>

                {speechState === 'blocked' ? (
                  <p className="mt-2 text-xs text-amber-300">
                    Browser paused autoplay—click Listen to hear {briefing.directorName}.
                  </p>
                ) : voiceNote ? (
                  <p className="mt-2 text-xs text-slate-400">{voiceNote}</p>
                ) : null}

                {/* Live Department Stats */}
                <div className="mt-5 grid grid-cols-3 divide-x divide-slate-800 border-t border-slate-800 pt-4">
                  {briefing.stats.map((stat) => (
                    <div key={stat.label} className="px-2 first:pl-0 last:pr-0">
                      <p className="font-mono text-xl font-semibold tabular-nums text-white">
                        {stat.value}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{stat.label}</p>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={handleDisable}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-slate-200 cursor-pointer"
                    >
                      <MessageSquareOff className="h-3.5 w-3.5" />
                      <span>Turn off auto-briefings</span>
                    </button>
                    {onOpenSettings ? (
                      <button
                        type="button"
                        onClick={() => {
                          stopSpeech();
                          onOpenSettings();
                        }}
                        className="text-xs text-slate-400 underline-offset-2 transition-colors hover:text-sky-300 hover:underline cursor-pointer"
                      >
                        Manage voices in Settings
                      </button>
                    ) : null}
                  </div>
                  <Button size="sm" onClick={handleClose}>
                    <span>Enter Department</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-500">
          Click anywhere or press Esc to dismiss
        </p>
      </div>
    </div>
  );
}
