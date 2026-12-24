import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CONDUIT_PATHS,
  DECK_WORKERS,
  DECK_ZONES,
  DEFAULT_DEMO_RUNNERS,
  type DeckHandoffEvent,
  type DeckMissionRunner,
  type DeckWorkerPlacement,
  type DeckZoneDefinition,
  type DeckZoneKey,
} from '../../packages/domains/commandDeck.ts';
import { createCharacterAssetLibrary } from './deckCharacters.ts';
import { createOfficeBuilder } from './deckOfficeProps.ts';

export interface AnimatedWorkerRig {
  roleKey: string;
  zoneId: DeckWorkerPlacement['zoneId'];
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  statusRingMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  taskDiamond: THREE.Mesh;
  isStanding: boolean;
  baseHipY: number;
  phase: number;
  active: boolean;
  baseAccent: number;
  wanderOffset: THREE.Vector2;
}

export interface ProjectedDeckLabel {
  id: string;
  kind: 'zone' | 'runner';
  title: string;
  subtitle: string;
  colorHex: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface DeckSceneHandle {
  scene: THREE.Scene;
  pickables: THREE.Object3D[];
  workers: Map<string, AnimatedWorkerRig>;
  update: (
    elapsed: number,
    delta: number,
    onArrive?: (event: DeckHandoffEvent) => void
  ) => void;
  setActiveRoles: (activeRoleKeys: Set<string>) => void;
  setSelectedRole: (roleKey: string | null) => void;
  setMissionRunners: (runners: DeckMissionRunner[]) => void;
  projectLabels: (
    camera: THREE.Camera,
    width: number,
    height: number
  ) => ProjectedDeckLabel[];
  dispose: () => void;
}

function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070d18';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(71, 132, 224, 0.16)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createZoneSignTexture(zone: DeckZoneDefinition): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1322';
    ctx.fillRect(0, 0, 512, 112);

