import { useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT, STATUS_TONE } from "../../lib/motion.ts";
import type { AccentKey, DirectorReport as ReportData, Severity } from "../../lib/types.ts";
import { ProgressBar, StatusDot } from "./GlassPanel.tsx";

/* ============================================================
   OPERATIONAL REPORT PANEL
   A core Command AI feature. Always present beside the director;
   expands and collapses without ever disappearing.
   ============================================================ */

const SEV: Record<Severity, { hex: string; label: string }> = {
  low: { hex: "#19D5F4", label: "Monitor" },
  medium: { hex: "#D9A441", label: "Action" },
  high: { hex: "#FF6B6B", label: "Urgent" },
};

function ReportSection({
  title,
  accent,
  children,
  count,
  defaultOpen = true,
  delay = 0,
}: {
  title: string;
  accent: AccentKey;
  children: ReactNode;
  count?: string | number;
  defaultOpen?: boolean;
  delay?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const a = ACCENT[accent];
  return (
    <section
      className="a-slide-up border-b border-steel/10 last:border-0"
      style={{ "--d": `${delay}ms` } as CSSProperties}
    >
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition hover:bg-steel/5"
        aria-expanded={open}
      >
        <span
          className="h-1 w-1 rounded-full transition-transform"
          style={{ background: a.hex, boxShadow: `0 0 8px ${a.hex}`, transform: open ? "rotate(45deg)" : "none" }}
        />
        <span className="flex-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-frost/85">
          {title}
        </span>
        {count !== undefined && (
          <span className="font-mono text-[9.5px]" style={{ color: a.hex }}>
            {count}
          </span>
        )}
        <span className="text-[10px] text-steel/60">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="a-expand px-4 pb-4">{children}</div>}
    </section>
  );
}

