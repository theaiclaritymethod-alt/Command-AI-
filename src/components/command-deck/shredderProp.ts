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
  setPaperTexture: (tex: THREE.CanvasTexture) => void;
  update: (progress: number, elapsed: number, active: boolean) => void;
  dispose: () => void;
}

export function createShredderAssembly(
  accentHex: string,
  options?: { maxAnisotropy?: number }
): ShredderAssembly {
  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const ownedDisposables: Array<{ dispose: () => void }> = [];
  let ownedPaperTex: THREE.CanvasTexture | null = null;

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    ownedDisposables.push(obj);
    return obj;
  };

  // Materials with distinct PBR roughness/metalness contrast
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2433,
      roughness: 0.62,
      metalness: 0.22,
    })
  );
  const lidMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa9bc,
      roughness: 0.24,
      metalness: 0.85,
    })
  );
  const throatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x05080f,
      roughness: 0.9,
      metalness: 0.1,
    })
  );
  const bladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbe6f4,
      roughness: 0.18,
      metalness: 0.95,
    })
  );
  const accentTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.55,
    })
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9ec5eb,
      transparent: true,
      opacity: 0.28,
      roughness: 0.12,
      metalness: 0.15,
      depthWrite: false,
    })
  );
  const ledMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
    })
  );
  const moundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f1e8,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const stripWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8f6f0,
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const stripRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  // 1. Rubber feet grounded at y = 0
  const footGeo = track(new THREE.CylinderGeometry(0.055, 0.06, 0.04, 12));
  const footMat = track(new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.95 }));
  [
    [-0.27, -0.17],
    [0.27, -0.17],
    [-0.27, 0.17],
    [0.27, 0.17],
  ].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(fx, 0.02, fz);
    group.add(foot);
  });

  // 2. Main lower cabinet housing (hollow front window created with recessed side/back panels)
  const basePlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.06, 0.48)), bodyMat);
  basePlate.position.set(0, 0.07, 0);
  group.add(basePlate);

  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.76, 0.06)), bodyMat);
  backWall.position.set(0, 0.46, -0.21);
  group.add(backWall);

  const sideGeo = track(new THREE.BoxGeometry(0.06, 0.76, 0.48));
  [-0.32, 0.32].forEach((sx) => {
    const side = new THREE.Mesh(sideGeo, bodyMat);
    side.position.set(sx, 0.46, 0);
    group.add(side);
  });

  // Front lower bezel & top bezel framing clear collection bin window
  const frontLow = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.14, 0.05)), bodyMat);
  frontLow.position.set(0, 0.15, 0.215);
  group.add(frontLow);

  const frontHigh = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.14, 0.05)), bodyMat);
  frontHigh.position.set(0, 0.77, 0.215);
  group.add(frontHigh);

  // Department accent stripe across lower front
  const trim = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.026, 0.02)), accentTrimMat);
  trim.position.set(0, 0.19, 0.244);
  group.add(trim);

  // Clear bin window pane
  const windowPane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.58, 0.49)), glassMat);
  windowPane.position.set(0, 0.46, 0.22);
  windowPane.renderOrder = 4;
  group.add(windowPane);

  // Accumulating shredded paper mound inside the bin
  const moundGeo = track(new THREE.BoxGeometry(0.54, 0.44, 0.34));
  const mound = new THREE.Mesh(moundGeo, moundMat);
  mound.position.set(0, 0.11, 0.02);
  mound.scale.set(1, 0.05, 1);
  group.add(mound);

  // 3. Brushed steel shredder head assembly
  const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.74, 0.17, 0.52)), lidMat);
  head.position.set(0, 0.92, 0);
  group.add(head);

  // Dark recessed feed throat slot
  const throat = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.035, 0.065)), throatMat);
  throat.position.set(0, 1.0, 0.02);
  group.add(throat);

  // Angled paper intake guide lips
  const lipGeo = track(new THREE.BoxGeometry(0.56, 0.022, 0.08));
  const frontLip = new THREE.Mesh(lipGeo, lidMat);
  frontLip.position.set(0, 1.015, 0.085);
  frontLip.rotation.x = 0.38;
  group.add(frontLip);

  const backLip = new THREE.Mesh(lipGeo, lidMat);
  backLip.position.set(0, 1.015, -0.045);
  backLip.rotation.x = -0.38;
  group.add(backLip);

  // Rotating cutter teeth cylinder visible inside throat
  const bladeBar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.028, 0.028, 0.52, 8)),
    bladeMat
  );
  bladeBar.rotation.z = Math.PI / 2;
  bladeBar.position.set(0, 0.985, 0.02);
  group.add(bladeBar);

  // Status LED indicator on front corner of head
  const led = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.028, 0.02)), ledMat);
  led.position.set(0.24, 0.925, 0.265);
  group.add(led);

  // Power badge plate on left front of head
  const badgePlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.034, 0.012)), throatMat);
  badgePlate.position.set(-0.2, 0.925, 0.264);
  group.add(badgePlate);

  // 4. Document sheet fed downward into the shredder slot
  const paperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const paperGeo = track(new THREE.PlaneGeometry(0.42, 0.56));
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.position.set(0, 1.36, 0.02);
  paper.visible = false;
  group.add(paper);

  // 5. Pool of fluttering shredded paper strips falling inside bin window
  const stripGeo = track(new THREE.BoxGeometry(0.024, 0.14, 0.006));
  const strips: ShredStripState[] = [];
  for (let i = 0; i < 28; i++) {
    const isRed = i % 5 === 1;
    const mesh = new THREE.Mesh(stripGeo, isRed ? stripRedMat : stripWhiteMat);
    const startX = -0.22 + ((i * 37) % 100) / 100 * 0.44;
    mesh.position.set(startX, 0.72, 0.04 + ((i * 19) % 100) / 100 * 0.12);
    mesh.visible = false;
    group.add(mesh);
    strips.push({
      mesh,
      speedY: 0.95 + ((i * 29) % 100) / 100 * 0.95,
      driftX: (((i * 53) % 100) / 100 - 0.5) * 0.26,
      driftZ: (((i * 41) % 100) / 100 - 0.5) * 0.1,
      spinX: 3.5 + ((i * 17) % 100) / 100 * 5,
      spinZ: 2.5 + ((i * 23) % 100) / 100 * 4,
      phase: (i / 28) * 1.4,
      startX,
    });
  }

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
      ledMat.color.setHex(0x22c55e);
      group.rotation.z = 0;
      mound.scale.y = 0.06;
      strips.forEach((s) => {
        s.mesh.visible = false;
      });
      return;
    }

    const p = Math.max(0, Math.min(1, progress));
    const isFeeding = p > 0.1 && p < 0.88;

    // LED shifts bright amber/red while shredding, back to green when cleared
    ledMat.color.setHex(isFeeding ? 0xef4444 : p >= 0.88 ? 0x22c55e : 0xf59e0b);

    // Subtle mechanical vibration while teeth eat the paper
    group.rotation.z = isFeeding ? Math.sin(elapsed * 48) * 0.014 : 0;
    if (isFeeding) {
      bladeBar.rotation.x += 0.45;
    }

    // Feed sheet smoothly from raised in front of worker down through the slot
    if (p < 0.86) {
      paper.visible = true;
      if (p < 0.18) {
        // Hold sheet poised right above the throat
        const lift = p / 0.18;
        paper.scale.set(1, 1, 1);
        paper.position.set(0, 1.48 - lift * 0.18, 0.02);
        paper.rotation.x = 0.18 * (1 - lift);
        paper.rotation.z = Math.sin(elapsed * 3) * 0.025;
      } else {
        // Shrink vertically around bottom edge so paper cleanly disappears inside slot
        const feedT = (p - 0.18) / 0.68;
        const remain = Math.max(0.02, 1 - feedT);
        paper.scale.set(1, remain, 1);
        paper.position.set(
          Math.sin(elapsed * 32) * 0.008,
          1.01 + (0.56 * remain) / 2,
          0.02
        );
        paper.rotation.x = 0;
        paper.rotation.z = Math.sin(elapsed * 26) * 0.018;
      }
    } else {
      paper.visible = false;
    }

    // Rain fluttering shredded confetti strips inside the bin window
    strips.forEach((s) => {
      if (p < 0.22) {
        s.mesh.visible = false;
        return;
      }
      const localCycle = ((p - 0.22) * 3.4 + s.phase) % 1;
      if (p > 0.9 && localCycle < 0.15) {
        s.mesh.visible = false;
        return;
      }
      s.mesh.visible = true;
      s.mesh.position.x = s.startX + Math.sin(elapsed * 5 + s.phase * 6) * 0.05 + s.driftX * localCycle * 0.4;
      s.mesh.position.y = 0.78 - localCycle * 0.54 * (0.75 + s.speedY * 0.2);
      s.mesh.position.z = 0.06 + s.driftZ * localCycle;
      s.mesh.rotation.x = elapsed * s.spinX + s.phase;
      s.mesh.rotation.z = Math.sin(elapsed * s.spinZ + s.phase) * 0.7;
    });

    // Mound of shredded strips visibly grows inside the transparent bin window
    const fill = Math.max(0.06, Math.min(1, (p - 0.18) / 0.72));
    mound.scale.y = fill;
    mound.position.y = 0.1 + (0.44 * fill) / 2;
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
    setPaperTexture,
    update,
    dispose,
  };
}
