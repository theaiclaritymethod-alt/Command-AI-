import type { CSSProperties } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT, AGENT_TONE, useCountUp } from "../../lib/motion.ts";
import type { AccentKey, Agent, Department } from "../../lib/types.ts";
import { ProgressBar, StatusDot } from "./GlassPanel.tsx";

/* ============================================================
   AI AGENT VISUALISATION
   ============================================================ */

export function StatusChip({ status, size = "md" }: { status: Agent["status"]; size?: "sm" | "md" }) {
  const t = AGENT_TONE[status] ?? AGENT_TONE.idle;
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border", size === "sm" ? "px-2 py-0.5" : "px-2.5 py-1")}
      style={{
        borderColor: `${t.hex}44`,
        background: `${t.hex}14`,
        fontSize: size === "sm" ? 8.5 : 9.5,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
        color: t.hex,
      }}
    >
      <StatusDot hex={t.hex} still={status === "offline" || status === "completed"} size={size === "sm" ? 5 : 6} />
      {t.label}
    </span>
  );
}

export function AgentAvatar({
  agent,
  accent = "cyan",
  size = 44,
}: {
  agent: Agent;
  accent?: AccentKey;
  size?: number;
}) {
  const a = ACCENT[accent];
  const st = AGENT_TONE[agent.status]?.hex ?? "#8192AA";
  const initials = agent.name.replace(/[^A-Z0-9]/g, "").slice(0, 3) || "AG";
  const busy = agent.status === "working" || agent.status === "thinking" || agent.status === "collaborating";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id={`ag-${agent.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={a.hex} stopOpacity="0.35" />
            <stop offset="100%" stopColor="#0B1220" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <path
          d="M24 3 L42 13.5 L42 34.5 L24 45 L6 34.5 L6 13.5 Z"
          fill={`url(#ag-${agent.id})`}
          stroke={a.hex}
          strokeWidth="1.1"
          opacity="0.95"
        />
        <path d="M24 3 L42 13.5 L24 24 L6 13.5 Z" fill={a.hex} opacity="0.16" />
        <text
          x="24"
          y="28"
          textAnchor="middle"
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
          fill="#E8EFF8"
          opacity="0.92"
        >
          {initials}
        </text>
      </svg>
      <span
        className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2"
        style={{ background: st, borderColor: "#080D18", boxShadow: `0 0 8px ${st}` }}
      />
      {busy && (
        <span
          className="absolute inset-0"
          style={{ borderRadius: 4, border: `1px solid ${st}`, animation: "pulse-ring 2.4s ease-out infinite", opacity: 0.4 }}
        />
      )}
    </div>
  );
}

export function AgentCard({
  agent,
  department,
  accent,
  onClick,
  active,
  delay = 0,
  className,
}: {
  agent: Agent;
  department?: Department;
  accent?: AccentKey;
  onClick?: () => void;
  active?: boolean;
  delay?: number;
  className?: string;
}) {
  const a = ACCENT[(accent ?? department?.accent ?? "cyan") as AccentKey];
  return (
    <button
      onClick={onClick}
      className={cn(
        "glass sheen group relative w-full overflow-hidden rounded-[15px] p-3.5 text-left transition-all duration-300 hover:-translate-y-0.5",
        className,
      )}
      style={
        {
          "--d": `${delay}ms`,
          animation: "rise-in .8s cubic-bezier(.16,1,.3,1) backwards",
          borderColor: active ? a.edge : undefined,
          boxShadow: active
            ? `0 0 0 1px ${a.soft}, 0 22px 50px -30px ${a.glow}, inset 0 1px 0 rgba(232,239,248,.08)`
            : undefined,
        } as CSSProperties
      }
    >
      <div
        className="pointer-events-none absolute -top-14 -right-8 h-32 w-32 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: `radial-gradient(circle, ${a.soft}, transparent 70%)` }}
      />
      <div className="relative flex items-start gap-3">
        <AgentAvatar agent={agent} accent={a.hex === ACCENT.cyan.hex ? "cyan" : (department?.accent ?? "cyan")} size={42} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="truncate font-mono text-[12px] font-medium tracking-[0.06em] text-frost">{agent.name}</h4>
            <span className="shrink-0 font-mono text-[9px] text-steel/70">{agent.tier}</span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-steel">{agent.role}</p>
          <div className="mt-2">
            <StatusChip status={agent.status} size="sm" />
          </div>
        </div>
      </div>
      <div className="relative mt-3">
        <p className="line-clamp-2 text-[11px] leading-snug text-frost/70">{agent.currentTask}</p>
        {agent.progress > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1">
              <ProgressBar value={agent.progress} accent={(department?.accent ?? "cyan") as AccentKey} height={3} />
            </div>
            <span className="font-mono text-[9px] text-steel/70">{agent.progress}%</span>
          </div>
        )}
      </div>
    </button>
  );
}