export function DirectorReport({
  report,
  accent = "cyan",
  className,
  startExpanded = true,
  compact = false,
}: {
  report: ReportData;
  accent?: AccentKey;
  className?: string;
  startExpanded?: boolean;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(startExpanded);
  const a = ACCENT[accent];
  const urgent = report.attention.filter((x) => x.severity === "high").length;

  return (
    <div
      className={cn(
        "glass sheen brackets relative flex flex-col rounded-[18px] text-frost",
        className,
      )}
      style={{ color: a.hex }}
    >
      {/* header */}
      <div className="relative px-4 pt-4 pb-3">
        <div
          className="pointer-events-none absolute inset-0 rounded-t-[18px]"
          style={{ background: `linear-gradient(180deg, ${a.soft}, transparent)` }}
        />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <StatusDot hex={a.hex} />
              <h3
                className="font-display font-semibold text-frost"
                style={{ fontSize: 13, letterSpacing: "0.22em", textTransform: "uppercase" }}
              >
                Current report
              </h3>
            </div>
            <p className="mt-1 text-[9.5px] tracking-[0.18em] text-steel/70 uppercase">
              Director operational report · live demonstration data
            </p>
          </div>
          <div className="flex items-center gap-2">
            {urgent > 0 && (
              <span
                className="chip"
                style={{ color: "#FF9C9C", borderColor: "rgba(255,107,107,0.4)", background: "rgba(255,107,107,0.1)" }}
              >
                {urgent} urgent
              </span>
            )}
            <button className="btn px-2.5 py-1.5" onClick={() => setExpanded((e) => !e)}>
              {expanded ? "Collapse" : "Expand"}
            </button>
          </div>
        </div>

        {/* headline progress */}
        <div className="relative mt-3 rounded-xl border border-steel/12 bg-void-2/40 px-3 py-2.5">
          <div className="flex items-end justify-between">
            <span className="text-[9.5px] uppercase tracking-[0.18em] text-steel/75">Department progress</span>
            <span className="font-display text-[19px] leading-none font-semibold text-frost">{report.progress}%</span>
          </div>
          <div className="mt-2">
            <ProgressBar value={report.progress} accent={accent} height={5} />
          </div>
          <div className="mt-2 flex items-center gap-4 text-[10px] text-steel/80">
            <span>
              <b className="text-frost/90">{report.tasksInProgress}</b> in progress
            </span>
            <span>
              <b className="text-frost/90">{report.tasksCompleted}</b> completed
            </span>
            <span className="ml-auto font-mono" style={{ color: a.hex }}>
              {report.missions.length} missions
            </span>
          </div>
        </div>
      </div>

      {/* body — always mounted, height animates */}
      <div
        className="scroll-thin overflow-y-auto transition-[max-height,opacity] duration-500"
        style={{ maxHeight: expanded ? 900 : compact ? 210 : 300, opacity: 1 }}
      >
        <ReportSection title="Department focus" accent={accent} delay={40}>
          <p className="text-[12px] leading-relaxed text-frost/80">{report.focus}</p>
        </ReportSection>

        <ReportSection title="Active missions" accent={accent} count={report.missions.length} delay={90}>
          <div className="space-y-2.5">
            {report.missions.map((m, i) => {
              const tone = STATUS_TONE[m.status] ?? STATUS_TONE.queued;
              return (
                <div key={m.id} className="a-slide-up" style={{ "--d": `${i * 60}ms` } as CSSProperties}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusDot hex={tone.hex} still={m.status === "complete"} />
                      <span className="truncate text-[11.5px] text-frost/85">{m.name}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[9.5px]" style={{ color: tone.hex }}>
                      {m.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar value={m.progress} accent={accent} height={3} delay={i * 60} />
                  </div>
                </div>
              );
            })}
          </div>
        </ReportSection>

        <ReportSection title="Deliverables" accent={accent} count={report.deliverables.length} delay={140}>
          <ul className="space-y-1.5">
            {report.deliverables.map((d) => (
              <li key={d.name} className="flex items-start gap-2.5">
                <span
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    background: d.ready ? "#19D5C5" : "#D9A441",
                    boxShadow: `0 0 8px ${d.ready ? "#19D5C5" : "#D9A441"}`,
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11.5px] text-frost/85">{d.name}</span>
                  <span className="text-[9.5px] uppercase tracking-[0.14em] text-steel/65">{d.type}</span>
                </span>
                <span
                  className="shrink-0 font-mono text-[9px] uppercase tracking-[0.14em]"
                  style={{ color: d.ready ? "#19D5C5" : "#D9A441" }}
                >
                  {d.ready ? "ready" : "building"}
                </span>
              </li>
            ))}
          </ul>
        </ReportSection>

        <ReportSection
          title="Outstanding priorities"
          accent={accent}
          count={report.priorities.length}
          delay={190}
          defaultOpen={false}
        >
          <ol className="space-y-2.5">
            {report.priorities.map((p, i) => (
              <li key={p.title} className="flex gap-3">
                <span
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border font-mono text-[10px]"
                  style={{ borderColor: `${a.hex}55`, color: a.hex, background: a.soft }}
                >
                  {i + 1}
                </span>
                <span>
                  <span className="block text-[11.5px] text-frost/90">{p.title}</span>
                  <span className="block text-[11px] leading-snug text-steel">{p.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </ReportSection>

        <ReportSection
          title="Requires attention"
          accent={accent}
          count={report.attention.length}
          delay={240}
          defaultOpen={false}
        >
          <div className="space-y-2">
            {report.attention.map((x) => {
              const s = SEV[x.severity];
              return (
                <div
                  key={x.title}
                  className="rounded-xl border px-3 py-2.5"
                  style={{
                    borderColor: `${s.hex}3A`,
                    background: `linear-gradient(170deg, ${s.hex}12, rgba(11,18,32,0.5))`,
                    boxShadow: `inset 0 1px 0 rgba(232,239,248,0.05), 0 0 22px -16px ${s.hex}`,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <StatusDot hex={s.hex} still={x.severity === "low"} size={6} />
                    <span className="flex-1 truncate text-[11.5px] font-medium text-frost/90">{x.title}</span>
                    <span
                      className="font-mono text-[8.5px] uppercase tracking-[0.16em]"
                      style={{ color: s.hex }}
                    >
                      {s.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-steel">{x.detail}</p>
                </div>
              );
            })}
          </div>
        </ReportSection>

        <ReportSection
          title="Bottlenecks"
          accent={accent}
          count={report.bottlenecks.length}
          delay={290}
          defaultOpen={false}
        >
          <ul className="space-y-1.5">
            {report.bottlenecks.map((b) => (
              <li key={b} className="flex items-start gap-2 text-[11.5px] leading-snug text-frost/80">
                <span className="mt-1.5 h-px w-3 shrink-0" style={{ background: a.hex }} />
                {b}
              </li>
            ))}
          </ul>
        </ReportSection>

        <ReportSection title="Latest updates" accent={accent} delay={340} defaultOpen={false}>
          <div className="relative pl-3.5">
            <div className="absolute top-1 bottom-1 left-0 w-px" style={{ background: `${a.hex}44` }} />
            {report.updates.map((u) => (
              <div key={u.time + u.text} className="relative pb-2.5 last:pb-0">
                <span
                  className="absolute top-1.5 -left-[15px] h-1.5 w-1.5 rounded-full"
                  style={{ background: a.hex, boxShadow: `0 0 8px ${a.hex}` }}
                />
                <span className="font-mono text-[9.5px] text-steel/60">{u.time}</span>
                <p className="text-[11.5px] leading-snug text-frost/80">{u.text}</p>
              </div>
            ))}
          </div>
        </ReportSection>
      </div>
    </div>
  );
}

export default DirectorReport;
