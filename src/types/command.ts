export type AccentTheme = "cyan" | "teal" | "violet" | "gold";

export type DepartmentId =
  | "executive"
  | "research"
  | "editorial"
  | "creative"
  | "development"
  | "operations";

export type AppRoute =
  | "command-centre"
  | "deck-3d"
  | "department"
  | "mission-control"
  | "projects"
  | "workflow"
  | "content-calendar"
  | "knowledge"
  | "video-studio"
  | "ai-workforce"
  | "settings";

export type AgentState =
  | "idle"
  | "working"
  | "thinking"
  | "collaborating"
  | "awaiting_instructions"
  | "completed"
  | "error"
  | "offline";

export interface ReportProjectItem {
  id: string;
  name: string;
  status: "On Track" | "Accelerating" | "Review" | "Attention";
  progress: number;
  leadAgent: string;
}

export interface ReportTaskItem {
  id: string;
  title: string;
  owner: string;
  eta?: string;
  priority: "Critical" | "High" | "Standard";
}

export interface ReportDeliverable {
  id: string;
  title: string;
  format: string;
  timestamp: string;
}

export interface ReportIssue {
  id: string;
  title: string;
  severity: "Critical" | "Warning" | "Info";
  impact: string;
  recommendedAction: string;
}

export interface DirectorReportData {
  lastUpdated: string;
  reportCycle: string;
  overallProgress: number;
  departmentFocus: string;
  executiveSummary: string;
  activeMissions: ReportProjectItem[];
  tasksInProgress: ReportTaskItem[];
  completedDeliverables: ReportDeliverable[];
  outstandingPriorities: string[];
  bottlenecks: string[];
  requiresAttention: ReportIssue[];
  latestUpdates: {
    id: string;
    time: string;
    text: string;
    source: string;
  }[];
}

export interface Director {
  id: string;
  name: string;
  title: string;
  departmentId: DepartmentId;
  portraitUrl: string;
  voiceSignature: string;
  specialty: string;
  statusMessage: string;
  briefingScript: string[];
}

export interface Department {
  id: DepartmentId;
  name: string;
  shortName: string;
  environmentTitle: string;
  environmentDescription: string;
  accent: AccentTheme;
  accentHex: string;
  level: string;
  coordinates3D: {
    x: number;
    y: number;
    z: number;
  };
  cameraFocus: {
    position: [number, number, number];
    target: [number, number, number];
  };
  metrics: {
    activeAgents: number;
    totalAgents: number;
    missionVelocity: number;
    healthScore: number;
    deliverablesWeek: number;
  };
  director: Director;
  report: DirectorReportData;
}

export interface Agent {
  id: string;
  name: string;
  codename: string;
  role: string;
  departmentId: DepartmentId;
  state: AgentState;
  responsibilities: string[];
  currentTask: string;
  progress: number;
  relatedAgentIds: string[];
  workstationSlot: number; // 0, 1, 2 inside department wing
  rosterStatus?: "ON MISSION" | "IN ZONE";
  specialtyBadge?: "target" | "shield" | "star" | "none";
  recentActivity: {
    time: string;
    action: string;
  }[];
  latestOutput: {
    title: string;
    snippet: string;
    timestamp: string;
    confidence: string;
  };
}

export interface Mission {
  id: string;
  code: string;
  title: string;
  leadDepartment: DepartmentId;
  supportingDepartments: DepartmentId[];
  status: "Active" | "Critical" | "Review" | "Completed";
  progress: number;
  deadline: string;
  assignedAgentIds: string[];
  objective: string;
  milestones: { label: string; done: boolean }[];
}

export interface Project {
  id: string;
  name: string;
  departmentId: DepartmentId;
  category: string;
  status: "In Progress" | "QA Review" | "Scheduled" | "Completed";
  progress: number;
  ownerDirector: string;
  dueDate: string;
  summary: string;
  deliverablesCount: number;
  activeAgents: number;
  keyMilestones: { title: string; status: "done" | "active" | "upcoming" }[];
}

export interface WorkflowStage {
  id: string;
  label: string;
  departmentId: DepartmentId;
  agentName: string;
  status: "completed" | "active" | "queued" | "attention";
  latency: string;
  outputSummary: string;
}

export interface WorkflowPipeline {
  id: string;
  name: string;
  description: string;
  accent: AccentTheme;
  throughput: string;
  automationRate: number;
  stages: WorkflowStage[];
}

export interface CalendarItem {
  id: string;
  day: number;
  dateLabel: string;
  title: string;
  channel: "Executive Brief" | "Video" | "Research Paper" | "Social Campaign" | "Release Notes";
  departmentId: DepartmentId;
  status: "Published" | "Scheduled" | "In Production" | "Approval Needed";
  owner: string;
  summary: string;
}

export interface KnowledgeNode {
  id: string;
  label: string;
  cluster: "Strategy" | "Intelligence" | "Product" | "Operations" | "Creative";
  departmentId: DepartmentId;
  x: number; // percentage 10-90
  y: number; // percentage 12-88
  confidence: number;
  sources: number;
  summary: string;
  updatedAt: string;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
  strength: number;
  relation: string;
}

export interface VideoProduction {
  id: string;
  title: string;
  format: string;
  duration: string;
  status: "Rendering" | "QA Review" | "Ready" | "Storyboard";
  progress: number;
  director: string;
  accent: AccentTheme;
  scenes: {
    id: string;
    name: string;
    timecode: string;
    type: "Visual" | "Voiceover" | "Motion HUD" | "Audio Bed";
    durationPct: number;
  }[];
  resolution: string;
  frameRate: string;
}

export interface OperationalNotification {
  id: string;
  title: string;
  message: string;
  departmentId: DepartmentId;
  severity: "info" | "success" | "warning" | "gold";
  time: string;
  unread: boolean;
}

export interface SystemActivityEvent {
  id: string;
  time: string;
  departmentId: DepartmentId;
  actor: string;
  event: string;
  tag: string;
}

export interface VisualSettings {
  reducedMotion: boolean;
  ambientParticles: boolean;
  holographicGlow: "subtle" | "standard" | "cinematic";
  hudDensity: "comfortable" | "compact";
}
