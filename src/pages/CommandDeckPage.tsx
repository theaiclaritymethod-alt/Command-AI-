import * as React from 'react';
import {
  ChevronUp,
  CornerDownLeft,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { VoiceFocusBanner } from '../components/voice/VoiceFocusBanner.tsx';
import {
  useFocusedVoiceCapture,
  type VoiceFocusPreset,
} from '../packages/shared/useFocusedVoiceCapture.ts';
import {
  DEFAULT_HOLO_NODES,
  HoloHeadquarters3D,
  type HoloDepartmentNode,
} from '../components/command-deck/HoloHeadquarters3D.tsx';
import { DirectorProfile } from '../components/command-ui/DirectorProfile.tsx';
import { DirectorReport } from '../components/command-ui/DirectorReport.tsx';
import { DEMO_DEPARTMENTS } from '../lib/data.ts';
import type { Department } from '../lib/types.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { Button } from '../packages/ui/components.tsx';
import { cn } from '../packages/ui/utils.ts';

interface CommandLogEntry {
  id: string;
  time: string;
  text: string;
  source: 'user' | 'orchestrator';
}

export function CommandDeckPage() {
  const { missions, tasks, approvals, activeShredEvent } = useWorkspace();
  const { navigate } = useRouter();

  const [selectedDeptId, setSelectedDeptId] = React.useState<string | undefined>(undefined);
  const [motionPlaying, setMotionPlaying] = React.useState(true);

  // Floating bottom Orchestrator bar & mobile Director chat state
  const [cmdInput, setCmdInput] = React.useState('');
  const [logOpen, setLogOpen] = React.useState(false);
  const [voicePreset, setVoicePreset] = React.useState<VoiceFocusPreset>('balanced');
  const [interimTranscript, setInterimTranscript] = React.useState('');
  const [cmdLog, setCmdLog] = React.useState<CommandLogEntry[]>([
    {
      id: 'init-1',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      source: 'orchestrator',
      text: 'Executive Director online. Type or tap the Mic to speak—background chatter is filtered out automatically.',
    },
  ]);

  // Live workspace-hydrated 3D holographic department nodes
  const holoNodes = React.useMemo<HoloDepartmentNode[]>(() => {
    const activeMissions = missions.filter((m) => m.status === 'Active' || m.status === 'Planning');
    const inProgress = tasks.filter((t) => t.status === 'In Progress');
    const pendingApprovals = approvals.filter((a) => a.status === 'Pending');

    return DEFAULT_HOLO_NODES.map((node) => {
      if (node.id === 'executive') {
        const active = Math.min(3, Math.max(activeMissions.length > 0 ? 2 : 1, activeMissions.length));
        const health = pendingApprovals.length > 3 ? 84 : 91;
        return { ...node, activeCount: active, healthPct: health };
      }
      if (node.id === 'research') {
        const count = inProgress.filter((t) => t.stage === 'Research' || t.stage === 'Planning').length;
        return { ...node, activeCount: Math.min(3, count) };
      }
      if (node.id === 'editorial') {
        const count = inProgress.filter((t) => t.stage === 'Content').length;
        return { ...node, activeCount: Math.min(3, count) };
      }
      if (node.id === 'creative') {
        const count = inProgress.filter((t) => t.stage === 'Creative' || t.stage === 'QA').length;
        return { ...node, activeCount: Math.min(3, count) };
      }
      if (node.id === 'development') {
        const count = inProgress.filter((t) => t.stage === 'QA').length;
        return { ...node, activeCount: Math.min(2, count) };
      }
      const opsCount = inProgress.filter((t) => t.stage === 'Approval').length + (pendingApprovals.length > 0 ? 1 : 0);
      return { ...node, activeCount: Math.min(2, opsCount) };
    });
  }, [missions, tasks, approvals]);

  // Hydrate department reports for the focused department drawer
  const departments = React.useMemo<Department[]>(() => {
    const activeMissions = missions.filter((m) => m.status === 'Active' || m.status === 'Planning');
    const pendingApprovals = approvals.filter((a) => a.status === 'Pending');

    return DEMO_DEPARTMENTS.map((dept) => {
      if (dept.id === 'executive') {
        const metrics = dept.metrics.map((m) =>
          m.label === 'Decisions pending' ? { ...m, value: String(pendingApprovals.length) } : m
        );
        const report =
          activeMissions.length > 0
            ? {
                ...dept.report,
                missions: activeMissions.slice(0, 4).map((m) => {
                  const linked = tasks.filter((t) => t.missionId === m.id);
                  const doneCount = linked.filter((t) => t.status === 'Done').length;
                  const pct =
                    linked.length > 0
                      ? Math.round((doneCount / linked.length) * 100)
                      : m.status === 'Active'
                        ? 40
                        : 10;
                  return {
                    id: m.id,
                    name: m.title,
                    progress: pct,
                    status: m.status === 'Active' ? ('on-track' as const) : ('queued' as const),
                  };
                }),
                tasksInProgress: tasks.filter((t) => t.status === 'In Progress').length,
                tasksCompleted: tasks.filter((t) => t.status === 'Done').length,
              }
            : dept.report;
        return { ...dept, metrics, report };
      }
      return dept;
    });
  }, [missions, tasks, approvals]);

  const selectedDept = React.useMemo(
    () => departments.find((d) => d.id === selectedDeptId) ?? null,
    [departments, selectedDeptId]
  );

  const handleDispatch = (raw?: string) => {
    const query = (raw ?? cmdInput).trim();
    if (!query) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const q = query.toLowerCase();
    let reply = '';

    if (q.includes('overview') || q.includes('reset')) {
      setSelectedDeptId(undefined);
      reply = 'Camera reset to Headquarters overview across all departments.';
    } else if (q.includes('workforce') || q.includes('agent')) {
      reply = 'Opening AI Workforce console...';
      navigate('/workforce');
    } else if (q.includes('mission')) {
      reply = 'Routing to Mission Control...';
      navigate('/mission-control');
    } else {
      const target = holoNodes.find(
        (n) => q.includes(n.id) || q.includes(n.shortName.toLowerCase().split(' ')[0])
      );
      if (target) {
        setSelectedDeptId(target.id);
        reply = `Camera focused on ${target.name}. Director report loaded below.`;
      } else {
        reply = `Received "${query}". Try "focus executive", "focus research", "focus editorial", "focus creative", "focus development", "focus operations", "overview", or "mission".`;
      }
    }

    setCmdLog((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, time: now, source: 'user', text: query },
      { id: `o-${Date.now() + 1}`, time: now, source: 'orchestrator', text: reply },
    ]);
    setCmdInput('');
    setInterimTranscript('');
    setLogOpen(true);
  };

  const handleDispatchRef = React.useRef(handleDispatch);
  React.useEffect(() => {
    handleDispatchRef.current = handleDispatch;
  });

  const voice = useFocusedVoiceCapture({
    preset: voicePreset,
    onInterimText: (text) => {
      setInterimTranscript(text);
    },
    onFinalCommand: (text) => {
      setInterimTranscript('');
      setCmdInput('');
      handleDispatchRef.current(text);
    },
  });

  const toggleVoice = () => {
    if (voice.listening) {
      voice.stop();
      setInterimTranscript('');
    } else {
      void voice.start();
    }
  };

  React.useEffect(() => {
    if (activeShredEvent && Date.now() < activeShredEvent.expiresAt) {
      setSelectedDeptId(activeShredEvent.deptId);
    }
  }, [activeShredEvent]);

  return (
    <div className="space-y-4 pb-16">
      {/* Header Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.18em] text-[#7D9EC4] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#19D5F4]" />
            <span>Operations</span>
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-white">
            3D Command Deck
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMotionPlaying((prev) => !prev)}
          >
            {motionPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{motionPlaying ? 'Pause' : 'Resume'}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedDeptId(undefined)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/workforce')}>
            <Users className="h-3.5 w-3.5" />
            <span>Workforce</span>
          </Button>
        </div>
      </div>

      {/* Circular Three.js Holographic 3D Deck */}
      <div className="relative h-[54vh] min-h-[380px] sm:h-[68vh] sm:min-h-[540px] overflow-hidden rounded-2xl border border-sky-400/25 bg-[#040914] shadow-[0_28px_90px_-28px_rgba(0,0,0,0.95)]">
            <HoloHeadquarters3D
              nodes={holoNodes}
              selectedId={selectedDeptId}
              onSelectDepartment={setSelectedDeptId}
              motionPlaying={motionPlaying}
              activeShredEvent={activeShredEvent}
              showHud
              className="h-full w-full"
            />

            {/* Floating Desktop Orchestrator Log Drawer (hidden on small screens; inline chat card shown below on mobile) */}
            {logOpen ? (
              <div className="hidden sm:block absolute bottom-[86px] left-1/2 z-30 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 overflow-hidden rounded-2xl border border-sky-400/25 bg-[#071529]/95 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between border-b border-sky-400/15 px-4 py-2">
                  <span className="font-mono text-[10px] tracking-[0.18em] text-[#38BDF8] uppercase">
                    Director Chat &amp; Orchestrator Log
                  </span>
                  <button
                    type="button"
                    onClick={() => setLogOpen(false)}
                    aria-label="Close chat drawer"
                    className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="scroll-thin max-h-48 space-y-2 overflow-y-auto p-3">
                  {cmdLog.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        'rounded-xl px-3 py-2 text-xs leading-relaxed',
                        entry.source === 'user'
                          ? 'ml-auto max-w-[80%] border border-sky-400/30 bg-sky-400/15 text-white'
                          : 'mr-auto max-w-[85%] border border-slate-700/60 bg-slate-900/70 text-slate-200'
                      )}
                    >
                      <span className="mr-2 font-mono text-[9.5px] text-slate-400">
                        {entry.time}
                      </span>
                      {entry.text}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Floating Command AI Orchestrator Glass Bar (always shows Mic on mobile & desktop!) */}
            <div className="hidden sm:flex absolute inset-x-4 bottom-4 z-30 flex-col items-center gap-2">
              {voice.listening || voice.error ? (
                <div className="w-full max-w-3xl space-y-1.5">
                  <VoiceFocusBanner
                    active={voice.listening}
                    lockState={voice.metrics.lockState}
                    voiceLevel={voice.metrics.voiceLevel}
                    chatterRejectedCount={voice.metrics.chatterRejectedCount}
                    preset={voicePreset}
                    onPresetChange={setVoicePreset}
                    directorLabel="Director"
                    compact
                  />
                  {voice.error ? (
                    <p className="rounded-lg border border-amber-500/40 bg-amber-950/90 px-3 py-1.5 text-[11px] text-amber-200">
                      {voice.error}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="flex w-full max-w-3xl items-center gap-2 rounded-2xl border border-sky-300/30 bg-[#0A1930]/92 px-3 py-2 shadow-[0_18px_50px_-14px_rgba(0,0,0,0.9),0_0_24px_-12px_rgba(56,189,248,0.45)] backdrop-blur-xl">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-400/10 text-[#38BDF8]">
                  <Terminal className="h-4 w-4" />
                </span>
                <input
                  value={interimTranscript ? `${cmdInput}${cmdInput ? ' ' : ''}${interimTranscript}` : cmdInput}
                  onChange={(e) => {
                    setInterimTranscript('');
                    setCmdInput(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleDispatch();
                  }}
                  placeholder={
                    voice.listening
                      ? 'Listening to your voice (chatter ignored)...'
                      : 'Ask Command AI or tap Mic to speak...'
                  }
                  className="min-w-0 flex-1 bg-transparent px-1 text-[13px] text-white placeholder:text-slate-400/80 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setLogOpen((o) => !o)}
                  aria-label="Toggle director chat"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1.5 font-mono text-[10px] tracking-[0.14em] text-slate-300 uppercase transition hover:border-sky-400/40 hover:text-white cursor-pointer"
                >
                  <ChevronUp
                    className={cn('h-3 w-3 transition-transform', logOpen && 'rotate-180')}
                  />
                  <span>Chat</span>
                </button>
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label={voice.listening ? 'Stop listening' : 'Speak to Director'}
                  title={
                    voice.listening
                      ? 'Stop voice input'
                      : 'Speak to Director (background chatter filtered)'
                  }
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer',
                    voice.listening
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : 'border-slate-700/80 bg-slate-900/70 text-slate-200 hover:border-sky-400/40 hover:text-[#38BDF8]'
                  )}
                >
                  {voice.listening ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDispatch()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-300/40 bg-sky-400/20 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-400/30 cursor-pointer"
                >
                  <span>Dispatch</span>
                  <CornerDownLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated Always-Visible Mobile Director Chat & Voice Window */}
          <div className="sm:hidden rounded-2xl border border-sky-400/30 bg-[#071529] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-sky-400/15 px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="h-4 w-4 text-[#38BDF8] shrink-0" />
                <span className="font-display text-xs font-semibold text-white truncate">
                  Director Chat &amp; Voice
                </span>
              </div>
              <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-wider text-emerald-300">
                {voice.listening ? 'Mic Live' : 'Filter On'}
              </span>
            </div>

            <div className="p-3 space-y-3">
              {/* Always-visible assurance that Director listens to YOUR voice and ignores background chatter */}
              <VoiceFocusBanner
                active={voice.listening}
                lockState={voice.metrics.lockState}
                voiceLevel={voice.metrics.voiceLevel}
                chatterRejectedCount={voice.metrics.chatterRejectedCount}
                preset={voicePreset}
                onPresetChange={setVoicePreset}
                directorLabel="Director"
                compact
              />

              {voice.error ? (
                <p className="rounded-lg border border-amber-500/40 bg-amber-950/60 px-2.5 py-1.5 text-[11px] text-amber-200">
                  {voice.error}
                </p>
              ) : null}

              {/* Scrollable mobile chat messages */}
              <div className="scroll-thin max-h-44 space-y-2 overflow-y-auto rounded-xl border border-slate-800/90 bg-slate-950/75 p-2.5">
                {cmdLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      'rounded-xl px-2.5 py-1.5 text-xs leading-relaxed',
                      entry.source === 'user'
                        ? 'ml-auto max-w-[88%] border border-sky-400/35 bg-sky-400/15 text-white'
                        : 'mr-auto max-w-[92%] border border-slate-700/70 bg-slate-900 text-slate-200'
                    )}
                  >
                    <span className="mr-1.5 font-mono text-[9px] text-slate-400">
                      {entry.time}
                    </span>
                    {entry.text}
                  </div>
                ))}
                {interimTranscript ? (
                  <div className="ml-auto max-w-[88%] rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-2.5 py-1.5 text-xs italic text-emerald-100">
                    “{interimTranscript}...”
                  </div>
                ) : null}
              </div>

              {/* Mobile quick actions */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Executive', cmd: 'focus executive' },
                  { label: 'Research', cmd: 'focus research' },
                  { label: 'Creative', cmd: 'focus creative' },
                  { label: 'Overview', cmd: 'overview' },
                  { label: 'Missions', cmd: 'mission' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleDispatch(chip.cmd)}
                    className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[10.5px] font-medium text-slate-200 active:bg-slate-800 cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Mobile chat input row with prominent Mic button & Send button */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label={voice.listening ? 'Stop listening' : 'Speak to Director'}
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer',
                    voice.listening
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                  )}
                >
                  {voice.listening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
                <input
                  value={interimTranscript ? `${cmdInput}${cmdInput ? ' ' : ''}${interimTranscript}` : cmdInput}
                  onChange={(e) => {
                    setInterimTranscript('');
                    setCmdInput(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleDispatch();
                  }}
                  placeholder={
                    voice.listening ? 'Listening to you...' : 'Type or tap Mic to talk...'
                  }
                  className="min-w-0 flex-1 h-10 rounded-xl border border-slate-700/80 bg-slate-950 px-3 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleDispatch()}
                  aria-label="Send message to Director"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-300/40 bg-sky-400/25 text-white cursor-pointer"
                >
                  <CornerDownLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Selected Department Director & Report Drawer */}
          {selectedDept ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <DirectorProfile
                  director={selectedDept.director}
                  accent={selectedDept.accent}
                  departmentName={selectedDept.name}
                  compact
                />
              </div>
              <div className="lg:col-span-8">
                <DirectorReport
                  report={selectedDept.report}
                  accent={selectedDept.accent}
                  startExpanded
                />
              </div>
            </div>
          ) : null}
    </div>
  );
}
