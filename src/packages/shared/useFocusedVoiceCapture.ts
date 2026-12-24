import * as React from 'react';

export type VoiceFocusPreset = 'strict' | 'balanced' | 'quiet';

export type VoiceLockState =
  | 'idle'
  | 'calibrating'
  | 'ignoring_chatter'
  | 'locked_on_voice';

export interface VoicePresetConfig {
  label: string;
  snrThreshold: number;
  minRms: number;
  description: string;
}

export const VOICE_FOCUS_PRESETS: Record<VoiceFocusPreset, VoicePresetConfig> = {
  strict: {
    label: 'Strict',
    snrThreshold: 2.6,
    minRms: 0.032,
    description: 'Best for noisy rooms, TV, or nearby chatter',
  },
  balanced: {
    label: 'Balanced',
    snrThreshold: 1.9,
    minRms: 0.02,
    description: 'Recommended everyday voice focus',
  },
  quiet: {
    label: 'Quiet',
    snrThreshold: 1.45,
    minRms: 0.012,
    description: 'For soft speaking in a quiet room',
  },
};

export interface FocusedVoiceMetrics {
  lockState: VoiceLockState;
  voiceLevel: number; // 0..1 normalized speech energy
  noiseFloor: number; // 0..1 normalized room background floor
  chatterRejectedCount: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence?: number };
  }>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/**
 * Shared helper that creates a noise-suppressed speech bandpass audio chain
 * (140 Hz high-pass -> 3600 Hz low-pass) for isolating human voice from rumble/hiss.
 */
export function createSpeechFilterChain(ctx: AudioContext, stream: MediaStream) {
  const source = ctx.createMediaStreamSource(stream);
  const highPass = ctx.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = 140;
  highPass.Q.value = 0.85;

  const lowPass = ctx.createBiquadFilter();
  lowPass.type = 'lowpass';
  lowPass.frequency.value = 3600;
  lowPass.Q.value = 0.7;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -26;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.14;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.65;

  source.connect(highPass);
  highPass.connect(lowPass);
  lowPass.connect(compressor);
  compressor.connect(analyser);

  return {
    source,
    outputNode: compressor,
    analyser,
    disconnect: () => {
      try {
        source.disconnect();
        highPass.disconnect();
        lowPass.disconnect();
        compressor.disconnect();
        analyser.disconnect();
      } catch {
        // Already disconnected
      }
    },
  };
}

export function computeRms(analyser: AnalyserNode, buffer: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buffer);
  let sum = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const sample = (buffer[i] - 128) / 128;
    sum += sample * sample;
  }
  return Math.sqrt(sum / buffer.length);
}

/**
 * Browser voice-command capture hook combining hardware noiseSuppression/echoCancellation,
 * a Web Audio speech bandpass filter + adaptive noise-floor gate, and Web Speech API dictation.
 */
