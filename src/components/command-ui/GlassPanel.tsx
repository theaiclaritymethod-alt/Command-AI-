import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT, useReveal } from "../../lib/motion.ts";
import type { AccentKey } from "../../lib/types.ts";

/* ============================================================
   GLASS SURFACE PRIMITIVES
   ============================================================ */

export function GlassPanel({
  children,
  className,
  accent = "steel",
  active = false,
  brackets = false,
  delay = 0,
  animate = true,
  depth = 1,
  style,
  onClick,
}: {
  children?: ReactNode;
  className?: string;
  accent?: AccentKey;
  active?: boolean;
  brackets?: boolean;
  delay?: number;
  animate?: boolean;
  depth?: 0 | 1 | 2 | 3;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  const shadow =
    depth === 2
      ? "inset 0 1px 0 rgba(232,239,248,0.1), 0 34px 80px -40px rgba(0,0,0,0.95), 0 2px 14px -8px rgba(0,0,0,0.8)"
      : depth === 3
        ? "inset 0 1px 0 rgba(232,239,248,0.12), 0 50px 110px -50px rgba(0,0,0,1), 0 4px 22px -10px rgba(0,0,0,0.9)"
        : undefined;
  return (
    <div
      onClick={onClick}
      data-active={active ? "true" : undefined}
      className={cn(
        "glass sheen relative rounded-[18px]",
        brackets && "brackets",
        onClick && "cursor-pointer",
        className,
      )}
      style={{
        ...(shadow ? { boxShadow: shadow } : {}),
        ...style,
        ...(animate
          ? ({ "--d": `${delay}ms`, animation: "rise-in 0.8s cubic-bezier(0.16,1,0.3,1) backwards" } as CSSProperties)
          : {}),
        ...(active
          ? {
              borderColor: ACCENT[accent].edge,
              boxShadow: `0 0 0 1px ${ACCENT[accent].soft}, 0 24px 60px -34px ${ACCENT[accent].glow}, inset 0 1px 0 rgba(232,239,248,0.09)`,
            }
          : {}),
      }}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  title,
  sub,
  accent = "cyan",
  right,
  className,
}: {
  title: string;
  sub?: string;
  accent?: AccentKey;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-4 pb-3", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: ACCENT[accent].hex, boxShadow: `0 0 10px ${ACCENT[accent].hex}` }}
          />
          <h3
            className="truncate font-display font-semibold text-frost"
            style={{ fontSize: 12.5, letterSpacing: "0.2em", textTransform: "uppercase" }}
          >
            {title}
          </h3>
        </div>
        {sub && <p className="mt-1.5 text-[11.5px] leading-relaxed text-steel">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  );
}

export function StatusDot({
  hex,
  still = false,
  size = 7,
}: {
  hex: string;
  still?: boolean;
  size?: number;
}) {
  return (
    <span
      className="dot"
      data-still={still ? "true" : undefined}
      style={{
        width: size,
        height: size,
        background: hex,
        color: hex,
        boxShadow: `0 0 8px ${hex}`,
      }}
    />
  );
}

export function ProgressBar({
  value,
  accent = "cyan",
  height = 4,
  delay = 0,
  showTrack = true,
}: {
  value: number;
  accent?: AccentKey;
  height?: number;
  delay?: number;
  showTrack?: boolean;
}) {
  return (
    <div
      className={cn("relative w-full overflow-hidden rounded-full", showTrack && "bg-void-2/80")}
      style={{ height }}
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full"
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
          background: `linear-gradient(90deg, ${ACCENT[accent].hex}44, ${ACCENT[accent].hex})`,
          boxShadow: `0 0 10px ${ACCENT[accent].glow}`,
          transition: "width 1.2s cubic-bezier(0.16,1,0.3,1)",
          animation: `slide-up 0.2s ease backwards ${delay}ms`,
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(100deg, transparent 40%, rgba(255,255,255,0.35) 50%, transparent 60%)",
          backgroundSize: "220% 100%",
          animation: "shimmer 2.6s linear infinite",
          opacity: 0.35,
        }}
      />
    </div>
  );
}

export function StatBlock({
  label,
  value,
  delta,
  tone = "flat",
  accent = "cyan",
  delay = 0,
}: {
  label: string;
  value: ReactNode;
  delta?: string;
  tone?: "up" | "down" | "flat";
  accent?: AccentKey;
  delay?: number;
}) {
  const { ref, shown } = useReveal<HTMLDivElement>();
  const toneHex = tone === "up" ? "#19D5C5" : tone === "down" ? "#D9A441" : "#8192AA";
  return (
    <div
      ref={ref}
      className={cn("relative rounded-xl border border-steel/12 px-3.5 py-3", shown && "a-rise")}
      style={{ background: "linear-gradient(170deg, rgba(232,239,248,0.045), rgba(11,18,32,0.5))", "--d": `${delay}ms` } as CSSProperties}
    >
      <div
        className="absolute inset-x-3 top-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${ACCENT[accent].hex}66, transparent)` }}
      />
      <div className="text-[9.5px] font-medium uppercase tracking-[0.18em] text-steel/80">{label}</div>
      <div className="mt-1.5 flex items-end gap-2">
        <span
          className="font-display text-[22px] leading-none font-semibold text-frost"
          style={{ textShadow: `0 0 18px ${ACCENT[accent].soft}` }}
        >
          {value}
        </span>
        {delta && (
          <span className="pb-0.5 font-mono text-[10px]" style={{ color: toneHex }}>
            {tone === "up" ? "▲" : tone === "down" ? "▼" : "•"} {delta}
          </span>
        )}
      </div>
    </div>
  );
}

export function KeyValue({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-steel/10 py-1.5 last:border-0">
      <span className="text-[10px] uppercase tracking-[0.16em] text-steel/75">{k}</span>
      <span className="text-right text-[12px] text-frost/90">{v}</span>
    </div>
  );
}

export function Divider({ label }: { label?: string }) {
  if (!label)
    return <div className="my-3 h-px w-full bg-gradient-to-r from-transparent via-steel/20 to-transparent" />;
  return (
    <div className="my-3 flex items-center gap-3">
      <span className="text-[9.5px] font-semibold uppercase tracking-[0.24em] text-steel/70">{label}</span>
      <div className="h-px flex-1 bg-gradient-to-r from-steel/25 to-transparent" />
    </div>
  );
}
