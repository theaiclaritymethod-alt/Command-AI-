import * as React from 'react';
import {
  AlertCircle,
  Brain,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { auth, authorizedFetch } from '../../packages/database/firebase.ts';
import { VoiceFocusBanner } from '../voice/VoiceFocusBanner.tsx';
import {
  VOICE_FOCUS_PRESETS,
  computeRms,
  createSpeechFilterChain,
  type FocusedVoiceMetrics,
  type VoiceFocusPreset,
} from '../../packages/shared/useFocusedVoiceCapture.ts';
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

type CopilotMode = 'chat' | 'live';
type LiveVoiceName = 'Zephyr' | 'Kore' | 'Fenrir' | 'Puck' | 'Charon';

interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  thoughtSummary?: string;
  deepThinking?: boolean;
  hasAttachment?: boolean;
}

interface TranscriptLine {
  id: string;
  speaker: 'You' | 'Director';
  text: string;
}

const LIVE_VOICES: LiveVoiceName[] = ['Zephyr', 'Kore', 'Fenrir', 'Puck', 'Charon'];

// Modern AudioWorklet processor source to replace deprecated ScriptProcessorNode
const PCM_WORKLET_CODE = `
class Pcm16CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = [];
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this.buffer.push(Math.max(-1, Math.min(1, input[i])));
    }
    if (this.buffer.length >= 2048) {
      const chunk = new Int16Array(this.buffer.length);
      for (let i = 0; i < this.buffer.length; i++) {
        chunk[i] = this.buffer[i] * 32767;
      }
      this.port.postMessage(chunk.buffer, [chunk.buffer]);
      this.buffer = [];
    }
    return true;
  }
}
registerProcessor('pcm16-capture', Pcm16CaptureProcessor);
`;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read attachment.'));
    reader.readAsDataURL(blob);
  });
}

