import type {
  ActivityEvent,
  Agent,
  AgentStatus,
  AppStateSnapshot,
  CalendarItem,
  Department,
  KnowledgeLink,
  KnowledgeNode,
  Mission,
  Notification,
  Project,
  SystemHealth,
  VideoProject,
  Workflow,
} from "./types.ts";

/* ============================================================
   COMMAND AI — DEMONSTRATION DATA
   ⚠︎  VISUAL PROTOTYPE DATA ONLY.
   Nothing in this file is connected to the real Command AI
   application. Every record below is illustrative demo content
   that mirrors the shape of the future live data contract
   (see lib/types.ts).
   ============================================================ */

type AgentSeed = [
  name: string,
  role: string,
  status: AgentStatus,
  task: string,
  progress: number,
  tier: Agent["tier"],
];

function mkAgents(departmentId: string, seeds: AgentSeed[], spots: [number, number][]): Agent[] {
  return seeds.map((s, i) => {
    const [name, role, status, task, progress, tier] = s;
    const pos = spots[i % spots.length] ?? ([0, 0] as [number, number]);
    return {
      id: `${departmentId}-a${i + 1}`,
      name,
      role,
      departmentId,
      status,
      currentTask: task,
      progress,
      tier,
      responsibilities: [
        `${role.split(" ").slice(-2).join(" ")} ownership`,
        "Continuous quality verification",
        "Structured hand-off to Command AI orchestrator",
      ],
      related: seeds
        .filter((_, j) => j !== i)
        .slice(0, 3)
        .map((r) => `${departmentId}-a${seeds.indexOf(r) + 1}`),
      activity: [
        { time: "09:41", text: `Picked up "${task}" from ${departmentId.toUpperCase()} queue` },
        { time: "09:12", text: "Synced context window with department knowledge base" },
        { time: "08:47", text: "Completed overnight maintenance sweep" },
      ],
      latestOutput:
        "Draft output staged for review. Confidence 0.87 · 3 citations attached · awaiting director sign-off.",
      deck: { x: pos[0], z: pos[1] },
    };
  });
}

