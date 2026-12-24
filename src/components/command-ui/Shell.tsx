import { useEffect, useState, type ReactNode } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT } from "../../lib/motion.ts";
import type { AppStateSnapshot, Notification } from "../../lib/types.ts";
import { NAV, NavIcon } from "../../lib/nav.tsx";
import { CommandLogo } from "./CommandLogo.tsx";
import { StatusDot } from "./GlassPanel.tsx";
import { NotificationDrawer } from "./Notifications.tsx";

/* ============================================================
   OPERATING SYSTEM SHELL — navigation, top bar, status
   ============================================================ */

export function Shell({
  page,
  onNavigate,
  snapshot,
  notifications,
  children,
}: {
  page: string;
  onNavigate: (page: string) => void;
  snapshot: AppStateSnapshot;
  notifications: Notification[];
  children: ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const [bell, setBell] = useState(false);
  const [clock, setClock] = useState("");
  const unread = notifications.filter((n) => !n.read).length;
  const active = NAV.find((n) => n.id === page);
  const deptPage = page.startsWith("department:");
  const dept = deptPage ? snapshot.departments.find((d) => d.id === page.slice(11)) : undefined;
  const accent = dept ? dept.accent : active?.accent ?? "cyan";
  const a = ACCENT[accent];

  useEffect(() => {
    const tick = () =>
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => setDrawer(false), [page]);

  const groups: { label: string; items: typeof NAV }[] = [
    { label: "Operations", items: NAV.filter((n) => n.group === "operations") },
    { label: "Modules", items: NAV.filter((n) => n.group === "modules") },
  ];

  const navList = (
    <nav className="scroll-thin flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((g) => (
        <div key={g.label}>
          <div className="mb-1.5 px-2 text-[8.5px] font-semibold tracking-[0.24em] text-steel/55 uppercase">
            {g.label}
          </div>
          <div className="space-y-1">
            {g.items.map((item) => {
              const on = page === item.id;
              const ia = ACCENT[item.accent];
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={cn(
                    "group relative flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all duration-300",
                    on ? "border-transparent" : "border-transparent hover:border-steel/15",
                  )}
                  style={{
                    background: on ? ia.soft : undefined,
                    boxShadow: on ? `inset 0 0 0 1px ${ia.hex}33, 0 0 22px -12px ${ia.glow}` : undefined,
                  }}
                >
                  <span
                    className="absolute top-1/2 left-0 h-5 w-[2px] -translate-y-1/2 rounded-full transition-all"
                    style={{
                      background: on ? ia.hex : "transparent",
                      boxShadow: on ? `0 0 8px ${ia.hex}` : undefined,
                    }}
                  />
                  <span className="transition-colors" style={{ color: on ? ia.hex : "#8192AA" }}>
                    <NavIcon path={item.icon} />
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate text-[11.5px] tracking-[0.06em] transition-colors"
                    style={{ color: on ? "#E8EFF8" : "#9FB0C4" }}
                  >
                    {item.label}
                  </span>
                  {on && <StatusDot hex={ia.hex} still size={5} />}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* departments */}
      <div>
        <div className="mb-1.5 px-2 text-[8.5px] font-semibold tracking-[0.24em] text-steel/55 uppercase">
          Departments
        </div>
        <div className="space-y-1">
          {snapshot.departments.map((d) => {
            const on = deptPage && dept?.id === d.id;
            const ia = ACCENT[d.accent];
            return (
              <button
                key={d.id}
                onClick={() => onNavigate(`department:${d.id}`)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-300",
                  on ? "border-transparent" : "border-transparent hover:border-steel/15",
                )}
                style={{ background: on ? ia.soft : undefined }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: ia.hex, boxShadow: on ? `0 0 8px ${ia.hex}` : undefined }}
                />
                <span className="min-w-0 flex-1 truncate text-[11px]" style={{ color: on ? "#E8EFF8" : "#9FB0C4" }}>
                  {d.shortName}
                </span>
                <span className="font-mono text-[8.5px]" style={{ color: ia.hex }}>
                  {d.code}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );

  return (
    <div className="relative flex h-screen overflow-hidden">
      {/* sidebar (desktop) */}
      <aside
        className="hidden w-[236px] shrink-0 flex-col border-r border-steel/12 lg:flex"
        style={{
          background: "linear-gradient(180deg, rgba(20,36,58,0.5), rgba(8,13,24,0.85))",
          backdropFilter: "blur(18px)",
        }}
      >
        <button onClick={() => onNavigate("command")} className="px-4 pt-5 pb-3 text-left">
          <CommandLogo size="md" tagline={false} />
          <div className="mt-1.5 pl-[46px] text-[7.5px] tracking-[0.28em] text-steel/60 uppercase">
            Your intelligent operations headquarters
          </div>
        </button>
        {navList}
        <div className="border-t border-steel/12 px-4 py-3">
          <div className="flex items-center gap-2">
            <StatusDot hex={ACCENT.gold.hex} />
            <span className="text-[10px] tracking-[0.14em] text-steel uppercase">Orchestrator</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] text-steel/70">
            <span>ORION · {snapshot.orchestrator.state}</span>
            <span>{snapshot.orchestrator.load}%</span>
          </div>
          <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-void-2">
            <div
              className="h-full rounded-full"
              style={{ width: `${snapshot.orchestrator.load}%`, background: ACCENT.gold.hex, boxShadow: `0 0 8px ${ACCENT.gold.hex}` }}
            />
          </div>
          <div className="mt-2.5 text-[8px] leading-relaxed tracking-[0.14em] text-steel/45 uppercase">
            Arena prototype · demonstration data
          </div>
        </div>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-void/80 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside
            className="absolute inset-y-0 left-0 flex w-[250px] flex-col border-r border-steel/15"
            style={{ background: "linear-gradient(180deg, rgba(20,36,58,0.92), rgba(8,13,24,0.97))" }}
          >
            <div className="px-4 pt-5 pb-3">
              <CommandLogo size="md" tagline={false} />
            </div>
            {navList}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* top bar */}
        <header
          className="relative flex h-[58px] shrink-0 items-center gap-3 border-b border-steel/12 px-3 sm:px-5"
          style={{ background: "linear-gradient(180deg, rgba(20,36,58,0.45), rgba(8,13,24,0.6))", backdropFilter: "blur(14px)" }}
        >
          <button
            onClick={() => setDrawer((d) => !d)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-steel/20 lg:hidden"
            aria-label="Navigation"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8192AA" strokeWidth="1.8">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>

          <CommandLogo size="sm" tagline={false} className="lg:hidden" />

          <div className="hidden min-w-0 items-center gap-2 lg:flex">
            <span className="font-mono text-[9px] tracking-[0.2em] text-steel/60 uppercase">
              {dept ? `DEPARTMENT / ${dept.code}` : `MODULE / ${active?.id.toUpperCase() ?? "COMMAND"}`}
            </span>
            <span className="text-steel/30">/</span>
            <span
              className="font-display text-[12.5px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: a.hex }}
            >
              {dept?.name ?? active?.label ?? "Command Centre"}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-steel/15 bg-void-2/50 px-3 py-1.5 sm:flex">
              <StatusDot hex={ACCENT.gold.hex} />
              <span className="font-mono text-[9.5px] tracking-[0.14em] text-steel uppercase">
                {snapshot.orchestrator.state}
              </span>
              <span className="h-3 w-px bg-steel/25" />
              <span className="font-mono text-[9.5px] text-frost/80">{snapshot.orchestrator.agentsOnline} agents</span>
            </div>
            <div className="hidden rounded-full border border-steel/15 bg-void-2/50 px-3 py-1.5 md:block">
              <span className="font-mono text-[9.5px] tracking-[0.1em] text-steel">{clock}</span>
            </div>
            <button
              onClick={() => setBell((b) => !b)}
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-steel/20 transition hover:border-metal-gold/50"
              aria-label="Notifications"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#D9A441" strokeWidth="1.6">
                <path d="M6 9a6 6 0 1 1 12 0v4l2 3H4l2-3Z" strokeLinejoin="round" />
                <path d="M10 19a2 2 0 0 0 4 0" strokeLinecap="round" />
              </svg>
              {unread > 0 && (
                <span
                  className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[8.5px]"
                  style={{ background: ACCENT.gold.hex, color: "#080D18" }}
                >
                  {unread}
                </span>
              )}
            </button>
          </div>

          {bell && (
            <div className="absolute top-[58px] right-3 z-[65] w-[340px] max-w-[calc(100vw-24px)]">
              <NotificationDrawer notifications={notifications} className="a-slide-up" />
            </div>
          )}
        </header>

        {/* content */}
        <main
          className="scroll-thin relative flex-1 overflow-y-auto px-3 py-5 sm:px-5"
          style={{ paddingBottom: 132 }}
        >
          <div className="mx-auto max-w-[1720px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default Shell;
