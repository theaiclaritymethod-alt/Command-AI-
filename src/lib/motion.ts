import { useEffect, useRef, useState } from "react";

/* ============================================================
   COMMAND AI — MOTION / INTERACTION PRIMITIVES
   Small dependency-free hooks powering the global animation
   framework. All of them respect reduced-motion preferences.
   ============================================================ */

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Global reduced-motion state (media query + manual override). */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      setReduced(mq.matches);
      document.documentElement.classList.toggle("rm", mq.matches);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return reduced;
}

/**
 * Subtle 3D tilt driven by pointer position. Writes --tx / --ty (degrees)
 * straight to the node so React never re-renders during movement.
 */
export function useTilt<T extends HTMLElement>(max = 5, enabled = true) {
  const ref = useRef<T | null>(null);
  const frame = useRef(0);
  const target = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const render = () => {
      el.style.setProperty("--tx", target.current.x.toFixed(2));
      el.style.setProperty("--ty", target.current.y.toFixed(2));
      frame.current = 0;
    };
    const schedule = () => {
      if (!frame.current) frame.current = requestAnimationFrame(render);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.current.x = ((e.clientX - r.left) / r.width - 0.5) * max * 2;
      target.current.y = ((e.clientY - r.top) / r.height - 0.5) * max * 2;
      schedule();
    };
    const onLeave = () => {
      target.current.x = 0;
      target.current.y = 0;
      schedule();
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [max, enabled]);

  return ref;
}

/** One-shot reveal when an element enters the viewport. */
export function useReveal<T extends HTMLElement>(rootMargin = "-8% 0px") {
  const ref = useRef<T | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return { ref, shown };
}

/** Animated numeric counter that eases into its target value. */
export function useCountUp(target: number, active = true, duration = 1100) {
  const [value, setValue] = useState(0);
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  useEffect(() => {
    if (!active) return;
    if (reduced.current) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = clamp((now - start) / duration, 0, 1);
      setValue(Math.round(easeOutCubic(t) * target));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active, duration]);
  return value;
}

/** Drives "live looking" demo telemetry without touching the data layer. */
export function useLiveTick(ms = 3200) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setTick((t) => t + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return tick;
}

/** Delayed mount used for staggered entrances. */
export function useDelayedMount(ms: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(true), ms);
    return () => window.clearTimeout(id);
  }, [ms]);
  return on;
}

/** Rotates through a list of demo strings (typing / rotating status lines). */
export function useRotator(items: string[], ms = 3800) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % items.length), ms);
    return () => window.clearInterval(id);
  }, [items, ms]);
  return items[i % items.length];
}

/** Accent token map — one place to define department colouring. */
export const ACCENT: Record<
  string,
  { hex: string; soft: string; edge: string; glow: string; text: string }
> = {
  cyan: {
    hex: "#19D5F4",
    soft: "rgba(25,213,244,0.12)",
    edge: "rgba(25,213,244,0.45)",
    glow: "rgba(25,213,244,0.55)",
    text: "#B7F2FF",
  },
  teal: {
    hex: "#19D5C5",
    soft: "rgba(25,213,197,0.12)",
    edge: "rgba(25,213,197,0.45)",
    glow: "rgba(25,213,197,0.55)",
    text: "#BFF6EF",
  },
  violet: {
    hex: "#8065FF",
    soft: "rgba(128,101,255,0.14)",
    edge: "rgba(128,101,255,0.5)",
    glow: "rgba(128,101,255,0.6)",
    text: "#DCD4FF",
  },
  gold: {
    hex: "#D9A441",
    soft: "rgba(217,164,65,0.14)",
    edge: "rgba(217,164,65,0.5)",
    glow: "rgba(217,164,65,0.6)",
    text: "#FFEBC7",
  },
  steel: {
    hex: "#8192AA",
    soft: "rgba(129,146,170,0.12)",
    edge: "rgba(129,146,170,0.4)",
    glow: "rgba(129,146,170,0.45)",
    text: "#DCE6F2",
  },
};

export const AGENT_TONE: Record<string, { hex: string; label: string }> = {
  idle: { hex: "#8192AA", label: "Idle" },
  working: { hex: "#19D5F4", label: "Working" },
  thinking: { hex: "#8065FF", label: "Thinking" },
  collaborating: { hex: "#19D5C5", label: "Collaborating" },
  awaiting: { hex: "#D9A441", label: "Awaiting" },
  completed: { hex: "#19D5C5", label: "Completed" },
  error: { hex: "#FF6B6B", label: "Error" },
  offline: { hex: "#46586F", label: "Offline" },
};

export const STATUS_TONE: Record<string, { hex: string; label: string }> = {
  "on-track": { hex: "#19D5C5", label: "On track" },
  "at-risk": { hex: "#D9A441", label: "At risk" },
  review: { hex: "#8065FF", label: "In review" },
  complete: { hex: "#19D5F4", label: "Complete" },
  queued: { hex: "#8192AA", label: "Queued" },
  active: { hex: "#19D5C5", label: "Active" },
  scheduled: { hex: "#8192AA", label: "Scheduled" },
  paused: { hex: "#D9A441", label: "Paused" },
  delivered: { hex: "#19D5F4", label: "Delivered" },
};

/** Deterministic pseudo-random for stable demo visuals. */
export function seeded(i: number, salt = 1) {
  const x = Math.sin(i * 12.9898 * salt) * 43758.5453;
  return x - Math.floor(x);
}