export const DEMO_DEPARTMENTS: Department[] = [
  {
    id: "executive",
    name: "Executive Command",
    shortName: "Command",
    code: "EXC",
    accent: "gold",
    tagline: "Orchestration · Direction · Oversight",
    description:
      "The central command room overlooking the organisation. The orchestrator holds the operating picture, sequences departments and resolves conflicts between autonomous objectives.",
    environment: "Central command room with tiered briefing gallery and organisation-wide display wall",
    placement: { x: 0, z: 0, h: 0, w: 320, d: 232, rot: 0 },
    camera: { zoom: 2.05, rx: -16, lift: 96 },
    director: {
      id: "dir-executive",
      name: "ORION",
      title: "Orchestrator Prime",
      persona:
        "Composed, strategic and measured. Speaks in clear operational summaries and always closes with the single most important next action.",
      voice: "Orion · Low resonance · 0.94x cadence",
      voiceStyle: "Calm authority · strategic",
      briefing:
        "Good morning. All seven departments reported in on schedule. The organisation is operating at 91% coordinated capacity with two decisions awaiting your confirmation. I have queued the highest-leverage item first: the Q3 market entry thesis needs your approval before the Research department can release its downstream briefings.",
    },
    agents: mkAgents(
      "executive",
      [
        ["ATLAS-LINK", "Strategic sequencing agent", "working", "Rebalancing department priorities", 72, "senior"],
        ["KEYKEEPER", "Decision ledger agent", "awaiting", "Awaiting confirmation of Q3 thesis", 100, "specialist"],
        ["WATCHER", "Conflict resolution agent", "thinking", "Resolving Editorial / QA resource overlap", 54, "senior"],
        ["LEDGERONE", "Operational audit agent", "working", "Compiling daily operating report", 88, "specialist"],
      ],
      [[-96, -62], [-30, -66], [40, -64], [96, -58]],
    ),
    metrics: [
      { label: "Coordinated capacity", value: "91%", delta: "+4.2", tone: "up" },
      { label: "Departments online", value: "8 / 8", tone: "flat" },
      { label: "Decisions pending", value: "2", tone: "down" },
      { label: "Operating cycle", value: "24m 06s", tone: "flat" },
    ],
    systems: [
      { name: "Orchestration core", status: "nominal" },
      { name: "Department mesh", status: "nominal" },
      { name: "Escalation channel", status: "elevated" },
      { name: "Decision ledger", status: "nominal" },
    ],
    report: {
      focus:
        "Holding the whole-of-organisation picture. Priority is sequencing the Q3 market entry thesis through Research so that dependent briefings in Editorial, Creative and Development can be released without delay.",
      missions: [
        { id: "m1", name: "Whole-of-org daily operating report", progress: 88, status: "on-track" },
        { id: "m2", name: "Q3 market entry approval cycle", progress: 62, status: "review" },
        { id: "m3", name: "Cross-department resource rebalance", progress: 41, status: "at-risk" },
      ],
      tasksInProgress: 14,
      tasksCompleted: 63,
      progress: 84,
      deliverables: [
        { name: "Morning operating summary", type: "Briefing", ready: true },
        { name: "Department capacity matrix", type: "Report", ready: true },
        { name: "Escalation digest — week 32", type: "Digest", ready: false },
      ],
      priorities: [
        { title: "Approve Q3 market entry thesis", detail: "Blocking four downstream briefings across three departments." },
        { title: "Resolve Creative / QA overlap", detail: "Watcher has proposed a two-shift split awaiting confirmation." },
        { title: "Confirm budget envelope for Development", detail: "Infrastructure request sits 8% above current allocation." },
      ],
      bottlenecks: ["Approval latency on strategic theses", "Single-threaded escalation channel at peak load"],
      attention: [
        { title: "Operations flagged a monitoring anomaly", detail: "Escalated 07:52 · Helios requests a decision on failover posture before 12:00.", severity: "high" },
        { title: "AI Workforce onboarding queue is 11 deep", detail: "Cipher proposes deferring two non-critical agent activations by 48 hours.", severity: "medium" },
        { title: "Knowledge index drift detected", detail: "Sage reports 3.2% divergence between research summaries and the knowledge graph.", severity: "low" },
      ],
      updates: [
        { time: "08:58", text: "All department morning briefings received and indexed." },
        { time: "08:20", text: "Cross-department objective alignment pass completed — 4 conflicts resolved." },
        { time: "07:52", text: "Operations escalation accepted and queued for executive decision." },
      ],
    },
  },
  {
    id: "research",
    name: "Research & Strategy",
    shortName: "Research",
    code: "RSC",
    accent: "cyan",
    tagline: "Intelligence · Analysis · Foresight",
    description:
      "An intelligence centre with analytical displays and research workstations. Agents run structured research cycles, verify sources and convert findings into strategic positions.",
    environment: "Intelligence centre · analytical display walls · research workstations",
    placement: { x: -368, z: -196, h: 0, w: 248, d: 188, rot: 6 },
    camera: { zoom: 2.35, rx: -14, lift: 60 },
    director: {
      id: "dir-research",
      name: "ATLAS",
      title: "Director of Research & Strategy",
      persona:
        "Analytical and precise. Presents evidence before conclusions, always states confidence levels, and flags uncertainty explicitly.",
      voice: "Atlas · Measured tenor · 0.98x cadence",
      voiceStyle: "Analytical · precise",
      briefing:
        "Research cycle twenty-nine is closing. We have verified fourteen primary sources and reduced the market entry thesis to three defensible positions. Confidence on the primary position is high; the second requires one additional validation pass. I need an executive decision on the thesis before I can release the briefings to Editorial.",
    },
    agents: mkAgents(
      "research",
      [
        ["SCOUT-9", "Primary source agent", "working", "Verifying regulatory filings (12 of 14)", 86, "specialist"],
        ["SYNTH", "Synthesis agent", "thinking", "Compressing findings into thesis positions", 64, "senior"],
        ["RIVAL", "Competitive intelligence agent", "collaborating", "Cross-referencing competitor releases", 58, "specialist"],
        ["TRENDLINE", "Foresight agent", "working", "Modelling three-year demand curves", 47, "specialist"],
        ["CITEKEEP", "Citation integrity agent", "completed", "Validated 128 citations", 100, "bot"],
      ],
      [[-78, -48], [-24, -54], [30, -50], [76, -44], [-52, 42]],
    ),
    metrics: [
      { label: "Sources verified", value: "128", delta: "+22", tone: "up" },
      { label: "Open research cycles", value: "4", tone: "flat" },
      { label: "Confidence (primary)", value: "0.87", delta: "+0.05", tone: "up" },
      { label: "Cycle time", value: "18h", delta: "-3h", tone: "up" },
    ],
    systems: [
      { name: "Research pipeline", status: "nominal" },
      { name: "Source verifier", status: "nominal" },
      { name: "Foresight models", status: "optimising" },
    ],
    report: {
      focus:
        "Closing research cycle 29 and converting verified findings into the Q3 market entry thesis. Secondary position requires one additional validation pass before release.",
      missions: [
        { id: "m1", name: "Q3 market entry thesis", progress: 82, status: "review" },
        { id: "m2", name: "Competitive landscape refresh", progress: 58, status: "on-track" },
        { id: "m3", name: "Regulatory exposure scan", progress: 74, status: "on-track" },
        { id: "m4", name: "Knowledge graph enrichment", progress: 39, status: "queued" },
      ],
      tasksInProgress: 11,
      tasksCompleted: 47,
      progress: 72,
      deliverables: [
        { name: "Thesis positions — draft v3", type: "Document", ready: true },
        { name: "Competitive intelligence pack", type: "Report", ready: true },
        { name: "Regulatory exposure matrix", type: "Matrix", ready: false },
      ],
      priorities: [
        { title: "Final validation pass on position two", detail: "Requires two additional primary sources before release." },
        { title: "Release downstream briefings", detail: "Editorial and Creative are waiting on thesis approval." },
        { title: "Archive superseded cycle-28 findings", detail: "Prevents knowledge graph drift and duplication." },
      ],
      bottlenecks: ["Primary source access rate-limited on two registries"],
      attention: [
        { title: "Source registry rate limit", detail: "Two regulatory registries throttling requests — retries queued with backoff.", severity: "medium" },
        { title: "Confidence variance on position three", detail: "Model disagreement 0.42 — flagged for human review before use.", severity: "high" },
      ],
      updates: [
        { time: "09:24", text: "Citation integrity sweep completed — 128 citations validated." },
        { time: "08:40", text: "Thesis draft v3 circulated to Executive Command." },
        { time: "07:15", text: "Cycle 29 opened with a narrowed evidence frame." },
      ],
    },
  },
  {
    id: "editorial",
    name: "Editorial & Outreach",
    shortName: "Editorial",
    code: "EDO",
    accent: "teal",
    tagline: "Narrative · Publishing · Distribution",
    description:
      "A sophisticated creative media studio. Editors shape narrative, structure publishing calendars and coordinate outbound distribution across channels.",
    environment: "Creative media studio · editorial bays · distribution console",
    placement: { x: 368, z: -196, h: 0, w: 248, d: 188, rot: -6 },
    camera: { zoom: 2.35, rx: -14, lift: 60 },
    director: {
      id: "dir-editorial",
      name: "LYRA",
      title: "Director of Editorial & Outreach",
      persona:
        "Expressive and articulate. Frames everything as narrative and is protective of voice consistency and publishing rhythm.",
      voice: "Lyra · Warm mid-range · 1.02x cadence",
      voiceStyle: "Editorial · articulate",
      briefing:
        "The publishing rhythm is holding. Eleven pieces are in flight, four are approved and ready to schedule, and two need a fact-check pass from Research before they can move. The flagship narrative is drafted and I would like to lock it today so the studio can begin production.",
    },
    agents: mkAgents(
      "editorial",
      [
        ["QUILL", "Long-form editor", "working", "Tightening flagship narrative draft", 71, "senior"],
        ["VOICEKEEP", "Brand voice agent", "collaborating", "Aligning tone across 6 assets", 66, "specialist"],
        ["CHANNELS", "Distribution agent", "working", "Preparing cross-channel schedule", 54, "specialist"],
        ["PROOF", "Fact-check agent", "thinking", "Verifying two flagged claims", 38, "bot"],
        ["AUDIENCE", "Audience analyst", "idle", "Awaiting next analytics pull", 0, "specialist"],
      ],
      [[-78, -48], [-24, -54], [30, -50], [76, -44], [-52, 42]],
    ),
    metrics: [
      { label: "Pieces in flight", value: "11", delta: "+3", tone: "up" },
      { label: "Approved to schedule", value: "4", tone: "flat" },
      { label: "Voice consistency", value: "0.94", delta: "+0.02", tone: "up" },
      { label: "Avg. edit rounds", value: "2.1", delta: "-0.4", tone: "up" },
    ],
    systems: [
      { name: "Editorial pipeline", status: "nominal" },
      { name: "Voice model", status: "nominal" },
      { name: "Distribution connectors", status: "degraded" },
    ],
    report: {
      focus:
        "Locking the flagship narrative and holding publishing rhythm. Two assets are blocked on a fact-check pass from Research; distribution connectors need attention before Thursday.",
      missions: [
        { id: "m1", name: "Flagship narrative — Q3 positioning", progress: 71, status: "on-track" },
        { id: "m2", name: "Weekly publishing cycle", progress: 64, status: "on-track" },
        { id: "m3", name: "Outreach sequence refresh", progress: 33, status: "queued" },
      ],
      tasksInProgress: 9,
      tasksCompleted: 52,
      progress: 68,
      deliverables: [
        { name: "Flagship narrative draft v2", type: "Editorial", ready: true },
        { name: "Channel distribution plan", type: "Plan", ready: false },
        { name: "Outbound sequence pack", type: "Pack", ready: false },
      ],
      priorities: [
        { title: "Lock flagship narrative", detail: "Studio cannot begin production until the draft is locked." },
        { title: "Clear two fact-check blockers", detail: "Claims flagged by Proof require Research verification." },
        { title: "Restore distribution connector", detail: "One channel token expired — reconnect before Thursday." },
      ],
      bottlenecks: ["Fact-check dependency on Research cycle 29", "Expired distribution channel token"],
      attention: [
        { title: "Distribution connector degraded", detail: "Primary channel token expired at 06:30. Fallback channel in use, reach reduced ~22%.", severity: "high" },
        { title: "Two assets blocked on fact-check", detail: "Proof flagged statistical claims requiring Research verification.", severity: "medium" },
      ],
      updates: [
        { time: "09:30", text: "Flagship narrative draft v2 submitted for director review." },
        { time: "08:52", text: "Voice consistency pass completed across six assets." },
        { time: "07:40", text: "Weekly publishing calendar committed to Content Calendar." },
      ],
    },
  },
  {
    id: "creative",
    name: "Creative & QA",
    shortName: "Creative",
    code: "CQA",
    accent: "violet",
    tagline: "Production · Design · Verification",
    description:
      "A digital production and testing laboratory. Creative agents produce visual and video assets while QA agents verify every deliverable against specification.",
    environment: "Production & testing laboratory · render bays · QA rigs",
    placement: { x: -404, z: 208, h: 0, w: 248, d: 188, rot: -4 },
    camera: { zoom: 2.35, rx: -14, lift: 60 },
    director: {
      id: "dir-creative",
      name: "NOVA",
      title: "Director of Creative & QA",
      persona:
        "Energetic but disciplined. Obsessed with craft quality and reproducible verification; gives blunt pass/fail verdicts.",
      voice: "Nova · Bright articulation · 1.06x cadence",
      voiceStyle: "Creative · exacting",
      briefing:
        "Production is running at capacity. Three asset sets are rendered, one is in the render bay, and the QA rig has rejected two variants on contrast accessibility grounds — that is the correct outcome, they will be regenerated. Video Studio has two sequences ready for review.",
    },
    agents: mkAgents(
      "creative",
      [
        ["PRISM", "Visual designer agent", "working", "Regenerating rejected hero variants", 62, "senior"],
        ["FORGE", "Asset production agent", "collaborating", "Batch-producing iconography set", 74, "specialist"],
        ["SENTINEL-QA", "QA verification agent", "working", "Running accessibility regression", 81, "senior"],
        ["FRAME", "Motion designer agent", "thinking", "Compositing studio sequence B", 45, "specialist"],
        ["PALETTE", "Design system agent", "completed", "Tokens reconciled", 100, "bot"],
        ["EYECHECK", "Contrast auditor", "awaiting", "Awaiting regenerated variants", 0, "bot"],
      ],
      [[-82, -50], [-28, -56], [28, -52], [80, -46], [-56, 44], [56, 46]],
    ),
    metrics: [
      { label: "Assets rendered", value: "37", delta: "+11", tone: "up" },
      { label: "QA pass rate", value: "92%", delta: "-3", tone: "down" },
      { label: "Rework queue", value: "2", tone: "flat" },
      { label: "Render utilisation", value: "78%", tone: "flat" },
    ],
    systems: [
      { name: "Render bays", status: "nominal" },
      { name: "QA rig", status: "nominal" },
      { name: "Asset store", status: "optimising" },
    ],
    report: {
      focus:
        "Holding production throughput while enforcing accessibility standards. Two hero variants were rejected by QA and are regenerating; video sequences A and B are ready for review.",
      missions: [
        { id: "m1", name: "Q3 campaign asset set", progress: 74, status: "on-track" },
        { id: "m2", name: "Accessibility regression sweep", progress: 81, status: "on-track" },
        { id: "m3", name: "Video Studio sequences A/B", progress: 55, status: "review" },
      ],
      tasksInProgress: 13,
      tasksCompleted: 41,
      progress: 70,
      deliverables: [
        { name: "Campaign asset set (partial)", type: "Asset pack", ready: true },
        { name: "Accessibility audit report", type: "Report", ready: true },
        { name: "Sequence B composite", type: "Video", ready: false },
      ],
      priorities: [
        { title: "Regenerate rejected hero variants", detail: "Contrast ratio 3.1:1 against the required 4.5:1." },
        { title: "Complete sequence B composite", detail: "Motion compositing at 45% with audio pending." },
        { title: "Reconcile design tokens", detail: "Palette agent produced a reconciliation diff for review." },
      ],
      bottlenecks: ["Render bay contention during batch production windows"],
      attention: [
        { title: "QA rejections blocking hand-off", detail: "Two hero variants rejected on accessibility grounds; regeneration in progress.", severity: "medium" },
        { title: "Render bay contention", detail: "Batch production window overlaps Video Studio renders — queue depth 5.", severity: "low" },
      ],
      updates: [
        { time: "09:18", text: "Accessibility regression sweep reached 81% coverage." },
        { time: "08:44", text: "Two hero variants rejected by QA rig — regeneration queued." },
        { time: "08:05", text: "Iconography batch 4 of 6 produced." },
      ],
    },
  },
  {
    id: "development",
    name: "Development",
    shortName: "Development",
    code: "DEV",
    accent: "cyan",
    tagline: "Engineering · Integration · Reliability",
    description:
      "A futuristic engineering environment with technical displays. Engineering agents build, integrate and harden the operational platform.",
    environment: "Engineering bay · technical displays · integration consoles",
    placement: { x: 404, z: 208, h: 0, w: 248, d: 188, rot: 4 },
    camera: { zoom: 2.35, rx: -14, lift: 60 },
    director: {
      id: "dir-development",
      name: "VECTOR",
      title: "Director of Development",
      persona:
        "Direct and technical. Communicates in precise engineering terms and always quantifies risk and effort.",
      voice: "Vector · Neutral clarity · 1.0x cadence",
      voiceStyle: "Technical · direct",
      briefing:
        "Integration branch is green across nineteen of twenty-one suites. Two suites are failing on the new workflow executor — I have isolated it to a race condition in the scheduler. Estimated fix window is four hours. Infrastructure request remains 8% above allocation and needs an executive decision.",
    },
    agents: mkAgents(
      "development",
      [
        ["CIRCUIT", "Integration engineer agent", "working", "Fixing scheduler race condition", 68, "senior"],
        ["BUILDR", "Build pipeline agent", "working", "Running suite 20 of 21", 95, "bot"],
        ["SHIELDFOLD", "Reliability agent", "thinking", "Drafting failover posture options", 52, "senior"],
        ["APIWEAVE", "Integration agent", "collaborating", "Wiring workflow executor hooks", 61, "specialist"],
        ["DEBTTRACK", "Technical debt agent", "idle", "Awaiting triage window", 0, "bot"],
      ],
      [[-80, -48], [-26, -54], [28, -50], [78, -44], [-54, 42]],
    ),
    metrics: [
      { label: "Suites green", value: "19 / 21", tone: "flat" },
      { label: "Deploy frequency", value: "6 / day", delta: "+1", tone: "up" },
      { label: "Error budget", value: "74%", tone: "down" },
      { label: "Open incidents", value: "1", tone: "flat" },
    ],
    systems: [
      { name: "Build pipeline", status: "nominal" },
      { name: "Integration mesh", status: "degraded" },
      { name: "Observability", status: "nominal" },
    ],
    report: {
      focus:
        "Stabilising the workflow executor before the Thursday release train. A scheduler race condition accounts for both failing suites; infrastructure request is pending executive approval.",
      missions: [
        { id: "m1", name: "Workflow executor v2", progress: 68, status: "at-risk" },
        { id: "m2", name: "Release train 2026.08", progress: 82, status: "on-track" },
        { id: "m3", name: "Failover posture upgrade", progress: 44, status: "review" },
      ],
      tasksInProgress: 10,
      tasksCompleted: 58,
      progress: 66,
      deliverables: [
        { name: "Executor v2 changelog", type: "Document", ready: true },
        { name: "Failover posture options", type: "Decision pack", ready: false },
        { name: "Integration test report", type: "Report", ready: true },
      ],
      priorities: [
        { title: "Resolve scheduler race condition", detail: "Blocking 2 of 21 suites and the Thursday release train." },
        { title: "Infrastructure envelope decision", detail: "Request is 8% above the approved allocation." },
        { title: "Clear technical debt triage", detail: "Twelve items awaiting a triage window." },
      ],
      bottlenecks: ["Single reviewer on integration mesh changes"],
      attention: [
        { title: "Workflow executor instability", detail: "Race condition in scheduler — two suites failing, fix window ~4h.", severity: "high" },
        { title: "Integration mesh degraded", detail: "Change review queue depth 4; single reviewer is the constraint.", severity: "medium" },
      ],
      updates: [
        { time: "09:35", text: "Suite 20 of 21 passed on the integration branch." },
        { time: "08:47", text: "Race condition isolated to the workflow scheduler." },
        { time: "08:00", text: "Nightly build completed with 2 known failures." },
      ],
    },
  },
  {
    id: "operations",
    name: "Operations",
    shortName: "Operations",
    code: "OPS",
    accent: "teal",
    tagline: "Monitoring · Coordination · Continuity",
    description:
      "A monitoring and coordination centre. Operations agents watch the whole organisation, coordinate hand-offs and maintain operational continuity.",
    environment: "Monitoring & coordination centre · status wall · hand-off console",
    placement: { x: 0, z: 372, h: 0, w: 312, d: 176, rot: 0 },
    camera: { zoom: 2.2, rx: -14, lift: 56 },
    director: {
      id: "dir-operations",
      name: "HELIOS",
      title: "Director of Operations",
      persona:
        "Vigilant and calm under pressure. Reports in short operational bursts and always states the monitoring posture.",
      voice: "Helios · Steady projection · 0.96x cadence",
      voiceStyle: "Operational · vigilant",
      briefing:
        "Operational posture is nominal with one watch item. The monitoring mesh flagged an anomaly in the north cluster at 07:52; I have contained it and I need an executive decision on failover posture before noon. Agent utilisation is healthy at 84% with no starvation detected.",
    },
    agents: mkAgents(
      "operations",
      [
        ["SENTRY", "Monitoring agent", "working", "Watching north cluster anomaly", 79, "senior"],
        ["FLOW", "Hand-off coordinator", "collaborating", "Sequencing department hand-offs", 72, "specialist"],
        ["LOADBAL", "Capacity agent", "working", "Rebalancing agent utilisation", 64, "specialist"],
        ["ARCHIVIST", "Continuity agent", "completed", "Nightly continuity snapshot stored", 100, "bot"],
        ["ALERTER", "Escalation agent", "awaiting", "Awaiting failover decision", 0, "bot"],
      ],
      [[-104, -44], [-46, -50], [12, -52], [66, -46], [110, -40]],
    ),
    metrics: [
      { label: "Agent utilisation", value: "84%", delta: "+2", tone: "up" },
      { label: "Uptime (30d)", value: "99.97%", tone: "flat" },
      { label: "Open watch items", value: "1", tone: "down" },
      { label: "Hand-offs today", value: "46", delta: "+8", tone: "up" },
    ],
    systems: [
      { name: "Monitoring mesh", status: "elevated" },
      { name: "Hand-off bus", status: "nominal" },
      { name: "Continuity store", status: "nominal" },
    ],
    report: {
      focus:
        "Maintaining nominal operational posture while containing one north cluster anomaly. Failover posture decision is required before 12:00 to close the watch item.",
      missions: [
        { id: "m1", name: "North cluster anomaly containment", progress: 79, status: "at-risk" },
        { id: "m2", name: "Capacity rebalance cycle", progress: 64, status: "on-track" },
        { id: "m3", name: "Continuity verification", progress: 100, status: "complete" },
      ],
      tasksInProgress: 8,
      tasksCompleted: 71,
      progress: 81,
      deliverables: [
        { name: "Operational posture report", type: "Briefing", ready: true },
        { name: "Continuity snapshot 2026-08-14", type: "Snapshot", ready: true },
        { name: "Failover recommendation", type: "Decision pack", ready: false },
      ],
      priorities: [
        { title: "Close north cluster watch item", detail: "Requires an executive decision on failover posture." },
        { title: "Complete capacity rebalance", detail: "Two departments above 90% utilisation." },
        { title: "Verify escalation channel failover", detail: "Scheduled drill has not been run this week." },
      ],
      bottlenecks: ["Escalation channel is single-threaded at peak load"],
      attention: [
        { title: "North cluster anomaly", detail: "Detected 07:52 · contained · root cause under investigation · decision needed by 12:00.", severity: "high" },
        { title: "Escalation channel capacity", detail: "Peak load approaches single-thread ceiling during department hand-offs.", severity: "medium" },
      ],
      updates: [
        { time: "09:12", text: "Hand-off bus processed 46 inter-department transfers." },
        { time: "08:20", text: "Capacity rebalance applied to Research and Creative." },
        { time: "07:52", text: "Anomaly detected in north cluster — containment initiated." },
      ],
    },
  },
  {
    id: "workforce",
    name: "AI Workforce",
    shortName: "Workforce",
    code: "WKF",
    accent: "violet",
    tagline: "Agents · Bots · Capability",
    description:
      "The agent deck. Every autonomous agent and bot in the organisation is registered, provisioned, monitored and retired here.",
    environment: "Open agent deck · provisioning racks · capability registry",
    placement: { x: 0, z: -392, h: 0, w: 424, d: 168, rot: 0 },
    camera: { zoom: 2.1, rx: -14, lift: 52 },
    director: {
      id: "dir-workforce",
      name: "CIPHER",
      title: "Director of AI Workforce",
      persona:
        "Systematic and protective of agent welfare. Reports on population, capability and health in registry terms.",
      voice: "Cipher · Even tone · 1.04x cadence",
      voiceStyle: "Systematic · protective",
      briefing:
        "Workforce population stands at thirty-four active agents with three offline for maintenance. Onboarding queue is eleven deep; I propose deferring two non-critical activations by forty-eight hours to protect provisioning stability. Capability coverage is complete across all seven departments.",
    },
    agents: mkAgents(
      "workforce",
      [
        ["REGISTRY", "Agent registrar", "working", "Processing onboarding queue (11)", 58, "senior"],
        ["PROVISOR", "Provisioning agent", "working", "Allocating runtime contexts", 76, "specialist"],
        ["GUARDIAN", "Agent health agent", "thinking", "Reviewing 3 offline agents", 44, "senior"],
        ["SKILLFORGE", "Capability agent", "collaborating", "Compiling skill matrix v9", 61, "specialist"],
        ["RETIREBOT", "Decommission agent", "completed", "Retired 2 legacy bots", 100, "bot"],
        ["BRIDGE", "Inter-agent mediator", "working", "Maintaining collaboration mesh", 88, "specialist"],
      ],
      [[-150, -40], [-92, -48], [-34, -50], [24, -48], [82, -44], [140, -38]],
    ),
    metrics: [
      { label: "Active agents", value: "34", delta: "+3", tone: "up" },
      { label: "Offline (maintenance)", value: "3", tone: "flat" },
      { label: "Onboarding queue", value: "11", delta: "+4", tone: "down" },
      { label: "Capability coverage", value: "100%", tone: "flat" },
    ],
    systems: [
      { name: "Agent registry", status: "nominal" },
      { name: "Provisioning", status: "optimising" },
      { name: "Collaboration mesh", status: "nominal" },
    ],
    report: {
      focus:
        "Protecting provisioning stability while clearing the onboarding queue. Proposal on the table: defer two non-critical activations by 48 hours.",
      missions: [
        { id: "m1", name: "Onboarding queue clearance", progress: 58, status: "on-track" },
        { id: "m2", name: "Skill matrix v9", progress: 61, status: "on-track" },
        { id: "m3", name: "Legacy bot decommission", progress: 100, status: "complete" },
      ],
      tasksInProgress: 12,
      tasksCompleted: 66,
      progress: 76,
      deliverables: [
        { name: "Workforce census — week 32", type: "Report", ready: true },
        { name: "Skill matrix v9 (draft)", type: "Matrix", ready: false },
        { name: "Decommission log", type: "Log", ready: true },
      ],
      priorities: [
        { title: "Decide on deferred activations", detail: "Deferral protects provisioning stability during peak." },
        { title: "Restore three offline agents", detail: "All three are in maintenance windows; two overrun." },
        { title: "Publish skill matrix v9", detail: "Enables capability-based routing in the orchestrator." },
      ],
      bottlenecks: ["Provisioning throughput limited during peak hours"],
      attention: [
        { title: "Onboarding queue depth 11", detail: "Two non-critical activations proposed for 48-hour deferral.", severity: "medium" },
        { title: "Three agents offline", detail: "Maintenance windows extended beyond estimate for two agents.", severity: "low" },
      ],
      updates: [
        { time: "09:22", text: "Collaboration mesh renegotiated 128 agent links." },
        { time: "08:36", text: "Two legacy bots decommissioned and archived." },
        { time: "07:30", text: "Skill matrix v9 draft compiled from 34 agent profiles." },
      ],
    },
  },
  {
    id: "knowledge",
    name: "Knowledge / STORM",
    shortName: "Knowledge",
    code: "KNW",
    accent: "gold",
    tagline: "Memory · Graph · Synthesis",
    description:
      "A suspended knowledge nexus above the command floor. Research cycles, STORM syntheses and organisational memory are structured and queried here.",
    environment: "Suspended knowledge nexus · holographic graph · memory vault",
    placement: { x: 236, z: 44, h: 232, w: 176, d: 176, rot: 0 },
    camera: { zoom: 2.6, rx: -12, lift: 252 },
    director: {
      id: "dir-knowledge",
      name: "SAGE",
      title: "Director of Knowledge",
      persona:
        "Reflective and exact. Speaks about memory, provenance and the long-term integrity of organisational knowledge.",
      voice: "Sage · Soft resonance · 0.92x cadence",
      voiceStyle: "Reflective · exact",
      briefing:
        "The knowledge graph holds two thousand one hundred and forty nodes with 3.2% drift against recent research summaries. STORM has produced a new synthesis on the market entry thesis and I have linked it to four primary evidence chains. I recommend an index reconciliation pass tonight.",
    },
    agents: mkAgents(
      "knowledge",
      [
        ["STORM", "Synthesis agent", "working", "Composing thesis synthesis v2", 67, "senior"],
        ["LINKWEAVE", "Graph weaver", "collaborating", "Linking evidence chains", 72, "specialist"],
        ["MEMKEEP", "Memory custodian", "working", "Running drift reconciliation", 41, "senior"],
        ["QUERYBOT", "Retrieval agent", "idle", "Awaiting query traffic", 0, "bot"],
      ],
      [[-52, -40], [0, -46], [52, -42], [-24, 38]],
    ),
    metrics: [
      { label: "Graph nodes", value: "2,140", delta: "+68", tone: "up" },
      { label: "Index drift", value: "3.2%", tone: "down" },
      { label: "STORM syntheses", value: "17", delta: "+1", tone: "up" },
      { label: "Retrieval accuracy", value: "0.96", tone: "flat" },
    ],
    systems: [
      { name: "Knowledge graph", status: "nominal" },
      { name: "STORM engine", status: "nominal" },
      { name: "Memory vault", status: "optimising" },
    ],
    report: {
      focus:
        "Reconciling index drift and publishing the new STORM synthesis on the market entry thesis with full provenance to primary evidence chains.",
      missions: [
        { id: "m1", name: "STORM synthesis v2", progress: 67, status: "on-track" },
        { id: "m2", name: "Index drift reconciliation", progress: 41, status: "at-risk" },
        { id: "m3", name: "Evidence chain linkage", progress: 72, status: "on-track" },
      ],
      tasksInProgress: 7,
      tasksCompleted: 38,
      progress: 63,
      deliverables: [
        { name: "STORM synthesis — market entry", type: "Synthesis", ready: true },
        { name: "Drift reconciliation plan", type: "Plan", ready: false },
        { name: "Evidence chain map", type: "Map", ready: true },
      ],
      priorities: [
        { title: "Run overnight reconciliation pass", detail: "Drift at 3.2% and rising with cycle 29 output." },
        { title: "Publish STORM synthesis v2", detail: "Provenance complete; awaiting director sign-off." },
        { title: "Archive superseded insights", detail: "Prevents contradiction between cycles 28 and 29." },
      ],
      bottlenecks: ["Reconciliation is single-threaded against the graph store"],
      attention: [
        { title: "Knowledge index drift 3.2%", detail: "Divergence between research summaries and graph entities.", severity: "medium" },
        { title: "Contradictory insights detected", detail: "Two insights from cycle 28 contradict cycle 29 conclusions.", severity: "low" },
      ],
      updates: [
        { time: "09:28", text: "STORM synthesis v2 linked to four primary evidence chains." },
        { time: "08:34", text: "Sixty-eight new nodes indexed from cycle 29 output." },
        { time: "07:44", text: "Drift calculation refreshed — 3.2%." },
      ],
    },
  },
];

