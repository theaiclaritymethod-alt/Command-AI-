import { type CSSProperties } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT } from "../../lib/motion.ts";
import type { Notification } from "../../lib/types.ts";
import { StatusDot } from "./GlassPanel.tsx";

/* ============================================================
   OPERATIONAL NOTIFICATIONS
   ============================================================ */

const TONE: Record<Notification["tone"], { hex: string; label: string }> = {
  info: { hex: "#19D5F4", label: "Information" },
  success: { hex: "#19D5C5", label: "Resolved" },
  warning: { hex: "#D9A441", label: "Attention" },
  critical: { hex: "#FF6B6B", label: "Critical" },
};

export function NotificationRow({ n, delay = 0 }: { n: Notification; delay?: number }) {
  const t = TONE[n.tone];
  return (
    <div
      className="a-slide-left relative rounded-[14px] border px-3.5 py-3"
      style={
        {
          "--d": `${delay}ms`,
          borderColor: `${t.hex}33`,
          background: `linear-gradient(170deg, ${t.hex}12, rgba(11,18,32,0.6))`,
          boxShadow: `inset 0 1px 0 rgba(232,239,248,0.06), 0 0 26px -14px ${t.hex}`,
        } as CSSProperties
      }
    >
      <div className="flex items-start gap-2.5">
        <StatusDot hex={t.hex} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="truncate text-[12.5px] font-medium text-frost">{n.title}</h4>
            <span className="shrink-0 font-mono text-[9px] text-steel/70">{n.time}</span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-steel">{n.body}</p>
        </div>
      </div>
    </div>
  );
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: Notification[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="pointer-events-none fixed top-20 right-4 z-[60] flex w-[330px] flex-col gap-2.5">
      {toasts.map((n, i) => (
        <div key={n.id} className="pointer-events-auto relative">
          <NotificationRow n={n} delay={i * 90} />
          <button
            onClick={() => onDismiss(n.id)}
            className="absolute top-2 right-2 text-[11px] text-steel/60 transition hover:text-frost"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function NotificationDrawer({
  notifications,
  className,
}: {
  notifications: Notification[];
  className?: string;
}) {
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <div className={cn("glass sheen rounded-[18px]", className)}>
      <div className="flex items-center justify-between border-b border-steel/12 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="dot" style={{ background: "#D9A441", color: "#D9A441", boxShadow: "0 0 8px #D9A441" }} />
          <h3 className="font-display text-[12px] font-semibold tracking-[0.2em] uppercase text-frost">
            Operational notifications
          </h3>
        </div>
        <span className="chip" style={{ color: unread ? "#D9A441" : undefined }}>{unread} new</span>
      </div>
      <div className="scroll-thin max-h-[420px] space-y-2.5 overflow-y-auto p-3">
        {notifications.map((n, i) => (
          <NotificationRow key={n.id} n={n} delay={i * 80} />
        ))}
      </div>
    </div>
  );
}

export function SystemHealthRow({
  label,
  value,
  detail,
  status,
  delay = 0,
}: {
  label: string;
  value: number;
  detail: string;
  status: "nominal" | "elevated" | "degraded";
  delay?: number;
}) {
  const hex = status === "nominal" ? "#19D5C5" : status === "elevated" ? "#19D5F4" : "#D9A441";
  return (
    <div
      className="a-rise"
      style={{ "--d": `${delay}ms`, animation: "slide-up .5s cubic-bezier(.16,1,.3,1) backwards" } as CSSProperties}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <StatusDot hex={hex} still={status === "nominal"} />
          <span className="truncate text-[11.5px] text-frost/85">{label}</span>
        </div>
        <span className="shrink-0 font-mono text-[10.5px]" style={{ color: hex }}>
          {value}%
        </span>
      </div>
      <div className="relative mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-void-2/80">
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${value}%`, background: hex, boxShadow: `0 0 8px ${hex}` }}
        />
      </div>
      <div className="mt-1 text-[9.5px] tracking-[0.1em] text-steel/65 uppercase">{detail}</div>
    </div>
  );
}

export function ActivityFeed({
  events,
  departments,
  className,
}: {
  events: { id: string; time: string; actor: string; departmentId: string; text: string; kind: string }[];
  departments: Record<string, { name: string; accent: keyof typeof ACCENT }>;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      {events.map((e, i) => {
        const d = departments[e.departmentId];
        const a = ACCENT[d?.accent ?? "steel"];
        return (
          <div
            key={e.id}
            className="a-slide-up group relative flex gap-3 rounded-lg py-1.5 pl-3 transition hover:bg-steel/5"
            style={{ "--d": `${i * 45}ms` } as CSSProperties}
          >
            <span
              className="absolute top-3 bottom-3 left-0 w-px"
              style={{ background: `linear-gradient(to bottom, ${a.hex}, transparent)` }}
            />
            <span className="w-9 shrink-0 font-mono text-[9.5px] text-steel/60">{e.time}</span>
            <span className="w-[76px] shrink-0 truncate text-[10px] tracking-[0.1em]" style={{ color: a.hex }}>
              {e.actor}
            </span>
            <span className="min-w-0 flex-1 text-[11.5px] leading-snug text-frost/75">{e.text}</span>
          </div>
        );
      })}
    </div>
  );
}