    ctx.strokeStyle = zone.accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 100);

    ctx.fillStyle = zone.accentHex;
    ctx.fillRect(6, 6, 18, 100);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`ZONE 0${zone.number}`, 40, 42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(zone.label.replace(/^Zone \d+ · /, '').toUpperCase(), 40, 82);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScreenTexture(accentHex: string, variant: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07101f';
    ctx.fillRect(0, 0, 256, 144);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 136);

    ctx.fillStyle = accentHex;
    if (variant % 3 === 0) {
      // Bar / Gantt style
      for (let i = 0; i < 4; i++) {
        const w = 52 + ((i * 47 + 29) % 130);
        const x = 22 + (i % 2) * 32;
        ctx.globalAlpha = 0.72 - i * 0.1;
        ctx.fillRect(x, 26 + i * 26, w, 14);
      }
      ctx.globalAlpha = 1;
    } else if (variant % 3 === 1) {
      // Text / Copy / Prompt lines
      for (let i = 0; i < 5; i++) {
        ctx.globalAlpha = i === 0 ? 0.9 : 0.45;
        ctx.fillRect(20, 24 + i * 20, i === 4 ? 120 : 196 - (i % 2) * 28, i === 0 ? 12 : 7);
      }
      ctx.globalAlpha = 1;
    } else {
      // Radar / graph style
      ctx.beginPath();
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 3;
      ctx.moveTo(20, 108);
      ctx.lineTo(68, 72);
      ctx.lineTo(116, 86);
      ctx.lineTo(170, 40);
      ctx.lineTo(230, 56);
      ctx.stroke();

      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(192, 92, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCommandDeckScene(renderer: THREE.WebGLRenderer): DeckSceneHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070d18);
  // Start horizon fog behind the 4 offices (d >= 44) and finish by d = 78 so the floor edge melts seamlessly into midnight navy
  scene.fog = new THREE.Fog(0x070d18, 44, 78);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1);
  const charLib = createCharacterAssetLibrary();
  const officeBuilder = createOfficeBuilder(maxAnisotropy);

  // Studio Environment Reflections (RoomEnvironment) with safe driver fallback
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRt = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = track(envRt.texture);
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmrem.dispose();
  } catch {
    // Some restricted WebGL drivers reject float PMREM targets; direct lighting still renders cleanly.
    scene.environment = null;
  }

  // Balanced High-Contrast Architectural Lighting Rig
  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x09101d, 0.78);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.65);
  keyLight.position.set(14, 24, 18);
  keyLight.castShadow = renderer.shadowMap.enabled;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 65;
  keyLight.shadow.camera.left = -20;
  keyLight.shadow.camera.right = 20;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -18;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
  rimLight.position.set(-18, 13, -16);
  scene.add(rimLight);

  const warmFill = new THREE.PointLight(0xf59e0b, 16, 20, 2);
  warmFill.position.set(9.2, 4.2, 1.0);
  scene.add(warmFill);

  const coolFill = new THREE.PointLight(0x14b8a6, 16, 20, 2);
  coolFill.position.set(-9.2, 4.2, 1.0);
  scene.add(coolFill);

  const creativeFill = new THREE.PointLight(0x10b981, 14, 18, 2);
  creativeFill.position.set(0, 4.2, 7.0);
  scene.add(creativeFill);

  // Shared Reusable Materials (varying roughness >= 0.25 between adjacent parts)
  const slateDeckMat = track(
    new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.72, metalness: 0.24 })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x26354a, roughness: 0.34, metalness: 0.72 })
  );
  const brushedSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.8 })
  );
  const warmOakMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.68, metalness: 0.05 })
  );
  const ceramicBodyMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36, metalness: 0.1 })
  );
  const graphiteSuitMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3f4e63, roughness: 0.66, metalness: 0.18 })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );

  // Infinite-feel studio ground plane with subtle blueprint grid
  const floorTex = track(createFloorGridTexture(maxAnisotropy));
  const floorGeo = track(new THREE.PlaneGeometry(180, 180));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.0,
    })
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Subtle central hub compass ring on the floor
  const hubRingGeo = track(new THREE.RingGeometry(2.6, 2.78, 48));
  const hubRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const hubRing = new THREE.Mesh(hubRingGeo, hubRingMat);
  hubRing.rotation.x = -Math.PI / 2;
  hubRing.position.set(0, 0.025, 0.5);
  scene.add(hubRing);

  // Track zone visuals for arrival pulse waves & floating labels
  const zoneVisuals = new Map<
    DeckZoneKey,
    {
      def: DeckZoneDefinition;
      topY: number;
      accentMat: THREE.MeshStandardMaterial;
      pulseRing: THREE.Mesh;
      pulseMat: THREE.MeshBasicMaterial;
      pulseTimer: number;
      labelAnchor: THREE.Vector3;
    }
  >();

  // Build the 4 architectural Zone Platforms
  for (const zone of DECK_ZONES) {
    const zoneGroup = new THREE.Group();
    zoneGroup.position.set(zone.center[0], 0, zone.center[2]);

    const [w, d] = zone.size;
    const h = zone.elevation;

    // Stepped 3D architectural plinth (lower recessed structural base + upper slate deck)
    const lowerPlinthGeo = track(new THREE.BoxGeometry(w - 0.55, 0.28, d - 0.55));
    const lowerPlinth = new THREE.Mesh(lowerPlinthGeo, darkMetalMat);
    lowerPlinth.position.y = 0.14;
    lowerPlinth.receiveShadow = true;
    lowerPlinth.castShadow = true;
    zoneGroup.add(lowerPlinth);

    const upperHeight = Math.max(0.24, h);
    const baseGeo = track(new THREE.BoxGeometry(w, upperHeight, d));
    const base = new THREE.Mesh(baseGeo, slateDeckMat);
    base.position.y = 0.2 + upperHeight / 2;
    base.receiveShadow = true;
    base.castShadow = true;
    zoneGroup.add(base);

    const topY = 0.2 + upperHeight;

    // Metallic skirt trim collar
    const trimGeo = track(new THREE.BoxGeometry(w + 0.18, 0.08, d + 0.18));
    const trim = new THREE.Mesh(trimGeo, brushedSteelMat);
    trim.position.y = 0.22;
    zoneGroup.add(trim);

    // Glowing accent perimeter edge rails (keeps top deck surface sleek dark slate)
    const accentMat = track(
      new THREE.MeshStandardMaterial({
        color: zone.accentNum,
        emissive: zone.accentNum,
        emissiveIntensity: 1.45,
        roughness: 0.25,
        metalness: 0.2,
      })
    );
    const railThick = 0.095;
    const railHeight = 0.06;
    const railY = topY - 0.015;
    const hRailGeo = track(new THREE.BoxGeometry(w + railThick * 2, railHeight, railThick));
    const vRailGeo = track(new THREE.BoxGeometry(railThick, railHeight, d + railThick * 2));

    const northRail = new THREE.Mesh(hRailGeo, accentMat);
    northRail.position.set(0, railY, -d / 2 - railThick / 2);
    const southRail = new THREE.Mesh(hRailGeo, accentMat);
    southRail.position.set(0, railY, d / 2 + railThick / 2);
    const westRail = new THREE.Mesh(vRailGeo, accentMat);
    westRail.position.set(-w / 2 - railThick / 2, railY, 0);
    const eastRail = new THREE.Mesh(vRailGeo, accentMat);
    eastRail.position.set(w / 2 + railThick / 2, railY, 0);
    zoneGroup.add(northRail, southRail, westRail, eastRail);

    // Corner architectural light pylons for unmistakable 3D parallax
    const pylonGeo = track(new THREE.CylinderGeometry(0.06, 0.085, 0.72, 10));
    const beaconGeo = track(new THREE.SphereGeometry(0.075, 10, 10));
    for (const px of [-w / 2 + 0.14, w / 2 - 0.14]) {
      for (const pz of [-d / 2 + 0.14, d / 2 - 0.14]) {
        const pylon = new THREE.Mesh(pylonGeo, darkMetalMat);
        pylon.position.set(px, topY + 0.36, pz);
        pylon.castShadow = true;
        zoneGroup.add(pylon);
        const beacon = new THREE.Mesh(beaconGeo, accentMat);
        beacon.position.set(px, topY + 0.75, pz);
        zoneGroup.add(beacon);
      }
    }

    // Expanding horizontal arrival pulse ring when a walking worker delivers a handoff
    const pulseGeo = track(new THREE.RingGeometry(0.6, 0.78, 36));
    const pulseMat = track(
      new THREE.MeshBasicMaterial({
        color: zone.accentNum,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.set(0, topY + 0.03, 0);
    zoneGroup.add(pulseRing);

    // Furnish cutaway glass office bay, overhead gantry sign, wall boards, plants, furniture
    officeBuilder.buildZoneInterior(zone, zoneGroup, topY);

    zoneVisuals.set(zone.id, {
      def: zone,
      topY,
      accentMat,
      pulseRing,
      pulseMat,
      pulseTimer: 0,
      labelAnchor: new THREE.Vector3(zone.center[0], topY + 4.3, zone.center[2]),
    });

    // Architectural signplate flush along front edge of each zone
    const signTex = track(createZoneSignTexture(zone));
    signTex.anisotropy = maxAnisotropy;
    const signGeo = track(new THREE.PlaneGeometry(3.4, 0.74));
    const signMat = track(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.52,
        roughness: 0.45,
        metalness: 0.2,
      })
    );
    const sign = new THREE.Mesh(signGeo, signMat);
    if (zone.id === 'strategy') {
      sign.position.set(w / 2 - 0.1, topY + 0.42, d / 2 - 1.7);
      sign.rotation.y = Math.PI / 2;
    } else if (zone.id === 'editorial') {
      sign.position.set(-w / 2 + 0.1, topY + 0.42, d / 2 - 1.7);
      sign.rotation.y = -Math.PI / 2;
    } else {
      sign.position.set(0, topY + 0.4, d / 2 + 0.06);
    }
    zoneGroup.add(sign);

    // Executive dais elevated center disk & soft vertical holographic light column
    if (zone.id === 'executive') {
      const daisGeo = track(new THREE.CylinderGeometry(2.05, 2.4, 0.22, 36));
      const dais = new THREE.Mesh(daisGeo, darkMetalMat);
      dais.position.set(0, topY + 0.11, -0.35);
      dais.receiveShadow = true;
      dais.castShadow = true;
      zoneGroup.add(dais);

      const beamGeo = track(new THREE.CylinderGeometry(1.15, 0.42, 3.6, 24, 1, true));
      const beamMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x3b82f6,
          transparent: true,
          opacity: 0.11,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, topY + 1.95, 0.65);
      zoneGroup.add(beam);
    }

    scene.add(zoneGroup);
  }

  // Sleek illuminated walkway bridges connecting the 4 office bays
  officeBuilder.buildWalkwayBridges(scene);

  // Elevated curved glowing energy conduits & dual-orb comet data packets between zones
  const packets: Array<{
    mesh: THREE.Mesh;
    tail: THREE.Mesh;
    curve: THREE.CatmullRomCurve3;
    speed: number;
    offset: number;
  }> = [];

  for (const conduit of CONDUIT_PATHS) {
    const elevatedPts = conduit.points.map((p, idx) =>
      new THREE.Vector3(p[0], p[1] + (idx === 1 ? 0.85 : 0.28), p[2])
    );
    const curve = new THREE.CatmullRomCurve3(elevatedPts);
    const tubeGeo = track(new THREE.TubeGeometry(curve, 28, 0.06, 10, false));
    const tubeMat = track(
      new THREE.MeshStandardMaterial({
        color: conduit.color,
        emissive: conduit.color,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        metalness: 0.3,
        transparent: true,
        opacity: 0.78,
      })
    );
    scene.add(new THREE.Mesh(tubeGeo, tubeMat));

    const packetGeo = track(new THREE.SphereGeometry(0.16, 12, 12));
    const packetMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: conduit.color,
        emissiveIntensity: 2.2,
        roughness: 0.15,
      })
    );
    const tailGeo = track(new THREE.SphereGeometry(0.1, 10, 10));
    const tailMat = track(
      new THREE.MeshBasicMaterial({
        color: conduit.color,
        transparent: true,
        opacity: 0.55,
      })
    );

    for (let i = 0; i < conduit.packetCount; i++) {
      const mesh = new THREE.Mesh(packetGeo, packetMat);
      const tail = new THREE.Mesh(tailGeo, tailMat);
      scene.add(mesh, tail);
      packets.push({
        mesh,
        tail,
        curve,
        speed: conduit.speed * 1.45,
        offset: i / conduit.packetCount,
      });
    }
  }

  // Subtle floating 3D telemetry particles drifting around the deck
  const particleCount = 64;
  const particlePositions = new Float32Array(particleCount * 3);
  const particlePhases = new Float32Array(particleCount);
  const particleBaseY = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    const angle = (i / particleCount) * Math.PI * 2 + (i % 7) * 0.43;
    const radius = 3.5 + ((i * 3.17) % 10.5);
    particlePositions[i * 3] = Math.cos(angle) * radius;
    const baseY = 1.0 + ((i * 1.31) % 4.6);
    particleBaseY[i] = baseY;
    particlePositions[i * 3 + 1] = baseY;
    particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
    particlePhases[i] = i * 0.7;
  }
  const particleGeo = track(new THREE.BufferGeometry());
  const posAttr = new THREE.BufferAttribute(particlePositions, 3);
  particleGeo.setAttribute('position', posAttr);
  const particleMat = track(
    new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.14,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // Track special animated props
  const holoRings: THREE.Object3D[] = [];
  const floatingCubes: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];
  const radarSweeps: THREE.Object3D[] = [];
  const panningHeads: THREE.Object3D[] = [];
  const scanBeams: Array<{ mesh: THREE.Mesh; baseY: number }> = [];

  // Shared geometry primitives for chairs, desks, and ground status rings
  const ringGeo = track(new THREE.RingGeometry(0.56, 0.66, 28));
  const seatGeo = track(new THREE.CylinderGeometry(0.24, 0.22, 0.08, 16));
  const chairBackGeo = track(new THREE.BoxGeometry(0.4, 0.44, 0.06));
  const chairPoleGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 10));
  const chairBaseGeo = track(new THREE.CylinderGeometry(0.26, 0.28, 0.05, 16));
  const deskLegGeo = track(new THREE.BoxGeometry(0.07, 0.7, 0.07));
  const mugGeo = track(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 10));
  const lampBaseGeo = track(new THREE.CylinderGeometry(0.07, 0.08, 0.03, 10));
  const lampArmGeo = track(new THREE.BoxGeometry(0.025, 0.26, 0.025));
  const lampGlowGeo = track(new THREE.BoxGeometry(0.16, 0.04, 0.09));
  const mugMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.05 }));
  const deskLampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.25,
      roughness: 0.3,
    })
  );

  // Helper to attach pickable metadata to every child mesh
  const markPickable = (obj: THREE.Object3D, roleKey: string, zoneId: string) => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.roleKey = roleKey;
        child.userData.zoneId = zoneId;
      }
    });
  };

  // Build workstation props unique to each role
  const buildProp = (
    worker: DeckWorkerPlacement,
    index: number
  ): THREE.Group => {
    const group = new THREE.Group();
    const accentHex = `#${worker.accentNum.toString(16).padStart(6, '0')}`;
    const accentMat = track(
      new THREE.MeshStandardMaterial({
        color: worker.accentNum,
        emissive: worker.accentNum,
        emissiveIntensity: 0.7,
        roughness: 0.3,
        metalness: 0.35,
      })
    );

    const screenTex = track(createScreenTexture(accentHex, index));
    screenTex.anisotropy = maxAnisotropy;
    const screenMat = track(
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.2,
      })
    );

    const addDesk = (width: number, depth: number, oakTop: boolean) => {
      const topGeo = track(new THREE.BoxGeometry(width, 0.08, depth));
      const top = new THREE.Mesh(topGeo, oakTop ? warmOakMat : darkMetalMat);
      top.position.set(0, 0.74, 0.68);
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      for (const lx of [-width / 2 + 0.1, width / 2 - 0.1]) {
        for (const lz of [0.68 - depth / 2 + 0.1, 0.68 + depth / 2 - 0.1]) {
          const leg = new THREE.Mesh(deskLegGeo, brushedSteelMat);
          leg.position.set(lx, 0.35, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }

      // Lived-in desk details: keyboard slab, ceramic coffee mug, and warm desk lamp
      const kb = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.022, 0.16)), darkMetalMat);
      kb.position.set(0, 0.79, 0.56);
      group.add(kb);

      const mug = new THREE.Mesh(mugGeo, mugMat);
      mug.position.set(width / 2 - 0.22, 0.825, 0.56);
      group.add(mug);

      const lampBase = new THREE.Mesh(lampBaseGeo, brushedSteelMat);
      lampBase.position.set(-width / 2 + 0.2, 0.795, 0.78);
      group.add(lampBase);
      const lampArm = new THREE.Mesh(lampArmGeo, brushedSteelMat);
      lampArm.position.set(-width / 2 + 0.2, 0.92, 0.78);
      lampArm.rotation.z = -0.2;
      group.add(lampArm);
      const lampGlow = new THREE.Mesh(lampGlowGeo, deskLampMat);
      lampGlow.position.set(-width / 2 + 0.25, 1.04, 0.76);
      group.add(lampGlow);
    };

    const addMonitor = (x: number, y: number, z: number, rotY = 0, w = 0.88, h = 0.48) => {
      const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.04)), darkMetalMat);
      frame.position.set(x, y, z);
      frame.rotation.y = rotY;
      frame.castShadow = true;
      group.add(frame);

      const disp = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), screenMat);
      disp.position.set(0, 0, 0.024);
      disp.rotation.y = 0;
      frame.add(disp);

      const stand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.04, 0.28, 8)), brushedSteelMat);
      stand.position.set(x, y - h / 2 - 0.14, z - 0.04);
      group.add(stand);
    };

    switch (worker.propType) {
      case 'holo_podium': {
        const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.92, 0.88, 24)), darkMetalMat);
        ped.position.set(0, 0.44, 1.05);
        ped.castShadow = true;
        group.add(ped);

        const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.76, 0.035, 10, 32)), accentMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(0, 0.88, 1.05);
        group.add(rim);

        // Central rotating mission hologram globe & orbit rings
        const holoCore = new THREE.Group();
        holoCore.position.set(0, 1.62, 1.05);
        const globe = new THREE.Mesh(
          track(new THREE.IcosahedronGeometry(0.36, 1)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0x3b82f6,
              emissive: 0x60a5fa,
              emissiveIntensity: 1.1,
              wireframe: true,
              roughness: 0.2,
            })
          )
        );
        holoCore.add(globe);

        const outerRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.018, 8, 40)), accentMat);
        outerRing.rotation.x = Math.PI / 2.6;
        holoCore.add(outerRing);

        const innerRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.48, 0.015, 8, 36)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0x14b8a6,
              emissive: 0x2dd4bf,
              emissiveIntensity: 1.1,
              roughness: 0.25,
            })
          )
        );
        innerRing.rotation.y = Math.PI / 3;
        holoCore.add(innerRing);

        group.add(holoCore);
        holoRings.push(holoCore);
        break;
      }

      case 'timeline_desk': {
        addDesk(1.55, 0.68, false);
        addMonitor(-0.32, 1.12, 0.82, -0.18, 0.72, 0.4);
        addMonitor(0.36, 1.12, 0.82, 0.18, 0.72, 0.4);
        break;
      }

      case 'archive_desk': {
        addDesk(1.45, 0.68, true);
        addMonitor(0, 1.12, 0.84, 0, 0.82, 0.44);
        // Knowledge archive stack beside desk
        const rack = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 1.65, 0.48)), darkMetalMat);
        rack.position.set(1.12, 0.825, 0.28);
        rack.castShadow = true;
        group.add(rack);
        for (let i = 0; i < 4; i++) {
          const cube = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.18, 0.18, 0.18)),
            i % 2 === 0 ? accentMat : ceramicBodyMat
          );
          cube.position.set(1.12 + (i % 2 === 0 ? -0.18 : 0.18), 1.9 + i * 0.14, 0.28);
          group.add(cube);
          floatingCubes.push({ mesh: cube, baseY: 1.9 + i * 0.14, phase: i * 1.1 });
        }
        break;
      }

      case 'radar_pod': {
        addDesk(1.5, 0.7, false);
        addMonitor(0, 1.12, 0.82, 0, 0.9, 0.46);
        const radarBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.36, 0.1, 20)), darkMetalMat);
        radarBase.position.set(-0.56, 0.84, 0.64);
        group.add(radarBase);
        const sweep = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.04, 0.28)), accentMat);
        sweep.position.set(-0.56, 0.91, 0.64);
        group.add(sweep);
        radarSweeps.push(sweep);
        break;
      }

      case 'brand_easel': {
        const frame = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 1.0, 0.08)), darkMetalMat);
        frame.position.set(0, 1.38, 1.05);
        frame.castShadow = true;
        group.add(frame);

        const board = new THREE.Mesh(track(new THREE.PlaneGeometry(1.26, 0.86)), glassMat);
        board.position.set(0, 0, 0.05);
        frame.add(board);

        const swatchColors = [0x0f2e4a, 0x09b3b7, 0x2563eb, 0xf59e0b];
        swatchColors.forEach((c, idx) => {
          const sw = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.24, 0.32, 0.03)),
            track(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, roughness: 0.35 }))
          );
          sw.position.set(-0.42 + idx * 0.28, 0.05, 0.07);
          frame.add(sw);
        });

        for (const sx of [-0.46, 0.46]) {
          const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 8)), brushedSteelMat);
          leg.position.set(sx, 0.52, 1.05);
          group.add(leg);
        }
        break;
      }

      case 'seo_tower': {
        addDesk(1.4, 0.66, false);
        addMonitor(0, 1.1, 0.82, 0, 0.86, 0.44);
        for (let i = 0; i < 4; i++) {
          const node = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.11, 0)), accentMat);
          node.position.set(-0.55 + i * 0.36, 1.72 + (i % 2) * 0.18, 0.82);
          group.add(node);
          floatingCubes.push({ mesh: node, baseY: 1.72 + (i % 2) * 0.18, phase: i * 1.4 + 0.5 });
        }
        break;
      }

      case 'copy_desk': {
        addDesk(1.65, 0.72, true);
        addMonitor(0, 1.12, 0.86, 0, 0.96, 0.48);
        // Subtle stylized keyboard slab (fast single mesh)
        const kb = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.025, 0.19)), brushedSteelMat);
        kb.position.set(0, 0.795, 0.52);
        group.add(kb);
        break;
      }

      case 'email_console': {
        addDesk(1.5, 0.68, true);
        addMonitor(-0.28, 1.12, 0.82, -0.14, 0.68, 0.4);
        addMonitor(0.36, 1.12, 0.82, 0.14, 0.68, 0.4);
        // Floating mail envelope glyph
        const env = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.22, 0.05)), accentMat);
        env.position.set(0, 1.76, 0.85);
        group.add(env);
        floatingCubes.push({ mesh: env, baseY: 1.76, phase: 0.7 });
        break;
      }

      case 'design_table': {
        addDesk(1.6, 0.74, true);
        // Tilted drafting surface
        const tablet = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.04, 0.56)), darkMetalMat);
        tablet.position.set(0, 0.92, 0.68);
        tablet.rotation.x = -0.35;
        group.add(tablet);

        const colors = [0xa855f7, 0x3b82f6, 0x10b981];
        colors.forEach((c, idx) => {
          const card = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.34, 0.44, 0.025)),
            track(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.3 }))
          );
          card.position.set(-0.46 + idx * 0.46, 1.62 + (idx === 1 ? 0.14 : 0), 0.94);
          group.add(card);
          floatingCubes.push({ mesh: card, baseY: 1.62 + (idx === 1 ? 0.14 : 0), phase: idx * 0.9 });
        });
        break;
      }

      case 'video_rig': {
        // Tripod cinema camera facing the presenter / studio center
        const rigBase = new THREE.Group();
        rigBase.position.set(0.62, 0, 0.98);
        for (let i = 0; i < 3; i++) {
          const angle = (i / 3) * Math.PI * 2;
          const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.02, 1.05, 8)), brushedSteelMat);
          leg.position.set(Math.sin(angle) * 0.24, 0.48, Math.cos(angle) * 0.24);
          leg.rotation.z = Math.sin(angle) * 0.32;
          leg.rotation.x = -Math.cos(angle) * 0.32;
          rigBase.add(leg);
        }

        const head = new THREE.Group();
        head.position.set(0, 1.02, 0);
        const camBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.24, 0.44)), darkMetalMat);
        camBody.castShadow = true;
        head.add(camBody);
        const lens = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 14)), brushedSteelMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(0, 0, 0.28);
        head.add(lens);
        const tally = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.036, 8, 8)),
          track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 }))
        );
        tally.position.set(0.14, 0.14, 0.16);
        head.add(tally);
        rigBase.add(head);
        panningHeads.push(head);
        group.add(rigBase);

        // Preview monitor on left
        addMonitor(-0.62, 1.24, 0.96, 0.25, 0.88, 0.5);
        break;
      }

      case 'qa_gate': {
        // Inspection archway
        const pillarGeo = track(new THREE.BoxGeometry(0.18, 2.15, 0.22));
        for (const px of [-0.72, 0.72]) {
          const p = new THREE.Mesh(pillarGeo, darkMetalMat);
          p.position.set(px, 1.075, 1.15);
          p.castShadow = true;
          group.add(p);
        }
        const arch = new THREE.Mesh(track(new THREE.BoxGeometry(1.68, 0.18, 0.28)), accentMat);
        arch.position.set(0, 2.15, 1.15);
        group.add(arch);

        const beamGeo = track(new THREE.PlaneGeometry(1.25, 0.08));
        const beamMat = track(
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.7,
            side: THREE.DoubleSide,
          })
        );
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.rotation.x = Math.PI / 2;
        beam.position.set(0, 1.2, 1.15);
        group.add(beam);
        scanBeams.push({ mesh: beam, baseY: 1.1 });
        break;
      }
    }

    return group;
  };

  // Build stylized composite workers
  const workers = new Map<string, AnimatedWorkerRig>();
  const pickables: THREE.Object3D[] = [];

  DECK_WORKERS.forEach((placement, index) => {
    const root = new THREE.Group();
    root.position.set(placement.position[0], placement.position[1] + 0.2, placement.position[2]);
    root.rotation.y = placement.rotationY;

    // Soft grounded contact shadow beneath worker so nobody ever looks floating
    const shadowGeo = track(new THREE.CircleGeometry(0.46, 20));
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x030712,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      })
    );
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    root.add(contactShadow);

    // Selection / Live Status floor ring
    const statusRingMat = track(
      new THREE.MeshStandardMaterial({
        color: placement.accentNum,
        emissive: placement.accentNum,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const statusRing = new THREE.Mesh(ringGeo, statusRingMat);
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = 0.02;
    root.add(statusRing);

    // Optional ergonomic swivel chair (with backrest) for seated workers
    const isStanding = Boolean(placement.isStanding);
    if (!isStanding) {
      const chair = new THREE.Group();
      const seat = new THREE.Mesh(seatGeo, graphiteSuitMat);
      seat.position.y = 0.44;
      seat.castShadow = true;
      chair.add(seat);
      const backrest = new THREE.Mesh(chairBackGeo, graphiteSuitMat);
      backrest.position.set(0, 0.69, -0.2);
      backrest.castShadow = true;
      chair.add(backrest);
      const pole = new THREE.Mesh(chairPoleGeo, brushedSteelMat);
      pole.position.y = 0.22;
      chair.add(pole);
      const cBase = new THREE.Mesh(chairBaseGeo, darkMetalMat);
      cBase.position.y = 0.025;
      chair.add(cBase);
      root.add(chair);
    }

    // Style-sheet dressed character body (outfits, hair, hats, badges, held props)
    const built = charLib.buildWorker(placement.roleKey, {
      isStanding,
      includeHeldProps: true,
    });
    const baseHipY = isStanding ? 0.52 : 0.55;
    built.bodyGroup.position.set(0, baseHipY, 0);
    root.add(built.bodyGroup);

    // Floating orbiting task diamond shown above busy workers
    const diamondGeo = track(new THREE.OctahedronGeometry(0.11, 0));
    const diamondMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: placement.accentNum,
        emissiveIntensity: 1.75,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    const taskDiamond = new THREE.Mesh(diamondGeo, diamondMat);
    taskDiamond.position.set(0, 1.32, 0);
    taskDiamond.visible = placement.roleKey === 'executive_director';
    built.bodyGroup.add(taskDiamond);

    const visorColor = placement.visorColor ?? placement.accentNum;
    const visorMat = track(
      new THREE.MeshStandardMaterial({
        color: visorColor,
        emissive: visorColor,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );

    // Attach role-specific workstation prop
    const propGroup = buildProp(placement, index);
    root.add(propGroup);

    markPickable(root, placement.roleKey, placement.zoneId);
    pickables.push(root);
    scene.add(root);

    workers.set(placement.roleKey, {
      roleKey: placement.roleKey,
      zoneId: placement.zoneId,
      root,
      bodyGroup: built.bodyGroup,
      headGroup: built.headGroup,
      leftArm: built.leftArm,
      rightArm: built.rightArm,
      leftLeg: built.leftLeg,
      rightLeg: built.rightLeg,
      statusRingMat,
      visorMat,
      taskDiamond,
      isStanding,
      baseHipY,
      phase: index * 0.91,
      active: placement.roleKey === 'executive_director',
      baseAccent: placement.accentNum,
      wanderOffset: new THREE.Vector2(0, 0),
    });
  });

  // Update selection & live status visuals
  let selectedKey: string | null = null;

  const setActiveRoles = (activeRoleKeys: Set<string>) => {
    for (const [roleKey, rig] of workers.entries()) {
      rig.active = activeRoleKeys.has(roleKey);
      rig.taskDiamond.visible = rig.active;
      if (roleKey !== selectedKey) {
        rig.statusRingMat.emissiveIntensity = rig.active ? 1.25 : 0.35;
        rig.statusRingMat.opacity = rig.active ? 0.95 : 0.52;
      }
    }
  };

  const setSelectedRole = (roleKey: string | null) => {
    selectedKey = roleKey;
    for (const [key, rig] of workers.entries()) {
      const isSelected = key === selectedKey;
      rig.statusRingMat.color.setHex(isSelected ? 0xffffff : rig.baseAccent);
      rig.statusRingMat.emissive.setHex(isSelected ? 0x60a5fa : rig.baseAccent);
      rig.statusRingMat.emissiveIntensity = isSelected ? 2.0 : rig.active ? 1.1 : 0.35;
      rig.statusRingMat.opacity = isSelected ? 1.0 : rig.active ? 0.9 : 0.55;
    }
  };

  // Walking Mission-Handoff Courier Runners driven by Mission Control
  const runnersGroup = new THREE.Group();
  scene.add(runnersGroup);

  interface LiveRunnerRig {
    def: DeckMissionRunner;
    root: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    packet: THREE.Mesh;
    segIndex: number;
    segProgress: number;
    localElapsed: number;
    waypoints: THREE.Vector3[];
    disposables: Array<{ dispose: () => void }>;
  }

  const liveRunners: LiveRunnerRig[] = [];
  const runnerPacketGeo = track(new THREE.OctahedronGeometry(0.14, 0));
  const runnerHaloGeo = track(new THREE.RingGeometry(0.28, 0.36, 20));

  const getZoneLandingPoint = (zoneId: DeckZoneKey, laneOffset: number): THREE.Vector3 => {
    const z = DECK_ZONES.find((item) => item.id === zoneId) ?? DECK_ZONES[0];
    const visual = zoneVisuals.get(z.id);
    const y = (visual?.topY ?? 0.56) + 0.04;
    if (zoneId === 'executive') {
      return new THREE.Vector3(z.center[0] + laneOffset * 0.45, y, z.center[2] + 2.35);
    }
    if (zoneId === 'strategy') {
      return new THREE.Vector3(z.center[0] + 2.25, y, z.center[2] + laneOffset * 0.5);
    }
    if (zoneId === 'editorial') {
      return new THREE.Vector3(z.center[0] - 2.25, y, z.center[2] + laneOffset * 0.5);
    }
    return new THREE.Vector3(z.center[0] + laneOffset * 0.45, y, z.center[2] - 2.15);
  };

  const clearRunners = () => {
    for (const r of liveRunners) {
      runnersGroup.remove(r.root);
      for (const d of r.disposables) d.dispose();
    }
    liveRunners.length = 0;
  };

  const setMissionRunners = (defs: DeckMissionRunner[]) => {
    clearRunners();
    const list = defs.length > 0 ? defs : DEFAULT_DEMO_RUNNERS;
    list.forEach((def, idx) => {
      const ownDisposables: Array<{ dispose: () => void }> = [];
      const packetMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: def.color,
        emissiveIntensity: 1.85,
        roughness: 0.2,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: def.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      });
      ownDisposables.push(packetMat, haloMat);

      const root = new THREE.Group();

      const halo = new THREE.Mesh(runnerHaloGeo, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.03;
      root.add(halo);

      // Dress walking mission runners in the exact outfit of their roleKey from the style sheet
      const runnerBody = charLib.buildWorker(def.roleKey, {
        isStanding: true,
        scale: 0.88,
        includeHeldProps: true,
      });
      runnerBody.bodyGroup.position.set(0, 0.46, 0);
      root.add(runnerBody.bodyGroup);

      const packet = new THREE.Mesh(runnerPacketGeo, packetMat);
      packet.position.set(0, 1.48, 0.0);
      root.add(packet);

      const pathZones: DeckZoneKey[] =
        def.path.length >= 2 ? def.path : ['executive', 'strategy', 'editorial', 'creative'];
      const laneOffset = idx - (list.length - 1) / 2;
      const waypoints = pathZones.map((zid) => getZoneLandingPoint(zid, laneOffset));
      root.position.copy(waypoints[0]);

      runnersGroup.add(root);
      liveRunners.push({
        def: { ...def, path: pathZones },
        root,
        leftLeg: runnerBody.leftLeg,
        rightLeg: runnerBody.rightLeg,
        leftArm: runnerBody.leftArm,
        rightArm: runnerBody.rightArm,
        packet,
        segIndex: 0,
        segProgress: 0,
        localElapsed: -def.startDelay,
        waypoints,
        disposables: ownDisposables,
      });
    });
  };

  setMissionRunners(DEFAULT_DEMO_RUNNERS);

  // Reusable zero-GC math helpers
  const _from = new THREE.Vector3();
  const _to = new THREE.Vector3();
  const _pos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _projVec = new THREE.Vector3();

  // Continuous elapsed-time animation loop (smooth on GPU & paced software GL)
  const update = (
    elapsed: number,
    delta: number,
    onArrive?: (event: DeckHandoffEvent) => void
  ) => {
    hubRing.rotation.z += delta * 0.14;
    officeBuilder.update(elapsed, delta);

    for (const rig of workers.values()) {
      const speedMult = rig.active ? 1.45 : 0.85;
      const t = elapsed * speedMult + rig.phase;

      // Orbiting active task indicator diamond
      rig.taskDiamond.visible = rig.active;
      if (rig.active) {
        rig.taskDiamond.position.y = 1.28 + Math.sin(elapsed * 3.8 + rig.phase) * 0.08;
        rig.taskDiamond.rotation.y += delta * 2.8;
      }

      if (rig.isStanding) {
        // Standing workers gently pace & inspect nearby office fixtures when idle,
        // and stand alert with brisk gestures at their station when busy
        const patrolRadius = rig.active ? 0.24 : 0.68;
        const patrolSpeed = rig.active ? 0.9 : 0.42;
        const px = Math.sin(elapsed * patrolSpeed + rig.phase) * patrolRadius;
        const pz = Math.cos(elapsed * patrolSpeed * 0.7 + rig.phase * 1.3) * (patrolRadius * 0.45);
        const vx = px - rig.bodyGroup.position.x;
        const vz = pz - rig.bodyGroup.position.z;
        const speed = Math.hypot(vx, vz) / Math.max(delta, 0.008);

        rig.bodyGroup.position.x = px;
        rig.bodyGroup.position.z = pz;
        rig.bodyGroup.position.y = rig.baseHipY + Math.abs(Math.sin(t * 2.8)) * (speed > 0.12 ? 0.035 : 0.014);

        if (speed > 0.1) {
          const targetRot = Math.atan2(vx, vz);
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, targetRot, 5.0, delta);
          const stride = elapsed * (rig.active ? 7.2 : 4.8) + rig.phase;
          const swing = Math.sin(stride) * 0.36;
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
          rig.leftArm.rotation.x = -0.35 - swing * 0.7;
          rig.rightArm.rotation.x = -0.35 + swing * 0.7;
        } else {
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 3.0, delta);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 5.0, delta);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 5.0, delta);
          rig.leftArm.rotation.x = -0.35 + Math.sin(t * 1.9) * 0.24;
          rig.rightArm.rotation.x = -0.42 + Math.cos(t * 1.7) * 0.28;
        }
        rig.headGroup.rotation.y = Math.sin(t * 0.9) * 0.24;
        rig.headGroup.rotation.x = Math.sin(t * 1.4) * 0.06;
      } else {
        // Seated workers lean forward typing fast when busy, or relax & glance around when idle
        rig.bodyGroup.position.y = rig.baseHipY + Math.sin(t * 2.1) * 0.014;
        rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
          rig.bodyGroup.rotation.x,
          rig.active ? 0.08 : 0.0,
          4.0,
          delta
        );
        rig.bodyGroup.rotation.y = rig.active ? 0 : Math.sin(elapsed * 0.55 + rig.phase) * 0.14;
        rig.headGroup.rotation.y = rig.active
          ? Math.sin(t * 1.4) * 0.12
          : Math.sin(t * 0.75) * 0.32;
        rig.headGroup.rotation.x = rig.active ? 0.08 : Math.sin(t * 1.2) * 0.05;
        rig.leftArm.rotation.x = -0.2 + Math.sin(t * (rig.active ? 9.5 : 3.2)) * (rig.active ? 0.12 : 0.05);
        rig.rightArm.rotation.x = -0.2 + Math.sin(t * (rig.active ? 9.5 : 3.2) + 1.8) * (rig.active ? 0.12 : 0.05);
      }
    }

    // Update walking mission-handoff runners along waypoints
    for (const runner of liveRunners) {
      runner.localElapsed += delta;
      if (runner.localElapsed < 0) {
        runner.root.visible = false;
        continue;
      }
      runner.root.visible = true;

      const count = runner.waypoints.length;
      const nextIndex = (runner.segIndex + 1) % count;
      _from.copy(runner.waypoints[runner.segIndex]);
      _to.copy(runner.waypoints[nextIndex]);

      const dist = Math.max(1.5, _from.distanceTo(_to));
      const worldSpeed = runner.def.speed * 11.5;
      runner.segProgress += (delta * worldSpeed) / dist;

      if (runner.segProgress >= 1) {
        runner.segProgress = 0;
        runner.segIndex = nextIndex;
        const arrivedZone = runner.def.path[nextIndex];
        const visual = zoneVisuals.get(arrivedZone);
        if (visual) {
          visual.pulseTimer = 1.0;
          onArrive?.({
            id: `${runner.def.id}-${arrivedZone}-${Date.now()}`,
            runnerId: runner.def.id,
            workerName: runner.def.workerName,
            missionTitle: runner.def.missionTitle,
            zoneId: arrivedZone,
            zoneLabel: visual.def.shortLabel.replace(/^\d+\s*·\s*/, ''),
            colorHex: runner.def.colorHex,
            timestamp: Date.now(),
          });
        }
        _from.copy(runner.waypoints[runner.segIndex]);
        _to.copy(runner.waypoints[(runner.segIndex + 1) % count]);
      }

      // Smooth arc hop across zone gaps + forward heading
      _pos.lerpVectors(_from, _to, runner.segProgress);
      _pos.y = 0.62 + Math.sin(runner.segProgress * Math.PI) * 0.34;
      runner.root.position.copy(_pos);

      _dir.subVectors(_to, _from);
      if (_dir.lengthSq() > 0.001) {
        runner.root.rotation.y = Math.atan2(_dir.x, _dir.z);
      }

      // Crisp opposite-phase walking stride
      const stride = runner.localElapsed * 8.4;
      const swing = Math.sin(stride) * 0.56;
      runner.leftLeg.rotation.x = swing;
      runner.rightLeg.rotation.x = -swing;
      runner.leftArm.rotation.x = -swing * 0.85;
      runner.rightArm.rotation.x = swing * 0.85;
      runner.packet.position.y = 1.48 + Math.sin(elapsed * 4.2 + runner.segIndex) * 0.08;
      runner.packet.rotation.y += delta * 2.2;
      runner.packet.rotation.x += delta * 1.1;
    }

    // Animate zone arrival pulse waves & edge rail glow
    for (const visual of zoneVisuals.values()) {
      if (visual.pulseTimer > 0) {
        visual.pulseTimer = Math.max(0, visual.pulseTimer - delta * 1.35);
        const progress = 1 - visual.pulseTimer;
        const scale = 1 + progress * 4.6;
        visual.pulseRing.scale.set(scale, scale, 1);
        visual.pulseMat.opacity = visual.pulseTimer * 0.72;
        visual.accentMat.emissiveIntensity = 1.45 + visual.pulseTimer * 1.45;
      } else {
        visual.pulseMat.opacity = 0;
        visual.accentMat.emissiveIntensity = 1.45;
      }
    }

    for (const holo of holoRings) {
      holo.rotation.y += delta * 0.85;
      holo.rotation.z = Math.sin(elapsed * 0.9) * 0.18;
      holo.position.y = 1.72 + Math.sin(elapsed * 2.0) * 0.14;
    }

    for (const fc of floatingCubes) {
      fc.mesh.position.y = fc.baseY + Math.sin(elapsed * 2.3 + fc.phase) * 0.14;
      fc.mesh.rotation.y += delta * 1.1;
    }

    for (const sweep of radarSweeps) {
      sweep.rotation.y += delta * 2.2;
    }

    for (const head of panningHeads) {
      head.rotation.y = Math.sin(elapsed * 1.05) * 0.56;
    }

    for (const sb of scanBeams) {
      sb.mesh.position.y = sb.baseY + Math.sin(elapsed * 2.4) * 0.78;
    }

    for (const p of packets) {
      const u = (elapsed * p.speed + p.offset) % 1;
      const uTail = (u - 0.055 + 1) % 1;
      p.curve.getPointAt(u, p.mesh.position);
      p.curve.getPointAt(uTail, p.tail.position);
      p.mesh.position.y += 0.05;
      p.tail.position.y += 0.05;
    }

    const posArr = posAttr.array as Float32Array;
    for (let i = 0; i < particleCount; i++) {
      posArr[i * 3 + 1] =
        particleBaseY[i] + Math.sin(elapsed * 1.15 + particlePhases[i]) * 0.35;
    }
    posAttr.needsUpdate = true;
    particles.rotation.y += delta * 0.04;
  };

  const projectLabels = (
    camera: THREE.Camera,
    width: number,
    height: number
  ): ProjectedDeckLabel[] => {
    const out: ProjectedDeckLabel[] = [];

    for (const visual of zoneVisuals.values()) {
      _projVec.copy(visual.labelAnchor).project(camera);
      const visible =
        _projVec.z >= -1 &&
        _projVec.z <= 1 &&
        _projVec.x >= -0.95 &&
        _projVec.x <= 0.95 &&
        _projVec.y >= -0.92 &&
        _projVec.y <= 0.92;
      out.push({
        id: `zone-${visual.def.id}`,
        kind: 'zone',
        title: visual.def.label.replace(/^Zone \d+ · /, ''),
        subtitle: `Zone ${visual.def.number}`,
        colorHex: visual.def.accentHex,
        x: (_projVec.x * 0.5 + 0.5) * width,
        y: (-_projVec.y * 0.5 + 0.5) * height,
        visible,
      });
    }

    for (const runner of liveRunners) {
      if (!runner.root.visible) continue;
      _projVec.set(
        runner.root.position.x,
        runner.root.position.y + 1.82,
        runner.root.position.z
      );
      _projVec.project(camera);
      const visible =
        _projVec.z >= -1 &&
        _projVec.z <= 1 &&
        _projVec.x >= -0.95 &&
        _projVec.x <= 0.95 &&
        _projVec.y >= -0.92 &&
        _projVec.y <= 0.92;
      out.push({
        id: `runner-${runner.def.id}`,
        kind: 'runner',
        title: runner.def.workerName,
        subtitle: runner.def.statusLabel,
        colorHex: runner.def.colorHex,
        x: (_projVec.x * 0.5 + 0.5) * width,
        y: (-_projVec.y * 0.5 + 0.5) * height,
        visible,
      });
    }

    return out;
  };

  const dispose = () => {
    clearRunners();
    charLib.dispose();
    officeBuilder.dispose();
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    scene,
    pickables,
    workers,
    update,
    setActiveRoles,
    setSelectedRole,
    setMissionRunners,
    projectLabels,
    dispose,
  };
}