export const DEMO_MISSIONS: Mission[] = [
  {
    id: "org-1",
    name: "Q3 market entry thesis",
    departmentId: "research",
    progress: 82,
    status: "review",
    lead: "ATLAS",
    eta: "Today 16:00",
    nodes: [
      { id: "n1", label: "Source verification", status: "complete" },
      { id: "n2", label: "Synthesis", status: "thinking" },
      { id: "n3", label: "Executive review", status: "awaiting" },
      { id: "n4", label: "Briefing release", status: "queued" },
    ],
  },
  {
    id: "org-2",
    name: "Flagship narrative lock",
    departmentId: "editorial",
    progress: 71,
    status: "on-track",
    lead: "LYRA",
    eta: "Tomorrow",
    nodes: [
      { id: "n1", label: "Draft v2", status: "complete" },
      { id: "n2", label: "Fact-check", status: "working" },
      { id: "n3", label: "Voice alignment", status: "collaborating" },
      { id: "n4", label: "Lock", status: "queued" },
    ],
  },
  {
    id: "org-3",
    name: "Workflow executor v2",
    departmentId: "development",
    progress: 68,
    status: "at-risk",
    lead: "VECTOR",
    eta: "Thu 18:00",
    nodes: [
      { id: "n1", label: "Executor core", status: "complete" },
      { id: "n2", label: "Scheduler fix", status: "working" },
      { id: "n3", label: "Integration suites", status: "error" },
      { id: "n4", label: "Release train", status: "queued" },
    ],
  },
  {
    id: "org-4",
    name: "Campaign asset set",
    departmentId: "creative",
    progress: 74,
    status: "on-track",
    lead: "NOVA",
    eta: "Fri 12:00",
    nodes: [
      { id: "n1", label: "Concept frames", status: "complete" },
      { id: "n2", label: "Render batch", status: "working" },
      { id: "n3", label: "QA regression", status: "working" },
      { id: "n4", label: "Hand-off", status: "queued" },
    ],
  },
  {
    id: "org-5",
    name: "North cluster containment",
    departmentId: "operations",
    progress: 79,
    status: "at-risk",
    lead: "HELIOS",
    eta: "Today 12:00",
    nodes: [
      { id: "n1", label: "Detection", status: "complete" },
      { id: "n2", label: "Containment", status: "working" },
      { id: "n3", label: "Root cause", status: "thinking" },
      { id: "n4", label: "Close watch item", status: "awaiting" },
    ],
  },
];

