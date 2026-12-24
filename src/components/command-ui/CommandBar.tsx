import { useEffect, useRef, useState } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { demoCommandResponse, DEMO_SUGGESTIONS } from "../../lib/data.ts";
import type { CommandTurn } from "../../lib/types.ts";

/* ============================================================
   UNIVERSAL COMMAND INTERFACE
   Persistent floating command bar — the primary communication
   point between the operator and the Command AI orchestrator.
   ⚠︎ Demonstration interactions only. No live orchestrator is
   contacted from this prototype.
   ============================================================ */

export function WaveBars({
  active = true,
  hex = "#19D5F4",
  count = 9,
  height = 20,
  className,
}: {
  active?: boolean;
  hex?: string;
  count?: number;
  height?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-[3px]", className)} style={{ height }}>
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          style={{
            width: 2,
            height: "100%",
            borderRadius: 2,
            background: hex,
            boxShadow: `0 0 6px ${hex}`,
            transformOrigin: "center",
            animation: active ? `wave ${0.7 + (i % 4) * 0.14}s ease-in-out ${i * 0.06}s infinite` : undefined,
            transform: active ? undefined : "scaleY(0.22)",
            opacity: active ? 0.95 : 0.4,
            transition: "transform 0.4s ease, opacity 0.4s ease",
          }}
        />
      ))}
    </div>
  );
}

type Mode = "idle" | "listening" | "processing";

