/* ============================================================
   COMMAND AI — DOMAIN TYPES
   These interfaces are the contract between the visual layer and
   the future Command AI application. Every view consumes data of
   these shapes only, so real backend data can replace the demo
   data source without touching the UI components.
   ============================================================ */

export type AccentKey = "cyan" | "teal" | "violet" | "gold" | "steel";

export type AgentStatus =
  | "idle"
  | "working"
  | "thinking"
  | "collaborating"
  | "awaiting"
  | "completed"
  | "error"
  | "offline";

export type Severity = "low" | "medium" | "high";

export interface Agent {
  id: string;
  name: string;
  role: string;
  departmentId: string;
  status: AgentStatus;
  currentTask: string;
  progress: number;
  responsibilities: string[];
  related: string[];
  activity: { time: string; text: string }[];
  latestOutput: string;
  tier: "director" | "senior" | "specialist" | "bot";
  /** position inside its department pod on the 3D deck (local units) */
  deck?: { x: number; z: number };
}

export interface Mission {
  id: string;
  name: string;
  departmentId: string;
  progress: number;
  status: "on-track" | "at-risk" | "review" | "complete" | "queued";
  lead: string;
  eta: string;
  nodes?: { id: string; label: string; status: AgentStatus | "complete" | "queued" | "error" }[];
}

export interface DirectorReport {
  focus: string;
  missions: { id: string; name: string; progress: number; status: Mission["status"] }[];
  tasksInProgress: number;
  tasksCompleted: number;
  progress: number;
  deliverables: { name: string; type: string; ready: boolean }[];
  priorities: { title: string; detail: string }[];
  bottlenecks: string[];
  attention: { title: string; detail: string; severity: Severity }[];
  updates: { time: string; text: string }[];
}

export interface Director {
  id: string;
  name: string;
  title: string;
  persona: string;
  voice: string;
  voiceStyle: string;
  briefing: string;
}

export interface DeckPlacement {
  /** scene units (px) — x is right, z is depth (negative = away) */
  x: number;
  z: number;
  /** height above the deck floor */
  h: number;
  /** footprint width / depth */
  w: number;
  d: number;
  rot: number;
}

export interface Department {
  id: string;
  name: string;
  shortName: string;
  code: string;
  accent: AccentKey;
  tagline: string;
  description: string;
  environment: string;
  placement: DeckPlacement;
  /** where the camera settles when the department is focused */
  camera: { zoom: number; rx: number; lift: number };
  director: Director;
  agents: Agent[];
  metrics: { label: string; value: string; delta?: string; tone?: "up" | "down" | "flat" }[];
  systems: { name: string; status: "nominal" | "degraded" | "offline" | "optimising" | "elevated" }[];
  report: DirectorReport;
}

export interface Project {
  id: string;
  name: string;
  departmentId: string;
  status: "active" | "review" | "scheduled" | "paused" | "delivered";
  progress: number;
  owner: string;
  due: string;
  brief: string;
  phases: { name: string; done: boolean }[];
  agents: string[];
}

export interface Workflow {
  id: string;
  name: string;
  departmentId: string;
  cadence: string;
  health: number;
  runs: number;
  stages: { name: string; agent: string; state: "done" | "live" | "queued" | "held"; ms: number }[];
}

export interface CalendarItem {
  id: string;
  day: number;
  month: number;
  year: number;
  time: string;
  title: string;
  channel: string;
  departmentId: string;
  status: "scheduled" | "drafting" | "approved" | "published" | "review";
}

export interface KnowledgeNode {
  id: string;
  label: string;
  kind: "thesis" | "source" | "insight" | "entity" | "report";
  weight: number;
  x: number;
  y: number;
  cluster: string;
}

export interface KnowledgeLink {
  a: string;
  b: string;
  strength: number;
}

export interface VideoProject {
  id: string;
  title: string;
  format: string;
  duration: string;
  progress: number;
  stage: string;
  departmentId: string;
  scenes: { name: string; state: "ready" | "rendering" | "queued" | "review" }[];
}

export interface SystemHealth {
  id: string;
  label: string;
  value: number;
  detail: string;
  status: "nominal" | "elevated" | "degraded";
}

export interface ActivityEvent {
  id: string;
  time: string;
  actor: string;
  departmentId: string;
  text: string;
  kind: "mission" | "agent" | "workflow" | "deliverable" | "alert";
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  time: string;
  tone: "info" | "success" | "warning" | "critical";
  read: boolean;
}

export interface AppStateSnapshot {
  departments: Department[];
  missions: Mission[];
  projects: Project[];
  workflows: Workflow[];
  calendar: CalendarItem[];
  knowledge: { nodes: KnowledgeNode[]; links: KnowledgeLink[] };
  videos: VideoProject[];
  health: SystemHealth[];
  activity: ActivityEvent[];
  notifications: Notification[];
  orchestrator: {
    name: string;
    role: string;
    state: "coordinating" | "listening" | "processing" | "idle";
    load: number;
    departmentsOnline: number;
    agentsOnline: number;
    agentsTotal: number;
  };
}

export interface CommandTurn {
  id: string;
  role: "user" | "orchestrator";
  text: string;
  time: string;
  intent?: string;
  routed?: string[];
}