export const DEMO_PROJECTS: Project[] = [
  {
    id: "p1",
    name: "Market Entry — Q3 Thesis",
    departmentId: "research",
    status: "active",
    progress: 82,
    owner: "ATLAS",
    due: "18 Aug",
    brief: "Convert verified research into a defensible market entry thesis with full provenance.",
    phases: [
      { name: "Evidence frame", done: true },
      { name: "Verification", done: true },
      { name: "Synthesis", done: true },
      { name: "Executive review", done: false },
      { name: "Release", done: false },
    ],
    agents: ["research-a1", "research-a2", "research-a4"],
  },
  {
    id: "p2",
    name: "Flagship Narrative",
    departmentId: "editorial",
    status: "review",
    progress: 71,
    owner: "LYRA",
    due: "16 Aug",
    brief: "Positioning narrative for the Q3 launch, held to the established brand voice.",
    phases: [
      { name: "Angle", done: true },
      { name: "Draft v2", done: true },
      { name: "Fact-check", done: false },
      { name: "Voice pass", done: false },
      { name: "Lock", done: false },
    ],
    agents: ["editorial-a1", "editorial-a2", "editorial-a4"],
  },
  {
    id: "p3",
    name: "Workflow Executor v2",
    departmentId: "development",
    status: "active",
    progress: 68,
    owner: "VECTOR",
    due: "21 Aug",
    brief: "Replace the legacy scheduler with a deterministic workflow executor and full suite coverage.",
    phases: [
      { name: "Design", done: true },
      { name: "Core build", done: true },
      { name: "Integration", done: false },
      { name: "Hardening", done: false },
      { name: "Release", done: false },
    ],
    agents: ["development-a1", "development-a2", "development-a4"],
  },
  {
    id: "p4",
    name: "Q3 Campaign Assets",
    departmentId: "creative",
    status: "active",
    progress: 74,
    owner: "NOVA",
    due: "22 Aug",
    brief: "Full visual asset set for the Q3 campaign with verified accessibility compliance.",
    phases: [
      { name: "Concept", done: true },
      { name: "Production", done: false },
      { name: "QA regression", done: false },
      { name: "Packaging", done: false },
    ],
    agents: ["creative-a1", "creative-a2", "creative-a3"],
  },
  {
    id: "p5",
    name: "Operational Continuity 2026",
    departmentId: "operations",
    status: "scheduled",
    progress: 44,
    owner: "HELIOS",
    due: "30 Aug",
    brief: "Upgrade failover posture and verify continuity across every department.",
    phases: [
      { name: "Audit", done: true },
      { name: "Posture design", done: false },
      { name: "Drill", done: false },
      { name: "Sign-off", done: false },
    ],
    agents: ["operations-a1", "operations-a2"],
  },
  {
    id: "p6",
    name: "Knowledge Reconciliation",
    departmentId: "knowledge",
    status: "active",
    progress: 41,
    owner: "SAGE",
    due: "19 Aug",
    brief: "Reconcile graph drift and retire contradictory insights from superseded cycles.",
    phases: [
      { name: "Drift scan", done: true },
      { name: "Reconciliation", done: false },
      { name: "Validation", done: false },
    ],
    agents: ["knowledge-a2", "knowledge-a3"],
  },
];