export function CommandBar({
  accent = "#19D5F4",
  onStartListening,
  className,
}: {
  accent?: string;
  onStartListening?: () => void;
  className?: string;
}) {
  const [mode, setMode] = useState<Mode>("idle");
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<CommandTurn[]>([]);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, draft]);

  const now = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

  function send(text: string) {
    const value = text.trim();
    if (!value || mode !== "idle") return;
    setInput("");
    const id = `t${Date.now()}`;
    setTurns((t) => [...t, { id, role: "user", text: value, time: now() }]);
    setMode("processing");
    setDraft("");
    const { intent, routed, response } = demoCommandResponse(value);
    let i = 0;
    const type = window.setInterval(() => {
      i += 2;
      setDraft(response.slice(0, i));
      if (i >= response.length) {
        window.clearInterval(type);
        setTurns((t) => [
          ...t,
          { id: `${id}-r`, role: "orchestrator", text: response, time: now(), intent, routed },
        ]);
        setDraft("");
        setMode("idle");
      }
    }, 14);
    timers.current.push(type);
  }

  function startListening() {
    if (mode !== "idle") return;
    onStartListening?.();
    setMode("listening");
    const phrase = DEMO_SUGGESTIONS[Math.floor(Math.random() * DEMO_SUGGESTIONS.length)];
    let i = 0;
    const ghost = window.setInterval(() => {
      i += 1;
      setInput(phrase.slice(0, i));
      if (i >= phrase.length) {
        window.clearInterval(ghost);
        timers.current.push(window.setTimeout(() => send(phrase), 420));
      }
    }, 32);
    timers.current.push(ghost);
  }

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center lg:pl-[236px]",
        className,
      )}
    >
      {/* conversation area */}
      <div
        className="pointer-events-auto w-full max-w-[760px] px-3 transition-all duration-500"
        style={{
          maxHeight: open ? 420 : 0,
          opacity: open ? 1 : 0,
          transform: open ? "translateY(0)" : "translateY(16px)",
        }}
      >
        <div className="glass-deep sheen mb-3 flex max-h-[400px] flex-col rounded-[18px]">
          <div className="flex items-center justify-between border-b border-steel/12 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="dot" style={{ background: accent, color: accent, boxShadow: `0 0 8px ${accent}` }} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-frost/85">
                Command interface
              </span>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="text-[10px] uppercase tracking-[0.18em] text-steel transition hover:text-frost"
            >
              Collapse
            </button>
          </div>
          <div ref={scrollRef} className="scroll-thin flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {turns.length === 0 && !draft && (
              <div className="space-y-3 py-2">
                <p className="text-[12px] leading-relaxed text-steel">
                  Instruct the orchestrator in natural language. Departments, agents, missions and
                  workflows can be addressed directly.
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEMO_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="chip transition hover:border-neon-cyan/50 hover:text-frost"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((t) => (
              <div
                key={t.id}
                className={cn("a-slide-up flex flex-col", t.role === "user" ? "items-end" : "items-start")}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-[12.5px] leading-relaxed",
                    t.role === "user"
                      ? "border border-neon-cyan/30 bg-neon-cyan/10 text-frost"
                      : "border border-steel/15 bg-void-2/70 text-frost/90",
                  )}
                  style={
                    t.role === "orchestrator"
                      ? { boxShadow: "inset 0 1px 0 rgba(232,239,248,0.08)" }
                      : undefined
                  }
                >
                  {t.role === "orchestrator" && (
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-[9px] font-semibold uppercase tracking-[0.2em]" style={{ color: accent }}>
                        ORION · Orchestrator
                      </span>
                      {t.intent && <span className="chip font-mono" style={{ fontSize: 8.5 }}>{t.intent}</span>}
                      {t.routed?.map((r) => (
                        <span key={r} className="chip" style={{ fontSize: 8.5 }}>→ {r}</span>
                      ))}
                    </div>
                  )}
                  {t.text}
                </div>
                <span className="mt-1 font-mono text-[9px] text-steel/60">{t.time}</span>
              </div>
            ))}
            {mode === "processing" && (
              <div className="a-slide-up flex items-start">
                <div className="rounded-[14px] border border-steel/15 bg-void-2/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-frost/90">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.2em]" style={{ color: accent }}>
                      ORION · Routing instruction
                    </span>
                  </div>
                  {draft}
                  <span className="a-blink ml-0.5" style={{ color: accent }}>
                    ▌
                  </span>
                </div>
              </div>
            )}
          </div>
          <div className="border-t border-steel/12 px-4 py-2 text-[9px] tracking-[0.14em] text-steel/60 uppercase">
            Demonstration interface · not connected to the live Command AI orchestrator
          </div>
        </div>
      </div>

      {/* the bar */}
      <div className="pointer-events-auto w-full max-w-[760px] px-3 pb-4">
        <div
          className="glass-deep sheen relative flex items-center gap-2 rounded-[16px] px-2.5 py-2.5"
          style={{ boxShadow: "0 30px 70px -34px rgba(0,0,0,0.95), inset 0 1px 0 rgba(232,239,248,0.08)" }}
        >
          <div
            className="pointer-events-none absolute inset-x-8 -top-px h-px"
            style={{ background: `linear-gradient(90deg, transparent, ${accent}AA, transparent)` }}
          />
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-steel/20 bg-void-2/60 transition hover:border-neon-cyan/50"
            aria-label="Toggle conversation"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="1.8">
              <path d="M4 6h16M4 12h16M4 18h10" strokeLinecap="round" />
            </svg>
          </button>

          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") send(input);
            }}
            placeholder={
              mode === "listening" ? "Listening…" : mode === "processing" ? "Routing to departments…" : "Instruct Command AI…"
            }
            className="min-w-0 flex-1 bg-transparent px-1 text-[13px] text-frost placeholder:text-steel/55 focus:outline-none"
          />

          {mode === "listening" && <WaveBars active hex={accent} height={18} count={7} />}
          {mode === "processing" && (
            <svg width="18" height="18" viewBox="0 0 24 24" className="a-spin-slow" style={{ animationDuration: "1.4s" }}>
              <circle cx="12" cy="12" r="8" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="14 30" opacity="0.85" />
            </svg>
          )}

          <button
            onClick={startListening}
            disabled={mode !== "idle"}
            aria-label="Voice command"
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition"
            style={{
              borderColor: mode === "listening" ? `${accent}AA` : "rgba(129,146,170,0.25)",
              background: mode === "listening" ? `${accent}22` : "rgba(11,18,32,0.6)",
              boxShadow: mode === "listening" ? `0 0 22px -4px ${accent}` : undefined,
            }}
          >
            {mode === "listening" && (
              <span
                className="absolute inset-0 rounded-xl"
                style={{ border: `1px solid ${accent}`, animation: "pulse-ring 1.6s ease-out infinite" }}
              />
            )}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="1.8">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
            </svg>
          </button>

          <button
            onClick={() => send(input)}
            disabled={mode !== "idle"}
            className="btn shrink-0 px-3.5 py-2.5"
            data-variant="primary"
            data-loading={mode === "processing" ? "true" : undefined}
          >
            Send
          </button>
        </div>
        <div className="mt-2 text-center text-[8.5px] tracking-[0.24em] text-steel/45 uppercase">
          Command AI · universal command interface · demonstration mode
        </div>
      </div>
    </div>
  );
}

export default CommandBar;
