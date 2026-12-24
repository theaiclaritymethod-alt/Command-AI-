import * as React from 'react';
import { Box, Cpu, Search, X } from 'lucide-react';
import { DEMO_DEPARTMENTS } from '../lib/data.ts';
import { ACCENT, AGENT_TONE } from '../lib/motion.ts';
import type { Agent, AgentStatus, Department } from '../lib/types.ts';
import { useRouter } from '../packages/shared/router.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { cn } from '../packages/ui/utils.ts';

const STATUS_ORDER: Array<{ key: AgentStatus | 'all'; label: string; dot: string }> = [
  { key: 'all', label: 'All States', dot: '#38BDF8' },
  { key: 'working', label: 'Working', dot: '#19D5C5' },
  { key: 'thinking', label: 'Thinking', dot: '#60A5FA' },
  { key: 'collaborating', label: 'Collaborating', dot: '#38BDF8' },
  { key: 'awaiting', label: 'Awaiting Input', dot: '#EAB308' },
  { key: 'completed', label: 'Completed', dot: '#34D399' },
  { key: 'idle', label: 'Idle', dot: '#94A3B8' },
  { key: 'error', label: 'Error', dot: '#F87171' },
  { key: 'offline', label: 'Offline', dot: '#64748B' },
];

interface EnrichedAgent extends Agent {
  deptName: string;
  deptShort: string;
  deptCode: string;
  deptAccent: Department['accent'];
}