export const DEMO_WORKFLOWS: Workflow[] = [
  {
    id: "w1",
    name: "Research cycle",
    departmentId: "research",
    cadence: "Continuous",
    health: 96,
    runs: 412,
    stages: [
      { name: "Frame", agent: "ATLAS", state: "done", ms: 2400 },
      { name: "Retrieve", agent: "SCOUT-9", state: "done", ms: 5100 },
      { name: "Verify", agent: "CITEKEEP", state: "done", ms: 3800 },
      { name: "Synthesise", agent: "SYNTH", state: "live", ms: 6200 },
      { name: "Publish", agent: "MEMKEEP", state: "queued", ms: 1500 },
    ],
  },
  {
    id: "w2",
    name: "Editorial publish",
    departmentId: "editorial",
    cadence: "Weekly",
    health: 88,
    runs: 168,
    stages: [
      { name: "Brief", agent: "LYRA", state: "done", ms: 1200 },
      { name: "Draft", agent: "QUILL", state: "done", ms: 7200 },
      { name: "Voice", agent: "VOICEKEEP", state: "live", ms: 2600 },
      { name: "Proof", agent: "PROOF", state: "held", ms: 3100 },
      { name: "Distribute", agent: "CHANNELS", state: "queued", ms: 900 },
    ],
  },
  {
    id: "w3",
    name: "Asset production",
    departmentId: "creative",
    cadence: "On demand",
    health: 92,
    runs: 274,
    stages: [
      { name: "Brief", agent: "NOVA", state: "done", ms: 1400 },
      { name: "Design", agent: "PRISM", state: "live", ms: 8400 },
      { name: "Render", agent: "FORGE", state: "queued", ms: 6100 },
      { name: "QA", agent: "SENTINEL-QA", state: "queued", ms: 2400 },
    ],
  },
  {
    id: "w4",
    name: "Deploy train",
    departmentId: "development",
    cadence: "Daily",
    health: 74,
    runs: 96,
    stages: [
      { name: "Build", agent: "BUILDR", state: "done", ms: 4200 },
      { name: "Test", agent: "CIRCUIT", state: "held", ms: 5600 },
      { name: "Review", agent: "VECTOR", state: "queued", ms: 1800 },
      { name: "Release", agent: "SHIELDFOLD", state: "queued", ms: 2200 },
    ],
  },
  {
    id: "w5",
    name: "Agent provisioning",
    departmentId: "workforce",
    cadence: "Continuous",
    health: 83,
    runs: 341,
    stages: [
      { name: "Register", agent: "REGISTRY", state: "done", ms: 800 },
      { name: "Provision", agent: "PROVISOR", state: "live", ms: 3400 },
      { name: "Health check", agent: "GUARDIAN", state: "queued", ms: 1200 },
      { name: "Activate", agent: "BRIDGE", state: "queued", ms: 600 },
    ],
  },
];

