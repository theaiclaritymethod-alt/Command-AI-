import type { AccentKey } from "./types.ts";

/* ============================================================
   NAVIGATION MAP — every Command AI module
   ============================================================ */

export interface NavItem {
  id: string;
  label: string;
  short: string;
  accent: AccentKey;
  group: "operations" | "modules";
  icon: string;
}

export const NAV: NavItem[] = [
  { id: "command", label: "Command Centre", short: "Command", accent: "gold", group: "operations", icon: "M12 3 21 8v8l-9 5-9-5V8Z M12 8v8 M8 10l8 4 M16 10l-8 4" },
  { id: "deck", label: "The 3D Deck", short: "3D Deck", accent: "cyan", group: "operations", icon: "M4 8l8-4 8 4-8 4Z M4 8v8l8 4 8-4V8 M12 12v8" },
  { id: "missions", label: "Mission Control", short: "Missions", accent: "cyan", group: "operations", icon: "M3 12h4l3-7 4 14 3-7h4" },
  { id: "projects", label: "Projects", short: "Projects", accent: "cyan", group: "modules", icon: "M4 5h16v14H4Z M4 9h16 M9 9v10" },
  { id: "workflows", label: "Workflows", short: "Workflows", accent: "teal", group: "modules", icon: "M4 6h6v5H4Z M14 13h6v5h-6Z M10 8.5h7v4.5 M4 16h10" },
  { id: "calendar", label: "Content Calendar", short: "Calendar", accent: "teal", group: "modules", icon: "M4 6h16v14H4Z M4 10h16 M8 3v4 M16 3v4" },
  { id: "knowledge", label: "Knowledge / STORM", short: "Knowledge", accent: "gold", group: "modules", icon: "M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M5 16a3 3 0 1 1 0-6 M19 16a3 3 0 1 1 0-6 M12 10v10 M8 16h8" },
  { id: "studio", label: "Video Studio", short: "Studio", accent: "violet", group: "modules", icon: "M3 6h12v12H3Z M15 10l6-4v12l-6-4" },
  { id: "workforce", label: "AI Workforce", short: "Workforce", accent: "violet", group: "modules", icon: "M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z M4 21c0-4 4-6 8-6s8 2 8 6" },
  { id: "settings", label: "Settings", short: "Settings", accent: "steel", group: "modules", icon: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z M4 12h3 M17 12h3 M12 4v3 M12 17v3 M6.3 6.3l2 2 M15.7 15.7l2 2 M17.7 6.3l-2 2 M8.3 15.7l-2 2" },
];

export function departmentPage(id: string) {
  return `department:${id}`;
}

export function parsePage(page: string) {
  if (page.startsWith("department:")) return { kind: "department" as const, id: page.slice(11) };
  return { kind: "module" as const, id: page };
}

export function NavIcon({ path, size = 16 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {path.split(" M").map((seg, i) => (
        <path key={i} d={(i === 0 ? seg : `M${seg}`).trim()} />
      ))}
    </svg>
  );
}
