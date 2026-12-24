import { type CSSProperties, type ReactNode, useMemo } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT, useTilt } from "../../lib/motion.ts";
import type { AccentKey } from "../../lib/types.ts";

/* ============================================================
   DYNAMIC HEADING — dimensional typography that pops off screen
   Entrance: emerges from behind the interface plane, edges
   illuminate, a light sweep travels the lettering, then settles.
   ============================================================ */

type SizeKey = "xs" | "sm" | "md" | "lg" | "xl";

const SIZES: Record<SizeKey, { clamp: string; spacing: string; weight: number }> = {
  xs: { clamp: "clamp(15px, 1.5vw, 19px)", spacing: "0.18em", weight: 600 },
  sm: { clamp: "clamp(20px, 2.4vw, 28px)", spacing: "0.12em", weight: 600 },
  md: { clamp: "clamp(26px, 3.4vw, 40px)", spacing: "0.1em", weight: 600 },
  lg: { clamp: "clamp(32px, 4.4vw, 54px)", spacing: "0.09em", weight: 600 },
  xl: { clamp: "clamp(40px, 6vw, 76px)", spacing: "0.08em", weight: 700 },
};

const STOPS: Record<AccentKey, { a: string; b: string; c: string; edge: string }> = {
  cyan: { a: "#F2FEFF", b: "#A9E6F4", c: "#4E7E96", edge: "rgba(25,213,244,0.8)" },
  teal: { a: "#EEFFFB", b: "#A6E7E0", c: "#4E8F88", edge: "rgba(25,213,197,0.8)" },
  violet: { a: "#F4F0FF", b: "#BDAEFF", c: "#6E5BC7", edge: "rgba(128,101,255,0.85)" },
  gold: { a: "#FFF8E9", b: "#EFD096", c: "#9C7429", edge: "rgba(217,164,65,0.85)" },
  steel: { a: "#FFFFFF", b: "#C3D1E1", c: "#5C7089", edge: "rgba(129,146,170,0.7)" },
};

export function DynamicHeading({
  text,
  kicker,
  accent = "cyan",
  size = "lg",
  align = "left",
  animate = true,
  stagger = 26,
  meta,
  className,
}: {
  text: string;
  kicker?: string;
  accent?: AccentKey;
  size?: SizeKey;
  align?: "left" | "center";
  animate?: boolean;
  stagger?: number;
  meta?: ReactNode;
  className?: string;
}) {
  const tiltRef = useTilt<HTMLDivElement>(3.2, animate);
  const cfg = SIZES[size];
  const stops = STOPS[accent];
  const chars = useMemo(() => Array.from(text), [text]);

  const styleVars = {
    "--dh-a": stops.a,
    "--dh-b": stops.b,
    "--dh-c": stops.c,
    "--dh-edge": stops.edge,
    "--dh-glow": ACCENT[accent].glow,
  } as CSSProperties;

  return (
    <div className={cn("relative", className)}>
      {kicker && (
        <div
          className={cn(
            "mb-3 flex items-center gap-3 text-steel",
            align === "center" && "justify-center",
          )}
          style={{ fontSize: 10.5, letterSpacing: "0.36em", textTransform: "uppercase" }}
        >
          <span
            className="h-px w-8 a-fade"
            style={{ background: ACCENT[accent].hex, boxShadow: `0 0 8px ${ACCENT[accent].hex}`, "--d": "60ms" } as CSSProperties}
          />
          <span className="a-fade" style={{ "--d": "120ms" } as CSSProperties}>
            {kicker}
          </span>
          {align === "center" && (
            <span
              className="h-px w-8 a-fade"
              style={{ background: ACCENT[accent].hex, boxShadow: `0 0 8px ${ACCENT[accent].hex}`, "--d": "180ms" } as CSSProperties}
            />
          )}
        </div>
      )}
      <div className={cn("h3d", align === "center" && "text-center")}>
        <div ref={tiltRef} className="h3d-rig" style={styleVars}>
          <h1
            className="m-0"
            style={{
              fontSize: cfg.clamp,
              letterSpacing: cfg.spacing,
              fontWeight: cfg.weight,
              lineHeight: 1.02,
              textTransform: "uppercase",
            }}
          >
            {chars.map((c, i) => {
              const delay = 60 + i * stagger;
              return (
                <span
                  key={`${c}-${i}`}
                  className="dh-letter"
                  style={{ "--d": animate ? `${delay}ms` : "0ms", animationDuration: animate ? undefined : "0ms" } as CSSProperties}
                >
                  <span className="dh-face">{c}</span>
                  {animate && (
                    <>
                      <span className="dh-edge" aria-hidden>
                        {c}
                      </span>
                      <span className="dh-sweep" aria-hidden>
                        {c}
                      </span>
                    </>
                  )}
                </span>
              );
            })}
          </h1>
        </div>
      </div>
      {meta && (
        <div
          className={cn("mt-4 flex flex-wrap items-center gap-3", align === "center" && "justify-center")}
        >
          {meta}
        </div>
      )}
      {/* under-rule */}
      <div
        className={cn("mt-4 h-px w-full overflow-hidden", align === "center" && "mx-auto max-w-md")}
        style={{ background: "linear-gradient(90deg, transparent, rgba(129,146,170,0.35), transparent)" }}
      >
        <div
          className="h-full w-1/3"
          style={{
            background: `linear-gradient(90deg, transparent, ${ACCENT[accent].hex}, transparent)`,
            animation: animate ? "flow-x 3.4s ease-in-out infinite" : undefined,
          }}
        />
      </div>
    </div>
  );
}

export default DynamicHeading;
