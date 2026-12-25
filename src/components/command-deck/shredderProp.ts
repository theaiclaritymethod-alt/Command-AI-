import * as THREE from 'three';

export function createMissionPaperTexture(
  missionTitle: string,
  departmentName: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d')!;

  // Warm off-white bond paper
  ctx.fillStyle = '#f8f6f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle paper fiber grain
  for (let i = 0; i < 600; i++) {
    const x = (i * 89) % canvas.width;
    const y = (i * 173) % canvas.height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.02)' : 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x, y, 3, 1);
  }

  // Subtle paper border & top accent bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, canvas.width, 28);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('MISSION DOSSIER', 36, 86);

  ctx.fillStyle = '#475569';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(departmentName.toUpperCase().slice(0, 32), 36, 118);

  // Divider
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(36, 138, 440, 3);

  // Mission title wrapped to 3 lines
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  const words = (missionTitle || 'Untitled Mission').split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 432 && line) {
      lines.push(line);
      line = w;
      if (lines.length === 2) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < 3) lines.push(line);
  lines.forEach((l, idx) => {
    ctx.fillText(l.slice(0, 38), 36, 184 + idx * 34);
  });

  // Simulated body text lines
  const startY = 196 + lines.length * 34 + 16;
  ctx.fillStyle = '#94a3b8';
  for (let i = 0; i < 9; i++) {
    const y = startY + i * 28;
    if (y > 600) break;
    const width = i % 3 === 2 ? 290 : i % 2 === 0 ? 430 : 385;
    ctx.fillRect(36, y, width, 11);
  }

  // Bold diagonal red ABORTED stamp
  ctx.save();
  ctx.translate(256, 360);
  ctx.rotate(-0.24);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 10;
  ctx.strokeRect(-178, -54, 356, 108);
  ctx.fillStyle = 'rgba(220, 38, 38, 0.10)';
  ctx.fillRect(-178, -54, 356, 108);
  ctx.fillStyle = '#dc2626';
  ctx.font = '900 58px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ABORTED', 0, 2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an anisotropic horizontal brushed-aluminum albedo + roughness map.
 */
function createBrushedMetalTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  cCtx.fillStyle = '#8b9cb2';
  cCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.7) * 8 + Math.cos(y * 1.9) * 5;
    const hash = Math.sin(y * 91.345) * 47453.5453;
    const n = (hash - Math.floor(hash)) * 2 - 1;
    const v = Math.round(138 + wave + n * 16);
    cCtx.fillStyle = `rgb(${v - 8},${v},${v + 14})`;
    cCtx.fillRect(0, y, w, 1);

    const rv = Math.max(40, Math.min(120, Math.round(68 + n * 24)));
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, w, 1);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

/**
 * Generates a fine powder-coated matte dark steel bump map.
 */
function createDarkChassisTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4000; i++) {
    const x = (i * 53) % size;
    const y = (i * 97) % size;
    const v = 112 + ((i * 31) % 34);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a subtle glossy diagonal window reflection sheen overlay.
 */
function createGlassSheenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0.0, 'rgba(200, 228, 255, 0.22)');
  grad.addColorStop(0.24, 'rgba(200, 228, 255, 0.04)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.24)');
  grad.addColorStop(0.56, 'rgba(255, 255, 255, 0.02)');
  grad.addColorStop(1.0, 'rgba(130, 175, 230, 0.14)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp inner edge frame gleam
  ctx.strokeStyle = 'rgba(220, 236, 255, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft emerald green LED glow halo sprite texture.
 */
function createLedGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 32, 2, 64, 32, 60);
  grad.addColorStop(0, 'rgba(167, 243, 208, 0.95)');
  grad.addColorStop(0.35, 'rgba(52, 211, 153, 0.52)');
  grad.addColorStop(0.75, 'rgba(16, 185, 129, 0.14)');
  grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

/**
 * Creates a gently curled realistic shredded paper ribbon geometry.
 */
