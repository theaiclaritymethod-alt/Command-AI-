import { useEffect, useState } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT, useTilt } from "../../lib/motion.ts";
import type { AccentKey, Director } from "../../lib/types.ts";
import { StatusDot } from "./GlassPanel.tsx";
import { WaveBars } from "./CommandBar.tsx";

/* ============================================================
   AI DIRECTOR PRESENTATION
   Holographic digital-human representation with cinematic
   lighting, subtle movement and voice interaction states.
   ⚠︎ Demonstration avatar + demonstration voice states only.
   ============================================================ */

type VoiceState = "idle" | "speaking" | "listening";

export function DirectorAvatar({
  accent = "cyan",
  speaking = false,
  listening = false,
  size = 320,
  seed = 0,
}: {
  accent?: AccentKey;
  speaking?: boolean;
  listening?: boolean;
  size?: number;
  seed?: number;
}) {
  const a = ACCENT[accent];
  const gid = `da-${accent}-${seed}`;
  const [t, setT] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setT((v) => v + 1), 90);
    return () => window.clearInterval(id);
  }, []);
  const breathe = speaking ? Math.sin(t / 9) * 1.6 : Math.sin(t / 26) * 1.2;

  return (
    <div className="relative" style={{ width: size, height: size * 1.1 }}>
      {/* cinematic department lighting */}
      <div
        className="absolute inset-0 rounded-[20px]"
        style={{
          background: `radial-gradient(circle at 32% 22%, ${a.soft}, transparent 62%),
             radial-gradient(circle at 76% 78%, ${a.soft}, transparent 60%)`,
        }}
      />
      <svg viewBox="0 0 200 220" width={size} height={size * 1.1} className="relative overflow-visible">
        <defs>
          <linearGradient id={`${gid}-body`} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#DCEBF7" stopOpacity="0.5" />
            <stop offset="42%" stopColor="#7E9CB6" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#1A2A3F" stopOpacity="0.5" />
          </linearGradient>
          <linearGradient id={`${gid}-rim`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={a.hex} stopOpacity="0.95" />
            <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.25" />
            <stop offset="100%" stopColor={a.hex} stopOpacity="0.5" />
          </linearGradient>
          <radialGradient id={`${gid}-glow`} cx="50%" cy="50%">
            <stop offset="0%" stopColor={a.hex} stopOpacity="0.5" />
            <stop offset="100%" stopColor={a.hex} stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${gid}-head`}>
            <path d="M56 84 C56 54 74 34 100 34 C126 34 144 54 144 84 C144 104 133 120 119 129 L119 142 L81 142 L81 129 C67 120 56 104 56 84 Z" />
          </clipPath>
          <filter id={`${gid}-soft`}>
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
        </defs>

        {/* halo */}
        <ellipse cx="100" cy="86" rx="78" ry="82" fill={`url(#${gid}-glow)`} opacity="0.5" />

        {/* shoulders / bust */}
        <g style={{ transform: `translateY(${breathe}px)`, transition: "transform .3s linear" }}>
          <path
            d="M100 138 L100 156 M62 168 C62 210 66 218 66 218 L134 218 C134 218 138 210 138 168 C138 156 122 146 100 146 C78 146 62 156 62 168 Z"
            fill={`url(#${gid}-body)`}
            stroke={`url(#${gid}-rim)`}
            strokeWidth="1.2"
          />
          {/* collar detail */}
          <path d="M82 158 C88 170 112 170 118 158" fill="none" stroke={a.hex} strokeWidth="1" opacity="0.5" />
          <path d="M70 196 L130 196" stroke={a.hex} strokeWidth="0.8" opacity="0.25" />
          <circle cx="100" cy="184" r="4.5" fill={a.hex} opacity="0.75" />
          <circle cx="100" cy="184" r="8" fill="none" stroke={a.hex} strokeWidth="0.7" opacity="0.4" />

          {/* head */}
          <path
            d="M56 84 C56 54 74 34 100 34 C126 34 144 54 144 84 C144 104 133 120 119 129 L119 142 L81 142 L81 129 C67 120 56 104 56 84 Z"
            fill={`url(#${gid}-body)`}
            stroke={`url(#${gid}-rim)`}
            strokeWidth="1.4"
          />
          {/* holographic mesh across the face */}
          <g clipPath={`url(#${gid}-head)`} opacity="0.5">
            {Array.from({ length: 14 }).map((_, i) => (
              <line key={`h${i}`} x1="50" y1={30 + i * 8} x2="150" y2={30 + i * 8} stroke={a.hex} strokeWidth="0.4" opacity="0.16" />
            ))}
            {Array.from({ length: 12 }).map((_, i) => (
              <line key={`v${i}`} x1={54 + i * 9} y1="28" x2={54 + i * 9} y2="146" stroke={a.hex} strokeWidth="0.4" opacity="0.1" />
            ))}
          </g>

          {/* refined facial indication */}
          <g stroke="#EAF3FF" fill="none" opacity="0.5" strokeLinecap="round">
            <path d="M76 84 C82 88 88 88 92 85" strokeWidth="1.5" />
            <path d="M108 85 C112 88 118 88 124 84" strokeWidth="1.5" />
            <path d="M100 86 L100 100" strokeWidth="1" opacity="0.35" />
            <path d="M89 111 C95 114 105 114 111 111" strokeWidth="1.2" opacity="0.5" />
          </g>
          {/* eyes glow when speaking */}
          <g>
            <ellipse cx="84" cy="85" rx="4.2" ry="2.4" fill={a.hex} opacity={speaking ? 0.75 : 0.35} />
            <ellipse cx="116" cy="85" rx="4.2" ry="2.4" fill={a.hex} opacity={speaking ? 0.75 : 0.35} />
          </g>
          {/* crest / cranial interface */}
          <path
            d="M56 82 C56 52 74 30 100 30 C126 30 144 52 144 82"
            fill="none"
            stroke={a.hex}
            strokeWidth="1.6"
            opacity="0.8"
          />
          <path d="M100 30 L100 20" stroke={a.hex} strokeWidth="1.2" opacity="0.6" />
          <circle cx="100" cy="17" r="3" fill={a.hex} opacity="0.85" />
          <circle cx="100" cy="17" r="7" fill="none" stroke={a.hex} strokeWidth="0.7" opacity="0.35" />

          {/* cinematic rim light */}
          <path
            d="M56 84 C56 54 74 34 100 34"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            opacity="0.35"
            filter={`url(#${gid}-soft)`}
          />
        </g>

        {/* speaking indicator arcs */}
        {speaking && (
          <g fill="none" stroke={a.hex} opacity="0.5">
            {[0, 1, 2].map((i) => (
              <circle
                key={i}
                cx="100"
                cy="86"
                r={54 + i * 9}
                strokeWidth="0.8"
                strokeDasharray="6 14"
                style={{ animation: `halo-spin ${7 + i * 3}s linear infinite`, transformOrigin: "100px 86px" }}
              />
            ))}
          </g>
        )}
        {listening && (
          <circle cx="100" cy="86" r="62" fill="none" stroke="#19D5C5" strokeWidth="1" opacity="0.6">
            <animate attributeName="r" values="56;68;56" dur="2.4s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.6;0.15;0.6" dur="2.4s" repeatCount="indefinite" />
          </circle>
        )}

        {/* hologram base plate */}
        <g opacity="0.75">
          <ellipse cx="100" cy="222" rx="62" ry="9" fill={a.hex} opacity="0.12" />
          <ellipse cx="100" cy="222" rx="44" ry="6" fill="none" stroke={a.hex} strokeWidth="0.8" opacity="0.5" />
          <ellipse cx="100" cy="222" rx="26" ry="3.6" fill="none" stroke={a.hex} strokeWidth="0.6" opacity="0.35" />
        </g>
      </svg>

      {/* scan line */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px]">
        <div
          className="absolute inset-x-0 h-16"
          style={{
            background: `linear-gradient(to bottom, transparent, ${a.hex}1F, transparent)`,
            animation: "scan 5.5s ease-in-out infinite",
          }}
        />
      </div>
    </div>
  );
}

export function DirectorProfile({
  director,
  accent,
  departmentName,
  className,
  compact = false,
}: {
  director: Director;
  accent: AccentKey;
  departmentName: string;
  className?: string;
  compact?: boolean;
}) {
  const [voice, setVoice] = useState<VoiceState>("speaking");
  const tiltRef = useTilt<HTMLDivElement>(2.5);
  const a = ACCENT[accent];

  useEffect(() => {
    if (voice !== "speaking") return;
    const id = window.setTimeout(() => setVoice("idle"), 16000);
    return () => window.clearTimeout(id);
  }, [voice]);

  return (
    <div ref={tiltRef} className={cn("tilt3d relative", className)}>
      <div
        className="relative overflow-hidden rounded-[18px] border"
        style={{
          borderColor: "rgba(129,146,170,0.18)",
          background: `linear-gradient(165deg, ${a.soft}, rgba(11,18,32,0.85) 55%, rgba(8,13,24,0.95))`,
          boxShadow: `inset 0 1px 0 rgba(232,239,248,0.08), 0 30px 70px -40px ${a.glow}`,
        }}
      >
        {/* department backdrop */}
        <div className="absolute inset-0 opacity-70">
          <div className="ambient-grid absolute inset-0" />
          <div
            className="absolute inset-x-0 bottom-0 h-1/2"
            style={{ background: `linear-gradient(to top, ${a.hex}18, transparent)` }}
          />
        </div>

        <div className={cn("relative flex flex-col items-center", compact ? "p-4" : "p-5")}>
          <div className="flex w-full items-center justify-between">
            <span className="chip" style={{ color: a.hex, borderColor: `${a.hex}44` }}>
              AI Director
            </span>
            <span className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.14em] text-steel/70 uppercase">
              <StatusDot hex={voice === "speaking" ? a.hex : voice === "listening" ? "#19D5C5" : "#8192AA"} still={voice === "idle"} />
              {voice === "speaking" ? "Briefing" : voice === "listening" ? "Listening" : "Standby"}
            </span>
          </div>

          <div className="relative mt-1 flex items-center justify-center">
            <DirectorAvatar
              accent={accent}
              speaking={voice === "speaking"}
              listening={voice === "listening"}
              size={compact ? 210 : 268}
              seed={director.id.length}
            />
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2">
              <WaveBars active={voice !== "idle"} hex={a.hex} count={13} height={22} />
            </div>
          </div>

          <div className="mt-1 text-center">
            <h3
              className="font-display font-semibold text-frost"
              style={{ fontSize: 21, letterSpacing: "0.14em", textShadow: `0 0 24px ${a.glow}` }}
            >
              {director.name}
            </h3>
            <p className="mt-1 text-[11px] uppercase tracking-[0.2em]" style={{ color: a.hex }}>
              {director.title}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-steel/70">{departmentName}</p>
          </div>

          <p className="mt-3.5 border-t border-steel/12 pt-3.5 text-[12px] leading-relaxed text-frost/80 italic">
            “{director.briefing}”
          </p>

          <div className="mt-3 grid w-full grid-cols-2 gap-2 text-left">
            <div className="rounded-lg border border-steel/12 bg-void-2/50 px-2.5 py-2">
              <div className="text-[8.5px] uppercase tracking-[0.18em] text-steel/60">Voice profile</div>
              <div className="mt-0.5 truncate text-[10.5px] text-frost/85">{director.voice}</div>
            </div>
            <div className="rounded-lg border border-steel/12 bg-void-2/50 px-2.5 py-2">
              <div className="text-[8.5px] uppercase tracking-[0.18em] text-steel/60">Delivery style</div>
              <div className="mt-0.5 truncate text-[10.5px] text-frost/85">{director.voiceStyle}</div>
            </div>
          </div>

          <div className="mt-3 flex w-full flex-wrap items-center gap-2">
            <button className="btn flex-1" data-variant="primary" onClick={() => setVoice("speaking")}>
              ▶ Briefing
            </button>
            <button className="btn flex-1" onClick={() => setVoice("listening")}>
              ◉ Listen
            </button>
            <button className="btn" onClick={() => setVoice("idle")}>
              ■ Stop
            </button>
          </div>
          <p className="mt-2.5 text-center text-[8.5px] tracking-[0.16em] text-steel/55 uppercase">
            Demonstration avatar &amp; voice states · no live voice service connected
          </p>
        </div>
      </div>
    </div>
  );
}

export default DirectorProfile;
