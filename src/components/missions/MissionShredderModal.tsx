import * as React from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Compass, RotateCcw, Scissors, X } from 'lucide-react';
import type { MissionShredEvent } from '../../packages/domains/missionAbort.ts';
import { createExecutiveCharacter } from '../command-deck/executiveCharacter.ts';
import {
  createMissionPaperTexture,
  createShredderAssembly,
} from '../command-deck/shredderProp.ts';

export interface MissionShredderModalProps {
  event: MissionShredEvent;
  onClose: () => void;
  onOpenDeck: (deptId: string) => void;
}

const SHRED_DURATION_MS = 4500;

/**
 * Generates a deep navy radial studio vignette backdrop texture.
 */
function createStudioBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 265, 24, 256, 256, 290);
  grad.addColorStop(0.0, '#18274a');
  grad.addColorStop(0.38, '#0f1b36');
  grad.addColorStop(0.75, '#070e20');
  grad.addColorStop(1.0, '#040814');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a brushed dark-navy circular command platform texture with subtle concentric grooves.
 */
function createPlatformTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 10, c, c, c);
  grad.addColorStop(0.0, '#152038');
  grad.addColorStop(0.65, '#0e172a');
  grad.addColorStop(0.92, '#13203b');
  grad.addColorStop(1.0, '#294980');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric machined rings
  ctx.strokeStyle = 'rgba(130, 175, 245, 0.08)';
  for (let r = 36; r < c; r += 26) {
    ctx.lineWidth = r % 52 === 0 ? 1.6 : 0.8;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer crisp ring highlight near rim
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, c - 6, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a feathered soft radial contact shadow disc for ambient grounding.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 4, c, c, c);
  grad.addColorStop(0.0, 'rgba(2, 5, 14, 0.72)');
  grad.addColorStop(0.45, 'rgba(2, 5, 14, 0.36)');
  grad.addColorStop(0.8, 'rgba(2, 5, 14, 0.08)');
  grad.addColorStop(1.0, 'rgba(2, 5, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft circular bokeh dot texture for subtle depth-of-field ambiance.
 */
function createBokehTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(147, 197, 253, 0.45)');
  grad.addColorStop(0.5, 'rgba(99, 102, 241, 0.16)');
  grad.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a gently curled confetti / shredded paper ribbon geometry for floor scatter and bursts.
 */
function createConfettiRibbonGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.028, 0.135, 1, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / 0.0675;
    pos.setZ(i, Math.sin(t * Math.PI * 0.85) * 0.016);
    pos.setX(i, pos.getX(i) + Math.cos(t * Math.PI * 0.5) * 0.009);
  }
  geo.computeVertexNormals();
  return geo;
}

interface BurstPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  delay: number;
}