function createCurledStripGeometry(length = 0.22, width = 0.022, curl = 0.028): THREE.BufferGeometry {
  const segs = 6;
  const geo = new THREE.PlaneGeometry(width, length, 1, segs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / (length * 0.5); // -1..1
    const zOffset = Math.sin(t * Math.PI * 0.9) * curl + t * t * curl * 0.35;
    const xWarp = Math.cos(t * Math.PI * 0.6) * width * 0.32;
    pos.setZ(i, zOffset);
    pos.setX(i, pos.getX(i) + xWarp);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface ShredStripState {
  mesh: THREE.Mesh;
  speedY: number;
  driftX: number;
  driftZ: number;
  spinX: number;
  spinZ: number;
  phase: number;
  startX: number;
}

export interface ShredderAssembly {
  group: THREE.Group;
  paper: THREE.Mesh;
  paperMat: THREE.MeshStandardMaterial;
  bladeBar: THREE.Mesh;
  ledMat: THREE.MeshBasicMaterial;
  mound: THREE.Mesh;
  strips: ShredStripState[];
  sparksGroup: THREE.Group;
  setPaperTexture: (tex: THREE.CanvasTexture) => void;
  update: (progress: number, elapsed: number, active: boolean) => void;
  dispose: () => void;
}

export function createShredderAssembly(
  accentHex: string,
  options?: { maxAnisotropy?: number }
): ShredderAssembly {
  const maxAniso = options?.maxAnisotropy ?? 4;
  const group = new THREE.Group();
  group.name = 'PremiumOfficeShredder';
  const accent = new THREE.Color(accentHex);

  const ownedDisposables: Array<{ dispose: () => void }> = [];
  let ownedPaperTex: THREE.CanvasTexture | null = null;

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    ownedDisposables.push(obj);
    return obj;
  };

  // Procedural PBR textures
  const brushed = createBrushedMetalTextures(maxAniso);
  track(brushed.map);
  track(brushed.roughnessMap);

  const chassisBump = createDarkChassisTexture(maxAniso);
  track(chassisBump);

  const glassSheenTex = createGlassSheenTexture();
  track(glassSheenTex);

  const ledGlowTex = createLedGlowTexture();
  track(ledGlowTex);

  // Calibrated PBR Materials
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      bumpMap: chassisBump,
      bumpScale: 0.004,
      roughness: 0.48,
      metalness: 0.42,
    })
  );

  const sideDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141b26,
      bumpMap: chassisBump,
      bumpScale: 0.003,
      roughness: 0.56,
      metalness: 0.35,
    })
  );

  const lidMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd7e2ef,
      map: brushed.map,
      roughnessMap: brushed.roughnessMap,
      roughness: 0.28,
      metalness: 0.88,
      anisotropy: 0.72,
      anisotropyRotation: 0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
    })
  );

  const lidTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c6d82,
      roughness: 0.26,
      metalness: 0.82,
    })
  );

  const throatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x05080e,
      roughness: 0.92,
      metalness: 0.08,
    })
  );

  const cavityMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d1523,
      roughness: 0.82,
      metalness: 0.22,
    })
  );

  const bladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbe6f4,
      roughness: 0.16,
      metalness: 0.96,
    })
  );

  const accentTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: 0.55,
    })
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4e8ff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
    })
  );

  const glassSheenMat = track(
    new THREE.MeshBasicMaterial({
      map: glassSheenTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const ledMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
    })
  );

  const ledHaloMat = track(
    new THREE.MeshBasicMaterial({
      map: ledGlowTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const moundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6eaf0,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const stripWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6f7fa,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const stripCoolMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd8eb,
      roughness: 0.82,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const stripGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf5d073,
      roughness: 0.76,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const stripRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd94848,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  // ── Low-profile concealed casters seated cleanly at y = 0 ──────────────────
  const wheelGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 16));
  const wheelMat = track(new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.85 }));
  [
    [-0.31, -0.21],
    [0.31, -0.21],
    [-0.31, 0.21],
    [0.31, 0.21],
  ].forEach(([wx, wz]) => {
    const wMesh = new THREE.Mesh(wheelGeo, wheelMat);
    wMesh.rotation.z = Math.PI / 2;
    wMesh.position.set(wx, 0.036, wz);
    wMesh.castShadow = true;
    group.add(wMesh);
  });

  // ── Rounded chamfered lower cabinet body ───────────────────────────────────
  const bodyW = 0.8;
  const bodyD = 0.56;
  const bodyBaseShape = createRoundedRectShape(bodyW, bodyD, 0.045);
  const basePlateGeo = track(
    new THREE.ExtrudeGeometry(bodyBaseShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
    })
  );
  basePlateGeo.rotateX(-Math.PI / 2);
  const basePlate = new THREE.Mesh(basePlateGeo, bodyMat);
  basePlate.position.set(0, 0.055, 0);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  // Back cabinet wall
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 0.72, 0.09)), cavityMat);
  backWall.position.set(0, 0.48, -0.235);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Dark inner cavity floor for crisp depth
  const innerFloor = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.02, 0.46)), throatMat);
  innerFloor.position.set(0, 0.145, 0.01);
  group.add(innerFloor);

  // Rounded left & right side walls with machined horizontal cooling louvers
  const slatGeo = track(new THREE.BoxGeometry(0.014, 0.018, 0.34));
  const slatMat = track(new THREE.MeshStandardMaterial({ color: 0x090e17, roughness: 0.9 }));
  [-0.375, 0.375].forEach((sx) => {
    const side = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.74, 0.56)), sideDarkMat);
    side.position.set(sx, 0.49, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    group.add(side);

    // Subtle metallic side accent edge framing the window side
    const sideEdge = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.72, 0.018)), lidTrimMat);
    sideEdge.position.set(sx + (sx > 0 ? 0.032 : -0.032), 0.49, 0.278);
    group.add(sideEdge);

    // 5 crisp horizontal ventilation slots
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(slatGeo, slatMat);
      slat.position.set(sx + (sx < 0 ? -0.036 : 0.036), 0.62 - i * 0.075, -0.02);
      group.add(slat);
    }
  });

  // Recessed front window frame (bottom lip, upper lip, side vertical jambs)
  const frontLow = new THREE.Mesh(track(new THREE.BoxGeometry(0.74, 0.09, 0.065)), bodyMat);
  frontLow.position.set(0, 0.14, 0.252);
  frontLow.castShadow = true;
  frontLow.receiveShadow = true;
  group.add(frontLow);

  const frontHigh = new THREE.Mesh(track(new THREE.BoxGeometry(0.74, 0.07, 0.065)), bodyMat);
  frontHigh.position.set(0, 0.81, 0.252);
  frontHigh.castShadow = true;
  group.add(frontHigh);

  // Subtle recessed metallic drawer handle lip along the very bottom of front bin
  const handleGroove = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.018, 0.02)), throatMat);
  handleGroove.position.set(0, 0.132, 0.282);
  group.add(handleGroove);

  // Crisp subtle chamfered border molding inside viewing window
  const frameThinMat = lidTrimMat;
  const topFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.018, 0.03)), frameThinMat);
  topFrame.position.set(0, 0.772, 0.268);
  group.add(topFrame);
  const botFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.018, 0.03)), frameThinMat);
  botFrame.position.set(0, 0.188, 0.268);
  group.add(botFrame);
  [-0.325, 0.325].forEach((fx) => {
    const jamb = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.6, 0.03)), frameThinMat);
    jamb.position.set(fx, 0.48, 0.268);
    group.add(jamb);
  });

  // ── Internal Shredded Paper Pile (Lush Instanced Curled Paper Strips!) ─────
  const moundGeo = track(new THREE.BoxGeometry(0.62, 0.28, 0.34));
  const mound = new THREE.Mesh(moundGeo, moundMat);
  mound.position.set(0, 0.15, 0.02);
  mound.scale.set(1, 0.15, 1);
  mound.visible = false; // replaced visually by the dense instanced curled strip pile below!
  group.add(mound);

  const pileGroup = new THREE.Group();
  pileGroup.position.set(0, 0.165, 0.03);
  group.add(pileGroup);

  const curledPileGeo = track(createCurledStripGeometry(0.19, 0.024, 0.024));
  const pileCount = 128;
  const pileInst = track(
    new THREE.InstancedMesh(
      curledPileGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.84,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      ),
      pileCount
    )
  );
  pileInst.castShadow = false;
  pileInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const pileBaseHeights: number[] = [];
  const palette = [0xf8f9fc, 0xe8edf5, 0xd4dfee, 0xffffff, 0xf2f4f8, 0xf4dca0];
  for (let i = 0; i < pileCount; i++) {
    // Deterministic pseudo-random distribution creating a slightly domed heap in center
    const r1 = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const r2 = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
    const r3 = ((Math.sin(i * 45.164) * 43758.5453) % 1 + 1) % 1;
    const px = (r1 - 0.5) * 0.58;
    const pz = (r2 - 0.5) * 0.34 + 0.03;
    const domeFactor = 1 - Math.abs(px / 0.32) * 0.45;
    const py = 0.04 + r3 * 0.32 * domeFactor;
    pileBaseHeights.push(py);

    dummy.position.set(px, py, pz);
    dummy.rotation.set(
      (r1 - 0.5) * Math.PI * 1.4,
      r2 * Math.PI * 2,
      (r3 - 0.5) * Math.PI * 1.2
    );
    const sc = 0.78 + r1 * 0.52;
    dummy.scale.set(sc, sc * (0.85 + r2 * 0.45), sc);
    dummy.updateMatrix();
    pileInst.setMatrixAt(i, dummy.matrix);

    const colHex = palette[i % 13 === 0 ? 5 : i % 5];
    colorTmp.setHex(colHex);
    pileInst.setColorAt(i, colorTmp);
  }
  pileInst.instanceMatrix.needsUpdate = true;
  if (pileInst.instanceColor) pileInst.instanceColor.needsUpdate = true;
  pileInst.computeBoundingSphere();
  pileGroup.add(pileInst);

  // Subtle department accent bar tucked cleanly on lower front rim
  const trim = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.012, 0.012)), accentTrimMat);
  trim.position.set(0, 0.095, 0.285);
  group.add(trim);

  // Glossy clear viewing window pane + diagonal reflection highlight
  const windowPane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.64, 0.57)), glassMat);
  windowPane.position.set(0, 0.48, 0.268);
  windowPane.renderOrder = 6;
  group.add(windowPane);

  const windowSheen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.63, 0.56)), glassSheenMat);
  windowSheen.position.set(0, 0.48, 0.27);
  windowSheen.renderOrder = 7;
  group.add(windowSheen);

  // ── Brushed Aluminum Beveled Top Head Assembly ─────────────────────────────
  const headShape = createRoundedRectShape(0.84, 0.6, 0.048);
  const headGeo = track(
    new THREE.ExtrudeGeometry(headShape, {
      depth: 0.165,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 4,
    })
  );
  headGeo.rotateX(-Math.PI / 2);
  const head = new THREE.Mesh(headGeo, lidMat);
  head.position.set(0, 0.855, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  group.add(head);

  // Subtle recessed top deck bezel framing the feed slot
  const topPlateShape = createRoundedRectShape(0.7, 0.44, 0.032);
  const topPlateGeo = track(
    new THREE.ExtrudeGeometry(topPlateShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    })
  );
  topPlateGeo.rotateX(-Math.PI / 2);
  const topPlate = new THREE.Mesh(topPlateGeo, lidMat);
  topPlate.position.set(0, 1.032, 0.0);
  topPlate.receiveShadow = true;
  group.add(topPlate);

  // Dark recessed paper intake throat slot
  const throat = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.04, 0.068)), throatMat);
  throat.position.set(0, 1.036, 0.02);
  group.add(throat);

  // Chrome beveled feed guide lips
  const lipGeo = track(new THREE.BoxGeometry(0.58, 0.014, 0.045));
  const frontLip = new THREE.Mesh(lipGeo, lidTrimMat);
  frontLip.position.set(0, 1.046, 0.068);
  frontLip.rotation.x = 0.25;
  group.add(frontLip);

  const backLip = new THREE.Mesh(lipGeo, lidTrimMat);
  backLip.position.set(0, 1.046, -0.028);
  backLip.rotation.x = -0.25;
  group.add(backLip);

  // Rotating metallic cutter shaft visible inside throat
  const bladeBar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.024, 0.54, 12)),
    bladeMat
  );
  bladeBar.rotation.z = Math.PI / 2;
  bladeBar.position.set(0, 1.028, 0.02);
  group.add(bladeBar);

  // Sleek dark control nameplate badge on front-left of aluminum head
  const badgePlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.04, 0.016)), throatMat);
  badgePlate.position.set(-0.23, 0.942, 0.312);
  group.add(badgePlate);

  // Bright emerald green status LED strip + soft glowing halo
  const led = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.028, 0.018)), ledMat);
  led.position.set(0.24, 0.942, 0.312);
  group.add(led);

  const ledHalo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.32, 0.14)), ledHaloMat);
  ledHalo.position.set(0.24, 0.942, 0.324);
  ledHalo.renderOrder = 8;
  group.add(ledHalo);

  // ── Stylized Intake Paper Strips Poking Out of Top Slot ────────────────────
  const intakeStripsGroup = new THREE.Group();
  intakeStripsGroup.position.set(0, 1.05, 0.02);
  group.add(intakeStripsGroup);

  const intakeStripGeo = track(new THREE.BoxGeometry(0.028, 0.16, 0.005));
  const intakeStrips: Array<{ mesh: THREE.Mesh; baseX: number; baseRotZ: number; baseY: number }> = [];
  const intakeSpecs = [
    { x: -0.14, y: 0.045, rz: 0.32, rx: -0.16, mat: stripGoldMat },
    { x: -0.09, y: 0.06, rz: 0.18, rx: 0.1, mat: stripWhiteMat },
    { x: -0.04, y: 0.052, rz: 0.08, rx: -0.08, mat: stripGoldMat },
    { x: 0.02, y: 0.064, rz: -0.12, rx: 0.12, mat: stripWhiteMat },
    { x: 0.07, y: 0.048, rz: -0.22, rx: -0.1, mat: stripWhiteMat },
    { x: 0.12, y: 0.056, rz: -0.34, rx: 0.16, mat: stripGoldMat },
    { x: 0.0, y: 0.036, rz: 0.28, rx: -0.22, mat: stripCoolMat },
  ];
  intakeSpecs.forEach((spec) => {
    const m = new THREE.Mesh(intakeStripGeo, spec.mat);
    m.position.set(spec.x, spec.y, (Math.random() - 0.5) * 0.015);
    m.rotation.set(spec.rx, 0, spec.rz);
    m.castShadow = true;
    intakeStripsGroup.add(m);
    intakeStrips.push({ mesh: m, baseX: spec.x, baseRotZ: spec.rz, baseY: spec.y });
  });

  // ── Document Sheet Fed Downward Into Slot ──────────────────────────────────
  const paperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const paperGeo = track(new THREE.PlaneGeometry(0.46, 0.58));
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.position.set(0, 1.38, 0.02);
  paper.castShadow = true;
  paper.visible = false;
  group.add(paper);

  // ── Falling Shredded Curled Strips Inside Window ───────────────────────────
  const stripGeo = track(createCurledStripGeometry(0.15, 0.022, 0.018));
  const strips: ShredStripState[] = [];
  for (let i = 0; i < 36; i++) {
    const colorType = i % 9;
    const sMat =
      colorType === 1
        ? stripRedMat
        : colorType === 3 || colorType === 6
          ? stripCoolMat
          : colorType === 4
            ? stripGoldMat
            : stripWhiteMat;
    const mesh = new THREE.Mesh(stripGeo, sMat);
    const startX = -0.26 + (((i * 37) % 100) / 100) * 0.52;
    mesh.position.set(startX, 0.76, 0.04 + (((i * 19) % 100) / 100) * 0.16);
    mesh.visible = false;
    group.add(mesh);
    strips.push({
      mesh,
      speedY: 0.9 + (((i * 29) % 100) / 100) * 1.1,
      driftX: ((((i * 53) % 100) / 100) - 0.5) * 0.28,
      driftZ: ((((i * 41) % 100) / 100) - 0.5) * 0.12,
      spinX: 3.5 + (((i * 17) % 100) / 100) * 5.5,
      spinZ: 2.5 + (((i * 23) % 100) / 100) * 4.5,
      phase: (i / 36) * 1.5,
      startX,
    });
  }

  // Subtle celebratory sparkle micro-burst at completion
  const sparksGroup = new THREE.Group();
  sparksGroup.position.set(0, 1.07, 0.04);
  sparksGroup.visible = false;
  const sparkGeo = track(new THREE.SphereGeometry(0.01, 6, 6));
  const sparkMat = track(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  for (let i = 0; i < 12; i++) {
    const spk = new THREE.Mesh(sparkGeo, sparkMat);
    const angle = (i / 12) * Math.PI * 2;
    const dist = 0.1 + (i % 3) * 0.05;
    spk.position.set(Math.cos(angle) * dist, (i % 2) * 0.045, Math.sin(angle) * dist);
    sparksGroup.add(spk);
  }
  group.add(sparksGroup);

  const setPaperTexture = (tex: THREE.CanvasTexture) => {
    if (ownedPaperTex) ownedPaperTex.dispose();
    if (options?.maxAnisotropy) {
      tex.anisotropy = options.maxAnisotropy;
    }
    ownedPaperTex = tex;
    paperMat.map = tex;
    paperMat.needsUpdate = true;
  };

  const update = (progress: number, elapsed: number, active: boolean) => {
    if (!active) {
      paper.visible = false;
      ledMat.color.setHex(0x4ade80);
      ledHaloMat.opacity = 0.65;
      group.rotation.z = 0;
      pileGroup.scale.y = 0.72;
      mound.scale.y = 0.08;
      sparksGroup.visible = false;
      intakeStripsGroup.visible = true;
      strips.forEach((s) => {
        s.mesh.visible = false;
      });
      return;
    }

    const p = Math.max(0, Math.min(1, progress));
    const isFeeding = p > 0.08 && p < 0.9;

    // Bright green status light at rest and completion, warm-green pulse during active shred
    if (p >= 0.9) {
      ledMat.color.setHex(0x4ade80);
      ledHaloMat.opacity = 0.95;
      sparksGroup.visible = false;
    } else if (isFeeding) {
      const pulse = 0.75 + Math.sin(elapsed * 18) * 0.25;
      ledMat.color.setHex(0x34d399);
      ledHaloMat.opacity = pulse;
      sparksGroup.visible = false;
    } else {
      ledMat.color.setHex(0x4ade80);
      ledHaloMat.opacity = 0.85;
      sparksGroup.visible = false;
    }

    // Crisp tight mechanical vibration while actively chewing paper
    if (isFeeding) {
      group.rotation.z = Math.sin(elapsed * 62) * 0.011;
      head.position.y = 0.855 + Math.abs(Math.sin(elapsed * 54)) * 0.005;
      topPlate.position.y = 1.032 + Math.abs(Math.sin(elapsed * 54)) * 0.005;
      bladeBar.rotation.x += 0.55;
    } else {
      group.rotation.z = 0;
      head.position.y = 0.855;
      topPlate.position.y = 1.032;
    }

    // Top intake paper strips flutter into throat & remain crisply visible at 100%
    intakeStripsGroup.visible = true;
    intakeStrips.forEach((st, idx) => {
      const jitter = isFeeding ? Math.sin(elapsed * 26 + idx * 1.4) * 0.014 : Math.sin(elapsed * 1.6 + idx) * 0.002;
      const tug = isFeeding ? -Math.abs(Math.sin(elapsed * 8 + idx)) * 0.018 : 0;
      st.mesh.position.y = st.baseY + tug;
      st.mesh.rotation.z = st.baseRotZ + jitter * 4.5;
    });

    // Main mission dossier sheet slides smoothly into top feed throat
    if (p < 0.82) {
      paper.visible = true;
      if (p < 0.16) {
        const lift = p / 0.16;
        paper.scale.set(1, 1, 1);
        paper.position.set(0, 1.54 - lift * 0.18, 0.02);
        paper.rotation.x = 0.12 * (1 - lift);
        paper.rotation.z = Math.sin(elapsed * 3) * 0.02;
      } else {
        const feedT = (p - 0.16) / 0.66;
        const remain = Math.max(0.02, 1 - feedT);
        paper.scale.set(1, remain, 1);
        paper.position.set(
          Math.sin(elapsed * 42) * 0.006,
          1.04 + (0.58 * remain) / 2,
          0.02
        );
        paper.rotation.x = 0;
        paper.rotation.z = Math.sin(elapsed * 30) * 0.015;
      }
    } else {
      paper.visible = false;
    }

    // Curled shredded strips tumbling down inside viewing window
    strips.forEach((s) => {
      if (p < 0.14) {
        s.mesh.visible = false;
        return;
      }
      const localCycle = ((p - 0.14) * 3.8 + s.phase) % 1;
      if (p > 0.94 && localCycle < 0.35) {
        s.mesh.visible = false;
        return;
      }
      s.mesh.visible = true;
      s.mesh.position.x =
        s.startX + Math.sin(elapsed * 6 + s.phase * 6) * 0.045 + s.driftX * localCycle * 0.38;
      s.mesh.position.y = 0.78 - localCycle * 0.56 * (0.72 + s.speedY * 0.22);
      s.mesh.position.z = 0.06 + s.driftZ * localCycle;
      s.mesh.rotation.x = elapsed * s.spinX + s.phase;
      s.mesh.rotation.z = Math.sin(elapsed * s.spinZ + s.phase) * 0.75;
    });

    // Dense pile of curled shredded strips rises steadily to fill the window richly!
    const fill = Math.max(0.55, Math.min(1.08, 0.55 + (p - 0.12) * 0.68));
    pileGroup.scale.set(1, fill, 1);
    pileGroup.position.y = 0.155 + (isFeeding ? Math.sin(elapsed * 24) * 0.004 : 0);
    mound.scale.y = Math.max(0.06, Math.min(1, p));
  };

  const dispose = () => {
    if (ownedPaperTex) ownedPaperTex.dispose();
    ownedDisposables.forEach((d) => d.dispose());
  };

  return {
    group,
    paper,
    paperMat,
    bladeBar,
    ledMat,
    mound,
    strips,
    sparksGroup,
    setPaperTexture,
    update,
    dispose,
  };
}
