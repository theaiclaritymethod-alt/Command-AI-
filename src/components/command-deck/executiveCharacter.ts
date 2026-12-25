import * as THREE from 'three';

export interface ExecutiveCharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  eyelidLeft: THREE.Mesh;
  eyelidRight: THREE.Mesh;
  floorRing: THREE.Mesh;
  floorGlow: THREE.Mesh;
  dispose: () => void;
}

/**
 * Generates a subtle wool-twill suit fabric albedo + bump texture pair.
 */
function createSuitFabricTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#1d3154';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Diagonal fine wool twill weave
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const diag = (x + y) % 8;
      const noise = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const n = (noise - Math.floor(noise)) * 2 - 1;
      const delta = (diag < 4 ? 5 : -4) + n * 4;
      const r = Math.max(0, Math.min(255, Math.round(29 + delta * 0.7)));
      const g = Math.max(0, Math.min(255, Math.round(49 + delta * 0.9)));
      const b = Math.max(0, Math.min(255, Math.round(84 + delta * 1.15)));
      cCtx.fillStyle = `rgb(${r},${g},${b})`;
      cCtx.fillRect(x, y, 2, 2);

      const bv = Math.max(0, Math.min(255, Math.round(128 + delta * 3.5)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates a subtle warm skin tone albedo with gentle blush and forehead/chin shading.
 */
function createSkinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#efc6a7');
  grad.addColorStop(0.52, '#e8bc9b');
  grad.addColorStop(1, '#d9a480');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle warm subsurface micro-grain
  for (let i = 0; i < 650; i++) {
    const x = ((i * 73) % size);
    const y = ((i * 137) % size);
    const alpha = 0.025 + ((i * 29) % 10) * 0.002;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255, 224, 198, ${alpha})` : `rgba(182, 114, 86, ${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Gentle cheek warmth regions (approximate front UV)
  const leftCheek = ctx.createRadialGradient(size * 0.34, size * 0.56, 2, size * 0.34, size * 0.56, 36);
  leftCheek.addColorStop(0, 'rgba(222, 128, 110, 0.22)');
  leftCheek.addColorStop(1, 'rgba(222, 128, 110, 0)');
  ctx.fillStyle = leftCheek;
  ctx.fillRect(0, 0, size, size);

  const rightCheek = ctx.createRadialGradient(size * 0.66, size * 0.56, 2, size * 0.66, size * 0.56, 36);
  rightCheek.addColorStop(0, 'rgba(222, 128, 110, 0.22)');
  rightCheek.addColorStop(1, 'rgba(222, 128, 110, 0)');
  ctx.fillStyle = rightCheek;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates swept-back silver-grey hair texture with directional comb strands.
 */
function createHairTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#5f6775';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = (i / 160) * size;
    const isSilver = i % 5 === 0 || i % 11 === 0;
    const isDark = i % 4 === 1;
    cCtx.strokeStyle = isSilver
      ? 'rgba(203, 213, 225, 0.62)'
      : isDark
        ? 'rgba(51, 60, 74, 0.72)'
        : 'rgba(130, 140, 158, 0.45)';
    cCtx.lineWidth = isSilver ? 1.4 : 2.1;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.bezierCurveTo(x + Math.sin(i * 0.4) * 8, size * 0.35, x - Math.cos(i * 0.3) * 8, size * 0.7, x, size);
    cCtx.stroke();

    bCtx.strokeStyle = isSilver ? 'rgba(220,220,220,0.5)' : 'rgba(60,60,60,0.45)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x + Math.sin(i) * 4, size);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Crisp white corporate ID badge hanging on the left chest pocket.
 */
function createIdBadgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 160, 240);

  // Subtle card border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 154, 234);

  // Top blue accent stripe
  const grad = ctx.createLinearGradient(0, 0, 160, 0);
  grad.addColorStop(0, '#2563eb');
  grad.addColorStop(1, '#4f46e5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 38);

  // Slot hole
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(62, 13, 36, 11, 5);
  ctx.fill();

  // Photo box
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(36, 58, 88, 92);
  // Stylized avatar silhouette inside badge
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.arc(80, 94, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, 146, 30, Math.PI, 0, false);
  ctx.fill();

  // Name & clearance bars
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(28, 170, 104, 11);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(42, 192, 76, 8);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(46, 212, 68, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft luminous radial glow disc placed under the Executive Director.
 */
function createFloorGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, 'rgba(96, 165, 250, 0.34)');
  grad.addColorStop(0.55, 'rgba(59, 130, 246, 0.16)');
  grad.addColorStop(0.82, 'rgba(147, 197, 253, 0.45)');
  grad.addColorStop(0.92, 'rgba(59, 130, 246, 0.14)');
  grad.addColorStop(1, 'rgba(59, 130, 246, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a stylized, smooth-shaded Executive Director character with organic
 * proportions, grey swept-back hair, round glasses, tailored navy wool suit,
 * crisp white dress shirt, ID badge, polished black dress shoes, and a
 * confident smug smirk. Grounded at y = 0.
 */
export function createExecutiveCharacter(options?: {
  maxAnisotropy?: number;
  ringColorHex?: string;
}): ExecutiveCharacterRig {
  const maxAniso = options?.maxAnisotropy ?? 4;
  const ringHex = options?.ringColorHex ?? '#60a5fa';
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const group = new THREE.Group();
  group.name = 'ExecutiveDirectorCharacter';

  // Procedural PBR textures
  const suitTex = createSuitFabricTextures(maxAniso);
  track(suitTex.map);
  track(suitTex.bumpMap);

  const skinTex = createSkinTexture(maxAniso);
  track(skinTex);

  const hairTex = createHairTextures(maxAniso);
  track(hairTex.map);
  track(hairTex.bumpMap);

  const badgeTex = createIdBadgeTexture(maxAniso);
  track(badgeTex);

  const floorGlowTex = createFloorGlowTexture();
  track(floorGlowTex);

  // Calibrated PBR materials with realistic material separation
  const suitMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: suitTex.map,
      bumpMap: suitTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.72,
      metalness: 0.06,
      sheen: 0.45,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0x5278b8),
    })
  );

  const trouserMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe7ff,
      map: suitTex.map,
      bumpMap: suitTex.bumpMap,
      bumpScale: 0.006,
      roughness: 0.76,
      metalness: 0.05,
      sheen: 0.35,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0x3f6299),
    })
  );

  const shirtMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf6f8fc,
      roughness: 0.58,
      metalness: 0.02,
      sheen: 0.25,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0xffffff),
    })
  );

  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skinTex,
      roughness: 0.54,
      metalness: 0.0,
      sheen: 0.36,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xffbfa3),
    })
  );

  const hairMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hairTex.map,
      bumpMap: hairTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.52,
      metalness: 0.14,
    })
  );

  const browMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4250,
      roughness: 0.75,
      metalness: 0.04,
    })
  );

  const shoeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x10141c,
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    })
  );

  const soleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.85,
      metalness: 0.05,
    })
  );

  const buttonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.32,
      metalness: 0.45,
    })
  );

  const glassesFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d2432,
      roughness: 0.22,
      metalness: 0.88,
    })
  );

  const glassesLensMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.2,
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    })
  );

  const scleraMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfafcff,
      roughness: 0.16,
      metalness: 0.02,
    })
  );

  const irisMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x303b4d,
      roughness: 0.15,
      metalness: 0.12,
    })
  );

  const pupilMat = track(new THREE.MeshBasicMaterial({ color: 0x090b10 }));
  const glintMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));

  const lipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaa6f64,
      roughness: 0.56,
      metalness: 0.02,
    })
  );

  const badgeMat = track(
    new THREE.MeshStandardMaterial({
      map: badgeTex,
      roughness: 0.32,
      metalness: 0.08,
    })
  );

  const metalClipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd1dbe8,
      roughness: 0.22,
      metalness: 0.92,
    })
  );

  const ringColor = new THREE.Color(ringHex);
  const floorRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xbfdfff,
    })
  );
  const floorOuterRingMat = track(
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const floorGlowMat = track(
    new THREE.MeshBasicMaterial({
      map: floorGlowTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // ── Glowing blue circular pad directly beneath Executive Director ───────────
  const floorGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 0.95)), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, 0.008, 0.02);
  group.add(floorGlow);

  const floorRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.325, 0.015, 16, 64)), floorRingMat);
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.set(0, 0.012, 0.02);
  group.add(floorRing);

  const floorRingHalo = new THREE.Mesh(track(new THREE.TorusGeometry(0.34, 0.032, 12, 64)), floorOuterRingMat);
  floorRingHalo.rotation.x = Math.PI / 2;
  floorRingHalo.position.set(0, 0.009, 0.02);
  group.add(floorRingHalo);

  // Inner subtle dark platform circle inside ring
  const innerPad = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.312, 48)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0e192d,
        roughness: 0.36,
        metalness: 0.45,
      })
    )
  );
  innerPad.rotation.x = -Math.PI / 2;
  innerPad.position.set(0, 0.005, 0.02);
  innerPad.receiveShadow = true;
  group.add(innerPad);

  // ── Upper & Lower Body Rig ─────────────────────────────────────────────────
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0, 0);
  group.add(bodyGroup);

  // Sculpted smooth leather Oxford dress shoes + seamless LatheGeometry trousers
  const legProfile = [
    new THREE.Vector2(0.0, 0.06),
    new THREE.Vector2(0.056, 0.065), // cuff hem
    new THREE.Vector2(0.062, 0.085),
    new THREE.Vector2(0.066, 0.2),   // lower calf
    new THREE.Vector2(0.078, 0.34),  // upper calf
    new THREE.Vector2(0.074, 0.44),  // tapered knee
    new THREE.Vector2(0.084, 0.56),  // mid thigh
    new THREE.Vector2(0.096, 0.69),  // upper thigh
    new THREE.Vector2(0.09, 0.77),   // hip transition
    new THREE.Vector2(0.0, 0.78),
  ];
  const legGeo = track(new THREE.LatheGeometry(legProfile, 28));

  const buildShoe = () => {
    const shoe = new THREE.Group();

    // Rounded sculpted sole
    const soleShape = new THREE.Shape();
    soleShape.moveTo(-0.048, -0.095);
    soleShape.quadraticCurveTo(-0.058, 0.0, -0.048, 0.085);
    soleShape.quadraticCurveTo(0, 0.145, 0.048, 0.085);
    soleShape.quadraticCurveTo(0.058, 0.0, 0.048, -0.095);
    soleShape.quadraticCurveTo(0, -0.115, -0.048, -0.095);

    const soleGeo = track(
      new THREE.ExtrudeGeometry(soleShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      })
    );
    soleGeo.rotateX(Math.PI / 2);
    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.position.set(0, 0.024, 0.032);
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoe.add(sole);

    // Smooth curved Oxford upper body (no blocky box seam!)
    const upperShape = new THREE.Shape();
    upperShape.moveTo(-0.044, -0.086);
    upperShape.quadraticCurveTo(-0.052, 0.01, -0.043, 0.08);
    upperShape.quadraticCurveTo(0, 0.132, 0.043, 0.08);
    upperShape.quadraticCurveTo(0.052, 0.01, 0.044, -0.086);
    upperShape.quadraticCurveTo(0, -0.104, -0.044, -0.086);

    const upperGeo = track(
      new THREE.ExtrudeGeometry(upperShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.008,
        bevelSegments: 5,
      })
    );
    upperGeo.rotateX(Math.PI / 2);
    const upper = new THREE.Mesh(upperGeo, shoeMat);
    upper.position.set(0, 0.064, 0.032);
    upper.scale.set(1, 0.92, 1);
    upper.castShadow = true;
    upper.receiveShadow = true;
    shoe.add(upper);

    // Rounded ankle collar curving up into trouser cuff
    const heelCollar = new THREE.Mesh(track(new THREE.SphereGeometry(0.052, 20, 14)), shoeMat);
    heelCollar.scale.set(0.92, 0.95, 1.05);
    heelCollar.position.set(0, 0.066, -0.008);
    heelCollar.castShadow = true;
    shoe.add(heelCollar);

    // Subtle vamp lace strip accent
    const vampRidge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.036, 0.075, 16)), shoeMat);
    vampRidge.rotation.x = Math.PI * 0.42;
    vampRidge.scale.set(1.1, 1, 0.52);
    vampRidge.position.set(0, 0.068, 0.046);
    shoe.add(vampRidge);

    return shoe;
  };

  [-0.092, 0.092].forEach((side, idx) => {
    const yawOut = idx === 0 ? 0.1 : -0.1;
    const shoe = buildShoe();
    shoe.position.set(side, 0, 0.022);
    shoe.rotation.y = yawOut;
    bodyGroup.add(shoe);

    const leg = new THREE.Mesh(legGeo, trouserMat);
    leg.position.set(side, 0.008, 0.0);
    leg.rotation.y = yawOut;
    leg.scale.set(0.95, 1.0, 1.02);
    leg.castShadow = true;
    leg.receiveShadow = true;
    bodyGroup.add(leg);
  });

  // Seamless sculpted pelvis / jacket lower skirt covering top of trousers
  const pelvisGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.64),
        new THREE.Vector2(0.188, 0.645), // flared jacket bottom hem
        new THREE.Vector2(0.184, 0.72),
        new THREE.Vector2(0.172, 0.8),
        new THREE.Vector2(0.165, 0.88),  // tailored natural waist
        new THREE.Vector2(0.0, 0.89),
      ],
      32
    )
  );
  pelvisGeo.scale(1.12, 1.0, 0.72);
  const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  bodyGroup.add(pelvis);

  // Subtle jacket center split line on front hem
  const frontVent = new THREE.Mesh(track(new THREE.BoxGeometry(0.008, 0.21, 0.015)), buttonMat);
  frontVent.position.set(0, 0.75, 0.132);
  bodyGroup.add(frontVent);

  // Tailored upper blazer torso (smooth LatheGeometry broadening elegantly to shoulders)
  const torsoGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.84),
        new THREE.Vector2(0.165, 0.86),  // waist
        new THREE.Vector2(0.185, 0.98),  // ribcage
        new THREE.Vector2(0.218, 1.12),  // full chest
        new THREE.Vector2(0.232, 1.21),  // broad tailored shoulders
        new THREE.Vector2(0.195, 1.275), // shoulder slope
        new THREE.Vector2(0.105, 1.305), // collar opening
        new THREE.Vector2(0.0, 1.305),
      ],
      36
    )
  );
  torsoGeo.scale(1.12, 1.0, 0.69);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Front tailored suit buttons (2 dark horn buttons cleanly centered)
  [0.955, 0.865].forEach((by) => {
    const btn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 16)), buttonMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0.01, by, by > 0.9 ? 0.141 : 0.128);
    bodyGroup.add(btn);
  });

  // Crisp white dress shirt V-front sculpted smoothly inside jacket opening
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(0, 0);
  shirtShape.lineTo(-0.075, 0.29);
  shirtShape.quadraticCurveTo(0, 0.315, 0.075, 0.29);
  shirtShape.lineTo(0, 0);
  const shirtGeo = track(
    new THREE.ExtrudeGeometry(shirtShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 3,
    })
  );
  const shirtFront = new THREE.Mesh(shirtGeo, shirtMat);
  shirtFront.position.set(0, 0.975, 0.118);
  shirtFront.rotation.x = -0.14;
  bodyGroup.add(shirtFront);

  // Tiny white shirt buttons down the open-collar placket
  [1.08, 1.155, 1.225].forEach((by) => {
    const sBtn = new THREE.Mesh(track(new THREE.SphereGeometry(0.005, 8, 8)), track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2 })));
    sBtn.position.set(0, by, 0.145 + (by - 1.08) * -0.09);
    bodyGroup.add(sBtn);
  });

  // Sculpted white open shirt collar wrapping naturally around the neck
  const collarBaseGeo = track(new THREE.CylinderGeometry(0.082, 0.096, 0.06, 24, 1, true, Math.PI * 0.18, Math.PI * 1.64));
  const collarBase = new THREE.Mesh(collarBaseGeo, shirtMat);
  collarBase.position.set(0, 1.315, 0.002);
  bodyGroup.add(collarBase);

  // Pointed left & right collar wings folding nicely over the jacket
  [-1, 1].forEach((dir) => {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(dir * 0.068, -0.022);
    wingShape.lineTo(dir * 0.05, 0.044);
    wingShape.lineTo(0, 0.032);
    wingShape.closePath();

    const wingGeo = track(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.01,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2,
      })
    );
    const wing = new THREE.Mesh(wingGeo, shirtMat);
    wing.position.set(dir * 0.022, 1.288, 0.072);
    wing.rotation.y = dir * 0.42;
    wing.rotation.x = 0.22;
    bodyGroup.add(wing);
  });

  // Beveled notched blazer lapels sweeping seamlessly down to the top button
  [-1, 1].forEach((dir) => {
    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(0, 0);
    lapelShape.lineTo(dir * 0.052, 0.14);
    lapelShape.lineTo(dir * 0.086, 0.22);
    lapelShape.lineTo(dir * 0.062, 0.242);
    lapelShape.lineTo(dir * 0.076, 0.278);
    lapelShape.lineTo(dir * 0.036, 0.302);
    lapelShape.lineTo(dir * 0.012, 0.19);
    lapelShape.closePath();

    const lapelGeo = track(
      new THREE.ExtrudeGeometry(lapelShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 3,
      })
    );
    const lapel = new THREE.Mesh(lapelGeo, suitMat);
    lapel.position.set(dir * 0.012, 0.96, 0.132);
    lapel.rotation.y = dir * 0.28;
    lapel.rotation.x = -0.1;
    lapel.castShadow = true;
    bodyGroup.add(lapel);
  });

  // Subtle jacket collar wrap behind neck
  const backCollar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.115, 0.024, 12, 28, Math.PI * 1.15)),
    suitMat
  );
  backCollar.rotation.x = Math.PI / 2 + 0.18;
  backCollar.rotation.z = -Math.PI * 0.075 + Math.PI;
  backCollar.position.set(0, 1.298, -0.008);
  bodyGroup.add(backCollar);

  // Subtle tailored left breast pocket welt
  const pocketWelt = new THREE.Mesh(track(new THREE.BoxGeometry(0.068, 0.016, 0.014)), suitMat);
  pocketWelt.position.set(0.115, 1.135, 0.135);
  pocketWelt.rotation.y = 0.24;
  bodyGroup.add(pocketWelt);

  // White ID Badge clipped cleanly to left chest
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0.128, 1.072, 0.155);
  badgeGroup.rotation.y = 0.24;
  badgeGroup.rotation.x = -0.06;

  const badgeClip = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.022, 0.012)), metalClipMat);
  badgeClip.position.set(0, 0.064, -0.004);
  badgeGroup.add(badgeClip);

  const badgeStrap = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.02, 0.006)), buttonMat);
  badgeStrap.position.set(0, 0.05, 0);
  badgeGroup.add(badgeStrap);

  const badgeCard = new THREE.Mesh(track(new THREE.BoxGeometry(0.064, 0.095, 0.006)), badgeMat);
  badgeCard.castShadow = true;
  badgeGroup.add(badgeCard);
  bodyGroup.add(badgeGroup);

  // ── Seamless Curved Sleeves & Relaxed Stylized Hands ────────────────────────
  const buildArm = (sideSign: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.228, 1.205, 0.0);

    // Smooth blended shoulder cap inside jacket contour
    const shoulderCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.078, 22, 18)), suitMat);
    shoulderCap.scale.set(0.95, 1.08, 0.92);
    shoulderCap.position.set(0, 0.0, 0);
    shoulderCap.castShadow = true;
    pivot.add(shoulderCap);

    // Continuous curved sleeve tube — zero elbow mannequin seam!
    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(sideSign * 0.036, -0.17, 0.008),
      new THREE.Vector3(sideSign * 0.044, -0.34, 0.042),
      new THREE.Vector3(sideSign * 0.04, -0.49, 0.066),
    ]);
    const sleeveGeo = track(new THREE.TubeGeometry(sleeveCurve, 26, 0.054, 18, false));

    // Gently taper sleeve radius from shoulder toward wrist cuff
    const sPos = sleeveGeo.attributes.position;
    const tempV = new THREE.Vector3();
    for (let i = 0; i < sPos.count; i++) {
      tempV.fromBufferAttribute(sPos, i);
      const t = Math.max(0, Math.min(1, -tempV.y / 0.49));
      const center = sleeveCurve.getPointAt(t);
      const taper = 1.18 - t * 0.34;
      tempV.sub(center).multiplyScalar(taper).add(center);
      sPos.setXYZ(i, tempV.x, tempV.y, tempV.z);
    }
    sleeveGeo.computeVertexNormals();

    const sleeve = new THREE.Mesh(sleeveGeo, suitMat);
    sleeve.castShadow = true;
    sleeve.receiveShadow = true;
    pivot.add(sleeve);

    // Crisp white shirt cuff peeking cleanly out of jacket sleeve
    const cuff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.036, 0.038, 18)), shirtMat);
    cuff.position.set(sideSign * 0.039, -0.498, 0.068);
    cuff.rotation.x = 0.16;
    pivot.add(cuff);

    // Soft sculpted relaxed stylized hand
    const handGroup = new THREE.Group();
    handGroup.position.set(sideSign * 0.042, -0.555, 0.078);
    handGroup.rotation.y = sideSign * 0.25;
    handGroup.rotation.z = sideSign * -0.14;
    handGroup.rotation.x = 0.14;

    const palm = new THREE.Mesh(track(new THREE.SphereGeometry(0.042, 18, 16)), skinMat);
    palm.scale.set(0.68, 1.18, 0.92);
    palm.castShadow = true;
    handGroup.add(palm);

    // Soft curled fingers cluster (smooth capsules)
    const fingerOffsets = [-0.02, -0.006, 0.008, 0.021];
    const fingerLengths = [0.048, 0.056, 0.052, 0.042];
    fingerOffsets.forEach((fz, fi) => {
      const f = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0095, fingerLengths[fi] * 0.55, 6, 10)), skinMat);
      f.position.set(sideSign * -0.008, -0.046 - fi * 0.001, fz);
      f.rotation.z = sideSign * -0.2;
      f.castShadow = true;
      handGroup.add(f);
    });

    // Relaxed thumb resting lightly forward
    const thumb = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0115, 0.032, 6, 10)), skinMat);
    thumb.position.set(sideSign * -0.018, -0.016, 0.036);
    thumb.rotation.x = 0.45;
    thumb.rotation.z = sideSign * -0.22;
    thumb.castShadow = true;
    handGroup.add(thumb);

    pivot.add(handGroup);
    return pivot;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  bodyGroup.add(leftArmPivot);
  bodyGroup.add(rightArmPivot);

  // ── Head, Face, Glasses & Grey Swept-Back Hair ──────────────────────────────
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.32, 0.008);
  bodyGroup.add(headGroup);

  // Smooth tapered neck emerging from crisp shirt collar
  const neckGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.072, -0.045),
        new THREE.Vector2(0.064, 0.01),
        new THREE.Vector2(0.058, 0.058),
        new THREE.Vector2(0.062, 0.095),
      ],
      24
    )
  );
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.castShadow = true;
  neck.receiveShadow = true;
  headGroup.add(neck);

  // Sculpted stylized human head profile (natural forehead, cheeks, tapered chin!)
  const headProfile = [
    new THREE.Vector2(0.0, 0.05),    // bottom chin center
    new THREE.Vector2(0.046, 0.058), // chin
    new THREE.Vector2(0.088, 0.095), // jawline
    new THREE.Vector2(0.114, 0.148), // soft cheeks
    new THREE.Vector2(0.118, 0.21),  // temples
    new THREE.Vector2(0.114, 0.268), // forehead
    new THREE.Vector2(0.092, 0.312), // upper skull
    new THREE.Vector2(0.048, 0.335), // crown
    new THREE.Vector2(0.0, 0.34),
  ];
  const skullGeo = track(new THREE.LatheGeometry(headProfile, 36));
  skullGeo.scale(0.95, 1.0, 1.02);
  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.castShadow = true;
  skull.receiveShadow = true;
  headGroup.add(skull);

  // Subtle sculpted ears
  [-1, 1].forEach((dir) => {
    const ear = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 16, 14)), skinMat);
    ear.scale.set(0.45, 1.12, 0.72);
    ear.position.set(dir * 0.112, 0.185, -0.008);
    ear.rotation.y = dir * -0.18;
    ear.castShadow = true;
    headGroup.add(ear);
  });

  // Soft stylized nose with rounded tip
  const noseBridge = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.011, 0.032, 6, 12)), skinMat);
  noseBridge.position.set(0, 0.175, 0.118);
  noseBridge.rotation.x = -0.22;
  headGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(track(new THREE.SphereGeometry(0.0155, 14, 12)), skinMat);
  noseTip.scale.set(1.08, 0.85, 0.92);
  noseTip.position.set(0, 0.155, 0.128);
  headGroup.add(noseTip);

  // Confident, slightly smug eyes + half-lidded upper eyelids
  const buildEye = (dir: number) => {
    const eye = new THREE.Group();
    eye.position.set(dir * 0.041, 0.194, 0.104);
    eye.rotation.y = dir * 0.14;

    const sclera = new THREE.Mesh(track(new THREE.SphereGeometry(0.0175, 16, 14)), scleraMat);
    sclera.scale.set(1.06, 0.88, 0.65);
    eye.add(sclera);

    const iris = new THREE.Mesh(track(new THREE.SphereGeometry(0.0108, 14, 12)), irisMat);
    iris.scale.set(1.0, 1.0, 0.45);
    iris.position.set(dir * -0.001, -0.001, 0.0095);
    eye.add(iris);

    const pupil = new THREE.Mesh(track(new THREE.SphereGeometry(0.006, 10, 10)), pupilMat);
    pupil.scale.set(1, 1, 0.35);
    pupil.position.set(dir * -0.001, -0.001, 0.0125);
    eye.add(pupil);

    // Dual lively eye catchlights
    const glint = new THREE.Mesh(track(new THREE.SphereGeometry(0.0028, 8, 8)), glintMat);
    glint.position.set(dir * -0.001 + 0.0035, 0.0035, 0.014);
    eye.add(glint);

    // Half-lidded upper eyelid for subtle confident smugness
    const lidGeo = track(new THREE.SphereGeometry(0.0188, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44));
    const lid = new THREE.Mesh(lidGeo, skinMat);
    lid.scale.set(1.08, 0.9, 0.72);
    lid.rotation.x = 0.25;
    lid.rotation.z = dir * -0.08;
    eye.add(lid);

    // Dark lash line rim
    const lash = new THREE.Mesh(track(new THREE.TorusGeometry(0.0165, 0.0022, 6, 16, Math.PI * 0.85)), browMat);
    lash.position.set(0, 0.003, 0.008);
    lash.rotation.z = Math.PI * 0.075;
    eye.add(lash);

    return { eye, lid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);
  headGroup.add(leftEye.eye);
  headGroup.add(rightEye.eye);

  // Asymmetric confident eyebrows (right brow slightly cocked!)
  const lBrowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, 0.226, 0.112),
    new THREE.Vector3(-0.044, 0.232, 0.106),
    new THREE.Vector3(-0.068, 0.225, 0.092),
  ]);
  const lBrow = new THREE.Mesh(track(new THREE.TubeGeometry(lBrowCurve, 12, 0.0052, 8, false)), browMat);
  headGroup.add(lBrow);

  const rBrowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.228, 0.112),
    new THREE.Vector3(0.045, 0.239, 0.105),
    new THREE.Vector3(0.069, 0.231, 0.091),
  ]);
  const rBrow = new THREE.Mesh(track(new THREE.TubeGeometry(rBrowCurve, 12, 0.0052, 8, false)), browMat);
  headGroup.add(rBrow);

  // Asymmetric confident smug smirk mouth!
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.025, 0.117, 0.106),
    new THREE.Vector3(-0.004, 0.114, 0.115),
    new THREE.Vector3(0.018, 0.118, 0.113),
    new THREE.Vector3(0.036, 0.128, 0.101),
  ]);
  const mouth = new THREE.Mesh(track(new THREE.TubeGeometry(mouthCurve, 18, 0.0038, 8, false)), lipMat);
  headGroup.add(mouth);

  // Subtle lower lip fullness hint under smirk
  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.014, 0.108, 0.108),
    new THREE.Vector3(0.004, 0.106, 0.114),
    new THREE.Vector3(0.022, 0.111, 0.109),
  ]);
  const lowerLip = new THREE.Mesh(track(new THREE.TubeGeometry(lowerLipCurve, 12, 0.0032, 8, false)), track(
    new THREE.MeshStandardMaterial({ color: 0xc28575, roughness: 0.62, metalness: 0.0 })
  ));
  headGroup.add(lowerLip);

  // ── Round Executive Glasses ─────────────────────────────────────────────────
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.194, 0.132);
  headGroup.add(glassesGroup);

  [-1, 1].forEach((dir) => {
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.032, 0.0036, 12, 32)), glassesFrameMat);
    rim.position.set(dir * 0.043, 0, 0);
    rim.rotation.y = dir * 0.11;
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.03, 24)), glassesLensMat);
    lens.position.set(dir * 0.043, 0, 0.0005);
    lens.rotation.y = dir * 0.11;
    lens.renderOrder = 5;
    glassesGroup.add(lens);

    // Temple arm sweeping neatly back to rest over ears
    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.074, 0.004, -0.004),
      new THREE.Vector3(dir * 0.11, 0.008, -0.062),
      new THREE.Vector3(dir * 0.115, 0.002, -0.128),
      new THREE.Vector3(dir * 0.109, -0.026, -0.152),
    ]);
    const temple = new THREE.Mesh(track(new THREE.TubeGeometry(templeCurve, 14, 0.0026, 6, false)), glassesFrameMat);
    glassesGroup.add(temple);
  });

  // Curved nose bridge joining round rims
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.013, 0.004, 0.002),
    new THREE.Vector3(0, 0.011, 0.006),
    new THREE.Vector3(0.013, 0.004, 0.002),
  ]);
  const bridge = new THREE.Mesh(track(new THREE.TubeGeometry(bridgeCurve, 10, 0.0028, 6, false)), glassesFrameMat);
  glassesGroup.add(bridge);

  // ── Grey Swept-Back Hair (Organic Sculpted Volume & Layers) ─────────────────
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);

  // Base cranial hair cap hugging the crown, sides, and nape smoothly
  const hairCapGeo = track(
    new THREE.SphereGeometry(0.123, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62)
  );
  hairCapGeo.scale(0.97, 1.04, 1.08);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.214, -0.016);
  hairCap.rotation.x = -0.34;
  hairCap.castShadow = true;
  hairGroup.add(hairCap);

  // Thick sculpted swept-back top quiff / wave sweeping smoothly up and back
  const mainSweepCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, 0.295, 0.088),
    new THREE.Vector3(-0.005, 0.342, 0.036),
    new THREE.Vector3(0.0, 0.345, -0.038),
    new THREE.Vector3(0.0, 0.292, -0.105),
    new THREE.Vector3(0.0, 0.19, -0.122),
  ]);
  const mainSweepGeo = track(new THREE.TubeGeometry(mainSweepCurve, 26, 0.068, 16, false));
  mainSweepGeo.scale(1.38, 0.72, 1.0);
  const mainSweep = new THREE.Mesh(mainSweepGeo, hairMat);
  mainSweep.castShadow = true;
  hairGroup.add(mainSweep);

  // Side-swept volume ridges creating authentic executive hairstyle silhouette
  [-1, 1].forEach((dir) => {
    const sideWave = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.052, 0.282, 0.072),
      new THREE.Vector3(dir * 0.092, 0.298, 0.02),
      new THREE.Vector3(dir * 0.108, 0.262, -0.048),
      new THREE.Vector3(dir * 0.088, 0.19, -0.102),
    ]);
    const sideWaveGeo = track(new THREE.TubeGeometry(sideWave, 18, 0.034, 12, false));
    sideWaveGeo.scale(0.82, 1.02, 1.0);
    const waveMesh = new THREE.Mesh(sideWaveGeo, hairMat);
    waveMesh.castShadow = true;
    hairGroup.add(waveMesh);

    // Sleek trimmed sideburns near ears
    const burn = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.015, 0.042, 6, 10)), hairMat);
    burn.position.set(dir * 0.108, 0.215, 0.016);
    burn.rotation.z = dir * -0.12;
    burn.rotation.x = 0.25;
    hairGroup.add(burn);
  });

  // Left-side subtle swept-part forehead lift (like the polished reference look)
  const partWave = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.078, 0.266, 0.078),
    new THREE.Vector3(-0.028, 0.308, 0.092),
    new THREE.Vector3(0.048, 0.312, 0.072),
    new THREE.Vector3(0.092, 0.285, 0.024),
  ]);
  const partMesh = new THREE.Mesh(
    track(new THREE.TubeGeometry(partWave, 18, 0.024, 10, false)),
    hairMat
  );
  partMesh.castShadow = true;
  hairGroup.add(partMesh);

  // Back nape hair taper so rear 3/4 view stays equally polished
  const nape = new THREE.Mesh(track(new THREE.SphereGeometry(0.105, 22, 16)), hairMat);
  nape.scale.set(0.95, 0.88, 0.72);
  nape.position.set(0, 0.175, -0.068);
  nape.castShadow = true;
  hairGroup.add(nape);

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    eyelidLeft: leftEye.lid,
    eyelidRight: rightEye.lid,
    floorRing,
    floorGlow,
    dispose,
  };
}