export function WorkforcePage() {
  const { missions, tasks } = useWorkspace();
  const { navigate } = useRouter();

  const [stateFilter, setStateFilter] = React.useState<AgentStatus | 'all'>('all');
  const [wingFilter, setWingFilter] = React.useState<string>('all');
  const [search, setSearch] = React.useState('');
  const [selected, setSelected] = React.useState<EnrichedAgent | null>(null);

  const wings = React.useMemo(
    () =>
      DEMO_DEPARTMENTS.filter((d) =>
        ['executive', 'research', 'editorial', 'creative', 'development', 'operations'].includes(d.id)
      ),
    []
  );

  // Flatten agents from the matching department roster and enrich with live workspace task status
  const agents = React.useMemo<EnrichedAgent[]>(() => {
    const out: EnrichedAgent[] = [];
    wings.forEach((dept) => {
      dept.agents.forEach((ag, idx) => {
        const liveTask =
          dept.id === 'executive' && idx === 0 && missions.length > 0
            ? missions[0].title
            : tasks.find((t) =>
                t.stage.toLowerCase().includes(dept.shortName.toLowerCase().slice(0, 4))
              )?.title;

        out.push({
          ...ag,
          currentTask: liveTask ? `Active: ${liveTask}` : ag.currentTask,
          deptName: dept.name,
          deptShort: dept.shortName,
          deptCode: dept.code,
          deptAccent: dept.accent,
        });
      });
    });
    return out;
  }, [wings, missions, tasks]);

  const counts = React.useMemo(() => {
    const map: Record<string, number> = { all: agents.length };
    STATUS_ORDER.forEach((s) => {
      if (s.key !== 'all') {
        map[s.key] = agents.filter((a) => a.status === s.key).length;
      }
    });
    return map;
  }, [agents]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (stateFilter !== 'all' && a.status !== stateFilter) return false;
      if (wingFilter !== 'all' && a.departmentId !== wingFilter) return false;
      if (q) {
        const hay = `${a.name} ${a.role} ${a.currentTask} ${a.deptName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [agents, stateFilter, wingFilter, search]);

  return (
    <div className="space-y-5 pb-12">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            AI Workforce
          </h2>
          <p className="mt-1 text-sm text-[#8CA6C5]">
            Monitor specialists across all operational states. Select any agent to open its workstation console.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/command-deck')}
          className="inline-flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-400/12 px-4 py-2 text-xs font-semibold text-white transition hover:border-sky-300/60 hover:bg-sky-400/20 cursor-pointer"
        >
          <Box className="h-3.5 w-3.5 text-[#38BDF8]" />
          <span>Open 3D Deck</span>
        </button>
      </div>

      {/* Glowing Glass Filter Console matching reference */}
      <div className="rounded-2xl border border-sky-400/18 bg-[#0A172B]/80 p-4 shadow-[0_20px_60px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl space-y-4">
        {/* State filter pills */}
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_ORDER.map((st) => {
            const active = stateFilter === st.key;
            const c = counts[st.key] ?? 0;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setStateFilter(st.key)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer',
                  active
                    ? 'border-sky-400/70 bg-sky-400/20 text-white shadow-[0_0_16px_-6px_rgba(56,189,248,0.8)]'
                    : 'border-slate-700/60 bg-slate-900/45 text-slate-300 hover:border-slate-600 hover:text-white'
                )}
              >
                {st.key !== 'all' ? (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: st.dot, boxShadow: `0 0 6px ${st.dot}` }}
                  />
                ) : null}
                <span>{st.label}</span>
                <span className="font-mono text-[11px] opacity-75">({c})</span>
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agent or task..."
            className="w-full rounded-xl border border-slate-700/60 bg-[#071122]/85 py-2.5 pr-4 pl-10 text-sm text-white placeholder:text-slate-400 focus:border-sky-400/60 focus:outline-none"
          />
        </div>

        {/* Wing filter row */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWingFilter('all')}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer',
              wingFilter === 'all'
                ? 'border border-sky-400/60 bg-sky-400/18 text-white'
                : 'text-slate-300 hover:text-white'
            )}
          >
            All Wings
          </button>
          {wings.map((w) => {
            const active = wingFilter === w.id;
            const acc = ACCENT[w.accent];
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setWingFilter(w.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer',
                  active
                    ? 'border border-sky-400/60 bg-sky-400/18 text-white'
                    : 'text-slate-300 hover:text-white'
                )}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: acc.hex }}
                />
                <span>{w.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Glowing Glass Agent Cards Grid matching reference */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((agent) => {
          const tone = AGENT_TONE[agent.status] ?? AGENT_TONE.idle;
          const acc = ACCENT[agent.deptAccent];
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setSelected(agent)}
              className="group relative flex flex-col rounded-2xl border border-sky-300/20 bg-gradient-to-br from-[#102646]/72 via-[#0C1D36]/82 to-[#071225]/92 p-5 text-left shadow-[0_18px_50px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-all hover:border-sky-300/50 hover:shadow-[0_0_32px_-14px_rgba(56,189,248,0.65)] cursor-pointer"
            >
              {/* Top row: icon badge + name/codename + glowing status pill */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: `${acc.hex}66`,
                      background: `linear-gradient(135deg, ${acc.hex}33, rgba(10, 25, 48, 0.85))`,
                      boxShadow: `0 0 18px -6px ${acc.hex}`,
                    }}
                  >
                    <Cpu className="h-5 w-5" style={{ color: acc.hex }} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-semibold text-white">
                      {agent.name}
                    </h3>
                    <p className="truncate font-mono text-[10.5px] tracking-[0.08em] text-[#9BB4D2]">
                      {agent.deptCode}-{agent.tier.toUpperCase()} · {agent.deptShort}
                    </p>
                  </div>
                </div>

                <span
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: `${tone.hex}66`,
                    background: `${tone.hex}22`,
                    color: '#EAF7FF',
                    boxShadow: `0 0 16px -6px ${tone.hex}`,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tone.hex, boxShadow: `0 0 8px ${tone.hex}` }}
                  />
                  <span>{tone.label}</span>
                </span>
              </div>

              {/* Role + Current Task */}
              <div className="mt-4 space-y-1">
                <p className="text-xs font-medium text-[#A9C3E0]">{agent.role}</p>
                <p className="text-sm font-medium leading-snug text-white">
                  {agent.currentTask}
                </p>
              </div>

              {/* Execution progress bar */}
              <div className="mt-5 space-y-1.5 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8CA6C5]">Execution</span>
                  <span
                    className="font-mono font-semibold tabular-nums"
                    style={{ color: acc.hex }}
                  >
                    {agent.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${agent.progress}%`,
                      background: `linear-gradient(90deg, ${acc.hex}99, #7DD3FC)`,
                      boxShadow: `0 0 10px ${acc.hex}`,
                    }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No agents match the current filter.
        </div>
      ) : null}

      {/* Workstation Console Modal */}
      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-sky-400/35 bg-[#0A182D] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p
                  className="font-mono text-[10.5px] font-semibold tracking-[0.16em] uppercase"
                  style={{ color: ACCENT[selected.deptAccent].hex }}
                >
                  {selected.deptCode} · {selected.deptName}
                </p>
                <h3 className="mt-1 font-display text-xl font-semibold text-white">
                  {selected.name}
                </h3>
                <p className="text-xs text-slate-400">{selected.role}</p>
              </div>
              <button
                type="button"
                aria-label="Close console"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <p className="font-mono text-[10px] tracking-[0.16em] text-slate-400 uppercase">
                  Current Assignment
                </p>
                <p className="mt-1 text-sm text-white">{selected.currentTask}</p>
              </div>

              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-slate-400 uppercase">
                  Responsibilities
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  {selected.responsibilities.map((r) => (
                    <li key={r} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 rounded-full bg-[#38BDF8] shrink-0" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-slate-400 uppercase">
                  Latest Output
                </p>
                <p className="mt-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-300">
                  {selected.latestOutput}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    navigate('/command-deck');
                  }}
                  className="rounded-lg border border-sky-400/50 bg-sky-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400/30 cursor-pointer"
                >
                  View in 3D Deck
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