function downloadText(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CreativeCopilotTab({ projectContext = '' }: { projectContext?: string }) {
  const [mode, setMode] = React.useState<CopilotMode>('chat');

  // --- Script Doctor Chat State ---
  const [messages, setMessages] = React.useState<ChatTurn[]>([]);
  const [chatInput, setChatInput] = React.useState('');
  const [deepThinking, setDeepThinking] = React.useState(false);
  const [chatBusy, setChatBusy] = React.useState(false);
  const [chatError, setChatError] = React.useState<string | null>(null);
  const [attachmentFile, setAttachmentFile] = React.useState<File | null>(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = React.useState<string | null>(null);
  const attachmentUrlRef = React.useRef<string | null>(null);

  const clearAttachment = React.useCallback(() => {
    if (attachmentUrlRef.current) {
      URL.revokeObjectURL(attachmentUrlRef.current);
      attachmentUrlRef.current = null;
    }
    setAttachmentFile(null);
    setAttachmentPreviewUrl(null);
  }, []);

  // --- Live Voice Director State ---
  const [liveVoice, setLiveVoice] = React.useState<LiveVoiceName>('Zephyr');
  const [liveBrief, setLiveBrief] = React.useState(projectContext);
  const [liveStatus, setLiveStatus] = React.useState<'idle' | 'connecting' | 'active'>('idle');
  const [liveError, setLiveError] = React.useState<string | null>(null);
  const [transcript, setTranscript] = React.useState<TranscriptLine[]>([]);
  const [liveTextInput, setLiveTextInput] = React.useState('');
  const [copiedTranscript, setCopiedTranscript] = React.useState(false);
  const [voicePreset, setVoicePreset] = React.useState<VoiceFocusPreset>('balanced');
  const voicePresetRef = React.useRef<VoiceFocusPreset>('balanced');
  const [voiceMetrics, setVoiceMetrics] = React.useState<FocusedVoiceMetrics>({
    lockState: 'idle',
    voiceLevel: 0,
    noiseFloor: 0.01,
    chatterRejectedCount: 0,
  });

  React.useEffect(() => {
    voicePresetRef.current = voicePreset;
  }, [voicePreset]);

  const wsRef = React.useRef<WebSocket | null>(null);
  const micStreamRef = React.useRef<MediaStream | null>(null);
  const inputCtxRef = React.useRef<AudioContext | null>(null);
  const outputCtxRef = React.useRef<AudioContext | null>(null);
  const workletUrlRef = React.useRef<string | null>(null);
  const nextPlayTimeRef = React.useRef<number>(0);
  const playingSourcesRef = React.useRef<Set<AudioBufferSourceNode>>(new Set());
  const filterChainRef = React.useRef<ReturnType<typeof createSpeechFilterChain> | null>(null);
  const monitorRafRef = React.useRef<number>(0);

  const stopScheduledAudio = React.useCallback(() => {
    for (const src of playingSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already-ended nodes
      }
    }
    playingSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextPlayTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }
  }, []);

  const stopLiveSession = React.useCallback(() => {
    stopScheduledAudio();
    if (monitorRafRef.current) {
      cancelAnimationFrame(monitorRafRef.current);
      monitorRafRef.current = 0;
    }
    if (filterChainRef.current) {
      filterChainRef.current.disconnect();
      filterChainRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'close' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (workletUrlRef.current) {
      URL.revokeObjectURL(workletUrlRef.current);
      workletUrlRef.current = null;
    }
    setLiveStatus('idle');
    setVoiceMetrics({
      lockState: 'idle',
      voiceLevel: 0,
      noiseFloor: 0.01,
      chatterRejectedCount: 0,
    });
  }, [stopScheduledAudio]);

  // Cleanup everything on unmount
  React.useEffect(() => {
    return () => {
      clearAttachment();
      stopLiveSession();
    };
  }, [clearAttachment, stopLiveSession]);

  const handleAttachImage = (file: File | undefined) => {
    if (!file) return;
    setChatError(null);
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowed.has(file.type)) {
      setChatError('Only PNG, JPEG, or WebP images can be attached.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setChatError('Attached image must be 6 MB or smaller.');
      return;
    }
    clearAttachment();
    const url = URL.createObjectURL(file);
    attachmentUrlRef.current = url;
    setAttachmentFile(file);
    setAttachmentPreviewUrl(url);
  };

  const handleSendChat = async () => {
    const trimmed = chatInput.trim();
    if (!trimmed || chatBusy) return;
    setChatError(null);
    setChatBusy(true);

    const pendingFile = attachmentFile;
    const historyPayload = messages.map((m) => ({ role: m.role, text: m.text }));
    const userMsg: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      hasAttachment: Boolean(pendingFile),
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    clearAttachment();

    try {
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;
      if (pendingFile) {
        imageBase64 = await blobToBase64(pendingFile);
        imageMimeType = pendingFile.type || 'image/png';
      }

      const res = await authorizedFetch('/api/v1/creative-studio/assistant-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: historyPayload,
          prompt: trimmed,
          deepThinking,
          imageBase64,
          imageMimeType,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        thoughtSummary?: string;
        thinkingLevel?: string;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Assistant request failed.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply!,
          thoughtSummary: data.thoughtSummary || undefined,
          deepThinking: data.thinkingLevel === 'high',
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setChatBusy(false);
    }
  };

  const handleStartLive = async () => {
    setLiveError(null);
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setLiveError('Please sign in first to start a Live Voice Director session.');
      return;
    }

    setLiveStatus('connecting');
    try {
      const idToken = await currentUser.getIdToken();
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      await inputCtx.resume();
      await outputCtx.resume();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      micStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/api/v1/live-director`);
      wsRef.current = ws;

      const appendTranscript = (speaker: 'You' | 'Director', chunk: string) => {
        if (!chunk) return;
        setTranscript((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.speaker === speaker && last.text.length < 1500) {
            return [...prev.slice(0, -1), { ...last, text: `${last.text}${chunk}` }];
          }
          return [...prev, { id: `${Date.now()}-${Math.random()}`, speaker, text: chunk }];
        });
      };

      const startMicStreaming = async () => {
        // Route through speech bandpass filter + dynamics compressor + noise gate
        const chain = createSpeechFilterChain(inputCtx, stream);
        filterChainRef.current = chain;
        const gateGain = inputCtx.createGain();
        gateGain.gain.value = 1;
        chain.outputNode.connect(gateGain);

        // Adaptive room-noise floor monitor + live chatter gate
        const sampleBuf = new Uint8Array(new ArrayBuffer(chain.analyser.fftSize));
        const startedAt = performance.now();
        let floor = 0.015;
        let rejected = 0;
        let lastWasChatter = false;
        let lastUiUpdate = 0;
        let voiceHoldUntil = 0;

        const monitor = () => {
          if (!filterChainRef.current || ws.readyState === WebSocket.CLOSED) return;
          const now = performance.now();
          const rms = computeRms(chain.analyser, sampleBuf);
          const cfg = VOICE_FOCUS_PRESETS[voicePresetRef.current];
          const calibrating = now - startedAt < 900;

          if (calibrating) {
            floor = floor * 0.8 + rms * 0.2;
          } else if (rms < floor * 1.45) {
            floor = floor * 0.96 + rms * 0.04;
          }

          const effectiveThreshold = Math.max(cfg.minRms, floor * cfg.snrThreshold);
          const isVoice = !calibrating && rms >= effectiveThreshold;
          if (isVoice) {
            voiceHoldUntil = now + 700;
            lastWasChatter = false;
          } else if (!calibrating && rms > floor * 1.15 && rms < effectiveThreshold) {
            if (!lastWasChatter) {
              rejected += 1;
              lastWasChatter = true;
            }
          } else {
            lastWasChatter = false;
          }

          // Smoothly attenuate background chatter while passing direct voice at full clarity
          const targetGain = isVoice || now < voiceHoldUntil ? 1.0 : 0.14;
          gateGain.gain.setTargetAtTime(targetGain, inputCtx.currentTime, isVoice ? 0.015 : 0.08);

          if (now - lastUiUpdate > 90) {
            lastUiUpdate = now;
            setVoiceMetrics({
              lockState: calibrating
                ? 'calibrating'
                : isVoice || now < voiceHoldUntil
                  ? 'locked_on_voice'
                  : 'ignoring_chatter',
              voiceLevel: Math.min(1, rms / Math.max(0.08, effectiveThreshold * 2.2)),
              noiseFloor: Math.min(1, floor * 6),
              chatterRejectedCount: rejected,
            });
          }
          monitorRafRef.current = requestAnimationFrame(monitor);
        };
        monitorRafRef.current = requestAnimationFrame(monitor);

        if (inputCtx.audioWorklet) {
          const workletBlob = new Blob([PCM_WORKLET_CODE], { type: 'application/javascript' });
          const workletUrl = URL.createObjectURL(workletBlob);
          workletUrlRef.current = workletUrl;
          await inputCtx.audioWorklet.addModule(workletUrl);
          const node = new AudioWorkletNode(inputCtx, 'pcm16-capture');
          node.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'audio',
                  data: bytesToBase64(new Uint8Array(ev.data)),
                })
              );
            }
          };
          gateGain.connect(node);
          node.connect(inputCtx.destination);
        } else {
          // Graceful fallback for environments without AudioWorklet
          const fallback = inputCtx.createScriptProcessor(4096, 1, 1);
          fallback.onaudioprocess = (ev) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const samples = ev.inputBuffer.getChannelData(0);
            const pcm = new Int16Array(samples.length);
            for (let i = 0; i < samples.length; i += 1) {
              pcm[i] = Math.max(-1, Math.min(1, samples[i])) * 32767;
            }
            ws.send(
              JSON.stringify({
                type: 'audio',
                data: bytesToBase64(new Uint8Array(pcm.buffer)),
              })
            );
          };
          gateGain.connect(fallback);
          fallback.connect(inputCtx.destination);
        }
      };

      ws.onopen = () => {
        // Send Firebase ID token inside first message (never in URL query string)
        ws.send(
          JSON.stringify({
            type: 'auth',
            idToken,
            voiceName: liveVoice,
            systemInstruction: liveBrief.trim().slice(0, 2000),
          })
        );
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (msg.type === 'ready') {
          setLiveStatus('active');
          await startMicStreaming().catch((err) => {
            setLiveError(err instanceof Error ? err.message : 'Microphone stream failed.');
          });
        } else if (msg.type === 'audio' && typeof msg.data === 'string' && outputCtxRef.current) {
          const raw = base64ToBytes(msg.data);
          const int16 = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 2));
          const audioBuffer = outputCtxRef.current.createBuffer(1, int16.length, 24000);
          const channel = audioBuffer.getChannelData(0);
          for (let i = 0; i < int16.length; i += 1) {
            channel[i] = int16[i] / 32768;
          }
          const src = outputCtxRef.current.createBufferSource();
          src.buffer = audioBuffer;
          src.connect(outputCtxRef.current.destination);
          const startAt = Math.max(nextPlayTimeRef.current, outputCtxRef.current.currentTime);
          src.start(startAt);
          nextPlayTimeRef.current = startAt + audioBuffer.duration;
          playingSourcesRef.current.add(src);
          src.onended = () => {
            playingSourcesRef.current.delete(src);
          };
        } else if (msg.type === 'interrupted') {
          stopScheduledAudio();
        } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
          appendTranscript('You', msg.text);
        } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
          appendTranscript('Director', msg.text);
        } else if (msg.type === 'error' && typeof msg.message === 'string') {
          setLiveError(msg.message);
        } else if (msg.type === 'closed') {
          stopLiveSession();
        }
      };

      ws.onerror = () => {
        setLiveError('Live Voice Director connection error. Please try again.');
        stopLiveSession();
      };

      ws.onclose = () => {
        stopLiveSession();
      };
    } catch (err) {
      setLiveError(
        err instanceof Error ? err.message : 'Microphone permission or Live API unavailable.'
      );
      stopLiveSession();
    }
  };

  const handleSendLiveText = () => {
    const trimmed = liveTextInput.trim();
    if (!trimmed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
    setTranscript((prev) => [...prev, { id: `t-${Date.now()}`, speaker: 'You', text: trimmed }]);
    setLiveTextInput('');
  };

  const handleCopyTranscript = async () => {
    const body = transcript.map((t) => `${t.speaker}: ${t.text}`).join('\n');
    if (!body) return;
    await navigator.clipboard.writeText(body);
    setCopiedTranscript(true);
    setTimeout(() => setCopiedTranscript(false), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div>
          <h3 className="font-display text-base font-semibold text-white">
            Creative Co-Pilot & Live Voice Director
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Multimodal Script Doctor chat (private stateless mode, no server retention) and real-time Gemini 4 Live voice brainstorming with full transcript.
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'chat' ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Script Doctor Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'live' ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>Live Voice Director</span>
          </button>
        </div>
      </div>

      {mode === 'chat' ? (
        <Card className="flex flex-col">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-slate-800 pb-3">
            <div>
              <CardTitle className="text-sm">Script Doctor Co-Pilot (gemini-helium)</CardTitle>
              <CardDescription className="text-xs">
                Upload a storyboard frame or screenshot for critique and toggle Deep Thought reasoning when refining complex hooks or story arcs.
              </CardDescription>
            </div>
            {messages.length > 0 ? (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    downloadText(
                      messages.map((m) => `${m.role === 'user' ? 'You' : 'Script Doctor'}: ${m.text}`).join('\n\n'),
                      'script-doctor-notes.txt'
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export</span>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setMessages([])}>
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </Button>
              </div>
            ) : null}
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            <div className="min-h-[300px] max-h-[460px] space-y-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              {messages.length === 0 ? (
                <div className="flex h-60 flex-col items-center justify-center gap-2 text-center text-xs text-slate-500">
                  <Brain className="h-7 w-7 opacity-40" />
                  <p>Ask to tighten a hook, rewrite dialogue, check continuity, or attach a frame for feedback.</p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#2563EB] text-white'
                          : 'border border-slate-800 bg-slate-900 text-slate-200'
                      }`}
                    >
                      {msg.hasAttachment ? (
                        <p className="mb-1 text-[10px] opacity-80">[Image attached]</p>
                      ) : null}
                      {msg.deepThinking ? (
                        <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-blue-300">
                          Deep Thought Mode
                        </p>
                      ) : null}
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.thoughtSummary ? (
                        <details className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                          <summary className="cursor-pointer font-medium">Reasoning summary</summary>
                          <p className="mt-1 whitespace-pre-wrap">{msg.thoughtSummary}</p>
                        </details>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
              {chatBusy ? (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{deepThinking ? 'Thinking deeply...' : 'Drafting notes...'}</span>
                </div>
              ) : null}
            </div>

            {chatError ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{chatError}</span>
              </div>
            ) : null}

            {attachmentPreviewUrl ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2">
                <img
                  src={attachmentPreviewUrl}
                  alt="Attached frame preview"
                  className="h-12 w-12 rounded object-cover"
                />
                <span className="max-w-[200px] truncate text-xs text-slate-300">
                  {attachmentFile?.name}
                </span>
                <button
                  type="button"
                  aria-label="Remove attachment"
                  onClick={clearAttachment}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5">
                <Textarea
                  rows={2}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendChat();
                    }
                  }}
                  placeholder="Ask Script Doctor for hook ideas, pacing edits, or frame critique..."
                  className="text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => document.getElementById('copilot-img-input')?.click()}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Frame</span>
                </Button>
                <input
                  id="copilot-img-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handleAttachImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <Button
                  size="sm"
                  variant={deepThinking ? 'secondary' : 'outline'}
                  onClick={() => setDeepThinking((v) => !v)}
                >
                  <Brain className="h-3.5 w-3.5" />
                  <span>{deepThinking ? 'Deep: On' : 'Deep: Off'}</span>
                </Button>
                <Button
                  size="sm"
                  disabled={chatBusy || !chatInput.trim()}
                  onClick={() => void handleSendChat()}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="border-b border-slate-800 pb-4">
              <CardTitle className="text-sm">Live Session Control (gemini-4-live)</CardTitle>
              <CardDescription className="text-xs">
                Real-time two-way spoken brainstorming using modern AudioWorklet capture and gapless 24 kHz playback. You can interrupt the director naturally mid-sentence.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <Label htmlFor="live-voice-select" className="text-xs">
                  Director Voice
                </Label>
                <select
                  id="live-voice-select"
                  disabled={liveStatus !== 'idle'}
                  value={liveVoice}
                  onChange={(e) => setLiveVoice(e.target.value as LiveVoiceName)}
                  className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
                >
                  {LIVE_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="live-brief-input" className="text-xs">
                  Creative brief context (optional)
                </Label>
                <Textarea
                  id="live-brief-input"
                  rows={3}
                  disabled={liveStatus !== 'idle'}
                  value={liveBrief}
                  onChange={(e) => setLiveBrief(e.target.value)}
                  placeholder="Describe your brand, audience, or video topic so the Live Director stays aligned..."
                  className="text-xs"
                />
              </div>

              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/70 py-8 gap-4">
                <div
                  className={`flex h-20 w-20 items-center justify-center rounded-full border transition-all ${
                    liveStatus === 'active'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                      : liveStatus === 'connecting'
                        ? 'border-blue-500 bg-blue-500/15 text-blue-400'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {liveStatus === 'connecting' ? (
                    <Loader2 className="h-8 w-8 animate-spin" />
                  ) : liveStatus === 'active' ? (
                    <Mic className="h-8 w-8" />
                  ) : (
                    <MicOff className="h-8 w-8" />
                  )}
                </div>

                {liveStatus === 'idle' ? (
                  <Button onClick={() => void handleStartLive()}>
                    <Mic className="h-4 w-4" />
                    <span>Start Voice Session</span>
                  </Button>
                ) : (
                  <Button variant="outline" onClick={stopLiveSession}>
                    <MicOff className="h-4 w-4" />
                    <span>End Session</span>
                  </Button>
                )}
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                  {liveStatus === 'active'
                    ? `Live · ${liveVoice}`
                    : liveStatus === 'connecting'
                      ? 'Connecting...'
                      : 'Microphone idle'}
                </p>
              </div>

              <VoiceFocusBanner
                active={liveStatus === 'active'}
                lockState={voiceMetrics.lockState}
                voiceLevel={voiceMetrics.voiceLevel}
                chatterRejectedCount={voiceMetrics.chatterRejectedCount}
                preset={voicePreset}
                onPresetChange={setVoicePreset}
                directorLabel="Director"
              />

              {liveError ? (
                <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{liveError}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 flex flex-col">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-slate-800 pb-3">
              <div>
                <CardTitle className="text-sm">Live Session Transcript</CardTitle>
                <CardDescription className="text-xs">
                  Captures both your spoken prompts and the Director&apos;s replies in real time.
                </CardDescription>
              </div>
              {transcript.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => void handleCopyTranscript()}>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedTranscript ? 'Copied' : 'Copy'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      downloadText(
                        transcript.map((t) => `${t.speaker}: ${t.text}`).join('\n\n'),
                        'live-director-transcript.txt'
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>.TXT</span>
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setTranscript([])}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3 pt-4">
              <div className="min-h-[260px] max-h-[380px] flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
                {transcript.length === 0 ? (
                  <p className="flex h-52 items-center justify-center text-slate-500">
                    Transcript lines will appear here once you start speaking.
                  </p>
                ) : (
                  transcript.map((line) => (
                    <div
                      key={line.id}
                      className={`rounded-lg px-3 py-2 ${
                        line.speaker === 'You'
                          ? 'border border-blue-900/50 bg-blue-950/25 text-blue-100'
                          : 'border border-slate-800 bg-slate-900 text-slate-200'
                      }`}
                    >
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        {line.speaker}
                      </span>
                      <p className="mt-1 whitespace-pre-wrap leading-relaxed">{line.text}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center gap-2">
                <Input
                  value={liveTextInput}
                  disabled={liveStatus !== 'active'}
                  onChange={(e) => setLiveTextInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendLiveText();
                    }
                  }}
                  placeholder={
                    liveStatus === 'active'
                      ? 'Send a typed prompt into the live voice session...'
                      : 'Start a session to send live prompts'
                  }
                  className="text-xs"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={liveStatus !== 'active' || !liveTextInput.trim()}
                  onClick={handleSendLiveText}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
