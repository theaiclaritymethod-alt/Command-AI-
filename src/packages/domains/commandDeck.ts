export type DeckZoneId = 'overview' | 'executive' | 'strategy' | 'editorial' | 'creative';

export interface DeckZoneDefinition {
  id: Exclude<DeckZoneId, 'overview'>;
  number: number;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  accentNum: number;
  center: [number, number, number];
  size: [number, number];
  elevation: number;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface DeckWorkerPlacement {
  roleKey: string;
  zoneId: Exclude<DeckZoneId, 'overview'>;
  position: [number, number, number];
  rotationY: number;
  accentNum: number;
  propType:
    | 'holo_podium'
    | 'timeline_desk'
    | 'archive_desk'
    | 'radar_pod'
    | 'brand_easel'
    | 'seo_tower'
    | 'copy_desk'
    | 'email_console'
    | 'design_table'
    | 'video_rig'
    | 'qa_gate';
  isStanding?: boolean;
  visorColor?: number;
}

export const OVERVIEW_CAMERA: {
  position: [number, number, number];
  target: [number, number, number];
} = {
  position: [20.6, 12.2, 23.4],
  target: [0, 0.8, 0.6],
};

export const DECK_ZONES: DeckZoneDefinition[] = [
  {
    id: 'executive',
    number: 1,
    label: 'Zone 1 · Executive Command',
    shortLabel: '1 · Executive',
    description: 'Central mission bridge uniting the Executive Director, Project Manager, and Knowledge Manager.',
    accentHex: '#3b82f6',
    accentNum: 0x3b82f6,
    center: [0, 0, -4.6],
    size: [10.8, 7.2],
    elevation: 0.42,
    cameraPosition: [0.5, 7.2, 5.2],
    cameraTarget: [0, 1.35, -4.6],
  },
  {
    id: 'strategy',
    number: 2,
    label: 'Zone 2 · Strategy & Growth',
    shortLabel: '2 · Strategy',
    description: 'Market intelligence, brand positioning, and search cluster planning bay.',
    accentHex: '#14b8a6',
    accentNum: 0x14b8a6,
    center: [-8.2, 0, 0.6],
    size: [7.6, 8.6],
    elevation: 0.28,
    cameraPosition: [-15.8, 6.8, 7.4],
    cameraTarget: [-8.2, 1.2, 0.6],
  },
  {
    id: 'editorial',
    number: 3,
    label: 'Zone 3 · Editorial & Outreach',
    shortLabel: '3 · Editorial',
    description: 'Persuasive copywriting desk and lifecycle email sequencing station.',
    accentHex: '#f59e0b',
    accentNum: 0xf59e0b,
    center: [8.2, 0, 0.6],
    size: [7.6, 8.6],
    elevation: 0.28,
    cameraPosition: [15.8, 6.8, 7.4],
    cameraTarget: [8.2, 1.2, 0.6],
  },
  {
    id: 'creative',
    number: 4,
    label: 'Zone 4 · Creative & QA Studio',
    shortLabel: '4 · Creative & QA',
    description: 'Visual design, Video Studio rig, and the final QA inspection archway.',
    accentHex: '#10b981',
    accentNum: 0x10b981,
    center: [0, 0, 6.4],
    size: [11.2, 6.8],
    elevation: 0.32,
    cameraPosition: [1.5, 6.8, 15.6],
    cameraTarget: [0, 1.2, 6.2],
  },
];

export const DECK_WORKERS: DeckWorkerPlacement[] = [
  // Zone 1 — Executive Command
  {
    roleKey: 'executive_director',
    zoneId: 'executive',
    position: [0, 0.42, -5.0],
    rotationY: 0,
    accentNum: 0x3b82f6,
    propType: 'holo_podium',
    isStanding: true,
    visorColor: 0x60a5fa,
  },
  {
    roleKey: 'project_manager',
    zoneId: 'executive',
    position: [-3.4, 0.42, -4.1],
    rotationY: 0.38,
    accentNum: 0x60a5fa,
    propType: 'timeline_desk',
    visorColor: 0x93c5fd,
  },
  {
    roleKey: 'knowledge_manager',
    zoneId: 'executive',
    position: [3.4, 0.42, -4.1],
    rotationY: -0.38,
    accentNum: 0x818cf8,
    propType: 'archive_desk',
    visorColor: 0xa5b4fc,
  },

  // Zone 2 — Strategy & Growth
  {
    roleKey: 'research_director',
    zoneId: 'strategy',
    position: [-8.8, 0.28, -1.9],
    rotationY: 0.9,
    accentNum: 0x14b8a6,
    propType: 'radar_pod',
    visorColor: 0x2dd4bf,
  },
  {
    roleKey: 'brand_strategist',
    zoneId: 'strategy',
    position: [-7.5, 0.28, 0.9],
    rotationY: 1.25,
    accentNum: 0x06b6d4,
    propType: 'brand_easel',
    isStanding: true,
    visorColor: 0x22d3ee,
  },
  {
    roleKey: 'seo_specialist',
    zoneId: 'strategy',
    position: [-8.6, 0.28, 3.3],
    rotationY: 0.8,
    accentNum: 0x2dd4bf,
    propType: 'seo_tower',
    visorColor: 0x5eead4,
  },

  // Zone 3 — Editorial & Outreach
  {
    roleKey: 'copy_chief',
    zoneId: 'editorial',
    position: [8.4, 0.28, -1.1],
    rotationY: -1.1,
    accentNum: 0xf59e0b,
    propType: 'copy_desk',
    visorColor: 0xfbbf24,
  },
  {
    roleKey: 'email_specialist',
    zoneId: 'editorial',
    position: [8.2, 0.28, 2.5],
    rotationY: -0.95,
    accentNum: 0xf97316,
    propType: 'email_console',
    visorColor: 0xfdba74,
  },

  // Zone 4 — Creative & QA Studio
  {
    roleKey: 'graphic_designer',
    zoneId: 'creative',
    position: [-3.6, 0.32, 6.4],
    rotationY: Math.PI - 0.3,
    accentNum: 0xa855f7,
    propType: 'design_table',
    visorColor: 0xc084fc,
  },
  {
    roleKey: 'video_producer',
    zoneId: 'creative',
    position: [0.2, 0.32, 7.1],
    rotationY: Math.PI,
    accentNum: 0x8b5cf6,
    propType: 'video_rig',
    isStanding: true,
    visorColor: 0xa78bfa,
  },
  {
    roleKey: 'qa_director',
    zoneId: 'creative',
    position: [3.6, 0.32, 5.7],
    rotationY: Math.PI + 0.35,
    accentNum: 0x10b981,
    propType: 'qa_gate',
    isStanding: true,
    visorColor: 0x34d399,
  },
];

export const CONDUIT_PATHS: Array<{
  id: string;
  color: number;
  points: Array<[number, number, number]>;
  packetCount: number;
  speed: number;
}> = [
  {
    id: 'strategy-to-exec',
    color: 0x14b8a6,
    points: [
      [-5.2, 0.22, -0.8],
      [-4.1, 0.26, -2.5],
      [-2.8, 0.34, -3.5],
    ],
    packetCount: 2,
    speed: 0.24,
  },
  {
    id: 'editorial-to-exec',
    color: 0xf59e0b,
    points: [
      [5.2, 0.22, -0.8],
      [4.1, 0.26, -2.5],
      [2.8, 0.34, -3.5],
    ],
    packetCount: 2,
    speed: 0.22,
  },
  {
    id: 'creative-to-exec',
    color: 0x10b981,
    points: [
      [0, 0.24, 3.2],
      [0, 0.24, 0.6],
      [0, 0.34, -1.6],
    ],
    packetCount: 3,
    speed: 0.27,
  },
  {
    id: 'strategy-to-creative',
    color: 0x22d3ee,
    points: [
      [-5.6, 0.2, 3.4],
      [-4.5, 0.2, 4.9],
      [-3.5, 0.24, 5.4],
    ],
    packetCount: 2,
    speed: 0.2,
  },
  {
    id: 'editorial-to-creative',
    color: 0xfbbf24,
    points: [
      [5.6, 0.2, 3.4],
      [4.5, 0.2, 4.7],
      [3.5, 0.24, 5.1],
    ],
    packetCount: 2,
    speed: 0.21,
  },
];

export function getZoneCameraPreset(zoneId: DeckZoneId): {
  position: [number, number, number];
  target: [number, number, number];
} {
  if (zoneId === 'overview') return OVERVIEW_CAMERA;
  const zone = DECK_ZONES.find((z) => z.id === zoneId);
  if (!zone) return OVERVIEW_CAMERA;
  return {
    position: zone.cameraPosition,
    target: zone.cameraTarget,
  };
}

export type DeckZoneKey = Exclude<DeckZoneId, 'overview'>;

export interface DeckMissionRunner {
  id: string;
  missionId?: string;
  missionTitle: string;
  workerName: string;
  roleKey: string;
  color: number;
  colorHex: string;
  path: DeckZoneKey[];
  speed: number;
  startDelay: number;
  statusLabel: string;
}

export interface DeckHandoffEvent {
  id: string;
  runnerId: string;
  workerName: string;
  missionTitle: string;
  zoneId: DeckZoneKey;
  zoneLabel: string;
  colorHex: string;
  timestamp: number;
}

export const WORKFLOW_STAGE_TO_ZONE: Record<string, DeckZoneKey> = {
  Planning: 'executive',
  Research: 'strategy',
  Content: 'editorial',
  Creative: 'creative',
  QA: 'creative',
  Approval: 'executive',
};

const RUNNER_PALETTE: Array<{ num: number; hex: string }> = [
  { num: 0x3b82f6, hex: '#3b82f6' },
  { num: 0x14b8a6, hex: '#14b8a6' },
  { num: 0xf59e0b, hex: '#f59e0b' },
  { num: 0x10b981, hex: '#10b981' },
  { num: 0xa855f7, hex: '#a855f7' },
];

export const DEFAULT_DEMO_RUNNERS: DeckMissionRunner[] = [
  {
    id: 'demo-exec',
    missionTitle: 'Company Strategy Flow',
    workerName: 'Exec Director',
    roleKey: 'executive_director',
    color: 0x3b82f6,
    colorHex: '#3b82f6',
    path: ['executive', 'strategy', 'editorial', 'creative'],
    speed: 0.2,
    startDelay: 0,
    statusLabel: 'Active',
  },
  {
    id: 'demo-copy',
    missionTitle: 'Editorial & Campaign Draft',
    workerName: 'Copy Chief',
    roleKey: 'copy_chief',
    color: 0xf59e0b,
    colorHex: '#f59e0b',
    path: ['strategy', 'editorial', 'creative', 'executive'],
    speed: 0.16,
    startDelay: 0.35,
    statusLabel: 'In Motion',
  },
  {
    id: 'demo-qa',
    missionTitle: 'Quality Review Loop',
    workerName: 'QA Director',
    roleKey: 'qa_director',
    color: 0x10b981,
    colorHex: '#10b981',
    path: ['creative', 'executive', 'strategy'],
    speed: 0.23,
    startDelay: 0.7,
    statusLabel: 'Reviewing',
  },
];

function dedupeConsecutiveZones(zones: DeckZoneKey[]): DeckZoneKey[] {
  const out: DeckZoneKey[] = [];
  for (const z of zones) {
    if (out[out.length - 1] !== z) out.push(z);
  }
  return out;
}

export function buildMissionRunnersFromWorkspace(
  missions: Array<{ id: string; title: string; status: string }>,
  tasks: Array<{ missionId?: string; stage: string; assignedAgent: string; status: string }>,
  approvals: Array<{ missionId?: string; status: string }>
): DeckMissionRunner[] {
  const activeMissions = missions.filter(
    (m) => m.status === 'Active' || m.status === 'Planning'
  );
  if (activeMissions.length === 0) {
    return DEFAULT_DEMO_RUNNERS;
  }

  const runners: DeckMissionRunner[] = [];
  activeMissions.slice(0, 6).forEach((mission, idx) => {
    const relatedTasks = tasks.filter((t) => t.missionId === mission.id);
    const hasPendingApproval = approvals.some(
      (a) => a.missionId === mission.id && a.status === 'Pending'
    );

    const rawPath: DeckZoneKey[] = ['executive'];
    for (const stage of ['Planning', 'Research', 'Content', 'Creative', 'QA', 'Approval']) {
      if (relatedTasks.some((t) => t.stage === stage)) {
        rawPath.push(WORKFLOW_STAGE_TO_ZONE[stage] ?? 'executive');
      }
    }
    if (hasPendingApproval) rawPath.push('creative', 'executive');

    const path = dedupeConsecutiveZones(rawPath);
    const finalPath: DeckZoneKey[] =
      path.length >= 2
        ? path
        : mission.status === 'Planning'
          ? ['executive', 'strategy', 'executive']
          : ['executive', 'strategy', 'editorial', 'creative'];

    const activeTask =
      relatedTasks.find((t) => t.status === 'In Progress') ??
      relatedTasks.find((t) => t.status === 'Pending') ??
      relatedTasks[0];

    const workerName = activeTask?.assignedAgent || 'Exec Director';
    const palette = RUNNER_PALETTE[idx % RUNNER_PALETTE.length];

    runners.push({
      id: `mission-${mission.id}`,
      missionId: mission.id,
      missionTitle: mission.title,
      workerName,
      roleKey:
        activeTask?.stage === 'Creative' || activeTask?.stage === 'QA'
          ? 'qa_director'
          : activeTask?.stage === 'Content'
            ? 'copy_chief'
            : activeTask?.stage === 'Research'
              ? 'research_director'
              : 'executive_director',
      color: palette.num,
      colorHex: palette.hex,
      path: finalPath,
      speed: 0.17 + (idx % 3) * 0.035,
      startDelay: idx * 1.4,
      statusLabel: hasPendingApproval
        ? 'Approval Queue'
        : activeTask?.stage ?? mission.status,
    });
  });

  return runners;
}