export function MissionShredderModal({
  event,
  onClose,
  onOpenDeck,
}: MissionShredderModalProps) {
  const mountRef = React.useRef<HTMLDivElement | null>(null);
  const startTimeRef = React.useRef<number>(Date.now());
  const pointerOffsetRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prefersReducedMotion = React.useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const [phase, setPhase] = React.useState<'feeding' | 'shredding' | 'done'>(
    prefersReducedMotion ? 'done' : 'feeding'
  );
  const [pct, setPct] = React.useState(prefersReducedMotion ? 100 : 0);
  const [showBubble, setShowBubble] = React.useState(prefersReducedMotion);

  const handleReplay = () => {
    if (prefersReducedMotion) {
      startTimeRef.current = Date.now() - SHRED_DURATION_MS;
      setPhase('done');
      setPct(100);
      setShowBubble(true);
      return;
    }
    startTimeRef.current = Date.now();
    setPhase('feeding');
    setPct(0);
    setShowBubble(false);
  };

  React.useEffect(() => {
    if (prefersReducedMotion) {
      startTimeRef.current = Date.now() - SHRED_DURATION_MS;
      setPhase('done');
      setPct(100);
      setShowBubble(true);
    } else {
      startTimeRef.current = Date.now();
      setPhase('feeding');
      setPct(0);
      setShowBubble(false);
    }
  }, [event.eventId, prefersReducedMotion]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerOffsetRef.current.x = Math.max(-1, Math.min(1, nx));
    pointerOffsetRef.current.y = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerLeave = () => {
    pointerOffsetRef.current.x = 0;
    pointerOffsetRef.current.y = 0;
  };

  React.useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 400;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b19);
    scene.fog = new THREE.FogExp2(0x060b19, 0.072);

    const getResponsiveCamZ = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      if (aspect < 0.95) return 5.25;
      if (aspect < 1.2) return 4.6;
      return 4.22;
    };

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 45);
    const baseCamZ = { value: getResponsiveCamZ(width, height) };
    camera.position.set(0.32, 2.04, baseCamZ.value);
    camera.lookAt(0.0, 1.02, 0.06);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Studio environment reflections for brushed aluminum, glasses & clearcoat shoes
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // ── Cinematic 3-Point Lighting + Softbox + LED Bounce ─────────────────────
    const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x0c1528, 0.98);
    scene.add(hemi);

    // Warm key light from front-upper-right
    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.55);
    keyLight.position.set(3.1, 4.9, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.8;
    keyLight.shadow.camera.right = 2.8;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -2.8;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 3.5;
    scene.add(keyLight);

    // Soft cool fill light on shadow side so navy wool suit shows rich tailored folds
    const fillLight = new THREE.DirectionalLight(0x7ca7ff, 0.72);
    fillLight.position.set(-3.4, 2.2, 2.6);
    scene.add(fillLight);

    // Crisp rim/back light to outline grey swept-back hair, suit shoulders & brushed aluminum edge
    const rimLight = new THREE.DirectionalLight(0x88b4ff, 2.15);
    rimLight.position.set(-2.1, 3.4, -3.2);
    scene.add(rimLight);

    // Secondary soft purple-blue rim kiss from rear right
    const rimRight = new THREE.PointLight(0x7c8aff, 5.5, 9, 1.8);
    rimRight.position.set(2.4, 2.4, -2.1);
    scene.add(rimRight);

    // Emerald green LED bounce right in front of the shredder status bar
    const ledBounce = new THREE.PointLight(0x34d399, 1.05, 1.2, 2.0);
    ledBounce.position.set(0.58, 1.06, 0.66);
    scene.add(ledBounce);

    // Studio softbox for silky brushed aluminum highlights (GPU only)
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xdbeafe, 2.2, 2.8, 1.0);
      softbox.position.set(0.2, 3.3, 1.9);
      softbox.lookAt(0.2, 0.9, 0.15);
      scene.add(softbox);
    }

    // ── Dark Navy Command Deck Environment ────────────────────────────────────
    const backdropTex = createStudioBackdropTexture();
    const backdropPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      new THREE.MeshBasicMaterial({ map: backdropTex, fog: false })
    );
    backdropPlane.position.set(0, 1.8, -3.6);
    scene.add(backdropPlane);

    // Subtle deep navy outer deck floor fading into horizon fog
    const outerDeck = new THREE.Mesh(
      new THREE.CircleGeometry(10, 64),
      new THREE.MeshStandardMaterial({
        color: 0x050a18,
        roughness: 0.78,
        metalness: 0.25,
      })
    );
    outerDeck.rotation.x = -Math.PI / 2;
    outerDeck.position.y = -0.14;
    scene.add(outerDeck);

    // Elevated circular hero command platform
    const platformTex = createPlatformTexture(maxAniso);
    const platformRadius = 1.92;
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(platformRadius, platformRadius + 0.08, 0.14, 72),
      new THREE.MeshStandardMaterial({
        map: platformTex,
        roughness: 0.34,
        metalness: 0.52,
      })
    );
    platform.position.set(0, -0.07, 0.02);
    platform.receiveShadow = true;
    scene.add(platform);

    // Luminous blue outer command deck ring
    const outerRingCore = new THREE.Mesh(
      new THREE.TorusGeometry(platformRadius + 0.01, 0.022, 16, 96),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd })
    );
    outerRingCore.rotation.x = Math.PI / 2;
    outerRingCore.position.set(0, 0.006, 0.02);
    scene.add(outerRingCore);

    const outerRingHalo = new THREE.Mesh(
      new THREE.TorusGeometry(platformRadius + 0.02, 0.075, 12, 96),
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    outerRingHalo.rotation.x = Math.PI / 2;
    outerRingHalo.position.set(0, 0.002, 0.02);
    scene.add(outerRingHalo);

    // Secondary wider faint ambient ring floating smoothly beyond the platform edge
    const ambientFloorRing = new THREE.Mesh(
      new THREE.RingGeometry(platformRadius + 0.38, platformRadius + 0.44, 96),
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ambientFloorRing.rotation.x = -Math.PI / 2;
    ambientFloorRing.position.set(0, -0.12, 0.02);
    scene.add(ambientFloorRing);

    // Soft atmospheric bokeh dust far behind hero subjects (subtle depth-of-field cue)
    const bokehTex = createBokehTexture();
    const bokehCount = 22;
    const bokehPositions = new Float32Array(bokehCount * 3);
    for (let i = 0; i < bokehCount; i++) {
      const r1 = ((Math.sin(i * 19.31) * 43758.5453) % 1 + 1) % 1;
      const r2 = ((Math.sin(i * 41.77) * 43758.5453) % 1 + 1) % 1;
      bokehPositions[i * 3] = (r1 - 0.5) * 6.5;
      bokehPositions[i * 3 + 1] = 0.4 + r2 * 2.8;
      bokehPositions[i * 3 + 2] = -2.1 - (i % 5) * 0.25;
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPositions, 3));
    const bokehPoints = new THREE.Points(
      bokehGeo,
      new THREE.PointsMaterial({
        map: bokehTex,
        size: 0.42,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(bokehPoints);

    // ── Soft Contact Shadow Grounding (AO under character & shredder) ──────────
    const contactShadowTex = createContactShadowTexture();
    const charShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.72),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      })
    );
    charShadow.rotation.x = -Math.PI / 2;
    charShadow.position.set(-0.56, 0.004, -0.14);
    scene.add(charShadow);

    const shredShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 1.12),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    shredShadow.rotation.x = -Math.PI / 2;
    shredShadow.position.set(0.42, 0.004, 0.24);
    scene.add(shredShadow);

    // ── Hero Subject 1: Stylized Executive Director ───────────────────────────
    const executive = createExecutiveCharacter({
      maxAnisotropy: maxAniso,
      ringColorHex: '#60a5fa',
    });
    executive.group.position.set(-0.56, 0.0, -0.14);
    executive.group.rotation.y = 0.26;
    executive.group.scale.setScalar(1.04);
    scene.add(executive.group);

    // ── Hero Subject 2: Large Premium Office Shredder ─────────────────────────
    const shredder = createShredderAssembly(event.accentHex, {
      maxAnisotropy: maxAniso,
    });
    shredder.group.position.set(0.42, 0.0, 0.24);
    shredder.group.rotation.y = -0.34;
    shredder.group.scale.setScalar(1.12);
    shredder.setPaperTexture(
      createMissionPaperTexture(
        event.missionTitle,
        event.departmentName,
        event.accentHex
      )
    );
    scene.add(shredder.group);

    // ── Scattered Shredded Paper Confetti Resting on Floor ────────────────────
    const confettiGeo = createConfettiRibbonGeometry();
    const scatterCount = 38;
    const scatterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const floorConfetti = new THREE.InstancedMesh(confettiGeo, scatterMat, scatterCount);
    floorConfetti.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const confettiPalette = [0xf8fafc, 0xe2e8f0, 0xbfdbfe, 0xfef3c7, 0xffffff];
    const scatterThreshold: number[] = [];

    for (let i = 0; i < scatterCount; i++) {
      const r1 = ((Math.sin(i * 17.13) * 43758.5453) % 1 + 1) % 1;
      const r2 = ((Math.sin(i * 31.71) * 43758.5453) % 1 + 1) % 1;
      const r3 = ((Math.sin(i * 59.07) * 43758.5453) % 1 + 1) % 1;
      const angle = (i / scatterCount) * Math.PI * 2 + r1 * 0.45;
      const dist = 0.58 + r2 * 1.18;
      const cx = Math.cos(angle) * dist + 0.08;
      const cz = Math.sin(angle) * dist + 0.14;
      // Keep inside circular platform rim nicely
      const len = Math.hypot(cx, cz - 0.02);
      const clampedScale = len > platformRadius - 0.16 ? (platformRadius - 0.16) / len : 1;
      dummy.position.set(cx * clampedScale, 0.014 + r3 * 0.004, 0.02 + (cz - 0.02) * clampedScale);
      dummy.rotation.set(-Math.PI / 2 + (r1 - 0.5) * 0.25, r2 * Math.PI * 2, (r3 - 0.5) * 0.35);
      const s = i % 3 === 0 ? 0.65 : 0.85 + r1 * 0.45;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      floorConfetti.setMatrixAt(i, dummy.matrix);

      cTmp.setHex(confettiPalette[i % confettiPalette.length]);
      floorConfetti.setColorAt(i, cTmp);
      // Half visible immediately as prior shredded atmosphere, rest populate as shredding completes
      scatterThreshold.push(i < 16 ? -1 : 0.22 + ((i - 16) / (scatterCount - 16)) * 0.66);
    }
    floorConfetti.instanceMatrix.needsUpdate = true;
    if (floorConfetti.instanceColor) floorConfetti.instanceColor.needsUpdate = true;
    floorConfetti.computeBoundingSphere();
    scene.add(floorConfetti);

    // ── Mid-Air Confetti Burst Particles (Triggered During Shred & Replay) ────
    const burstGroup = new THREE.Group();
    scene.add(burstGroup);
    const burstPieceGeo = new THREE.PlaneGeometry(0.032, 0.09);
    const burstMats = [
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xbfdbfe, roughness: 0.72, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7, side: THREE.DoubleSide }),
    ];
    const burstPieces: BurstPiece[] = [];
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(burstPieceGeo, burstMats[i % burstMats.length]);
      m.visible = false;
      burstGroup.add(m);
      const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
      const spd = 0.55 + ((i * 23) % 100) / 100 * 0.95;
      burstPieces.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 1.15 + ((i * 19) % 100) / 100 * 1.1,
        vz: Math.sin(a) * spd,
        rx: 4.5 + (i % 5) * 1.8,
        ry: 3.2 + (i % 4) * 1.5,
        rz: 2.8 + (i % 6) * 1.1,
        delay: 0.26 + (i / 28) * 0.34,
      });
    }

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      baseCamZ.value = getResponsiveCamZ(w, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let frameId = 0;
    let timeoutId = 0;
    let lastUiPct = -1;
    let lastPhase: 'feeding' | 'shredding' | 'done' = prefersReducedMotion ? 'done' : 'feeding';
    let lastBubbleShown = prefersReducedMotion;
    let lastTickMs = performance.now();
    let camX = 0.32;
    let camY = 2.04;
    let camZ = baseCamZ.value;
    let disposed = false;

    // Pre-compile shaders on real GPUs to prevent first-frame hitch
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const savedMatrices: THREE.Matrix4[] = [];
    for (let i = 0; i < scatterCount; i++) {
      const mat = new THREE.Matrix4();
      floorConfetti.getMatrixAt(i, mat);
      savedMatrices.push(mat);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
      lastTickMs = now;

      const elapsedMs = Date.now() - startTimeRef.current;
      const elapsed = elapsedMs / 1000;
      const progress = prefersReducedMotion ? 1 : Math.min(1, elapsedMs / SHRED_DURATION_MS);

      // Update shredder assembly (paper feeding, blade spin, green LED, rising curled strip pile)
      shredder.update(progress, elapsed, true);

      // Subtle green bounce glow intensity follows LED pulse
      ledBounce.intensity = progress >= 0.9 ? 1.05 : 0.72 + Math.sin(elapsed * 18) * 0.25;

      // Update floor scatter visibility cleanly as shredding accumulates
      let scatterDirty = false;
      for (let i = 0; i < scatterCount; i++) {
        const shouldShow = progress >= scatterThreshold[i];
        const target = shouldShow ? savedMatrices[i] : hiddenMatrix;
        floorConfetti.getMatrixAt(i, dummy.matrix);
        if (dummy.matrix.elements[0] !== target.elements[0]) {
          floorConfetti.setMatrixAt(i, target);
          scatterDirty = true;
        }
      }
      if (scatterDirty) {
        floorConfetti.instanceMatrix.needsUpdate = true;
      }

      // Animate mid-air confetti burst rising out of the shredder and drifting down
      burstPieces.forEach((bp) => {
        const t = (progress - bp.delay) / 0.42;
        if (t <= 0 || t >= 1 || progress >= 0.99) {
          bp.mesh.visible = false;
          return;
        }
        bp.mesh.visible = true;
        const lifeSec = t * 1.6;
        const x = 0.42 + bp.vx * lifeSec * 0.65;
        const y = Math.max(0.02, 1.18 + bp.vy * lifeSec - 1.35 * lifeSec * lifeSec);
        const z = 0.24 + bp.vz * lifeSec * 0.65;
        bp.mesh.position.set(x, y, z);
        bp.mesh.rotation.set(lifeSec * bp.rx, lifeSec * bp.ry, lifeSec * bp.rz);
        const fade = t > 0.75 ? Math.max(0.01, (1 - t) / 0.25) : 1;
        bp.mesh.scale.setScalar(fade);
      });

      // Animate Executive Director — calm confident posture, subtle breathing, slight nod at 100%
      const breathe = Math.sin(elapsed * 2.1) * 0.009;
      executive.bodyGroup.position.y = breathe;
      if (progress < 0.18) {
        const pNorm = progress / 0.18;
        executive.headGroup.rotation.y = THREE.MathUtils.damp(
          executive.headGroup.rotation.y,
          0.26 + pNorm * 0.18,
          6,
          dt
        );
        executive.headGroup.rotation.x = THREE.MathUtils.damp(
          executive.headGroup.rotation.x,
          0.08 * pNorm,
          6,
          dt
        );
        executive.rightArmPivot.rotation.z = THREE.MathUtils.damp(
          executive.rightArmPivot.rotation.z,
          0.16 * pNorm,
          5,
          dt
        );
        executive.rightArmPivot.rotation.x = THREE.MathUtils.damp(
          executive.rightArmPivot.rotation.x,
          -0.28 * pNorm,
          5,
          dt
        );
        executive.leftArmPivot.rotation.z = THREE.MathUtils.damp(
          executive.leftArmPivot.rotation.z,
          -0.06,
          5,
          dt
        );
      } else if (progress < 0.88) {
        // Watches the shredder work with calm amusement
        executive.headGroup.rotation.y = THREE.MathUtils.damp(
          executive.headGroup.rotation.y,
          0.32 + Math.sin(elapsed * 2.4) * 0.06,
          5,
          dt
        );
        executive.headGroup.rotation.x = THREE.MathUtils.damp(
          executive.headGroup.rotation.x,
          0.1 + Math.sin(elapsed * 3.1) * 0.025,
          5,
          dt
        );
        executive.rightArmPivot.rotation.x = THREE.MathUtils.damp(
          executive.rightArmPivot.rotation.x,
          -0.14 + Math.sin(elapsed * 4.2) * 0.03,
          5,
          dt
        );
        executive.rightArmPivot.rotation.z = THREE.MathUtils.damp(
          executive.rightArmPivot.rotation.z,
          0.08,
          5,
          dt
        );
        executive.leftArmPivot.rotation.z = THREE.MathUtils.damp(
          executive.leftArmPivot.rotation.z,
          -0.08,
          5,
          dt
        );
      } else {
        // Confident smug finish facing slightly forward toward boss/viewer with arms relaxed
        const nod = Math.sin((elapsed - 3.9) * 3.2) * 0.035;
        executive.headGroup.rotation.y = THREE.MathUtils.damp(
          executive.headGroup.rotation.y,
          -0.06 + Math.sin(elapsed * 0.9) * 0.04,
          4.5,
          dt
        );
        executive.headGroup.rotation.x = THREE.MathUtils.damp(
          executive.headGroup.rotation.x,
          Math.max(-0.04, Math.min(0.06, nod)),
          4.5,
          dt
        );
        executive.rightArmPivot.rotation.x = THREE.MathUtils.damp(
          executive.rightArmPivot.rotation.x,
          0.04,
          4.5,
          dt
        );
        executive.rightArmPivot.rotation.z = THREE.MathUtils.damp(
          executive.rightArmPivot.rotation.z,
          0.09,
          4.5,
          dt
        );
        executive.leftArmPivot.rotation.z = THREE.MathUtils.damp(
          executive.leftArmPivot.rotation.z,
          -0.09,
          4.5,
          dt
        );
      }

      // Subtle camera push-in + gentle responsive mouse/touch parallax sway
      const push = Math.min(1, progress * 1.05);
      const px = pointerOffsetRef.current.x;
      const py = pointerOffsetRef.current.y;
      const targetCamX = 0.28 + px * 0.34 - push * 0.12;
      const targetCamY = 2.02 - py * 0.16 - push * 0.06;
      const targetCamZ = baseCamZ.value - push * 0.22;

      camX = THREE.MathUtils.damp(camX, targetCamX, 4.2, dt);
      camY = THREE.MathUtils.damp(camY, targetCamY, 4.2, dt);
      camZ = THREE.MathUtils.damp(camZ, targetCamZ, 4.2, dt);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0.0, 1.02, 0.06);

      // Gentle ambient glow breathing on floor pad & outer ring
      const glowPulse = 0.86 + Math.sin(elapsed * 2.0) * 0.1;
      (executive.floorGlow.material as THREE.MeshBasicMaterial).opacity = glowPulse;

      renderer.render(scene, camera);

      const nextPct = Math.round(progress * 100);
      if (nextPct !== lastUiPct) {
        lastUiPct = nextPct;
        setPct(nextPct);
      }
      const nextPhase: 'feeding' | 'shredding' | 'done' =
        progress < 0.18 ? 'feeding' : progress < 0.94 ? 'shredding' : 'done';
      if (nextPhase !== lastPhase) {
        lastPhase = nextPhase;
        setPhase(nextPhase);
      }
      if (progress >= 0.98 && !lastBubbleShown) {
        lastBubbleShown = true;
        setShowBubble(true);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      ro.disconnect();
      executive.dispose();
      shredder.dispose();
      const disposedSet = new Set<{ dispose: () => void }>();
      const safeDispose = (obj: { dispose?: () => void } | null | undefined) => {
        if (obj && typeof obj.dispose === 'function' && !disposedSet.has(obj as { dispose: () => void })) {
          disposedSet.add(obj as { dispose: () => void });
          obj.dispose();
        }
      };
      safeDispose(backdropTex);
      safeDispose(platformTex);
      safeDispose(contactShadowTex);
      safeDispose(bokehTex);
      safeDispose(confettiGeo);
      safeDispose(burstPieceGeo);
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
          safeDispose(child.geometry);
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => safeDispose(m));
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [event, prefersReducedMotion]);

  const itemLabel = event.itemLabel || 'Mission';
  const statusText =
    phase === 'feeding'
      ? `${event.workerName} is feeding the mission brief into the shredder...`
      : phase === 'shredding'
        ? `Shredding "${event.missionTitle}"...`
        : `${itemLabel} shredded and permanently purged.`;

  const summaryParts: string[] = [];
  if (event.deletedProjects > 0) {
    summaryParts.push(`${event.deletedProjects} project${event.deletedProjects === 1 ? '' : 's'}`);
  }
  if (event.deletedTasks > 0) {
    summaryParts.push(`${event.deletedTasks} task${event.deletedTasks === 1 ? '' : 's'}`);
  }
  if ((event.deletedApprovals ?? 0) > 0) {
    summaryParts.push(
      `${event.deletedApprovals} approval${event.deletedApprovals === 1 ? '' : 's'}`
    );
  }
  if ((event.deletedVideos ?? 0) > 0) {
    summaryParts.push(`${event.deletedVideos} video${event.deletedVideos === 1 ? '' : 's'}`);
  }
  if (event.deletedRuns > 0) {
    summaryParts.push(`${event.deletedRuns} run${event.deletedRuns === 1 ? '' : 's'}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040814]/88 p-4 sm:p-6"
      style={{ backdropFilter: 'blur(8px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shredder-modal-title"
    >
      {/* Subtle outer gradient border wrapper matching purple-to-red SaaS accent */}
      <div
        className="relative w-full max-w-[540px] rounded-[28px] p-[1px] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.88),0_0_48px_-12px_rgba(99,102,241,0.28)]"
        style={{
          background:
            'linear-gradient(180deg, rgba(139,92,246,0.58) 0%, rgba(244,63,94,0.34) 24%, rgba(71,85,105,0.42) 55%, rgba(30,41,59,0.72) 100%)',
        }}
      >
        <div
          className="relative overflow-hidden rounded-[27px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(16,24,44,0.97) 0%, rgba(10,16,32,0.985) 100%)',
          }}
        >
          {/* Top purple-to-red gradient accent bar */}
          <div
            className="h-[6px] w-full"
            style={{
              background:
                'linear-gradient(90deg, #6366f1 0%, #8b5cf6 36%, #c026d3 68%, #f43f5e 100%)',
            }}
          />

          {/* Header */}
          <div className="flex items-center justify-between gap-3.5 border-b border-slate-700/45 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full ring-1 ring-slate-500/45 shadow-inner">
                <img
                  src={event.avatarUrl}
                  alt={event.workerName}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Scissors className="h-4 w-4 shrink-0 text-rose-400" strokeWidth={2.2} />
                  <h3
                    id="shredder-modal-title"
                    className="truncate text-[15px] font-semibold tracking-[0.005em] text-white"
                  >
                    {event.departmentName} — {itemLabel} shredded
                  </h3>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-slate-400">{statusText}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close shredder view"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Dedicated isolated 3D WebGL stage (no backdrop-filter over canvas) */}
          <div
            className="relative h-[345px] w-full overflow-hidden bg-[#060b19] sm:h-[420px]"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
          >
            <div ref={mountRef} className="h-full w-full" />

            {/* Soft edge vignette for depth-of-field framing */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 56%, transparent 56%, rgba(4,8,20,0.48) 100%)',
              }}
            />

            {/* Crisp white speech bubble popping in smoothly once shred reaches 100% */}
            <div
              className={`pointer-events-none absolute left-4 top-4 max-w-[300px] sm:left-6 sm:top-5 sm:max-w-[345px] transition-all duration-300 ${
                showBubble
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'translate-y-2 scale-95 opacity-0'
              }`}
              style={{ transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
            >
              <div className="relative rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-[13.5px] font-medium leading-[1.38] text-slate-900 shadow-[0_14px_34px_-6px_rgba(2,6,23,0.65),0_2px_6px_rgba(15,23,42,0.12)] sm:text-[14.5px]">
                {event.quip}
              </div>
            </div>

            {/* Bottom-right progress badge */}
            <div className="pointer-events-none absolute bottom-4 right-4 rounded-xl border border-blue-200/28 bg-[#0b1329]/92 px-3.5 py-1.5 font-mono text-[13px] font-semibold tracking-tight text-slate-100 tabular-nums shadow-[0_8px_20px_rgba(0,0,0,0.5)] sm:bottom-5 sm:right-5">
              {pct}%
            </div>
          </div>

          {/* Generous SaaS footer */}
          <div className="border-t border-slate-700/45 bg-[#0b1224]/95 px-5 py-4 sm:px-6 sm:py-5">
            <p className="text-[14px] text-slate-300">
              {summaryParts.length > 0 ? (
                <>
                  Shredded &amp; removed{' '}
                  <span className="font-mono font-medium text-white tabular-nums">
                    {summaryParts.join(', ')}
                  </span>
                  .
                </>
              ) : (
                'Work shredded and permanently deleted.'
              )}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-600/70 bg-slate-800/45 px-4 py-2 text-[13.5px] font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-700/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4 text-slate-200" />
                <span>Replay</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDeck(event.deptId)}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-600/70 bg-slate-800/45 px-4 py-2 text-[13.5px] font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-700/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
              >
                <Compass className="h-4 w-4 text-slate-200" />
                <span>Watch on 3D Deck</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] px-6 py-2 text-[13.5px] font-semibold text-white shadow-[0_6px_18px_-4px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all hover:from-[#3b82f6] hover:to-[#2563eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 whitespace-nowrap sm:ml-auto"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