export function useFocusedVoiceCapture(options: {
  preset: VoiceFocusPreset;
  onInterimText?: (text: string) => void;
  onFinalCommand?: (text: string) => void;
}) {
  const [listening, setListening] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [metrics, setMetrics] = React.useState<FocusedVoiceMetrics>({
    lockState: 'idle',
    voiceLevel: 0,
    noiseFloor: 0.01,
    chatterRejectedCount: 0,
  });

  const presetRef = React.useRef(options.preset);
  const onInterimRef = React.useRef(options.onInterimText);
  const onFinalRef = React.useRef(options.onFinalCommand);

  React.useEffect(() => {
    presetRef.current = options.preset;
  }, [options.preset]);
  React.useEffect(() => {
    onInterimRef.current = options.onInterimText;
  }, [options.onInterimText]);
  React.useEffect(() => {
    onFinalRef.current = options.onFinalCommand;
  }, [options.onFinalCommand]);

  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const ctxRef = React.useRef<AudioContext | null>(null);
  const chainRef = React.useRef<ReturnType<typeof createSpeechFilterChain> | null>(null);
  const rafRef = React.useRef<number>(0);
  const voiceLockedRecentlyRef = React.useRef<number>(0);
  const activeRef = React.useRef<boolean>(false);

  const stop = React.useCallback(() => {
    activeRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (chainRef.current) {
      chainRef.current.disconnect();
      chainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setListening(false);
    setMetrics((prev) => ({
      lockState: 'idle',
      voiceLevel: 0,
      noiseFloor: prev.noiseFloor,
      chatterRejectedCount: prev.chatterRejectedCount,
    }));
  }, []);

  const start = React.useCallback(async () => {
    setError(null);
    if (activeRef.current) return;

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      await ctx.resume();
      ctxRef.current = ctx;

      const chain = createSpeechFilterChain(ctx, stream);
      chainRef.current = chain;
      const sampleBuf = new Uint8Array(new ArrayBuffer(chain.analyser.fftSize));

      activeRef.current = true;
      setListening(true);

      const startedAt = performance.now();
      let floor = 0.015;
      let rejected = 0;
      let lastWasChatter = false;
      let lastUiUpdate = 0;

      const monitor = () => {
        if (!activeRef.current || !chainRef.current) return;
        const now = performance.now();
        const rms = computeRms(chainRef.current.analyser, sampleBuf);
        const cfg = VOICE_FOCUS_PRESETS[presetRef.current];

        const calibrating = now - startedAt < 900;
        if (calibrating) {
          floor = floor * 0.8 + rms * 0.2;
        } else if (rms < floor * 1.45) {
          // Track gentle shifts in background ambient chatter
          floor = floor * 0.96 + rms * 0.04;
        }

        const effectiveThreshold = Math.max(cfg.minRms, floor * cfg.snrThreshold);
        const isPrimaryVoice = !calibrating && rms >= effectiveThreshold;

        if (isPrimaryVoice) {
          voiceLockedRecentlyRef.current = Date.now();
          lastWasChatter = false;
        } else if (!calibrating && rms > floor * 1.15 && rms < effectiveThreshold) {
          if (!lastWasChatter) {
            rejected += 1;
            lastWasChatter = true;
          }
        } else {
          lastWasChatter = false;
        }

        if (now - lastUiUpdate > 85) {
          lastUiUpdate = now;
          const level = Math.min(1, rms / Math.max(0.08, effectiveThreshold * 2.2));
          setMetrics({
            lockState: calibrating
              ? 'calibrating'
              : isPrimaryVoice || Date.now() - voiceLockedRecentlyRef.current < 900
                ? 'locked_on_voice'
                : 'ignoring_chatter',
            voiceLevel: level,
            noiseFloor: Math.min(1, floor * 6),
            chatterRejectedCount: rejected,
          });
        }

        rafRef.current = requestAnimationFrame(monitor);
      };
      rafRef.current = requestAnimationFrame(monitor);

      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (ev) => {
          let interim = '';
          let finalChunk = '';
          for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
            const res = ev.results[i];
            const txt = res[0]?.transcript ?? '';
            const confidence = res[0]?.confidence;
            if (res.isFinal) {
              // Accept final phrase only if primary voice was active recently OR high confidence
              const hadDirectVoice = Date.now() - voiceLockedRecentlyRef.current < 2600;
              const highConfidence = confidence === undefined || confidence >= 0.55;
              if (hadDirectVoice && highConfidence) {
                finalChunk += txt;
              } else {
                rejected += 1;
              }
            } else {
              interim += txt;
            }
          }
          if (interim.trim()) {
            onInterimRef.current?.(interim.trim());
          }
          if (finalChunk.trim()) {
            onFinalRef.current?.(finalChunk.trim());
          }
        };
        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setError('Microphone permission denied. Allow mic access in your browser settings.');
            stop();
          } else if (ev.error === 'no-speech') {
            // Normal during quiet pauses — keep listening
          } else if (ev.error) {
            setError(`Voice capture hiccup (${ev.error}). You can still type below.`);
          }
        };
        rec.onend = () => {
          if (activeRef.current) {
            try {
              rec.start();
            } catch {
              stop();
            }
          }
        };
        recognitionRef.current = rec;
        rec.start();
      } else {
        setError(
          'Live noise-filtered meter is active, but your browser does not support built-in dictation. You can type commands below or use Live Voice Director in Video Studio.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to access microphone. Check browser permissions.'
      );
      stop();
    }
  }, [stop]);

  React.useEffect(() => stop, [stop]);

  return {
    listening,
    error,
    metrics,
    start,
    stop,
    supportedDictation: Boolean(getSpeechRecognitionCtor()),
  };
}
