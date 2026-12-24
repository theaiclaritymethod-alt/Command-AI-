import { useMemo, type ReactNode } from "react";
import { seeded } from "../../lib/motion.ts";

/* ============================================================
   ENVIRONMENT — restrained ambient effects
   ============================================================ */

export function AmbientBackground({
  particles = true,
  accentA = "25,213,244",
  accentB = "128,101,255",
  intensity = 1,
}: {
  particles?: boolean;
  accentA?: string;
  accentB?: string;
  intensity?: number;
}) {
  const dots = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: seeded(i + 1) * 100,
        delay: seeded(i + 7) * 16,
        dur: 16 + seeded(i + 13) * 16,
        size: 1 + seeded(i + 21) * 2,
        dx: (seeded(i + 31) - 0.5) * 160,
        op: 0.25 + seeded(i + 41) * 0.5,
      })),
    [],
  );

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-void">
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 70% 50% at 18% 8%, rgba(${accentA},${0.13 * intensity}), transparent 60%),
            radial-gradient(ellipse 60% 45% at 86% 4%, rgba(${accentB},${0.14 * intensity}), transparent 62%),
            radial-gradient(ellipse 80% 60% at 50% 108%, rgba(${accentA},${0.08 * intensity}), transparent 60%),
            linear-gradient(180deg, #080D18 0%, #0B1220 42%, #080D18 100%)`,
        }}
      />
      <div className="ambient-grid absolute inset-0" />
      {particles && (
        <div className="absolute inset-0">
          {dots.map((d, i) => (
            <span
              key={i}
              className="absolute bottom-0 rounded-full"
              style={{
                left: `${d.left}%`,
                width: d.size,
                height: d.size,
                background: i % 3 === 0 ? accentB : accentA,
                boxShadow: `0 0 6px ${i % 3 === 0 ? accentB : accentA}`,
                opacity: d.op,
                animation: `drift ${d.dur}s linear ${d.delay}s infinite`,
                ["--dx" as string]: `${d.dx}px`,
              }}
            />
          ))}
        </div>
      )}
      <div
        className="absolute inset-x-0 bottom-0 h-1/3"
        style={{ background: "linear-gradient(to top, rgba(8,13,24,0.9), transparent)" }}
      />
    </div>
  );
}

export function HorizonGlow({ hex = "#19D5F4" }: { hex?: string }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
      style={{
        background: `radial-gradient(ellipse 60% 100% at 50% 100%, ${hex}22, transparent 70%)`,
      }}
    />
  );
}

/* ============================================================
   PAGE TRANSITION — layered depth entrance
   ============================================================ */

export function PageTransition({ pageKey, children }: { pageKey: string; children: ReactNode }) {
  return (
    <div key={pageKey} className="relative">
      <div
        className="h3d"
        style={{ perspective: "1400px", animation: "fade-in 0.4s ease backwards" }}
      >
        {children}
      </div>
    </div>
  );
}

export function SweepOverlay({ delay = 200 }: { delay?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-y-0 w-1/4"
        style={{
          background: "linear-gradient(100deg, transparent, rgba(25,213,244,0.09), transparent)",
          animation: `logo-sweep 1.3s cubic-bezier(0.4,0,0.2,1) ${delay}ms backwards`,
        }}
      />
    </div>
  );
}