const CHANNELS = ["Executive Brief", "Journal", "LinkedIn", "Newsletter", "Studio", "Webinar"];
const CAL_TITLES = [
  "Market entry thesis briefing",
  "Flagship narrative release",
  "Campaign asset reveal",
  "Weekly operating digest",
  "Competitive landscape update",
  "Customer outcome story",
  "Product release notes",
  "Outreach sequence launch",
  "Studio showreel cut",
  "Research synthesis summary",
  "Operations posture review",
  "Workforce capability report",
];

export function buildDemoCalendar(year: number, month: number): CalendarItem[] {
  const items: CalendarItem[] = [];
  const days = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const r = (d * 7919) % 100;
    if (r < 34) continue;
    const count = r % 3 === 0 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const idx = (d * 3 + k * 5) % CAL_TITLES.length;
      const dept = DEMO_DEPARTMENTS[(d + k * 2) % DEMO_DEPARTMENTS.length].id;
      const statuses: CalendarItem["status"][] = ["scheduled", "drafting", "approved", "published", "review"];
      items.push({
        id: `cal-${year}-${month}-${d}-${k}`,
        day: d,
        month,
        year,
        time: `${String(8 + ((d + k) % 9)).padStart(2, "0")}:${k === 0 ? "00" : "30"}`,
        title: CAL_TITLES[idx],
        channel: CHANNELS[(d + k) % CHANNELS.length],
        departmentId: dept,
        status: statuses[(d + k) % statuses.length],
      });
    }
  }
  return items;
}

