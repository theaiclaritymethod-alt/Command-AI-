import { cn } from "@/utils/cn";

/* ============================================================
   COMMAND AI — BRAND MARK
   Geometric triangular symbol, metallic gold, dimensional depth,
   illuminated edges and a polished introduction animation.
   ============================================================ */

type Size = "sm" | "md" | "lg" | "xl";

const MARK_SIZE: Record<Size, number> = { sm: 26, md: 38, lg: 62, xl: 128 };
const WORD_SIZE: Record<Size, number> = { sm: 12, md: 16, lg: 26, xl: 46 };

export function CommandMark({
  size = "md",
  intro = false,
  className,
}: {
  size?: Size;
  intro?: boolean;
  className?: string;
}) {
  const px = MARK_SIZE[size];
  return (
    <svg
      viewBox="0 0 120 120"
      width={px}
      height={px}
      className={cn("shrink-0 overflow-visible", className)}
      aria-hidden
    >
      <defs>
        <linearGradient id="cmdGold" x1="8%" y1="0%" x2="92%" y2="100%">
          <stop offset="0%" stopColor="#FFF5DC" />
          <stop offset="26%" stopColor="#EAC67C" />
          <stop offset="54%" stopColor="#D9A441" />
          <stop offset="78%" stopColor="#926A21" />
          <stop offset="100%" stopColor="#F5DFAC" />
        </linearGradient>
        <linearGradient id="cmdGoldEdge" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF9EA" />
          <stop offset="100%" stopColor="#D9A441" />
        </linearGradient>
        <radialGradient id="cmdCore" cx="50%" cy="50%">
          <stop offset="0%" stopColor="#FFF8E6" />
          <stop offset="60%" stopColor="#E7C77E" />
          <stop offset="100%" stopColor="rgba(217,164,65,0)" />
        </radialGradient>
        <filter id="cmdGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* dimensional extrusion */}
      <g transform="translate(2.4 3.2)" opacity="0.5">
        <path d="M60 14 L106 96 L14 96 Z" fill="none" stroke="#05080F" strokeWidth="3.2" strokeLinejoin="round" />
        <path d="M60 38 L82 78 L38 78 Z" fill="none" stroke="#05080F" strokeWidth="2" strokeLinejoin="round" />
      </g>

      {/* outer triangle — forms from illuminated lines */}
      <g
        fill="none"
        stroke="url(#cmdGold)"
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        filter="url(#cmdGlow)"
      >
        <path
          className={intro ? "cmd-draw" : undefined}
          style={intro ? ({ "--d": "120ms" } as React.CSSProperties) : undefined}
          d="M60 14 L106 96 L14 96 Z"
        />
        <path
          className={intro ? "cmd-draw" : undefined}
          style={intro ? ({ "--d": "320ms", opacity: 0.85 } as React.CSSProperties) : { opacity: 0.85 }}
          d="M60 38 L83 79 L37 79 Z"
        />
      </g>

      {/* inner inverted triangle — geometric depth */}
      <path
        d="M60 46 L70 64 L50 64 Z"
        fill="url(#cmdGold)"
        className={intro ? "cmd-pop" : undefined}
        style={intro ? ({ "--d": "700ms" } as React.CSSProperties) : undefined}
      />
      <path d="M60 64 L74 88 L46 88 Z" fill="url(#cmdGold)" opacity="0.55" />

      {/* AI core + radiating intelligence lines */}
      <circle cx="60" cy="56" r="9" fill="url(#cmdCore)" opacity="0.9" className={intro ? "cmd-pop" : undefined} style={intro ? ({ "--d": "820ms" } as React.CSSProperties) : undefined} />
      <g
        stroke="url(#cmdGoldEdge)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.9"
        className={intro ? "cmd-draw" : undefined}
        style={intro ? ({ "--d": "520ms" } as React.CSSProperties) : undefined}
      >
        <path d="M60 56 L60 44" />
        <path d="M60 56 L51 61" />
        <path d="M60 56 L69 61" />
        <path d="M60 56 L60 68" />
      </g>
      <circle cx="60" cy="56" r="2.6" fill="#FFF8E6" />

      {/* illuminated edge */}
      <path
        d="M60 14 L106 96"
        stroke="#FFF3D2"
        strokeWidth="1.1"
        opacity="0.85"
        strokeLinecap="round"
        className={intro ? "cmd-draw" : undefined}
        style={intro ? ({ "--d": "600ms" } as React.CSSProperties) : undefined}
      />
      {/* orbit ring */}
      <ellipse
        cx="60"
        cy="60"
        rx="52"
        ry="52"
        fill="none"
        stroke="url(#cmdGoldEdge)"
        strokeWidth="0.8"
        strokeDasharray="3 9"
        opacity="0.4"
        className={intro ? "cmd-settle" : "a-spin-slow"}
        style={{ transformOrigin: "60px 60px" }}
      />
    </svg>
  );
}

export function CommandLogo({
  size = "md",
  intro = false,
  tagline = true,
  layout = "row",
  className,
}: {
  size?: Size;
  intro?: boolean;
  tagline?: boolean;
  layout?: "row" | "stack";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center",
        layout === "row" ? "gap-3" : "flex-col gap-2 text-center",
        className,
      )}
    >
      <div className="relative overflow-hidden rounded-lg" style={{ padding: 2 }}>
        <CommandMark size={size} intro={intro} />
        {intro && (
          <div
            className="pointer-events-none absolute inset-0 cmd-sweep"
            style={{
              background:
                "linear-gradient(100deg, transparent 38%, rgba(255,240,200,0.9) 50%, transparent 62%)",
              mixBlendMode: "color-dodge",
            }}
          />
        )}
      </div>
      <div className={cn(layout === "row" ? "text-left" : "items-center")}>
        <div
          className={cn("font-display font-semibold metal-gold", intro && "cmd-word")}
          style={{
            fontSize: WORD_SIZE[size],
            letterSpacing: "0.24em",
            lineHeight: 1,
          }}
        >
          COMMAND&nbsp;AI
        </div>
        {tagline && (
          <div
            className={cn("mt-1 font-medium text-steel", intro && "cmd-tag")}
            style={{ fontSize: size === "xl" ? 13 : size === "lg" ? 10 : 7.5, letterSpacing: "0.3em" }}
          >
            YOUR INTELLIGENT OPERATIONS HEADQUARTERS
          </div>
        )}
      </div>
    </div>
  );
}

export default CommandLogo;