export function AgentDetailPanel({
  agent,
  department,
  onClose,
  related,
  onSelectRelated,
}: {
  agent: Agent;
  department: Department;
  onClose?: () => void;
  related: Agent[];
  onSelectRelated?: (id: string) => void;
}) {
  const progress = useCountUp(agent.progress);
  const a = ACCENT[department.accent];
  return (
    <aside
      className="glass-deep sheen brackets relative flex h-full flex-col overflow-hidden rounded-[18px]"
      style={{ color: a.hex }}
    >
      <div className="relative px-4 pt-4 pb-3">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `linear-gradient(180deg, ${a.soft}, transparent)` }}
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <AgentAvatar agent={agent} accent={department.accent} size={52} />
            <div>
              <h3 className="font-mono text-[14px] font-medium tracking-[0.06em] text-frost">{agent.name}</h3>
              <p className="text-[11px] text-steel">{agent.role}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <StatusChip status={agent.status} size="sm" />
              </div>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="rounded-lg border border-steel/20 px-2 py-1 text-[10px] text-steel transition hover:text-frost"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div className="scroll-thin flex-1 space-y-4 overflow-y-auto px-4 pb-5">
        <div className="rounded-xl border border-steel/12 bg-void-2/40 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] uppercase tracking-[0.18em] text-steel/75">Current task</span>
            <span className="font-mono text-[10px]" style={{ color: a.hex }}>
              {progress}%
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-frost/85">{agent.currentTask}</p>
          <div className="mt-2.5">
            <ProgressBar value={progress} accent={department.accent} height={4} />
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-steel/75">Identity</h4>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-steel/12 bg-void-2/40 px-2.5 py-2">
              <div className="text-[8.5px] uppercase tracking-[0.16em] text-steel/60">Department</div>
              <div className="mt-0.5 truncate text-[11px] text-frost/85">{department.name}</div>
            </div>
            <div className="rounded-lg border border-steel/12 bg-void-2/40 px-2.5 py-2">
              <div className="text-[8.5px] uppercase tracking-[0.16em] text-steel/60">Agent ID</div>
              <div className="mt-0.5 truncate font-mono text-[11px] text-frost/85">{agent.id}</div>
            </div>
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-steel/75">Responsibilities</h4>
          <ul className="space-y-1.5">
            {agent.responsibilities.map((r) => (
              <li key={r} className="flex items-start gap-2 text-[11.5px] leading-snug text-frost/80">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ background: a.hex }} />
                {r}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="mb-2 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-steel/75">Related agents</h4>
          <div className="flex flex-wrap gap-2">
            {related.map((r) => (
              <button
                key={r.id}
                onClick={() => onSelectRelated?.(r.id)}
                className="chip transition hover:border-neon-cyan/50 hover:text-frost"
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-steel/75">Recent activity</h4>
          <div className="relative pl-3.5">
            <div className="absolute top-1 bottom-1 left-0 w-px" style={{ background: `${a.hex}44` }} />
            {agent.activity.map((ev) => (
              <div key={ev.time + ev.text} className="relative pb-2.5 last:pb-0">
                <span
                  className="absolute top-1.5 -left-[15px] h-1.5 w-1.5 rounded-full"
                  style={{ background: a.hex, boxShadow: `0 0 8px ${a.hex}` }}
                />
                <span className="font-mono text-[9.5px] text-steel/60">{ev.time}</span>
                <p className="text-[11.5px] leading-snug text-frost/80">{ev.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-steel/12 bg-void-2/40 p-3">
          <h4 className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-steel/75">Latest output</h4>
          <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-frost/75">{agent.latestOutput}</p>
        </div>

        <p className="text-center text-[8.5px] tracking-[0.16em] text-steel/50 uppercase">
          Demonstration agent state · not connected to the live workforce
        </p>
      </div>
    </aside>
  );
}