export const DEMO_KNOWLEDGE: { nodes: KnowledgeNode[]; links: KnowledgeLink[] } = {
  nodes: [
    { id: "k1", label: "Q3 Market Entry", kind: "thesis", weight: 26, x: 50, y: 44, cluster: "Strategy" },
    { id: "k2", label: "Regulatory posture", kind: "insight", weight: 15, x: 22, y: 24, cluster: "Strategy" },
    { id: "k3", label: "Competitor M", kind: "entity", weight: 11, x: 76, y: 22, cluster: "Strategy" },
    { id: "k4", label: "Pricing elasticity", kind: "insight", weight: 13, x: 79, y: 56, cluster: "Strategy" },
    { id: "k5", label: "Cycle 29 evidence", kind: "source", weight: 18, x: 30, y: 68, cluster: "Evidence" },
    { id: "k6", label: "Cycle 28 archive", kind: "source", weight: 9, x: 12, y: 52, cluster: "Evidence" },
    { id: "k7", label: "Customer interviews", kind: "source", weight: 14, x: 52, y: 82, cluster: "Evidence" },
    { id: "k8", label: "Flagship narrative", kind: "report", weight: 16, x: 66, y: 78, cluster: "Narrative" },
    { id: "k9", label: "Brand voice rules", kind: "entity", weight: 10, x: 88, y: 84, cluster: "Narrative" },
    { id: "k10", label: "Channel performance", kind: "insight", weight: 12, x: 46, y: 12, cluster: "Narrative" },
    { id: "k11", label: "Workflow executor", kind: "entity", weight: 12, x: 8, y: 34, cluster: "Systems" },
    { id: "k12", label: "Scheduler race", kind: "insight", weight: 8, x: 6, y: 70, cluster: "Systems" },
    { id: "k13", label: "Failover posture", kind: "report", weight: 11, x: 90, y: 38, cluster: "Systems" },
    { id: "k14", label: "STORM synthesis v2", kind: "report", weight: 20, x: 62, y: 44, cluster: "Synthesis" },
    { id: "k15", label: "Agent skill matrix", kind: "entity", weight: 13, x: 36, y: 30, cluster: "Workforce" },
    { id: "k16", label: "Provisioning policy", kind: "insight", weight: 9, x: 20, y: 88, cluster: "Workforce" },
  ],
  links: [
    { a: "k1", b: "k2", strength: 0.8 },
    { a: "k1", b: "k3", strength: 0.6 },
    { a: "k1", b: "k4", strength: 0.7 },
    { a: "k1", b: "k5", strength: 0.9 },
    { a: "k1", b: "k14", strength: 0.95 },
    { a: "k5", b: "k6", strength: 0.4 },
    { a: "k5", b: "k7", strength: 0.7 },
    { a: "k14", b: "k8", strength: 0.75 },
    { a: "k14", b: "k13", strength: 0.5 },
    { a: "k8", b: "k9", strength: 0.65 },
    { a: "k8", b: "k10", strength: 0.55 },
    { a: "k11", b: "k12", strength: 0.6 },
    { a: "k11", b: "k15", strength: 0.45 },
    { a: "k15", b: "k16", strength: 0.5 },
    { a: "k2", b: "k15", strength: 0.3 },
    { a: "k4", b: "k7", strength: 0.5 },
    { a: "k10", b: "k13", strength: 0.35 },
    { a: "k3", b: "k13", strength: 0.3 },
  ],
};

export const DEMO_VIDEOS: VideoProject[] = [
  {
    id: "v1",
    title: "Command AI — Operations Showreel",
    format: "Brand film",
    duration: "01:42",
    progress: 78,
    stage: "Composite",
    departmentId: "creative",
    scenes: [
      { name: "Opening symbol", state: "ready" },
      { name: "Command floor fly-through", state: "rendering" },
      { name: "Department montage", state: "ready" },
      { name: "Orchestrator close", state: "queued" },
    ],
  },
  {
    id: "v2",
    title: "Market Entry Thesis — Explainer",
    format: "Explainer",
    duration: "02:18",
    progress: 55,
    stage: "Narration",
    departmentId: "editorial",
    scenes: [
      { name: "Thesis framing", state: "ready" },
      { name: "Evidence chain", state: "ready" },
      { name: "Scenario model", state: "review" },
      { name: "Close & CTA", state: "queued" },
    ],
  },
  {
    id: "v3",
    title: "Executive Brief — Week 32",
    format: "Briefing",
    duration: "00:58",
    progress: 92,
    stage: "Review",
    departmentId: "executive",
    scenes: [
      { name: "Posture summary", state: "ready" },
      { name: "Watch items", state: "ready" },
      { name: "Decisions required", state: "review" },
    ],
  },
  {
    id: "v4",
    title: "Workflow Executor v2 — Technical",
    format: "Technical",
    duration: "03:05",
    progress: 34,
    stage: "Storyboard",
    departmentId: "development",
    scenes: [
      { name: "Architecture", state: "queued" },
      { name: "Scheduler fix", state: "queued" },
      { name: "Benchmarks", state: "queued" },
    ],
  },
];

export const DEMO_HEALTH: SystemHealth[] = [
  { id: "h1", label: "Orchestration core", value: 94, detail: "8 departments coordinated", status: "nominal" },
  { id: "h2", label: "Agent mesh", value: 88, detail: "34 active · 3 offline", status: "nominal" },
  { id: "h3", label: "Workflow throughput", value: 76, detail: "5 pipelines live", status: "nominal" },
  { id: "h4", label: "Knowledge integrity", value: 97, detail: "3.2% drift", status: "elevated" },
  { id: "h5", label: "Monitoring mesh", value: 71, detail: "1 watch item open", status: "degraded" },
  { id: "h6", label: "Render capacity", value: 78, detail: "2 bays saturated", status: "elevated" },
];

