import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT, AGENT_TONE, useReveal, useTilt } from "../../lib/motion.ts";
import type { AccentKey, Department } from "../../lib/types.ts";
import { StatusDot } from "./GlassPanel.tsx";

/* ============================================================
   ANIMATED CARD — floating appearance, 3D hover tilt,
   illuminated border, elevated shadow.
   ============================================================ */

export function AnimatedCard({
  children,
  className,
  accent = "cyan",
  delay = 0,
  tilt = 4,
  onClick,
  active,
  style,
}: {
  children: ReactNode;
  className?: string;
  accent?: AccentKey;
  delay?: number;
  tilt?: number;
  onClick?: () => void;
  active?: boolean;
  style?: CSSProperties;
}) {
  const tiltRef = useTilt<HTMLDivElement>(tilt);
  const { ref: revealRef, shown } = useReveal<HTMLDivElement>();
  const a = ACCENT[accent];
  return (
    <div ref={revealRef} className={cn("h3d [perspective:1200px]", className)}>
      <div
        ref={tiltRef}
        onClick={onClick}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={(e) => {
          if (onClick && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
          }
        }}
        className={cn(
          "glass sheen tilt3d group relative h-full rounded-[16px]",
          onClick && "cursor-pointer",
        )}
        style={{
          ...style,
          "--d": `${delay}ms`,
          animation: shown ? "rise-in 0.8s cubic-bezier(0.16,1,0.3,1) backwards" : undefined,
          borderColor: active ? a.edge : undefined,
          boxShadow: active
            ? `0 0 0 1px ${a.soft}, 0 22px 50px -30px ${a.glow}, inset 0 1px 0 rgba(232,239,248,.09)`
            : undefined,
        } as CSSProperties}
      >
        {/* illuminated border on hover */}
        <span
          className="pointer-events-none absolute inset-0 rounded-[16px] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          style={{
            boxShadow: `inset 0 0 0 1px ${a.edge}, 0 0 30px -6px ${a.glow}`,
          }}
        />
        {/* moving reflection */}
        <span
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[16px]"
          aria-hidden
        >
          <span
            className="absolute -inset-y-8 w-1/3 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background: "linear-gradient(100deg, transparent, rgba(232,239,248,0.07), transparent)",
              animation: "logo-sweep 1.4s ease-in-out infinite",
            }}
          />
        </span>
        {children}
      </div>
    </div>
  );
}

export function DepartmentCard({
  dept,
  agentOnline,
  progress,
  active,
  onClick,
  delay = 0,
}: {
  dept: Department;
  agentOnline: number;
  progress: number;
  active?: boolean;
  onClick?: () => void;
  delay?: number;
}) {
  const a = ACCENT[dept.accent];
  const busy = dept.agents.filter((g) => g.status === "working" || g.status === "thinking" || g.status === "collaborating").length;
  const topStatus = dept.agents[0]?.status ?? "idle";
  return (
    <AnimatedCard accent={dept.accent} delay={delay} onClick={onClick} active={active} tilt={3}>
      <div className="relative p-4">
        <div
          className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full opacity-60 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
          style={{ background: `radial-gradient(circle, ${a.soft}, transparent 70%)` }}
        />
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="font-mono text-[9.5px] tracking-[0.2em]"
                style={{ color: a.hex }}
              >
                {dept.code}
              </span>
              <span className="h-3 w-px bg-steel/25" />
              <span className="text-[9.5px] uppercase tracking-[0.18em] text-steel/70">
                {dept.agents.length} agents
              </span>
            </div>
            <h4
              className="mt-1.5 font-display font-semibold text-frost"
              style={{ fontSize: 15, letterSpacing: "0.05em" }}
            >
              {dept.name}
            </h4>
            <p className="mt-1 text-[11px] text-steel">{dept.tagline}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusDot hex={AGENT_TONE[topStatus]?.hex ?? "#8192AA"} />
            <span className="font-mono text-[9.5px] text-steel">{busy} active</span>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-steel/75">
            <span>Operational progress</span>
            <span className="font-mono text-frost/80">{progress}%</span>
          </div>
          <div className="relative h-1 w-full overflow-hidden rounded-full bg-void-2/80">
            <div
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${progress}%`,
                background: `linear-gradient(90deg, ${a.hex}55, ${a.hex})`,
                boxShadow: `0 0 10px ${a.glow}`,
                transition: "width 1.2s cubic-bezier(0.16,1,0.3,1)",
              }}
            />
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between border-t border-steel/10 pt-3">
          <div className="min-w-0">
            <div className="text-[9px] uppercase tracking-[0.2em] text-steel/60">Director</div>
            <div className="truncate text-[11.5px] text-frost/85">
              {dept.director.name} · {dept.director.title}
            </div>
          </div>
          <span className="flex items-center gap-1 text-[9.5px] uppercase tracking-[0.16em]" style={{ color: a.hex }}>
            {agentOnline} online
          </span>
        </div>
      </div>
    </AnimatedCard>
  );
}