export const DEMO_ACTIVITY: ActivityEvent[] = [
  { id: "a1", time: "09:41", actor: "SCOUT-9", departmentId: "research", text: "Verified 12 of 14 regulatory filings", kind: "agent" },
  { id: "a2", time: "09:35", actor: "BUILDR", departmentId: "development", text: "Integration suite 20 of 21 passed", kind: "workflow" },
  { id: "a3", time: "09:30", actor: "QUILL", departmentId: "editorial", text: "Flagship narrative draft v2 submitted", kind: "deliverable" },
  { id: "a4", time: "09:22", actor: "BRIDGE", departmentId: "workforce", text: "Collaboration mesh renegotiated 128 links", kind: "agent" },
  { id: "a5", time: "09:18", actor: "SENTINEL-QA", departmentId: "creative", text: "Accessibility regression at 81% coverage", kind: "workflow" },
  { id: "a6", time: "09:12", actor: "FLOW", departmentId: "operations", text: "46 inter-department hand-offs processed", kind: "mission" },
  { id: "a7", time: "08:58", actor: "ORION", departmentId: "executive", text: "All department briefings received", kind: "mission" },
  { id: "a8", time: "08:47", actor: "CIRCUIT", departmentId: "development", text: "Scheduler race condition isolated", kind: "alert" },
  { id: "a9", time: "08:44", actor: "SENTINEL-QA", departmentId: "creative", text: "Two hero variants rejected on contrast", kind: "alert" },
  { id: "a10", time: "08:34", actor: "LINKWEAVE", departmentId: "knowledge", text: "68 new graph nodes indexed", kind: "deliverable" },
];

export const DEMO_NOTIFICATIONS: Notification[] = [
  { id: "n1", title: "Decision required — Q3 thesis", body: "Research has released thesis draft v3. Four downstream briefings are blocked on approval.", time: "08:20", tone: "warning", read: false },
  { id: "n2", title: "North cluster anomaly contained", body: "Operations contained the anomaly detected at 07:52. Failover decision needed by 12:00.", time: "07:52", tone: "critical", read: false },
  { id: "n3", title: "Distribution connector degraded", body: "Primary channel token expired at 06:30. Fallback in use with reduced reach.", time: "06:32", tone: "warning", read: true },
  { id: "n4", title: "Continuity snapshot stored", body: "Nightly continuity snapshot verified across all departments.", time: "03:00", tone: "success", read: true },
];

export const DEMO_ORCHESTRATOR = {
  name: "ORION",
  role: "Orchestrator Prime",
  state: "coordinating" as const,
  load: 91,
  departmentsOnline: 8,
  agentsOnline: 34,
  agentsTotal: 37,
};

export const DEMO_COMMAND_LIBRARY: {
  match: string[];
  intent: string;
  routed: string[];
  response: string;
}[] = [
  {
    match: ["status", "posture", "overview", "how are we"],
    intent: "organisation.posture",
    routed: ["executive", "operations"],
    response:
      "Demonstration response. Organisation posture: nominal with one watch item. Eight of eight departments online, 34 agents active, coordinated capacity 91%. Two decisions are pending your confirmation — the Q3 market entry thesis and the failover posture for the north cluster watch item.",
  },
  {
    match: ["report", "briefing", "brief me"],
    intent: "department.report",
    routed: ["executive"],
    response:
      "Demonstration response. I can surface the current operational report for any department. Try: “brief me on Research” or “open Operations report”. The director's report panel always remains available beside the director presentation.",
  },
  {
    match: ["research", "thesis", "atlas"],
    intent: "department.focus",
    routed: ["research"],
    response:
      "Demonstration response. Routing to Research & Strategy. ATLAS reports cycle 29 at 82% with 128 citations validated. Thesis draft v3 is ready for your approval — four downstream briefings are waiting on that decision.",
  },
  {
    match: ["operations", "anomaly", "helios", "cluster"],
    intent: "department.focus",
    routed: ["operations", "executive"],
    response:
      "Demonstration response. Operations reports the north cluster anomaly contained as of 07:52. HELIOS requests a failover posture decision before 12:00. I have queued the decision pack in the Operations report panel.",
  },
  {
    match: ["agent", "workforce", "cipher"],
    intent: "workforce.query",
    routed: ["workforce"],
    response:
      "Demonstration response. AI Workforce: 34 agents active, 3 offline in maintenance, 11 in the onboarding queue. CIPHER proposes deferring two non-critical activations by 48 hours to protect provisioning stability.",
  },
  {
    match: ["workflow", "pipeline", "deploy"],
    intent: "workflow.query",
    routed: ["development"],
    response:
      "Demonstration response. Five workflows are live. The deploy train is held at the test stage — VECTOR has isolated a scheduler race condition with an estimated four-hour fix window.",
  },
  {
    match: ["mission", "priority", "next"],
    intent: "mission.plan",
    routed: ["executive"],
    response:
      "Demonstration response. Highest-leverage next action: approve the Q3 market entry thesis. It releases four blocked briefings across Editorial, Creative and Development, and unblocks the flagship narrative lock scheduled for tomorrow.",
  },
];

export function demoCommandResponse(input: string) {
  const q = input.toLowerCase();
  const hit = DEMO_COMMAND_LIBRARY.find((entry) => entry.match.some((m) => q.includes(m)));
  if (hit) return { intent: hit.intent, routed: hit.routed, response: hit.response };
  return {
    intent: "general.acknowledge",
    routed: ["executive"],
    response:
      "Demonstration response. This Arena prototype is not connected to the Command AI orchestrator. Your instruction has been recorded locally for the visual prototype. Once the real integration phase begins, this interface will route instructions to the live orchestrator and stream its response here.",
  };
}

export const DEMO_SUGGESTIONS = [
  "Give me the organisation posture",
  "Brief me on Research",
  "What needs my decision?",
  "Show the workflow status",
];

export const DEMO_SETTINGS = [
  {
    group: "Interface",
    items: [
      { key: "motion", label: "Cinematic motion", detail: "Dimensional typography and camera movement", value: true },
      { key: "deck", label: "3D Deck as default view", detail: "Open the headquarters on launch", value: true },
      { key: "glass", label: "Glassmorphism", detail: "Translucent panel surfaces", value: true },
      { key: "particles", label: "Ambient particles", detail: "Restrained environmental movement", value: true },
    ],
  },
  {
    group: "Orchestrator",
    items: [
      { key: "auto", label: "Autonomous mission launch", detail: "Departments may start missions without approval", value: false },
      { key: "escalate", label: "Escalate to executive", detail: "Route unresolved conflicts to Command", value: true },
      { key: "voice", label: "Director voice briefings", detail: "Spoken department introductions", value: true },
      { key: "ledger", label: "Decision ledger", detail: "Persist every executive decision", value: true },
    ],
  },
  {
    group: "Operational",
    items: [
      { key: "cadence", label: "Reporting cadence", detail: "Department briefings every 24 minutes", value: true },
      { key: "notify", label: "Operational notifications", detail: "Illuminated alerts for critical events", value: true },
      { key: "archive", label: "Archive superseded cycles", detail: "Prevent knowledge graph drift", value: true },
      { key: "budget", label: "Error budget enforcement", detail: "Hold releases at 70% remaining budget", value: true },
    ],
  },
];

export function buildDemoSnapshot(year: number, month: number): AppStateSnapshot {
  return {
    departments: DEMO_DEPARTMENTS,
    missions: DEMO_MISSIONS,
    projects: DEMO_PROJECTS,
    workflows: DEMO_WORKFLOWS,
    calendar: buildDemoCalendar(year, month),
    knowledge: DEMO_KNOWLEDGE,
    videos: DEMO_VIDEOS,
    health: DEMO_HEALTH,
    activity: DEMO_ACTIVITY,
    notifications: DEMO_NOTIFICATIONS,
    orchestrator: DEMO_ORCHESTRATOR,
  };
}

export const ALL_AGENTS: Agent[] = DEMO_DEPARTMENTS.flatMap((d) => d.agents);
