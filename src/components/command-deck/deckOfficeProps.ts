import * as THREE from 'three';
import type { DeckZoneDefinition } from '../../packages/domains/commandDeck.ts';

export interface OfficeBuilderHandle {
  buildZoneInterior: (
    zone: DeckZoneDefinition,
    zoneGroup: THREE.Group,
    topY: number
  ) => void;
  buildWalkwayBridges: (scene: THREE.Scene) => void;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createOfficeBuilder(maxAnisotropy: number): OfficeBuilderHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const conveyorCrates: Array<{ mesh: THREE.Mesh; offset: number; minZ: number; maxZ: number }> = [];
  const zoneBeacons: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const bridgePulses: Array<{ mesh: THREE.Mesh; len: number; offset: number; speed: number; dir: number }> = [];

  const darkFrameMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a2538, roughness: 0.42, metalness: 0.65 })
  );
  const charcoalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.68, metalness: 0.25 })
  );
  const brushedSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.8 })
  );
  const warmOakMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.68, metalness: 0.05 })
  );
  const leatherMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2c2320, roughness: 0.56, metalness: 0.08 })
  );
  const potMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.12 })
  );
  const soilMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.92, metalness: 0.0 })
  );
  const leafMatA = track(
    new THREE.MeshStandardMaterial({ color: 0x1f7a4d, roughness: 0.64, metalness: 0.04 })
  );
  const leafMatB = track(
    new THREE.MeshStandardMaterial({ color: 0x2da368, roughness: 0.62, metalness: 0.04 })
  );
  const lampShadeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.4,
    })
  );
  const softboxMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const glassWallMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.12,
      metalness: 0.12,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Reusable small props
  const addPlant = (parent: THREE.Group, x: number, y: number, z: number, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);

    const pot = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.26, 0.2, 0.42, 12)),
      potMat
    );
    pot.position.y = 0.21;
    pot.castShadow = true;
    g.add(pot);

    const soil = new THREE.Mesh(track(new THREE.CylinderGeometry(0.23, 0.23, 0.04, 12)), soilMat);
    soil.position.y = 0.41;
    g.add(soil);

    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.045, 0.48, 8)), soilMat);
    stem.position.y = 0.62;
    g.add(stem);

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.16, 0.48, 6)),
        i % 2 === 0 ? leafMatA : leafMatB
      );
      frond.position.set(Math.cos(angle) * 0.14, 0.88 + (i % 2) * 0.12, Math.sin(angle) * 0.14);
      frond.rotation.z = -Math.cos(angle) * 0.62;
      frond.rotation.x = Math.sin(angle) * 0.62;
      frond.castShadow = true;
      g.add(frond);
    }
    parent.add(g);
  };

  const addBookshelf = (parent: THREE.Group, x: number, y: number, z: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 1.85, 0.36)), darkFrameMat);
    frame.position.y = 0.925;
    frame.castShadow = true;
    g.add(frame);

    const bookColors = [0x3b82f6, 0x14b8a6, 0xf59e0b, 0xa855f7, 0xef4444, 0xe2e8f0];
    for (let row = 0; row < 4; row++) {
      const shelfY = 0.28 + row * 0.42;
      const recess = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.38, 0.32, 0.32)),
        charcoalMat
      );
      recess.position.set(0, shelfY, 0.04);
      g.add(recess);

      for (let b = 0; b < 6; b++) {
        if ((row + b) % 5 === 3) continue;
        const color = bookColors[(row * 3 + b) % bookColors.length];
        const bMat = track(new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.04 }));
        const bh = 0.2 + ((row + b) % 3) * 0.035;
        const book = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, bh, 0.2)), bMat);
        book.position.set(-0.52 + b * 0.2, shelfY - 0.14 + bh / 2, 0.09);
        g.add(book);
      }
    }
    parent.add(g);
  };

  const addFloorLamp = (parent: THREE.Group, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 14)), brushedSteelMat);
    base.position.y = 0.025;
    g.add(base);
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.03, 1.55, 8)), brushedSteelMat);
    pole.position.y = 0.8;
    g.add(pole);
    const shade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.24, 0.28, 14)), lampShadeMat);
    shade.position.y = 1.62;
    g.add(shade);
    parent.add(g);
  };

  const addRug = (parent: THREE.Group, x: number, y: number, z: number, w: number, d: number, colorHex: string) => {
    const tex = track(
      makeTex(
        192,
        128,
        (ctx) => {
          ctx.fillStyle = colorHex;
          ctx.fillRect(0, 0, 192, 128);
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 6;
          ctx.strokeRect(10, 10, 172, 108);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 2;
          ctx.strokeRect(20, 20, 152, 88);
        },
        maxAnisotropy
      )
    );
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.94,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const rug = new THREE.Mesh(track(new THREE.PlaneGeometry(w, d)), mat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(x, y + 0.018, z);
    rug.receiveShadow = true;
    parent.add(rug);
  };

  const buildGantrySign = (zone: DeckZoneDefinition, parent: THREE.Group, x: number, y: number, z: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const accentMat = track(
      new THREE.MeshStandardMaterial({
        color: zone.accentNum,
        emissive: zone.accentNum,
        emissiveIntensity: 1.1,
        roughness: 0.28,
      })
    );

    const subtitle =
      zone.id === 'executive'
        ? 'COMMAND DECK'
        : zone.id === 'strategy'
          ? 'OPEN BULLPEN'
          : zone.id === 'editorial'
            ? 'CONTENT & CRM'
            : '& QA BAY';
    const title =
      zone.id === 'executive'
        ? 'LEADERSHIP'
        : zone.id === 'strategy'
          ? 'STRATEGY & GROWTH'
          : zone.id === 'editorial'
            ? 'EDITORIAL'
            : 'CREATIVE STUDIO';

    const tex = track(
      makeTex(
        512,
        128,
        (ctx) => {
          ctx.fillStyle = '#09101d';
          ctx.fillRect(0, 0, 512, 128);
          ctx.strokeStyle = zone.accentHex;
          ctx.lineWidth = 6;
          ctx.strokeRect(5, 5, 502, 118);
          ctx.fillStyle = zone.accentHex;
          ctx.fillRect(14, 18, 10, 92);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
          ctx.fillText(title, 42, 64);
          ctx.fillStyle = zone.accentHex;
          ctx.font = '600 22px system-ui, -apple-system, sans-serif';
          ctx.fillText(subtitle, 44, 98);
        },
        maxAnisotropy
      )
    );

    const panel = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.2, 1.05, 0.16)),
      darkFrameMat
    );
    panel.position.y = 0.55;
    panel.castShadow = true;
    g.add(panel);

    const face = new THREE.Mesh(
      track(new THREE.PlaneGeometry(4.0, 0.92)),
      track(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: 0xffffff,
          emissiveIntensity: 0.65,
          roughness: 0.4,
        })
      )
    );
    face.position.set(0, 0.55, 0.088);
    g.add(face);

    const backFace = face.clone();
    backFace.position.z = -0.088;
    backFace.rotation.y = Math.PI;
    g.add(backFace);

    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(4.26, 0.06, 0.2)), accentMat);
    bar.position.y = 1.09;
    g.add(bar);

    for (const sx of [-1.8, 1.8]) {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.55, 0.1)), brushedSteelMat);
      post.position.set(sx, -0.22, 0);
      g.add(post);
    }

    parent.add(g);
  };

  const buildCutawayGlassWall = (
    parent: THREE.Group,
    width: number,
    height: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    accentNum: number
  ) => {
    const wall = new THREE.Group();
    wall.position.set(x, y, z);
    wall.rotation.y = rotY;

    // Lower solid architectural wainscot
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(width, 0.52, 0.16)), darkFrameMat);
    base.position.y = 0.26;
    base.castShadow = true;
    base.receiveShadow = true;
    wall.add(base);

    // Glowing baseboard accent strip
    const accentMat = track(
      new THREE.MeshStandardMaterial({
        color: accentNum,
        emissive: accentNum,
        emissiveIntensity: 1.0,
        roughness: 0.3,
      })
    );
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(width, 0.05, 0.18)), accentMat);
    strip.position.y = 0.52;
    wall.add(strip);

    // Glass upper pane
    const glassH = height - 0.56;
    const glass = new THREE.Mesh(track(new THREE.PlaneGeometry(width - 0.12, glassH)), glassWallMat);
    glass.position.y = 0.56 + glassH / 2;
    wall.add(glass);

    // Vertical mullions & top rail
    const mullionCount = Math.max(2, Math.round(width / 2.2));
    for (let i = 0; i <= mullionCount; i++) {
      const mx = -width / 2 + (i / mullionCount) * width;
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, height, 0.12)), darkFrameMat);
      m.position.set(mx, height / 2, 0);
      wall.add(m);
    }
    const topRail = new THREE.Mesh(track(new THREE.BoxGeometry(width + 0.08, 0.09, 0.14)), darkFrameMat);
    topRail.position.y = height;
    wall.add(topRail);

    parent.add(wall);
  };

  const addWallBoard = (
    parent: THREE.Group,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    tex: THREE.CanvasTexture
  ) => {
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.08)), darkFrameMat);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    frame.castShadow = true;
    const screen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(w, h)),
      track(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: 0xffffff,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        })
      )
    );
    screen.position.z = 0.048;
    frame.add(screen);
    parent.add(frame);
  };

  const buildZoneInterior = (
    zone: DeckZoneDefinition,
    zoneGroup: THREE.Group,
    topY: number
  ) => {
    const [w, d] = zone.size;
    const wallH = 2.05;

    // Grounded under-deck architectural corner pillars giving solid multi-level 3D depth
    const underPillarGeo = track(new THREE.CylinderGeometry(0.22, 0.28, 0.26, 8));
    for (const px of [-w / 2 + 0.55, w / 2 - 0.55]) {
      for (const pz of [-d / 2 + 0.55, d / 2 - 0.55]) {
        const fp = new THREE.Mesh(underPillarGeo, darkFrameMat);
        fp.position.set(px, 0.13, pz);
        zoneGroup.add(fp);
      }
    }

    // Subtle floating rotating hologram diamond icon anchored over each bay
    const beaconMat = track(
      new THREE.MeshStandardMaterial({
        color: zone.accentNum,
        emissive: zone.accentNum,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.4,
      })
    );
    const beacon = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.2, 0)), beaconMat);
    const bx = zone.id === 'strategy' ? -w / 2 + 0.15 : zone.id === 'editorial' ? w / 2 - 0.15 : 0;
    const bz = zone.id === 'executive' ? -d / 2 + 0.12 : zone.id === 'creative' ? 0.35 : 0;
    beacon.position.set(bx, topY + wallH + 1.65, bz);
    zoneGroup.add(beacon);
    zoneBeacons.push({ mesh: beacon, baseY: topY + wallH + 1.65, phase: zone.number * 1.1 });

    // Overhead steel lighting truss framing the rear of Executive Command above the wall displays
    if (zone.id === 'executive') {
      const tz = -d / 2 + 0.45;
      const th = topY + 3.7;
      const span = w - 1.1;
      for (const tx of [-span / 2, span / 2]) {
        const upright = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 3.7, 0.14)), darkFrameMat);
        upright.position.set(tx, topY + 1.85, tz);
        upright.castShadow = true;
        zoneGroup.add(upright);
      }
      const topBeam = new THREE.Mesh(track(new THREE.BoxGeometry(span + 0.16, 0.12, 0.16)), brushedSteelMat);
      topBeam.position.set(0, th, tz);
      zoneGroup.add(topBeam);
      const lowerBeam = new THREE.Mesh(track(new THREE.BoxGeometry(span + 0.16, 0.08, 0.12)), darkFrameMat);
      lowerBeam.position.set(0, th - 0.22, tz);
      zoneGroup.add(lowerBeam);

      // Subtle glowing downlight spots along truss
      for (let i = -2; i <= 2; i++) {
        const fx = i * (span / 5.4);
        const lamp = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.28, 0.05, 0.16)),
          softboxMat
        );
        lamp.position.set(fx, th - 0.26, tz);
        zoneGroup.add(lamp);
      }
    }

    if (zone.id === 'executive') {
      // Back & left cutaway glass walls
      buildCutawayGlassWall(zoneGroup, w - 0.3, wallH, 0, topY, -d / 2 + 0.12, 0, zone.accentNum);
      buildCutawayGlassWall(zoneGroup, d * 0.55, wallH, -w / 2 + 0.12, topY, -d * 0.2, Math.PI / 2, zone.accentNum);
      buildGantrySign(zone, zoneGroup, 0, topY + wallH + 0.2, -d / 2 + 0.12, 0);

      // Executive wall KPI + global map display
      const execTex = track(
        makeTex(
          512,
          224,
          (ctx) => {
            ctx.fillStyle = '#071225';
            ctx.fillRect(0, 0, 512, 224);
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 4;
            ctx.strokeRect(4, 4, 504, 216);
            ctx.fillStyle = '#93c5fd';
            ctx.font = 'bold 20px system-ui, sans-serif';
            ctx.fillText('EXECUTIVE BRIEFING · LIVE KPI', 24, 34);
            // KPI cards
            const kpis = [
              ['MISSIONS', '08', '#3b82f6'],
              ['TEAM', '11/11', '#14b8a6'],
              ['VELOCITY', '+34%', '#10b981'],
            ];
            kpis.forEach(([label, val, col], i) => {
              ctx.fillStyle = 'rgba(30,58,138,0.4)';
              ctx.fillRect(24 + i * 158, 52, 146, 62);
              ctx.fillStyle = '#94a3b8';
              ctx.font = '14px system-ui, sans-serif';
              ctx.fillText(label, 36 + i * 158, 76);
              ctx.fillStyle = col;
              ctx.font = 'bold 26px system-ui, sans-serif';
              ctx.fillText(val, 36 + i * 158, 105);
            });
            // Trend line
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(28, 188);
            ctx.lineTo(120, 162);
            ctx.lineTo(220, 174);
            ctx.lineTo(320, 138);
            ctx.lineTo(468, 148);
            ctx.stroke();
          },
          maxAnisotropy
        )
      );
      addWallBoard(zoneGroup, 3.6, 1.4, 0, topY + 1.25, -d / 2 + 0.28, 0, execTex);

      addRug(zoneGroup, 0, topY, 0.2, 6.2, 4.2, '#132238');
      addBookshelf(zoneGroup, -4.1, topY, -2.95, 0);
      addBookshelf(zoneGroup, 4.1, topY, -2.95, 0);
      addPlant(zoneGroup, -4.75, topY, 2.7, 1.05);
      addPlant(zoneGroup, 4.75, topY, 2.7, 1.05);

      // Rolling Knowledge Archive Cart beside Knowledge Manager
      const cart = new THREE.Group();
      cart.position.set(4.35, topY, 1.3);
      cart.rotation.y = -0.45;
      const shelfTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.06, 0.54)), brushedSteelMat);
      shelfTop.position.y = 0.72;
      const shelfMid = shelfTop.clone();
      shelfMid.position.y = 0.34;
      cart.add(shelfTop, shelfMid);
      for (const lx of [-0.4, 0.4]) {
        for (const lz of [-0.22, 0.22]) {
          const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.76, 6)), brushedSteelMat);
          post.position.set(lx, 0.38, lz);
          cart.add(post);
        }
      }
      const trayMat = track(new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x3b82f6, emissiveIntensity: 0.45, roughness: 0.3 }));
      const tray = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.14, 0.38)), trayMat);
      tray.position.y = 0.82;
      cart.add(tray);
      zoneGroup.add(cart);
    }

    if (zone.id === 'strategy') {
      buildCutawayGlassWall(zoneGroup, d - 0.3, wallH, -w / 2 + 0.12, topY, 0, Math.PI / 2, zone.accentNum);
      buildCutawayGlassWall(zoneGroup, w * 0.75, wallH, -w * 0.1, topY, -d / 2 + 0.12, 0, zone.accentNum);
      buildGantrySign(zone, zoneGroup, -w / 2 + 0.15, topY + wallH + 0.2, 0, Math.PI / 2);

      // Market Research & Sticky-note Strategy Wall Board
      const stratTex = track(
        makeTex(
          512,
          256,
          (ctx) => {
            ctx.fillStyle = '#071b20';
            ctx.fillRect(0, 0, 512, 256);
            ctx.strokeStyle = '#14b8a6';
            ctx.lineWidth = 5;
            ctx.strokeRect(4, 4, 504, 248);
            ctx.fillStyle = '#5eead4';
            ctx.font = 'bold 20px system-ui, sans-serif';
            ctx.fillText('MARKET INTELLIGENCE & BRAND MAP', 24, 34);
            // World blobs
            ctx.fillStyle = 'rgba(20,184,166,0.35)';
            ctx.beginPath();
            ctx.ellipse(110, 130, 58, 42, 0.2, 0, Math.PI * 2);
            ctx.ellipse(250, 118, 48, 52, -0.1, 0, Math.PI * 2);
            ctx.fill();
            // Sticky notes
            const notes = [
              [338, 60, '#fbbf24'],
              [412, 60, '#38bdf8'],
              [338, 132, '#f472b6'],
              [412, 132, '#34d399'],
            ] as const;
            notes.forEach(([nx, ny, nc]) => {
              ctx.fillStyle = nc;
              ctx.fillRect(nx, ny, 58, 56);
            });
          },
          maxAnisotropy
        )
      );
      addWallBoard(zoneGroup, 3.2, 1.45, -w / 2 + 0.28, topY + 1.28, -0.3, Math.PI / 2, stratTex);

      addRug(zoneGroup, 0.4, topY, 0.2, 4.4, 5.8, '#0f2629');
      addBookshelf(zoneGroup, -1.6, topY, -3.75, 0);
      addPlant(zoneGroup, 2.9, topY, -3.55, 0.95);
      addPlant(zoneGroup, -2.95, topY, 3.45, 0.9);
      addFloorLamp(zoneGroup, -2.8, topY, -3.4);
    }

    if (zone.id === 'editorial') {
      buildCutawayGlassWall(zoneGroup, d - 0.3, wallH, w / 2 - 0.12, topY, 0, -Math.PI / 2, zone.accentNum);
      buildCutawayGlassWall(zoneGroup, w * 0.75, wallH, w * 0.1, topY, -d / 2 + 0.12, 0, zone.accentNum);
      buildGantrySign(zone, zoneGroup, w / 2 - 0.15, topY + wallH + 0.2, 0, -Math.PI / 2);

      // Editorial Calendar Board
      const edTex = track(
        makeTex(
          512,
          256,
          (ctx) => {
            ctx.fillStyle = '#1f1608';
            ctx.fillRect(0, 0, 512, 256);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 5;
            ctx.strokeRect(4, 4, 504, 248);
            ctx.fillStyle = '#fcd34d';
            ctx.font = 'bold 20px system-ui, sans-serif';
            ctx.fillText('EDITORIAL CALENDAR · CAMPAIGNS', 24, 34);
            for (let r = 0; r < 3; r++) {
              for (let c = 0; c < 4; c++) {
                ctx.fillStyle = (r + c) % 3 === 0 ? '#f59e0b' : 'rgba(245,158,11,0.22)';
                ctx.fillRect(28 + c * 116, 56 + r * 58, 102, 46);
              }
            }
          },
          maxAnisotropy
        )
      );
      addWallBoard(zoneGroup, 3.2, 1.45, w / 2 - 0.28, topY + 1.28, -0.3, -Math.PI / 2, edTex);

      addRug(zoneGroup, -0.3, topY, 0.2, 4.4, 5.8, '#261e12');
      // Lounge brainstorm sofa + low oak coffee table
      const sofa = new THREE.Group();
      sofa.position.set(1.5, topY, -3.55);
      const seat = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.38, 0.78)), leatherMat);
      seat.position.y = 0.22;
      seat.castShadow = true;
      const back = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.62, 0.18)), leatherMat);
      back.position.set(0, 0.56, -0.32);
      sofa.add(seat, back);
      zoneGroup.add(sofa);

      const coffee = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.08, 0.56)), warmOakMat);
      coffee.position.set(1.5, topY + 0.32, -2.55);
      coffee.castShadow = true;
      zoneGroup.add(coffee);

      // Mail sorting cubby rack behind Email Specialist
      const cubby = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 1.45, 0.38)), warmOakMat);
      cubby.position.set(2.95, topY + 0.725, 2.5);
      cubby.rotation.y = -Math.PI / 2;
      cubby.castShadow = true;
      zoneGroup.add(cubby);

      addFloorLamp(zoneGroup, 2.9, topY, -3.45);
      addPlant(zoneGroup, -2.9, topY, -3.5, 0.95);
      addPlant(zoneGroup, 2.9, topY, 3.6, 0.9);
    }

    if (zone.id === 'creative') {
      // Back & flanking half cutaway frames keeping camera view wide open
      buildCutawayGlassWall(zoneGroup, w * 0.42, wallH, -w * 0.27, topY, d / 2 - 0.12, Math.PI, 0xa855f7);
      buildCutawayGlassWall(zoneGroup, d * 0.72, wallH, -w / 2 + 0.12, topY, 0.35, Math.PI / 2, 0xa855f7);
      buildGantrySign(zone, zoneGroup, -w / 2 + 0.15, topY + wallH + 0.2, 0.35, Math.PI / 2);

      // Creative Moodboard & Storyboard Gallery Wall
      const moodTex = track(
        makeTex(
          512,
          256,
          (ctx) => {
            ctx.fillStyle = '#151025';
            ctx.fillRect(0, 0, 512, 256);
            ctx.strokeStyle = '#a855f7';
            ctx.lineWidth = 5;
            ctx.strokeRect(4, 4, 504, 248);
            ctx.fillStyle = '#e9d5ff';
            ctx.font = 'bold 20px system-ui, sans-serif';
            ctx.fillText('STORYBOARD & VISUAL SYSTEM', 24, 34);
            const panels = ['#7c3aed', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4'];
            panels.forEach((col, i) => {
              const rx = 24 + (i % 3) * 158;
              const ry = 54 + Math.floor(i / 3) * 92;
              ctx.fillStyle = col;
              ctx.fillRect(rx, ry, 142, 76);
              ctx.fillStyle = 'rgba(255,255,255,0.28)';
              ctx.fillRect(rx + 12, ry + 14, 70, 12);
            });
          },
          maxAnisotropy
        )
      );
      addWallBoard(zoneGroup, 3.0, 1.4, -w / 2 + 0.28, topY + 1.25, 0.35, Math.PI / 2, moodTex);

      addRug(zoneGroup, 0, topY, 0.2, 8.2, 4.4, '#1b162b');

      // Studio Softbox Light Stands flanking Video Producer
      for (const sx of [-1.25, 1.55]) {
        const stand = new THREE.Group();
        stand.position.set(sx, topY, 1.85);
        const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.03, 1.95, 8)), brushedSteelMat);
        pole.position.y = 0.98;
        stand.add(pole);
        const box = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.44, 0.14)), darkFrameMat);
        box.position.set(0, 1.95, -0.04);
        box.rotation.x = 0.25;
        box.rotation.y = sx < 0 ? 0.45 : -0.45;
        stand.add(box);
        const diffuser = new THREE.Mesh(track(new THREE.PlaneGeometry(0.54, 0.36)), softboxMat);
        diffuser.position.z = 0.075;
        box.add(diffuser);
        zoneGroup.add(stand);
      }

      // Colorful studio painting easel beside Graphic Designer
      const easel = new THREE.Group();
      easel.position.set(-4.6, topY, -1.6);
      easel.rotation.y = 0.55;
      const canvasTex = track(
        makeTex(
          160,
          192,
          (ctx) => {
            ctx.fillStyle = '#fefce8';
            ctx.fillRect(0, 0, 160, 192);
            ctx.fillStyle = '#a855f7';
            ctx.beginPath();
            ctx.arc(54, 68, 42, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(108, 120, 44, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#06b6d4';
            ctx.fillRect(24, 128, 72, 34);
          },
          maxAnisotropy
        )
      );
      const canvasMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.84, 1.0, 0.05)),
        track(new THREE.MeshStandardMaterial({ map: canvasTex, roughness: 0.65 }))
      );
      canvasMesh.position.y = 1.2;
      canvasMesh.rotation.x = -0.14;
      easel.add(canvasMesh);
      for (const ex of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6)), warmOakMat);
        leg.position.set(ex, 0.72, 0.04);
        easel.add(leg);
      }
      zoneGroup.add(easel);

      // Motorized QA Deliverable Conveyor Belt beside QA Director
      const beltLen = 4.6;
      const beltFrame = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.76, 0.16, beltLen)),
        darkFrameMat
      );
      beltFrame.position.set(4.55, topY + 0.08, 0.05);
      beltFrame.castShadow = true;
      beltFrame.receiveShadow = true;
      zoneGroup.add(beltFrame);

      const beltSurface = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.56, 0.04, beltLen - 0.16)),
        charcoalMat
      );
      beltSurface.position.set(4.55, topY + 0.175, 0.05);
      zoneGroup.add(beltSurface);

      const railGlowMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x10b981,
          emissiveIntensity: 1.25,
          roughness: 0.25,
        })
      );
      for (const rx of [-0.36, 0.36]) {
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.07, beltLen)), railGlowMat);
        rail.position.set(4.55 + rx, topY + 0.19, 0.05);
        zoneGroup.add(rail);
      }

      const cratePalette = [0xa855f7, 0x10b981, 0xf59e0b, 0x3b82f6];
      for (let i = 0; i < 4; i++) {
        const cColor = cratePalette[i % cratePalette.length];
        const cMat = track(
          new THREE.MeshStandardMaterial({
            color: cColor,
            emissive: cColor,
            emissiveIntensity: 0.48,
            roughness: 0.35,
            metalness: 0.15,
          })
        );
        const crate = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.34, 0.42)), cMat);
        crate.position.set(4.55, topY + 0.365, -1.8 + i * 1.15);
        crate.castShadow = true;
        zoneGroup.add(crate);
        conveyorCrates.push({ mesh: crate, offset: i / 4, minZ: -1.9, maxZ: 2.0 });
      }

      addPlant(zoneGroup, -4.8, topY, 2.55, 0.95);
      addPlant(zoneGroup, 4.85, topY, 2.55, 0.95);
    }
  };

  // Sleek illuminated architectural walkway bridges linking the 4 zones
  const buildWalkwayBridges = (scene: THREE.Scene) => {
    const bridges: Array<{
      from: [number, number, number];
      to: [number, number, number];
      color: number;
    }> = [
      { from: [-4.5, 0.46, -1.6], to: [-2.4, 0.56, -2.5], color: 0x14b8a6 },
      { from: [4.5, 0.46, -1.6], to: [2.4, 0.56, -2.5], color: 0xf59e0b },
      { from: [0, 0.5, 3.0], to: [0, 0.56, -1.0], color: 0x3b82f6 },
      { from: [-4.6, 0.46, 3.3], to: [-2.8, 0.5, 4.4], color: 0x22d3ee },
      { from: [4.6, 0.46, 3.3], to: [2.8, 0.5, 4.4], color: 0xa855f7 },
    ];

    const bridgeMat = track(
      new THREE.MeshStandardMaterial({ color: 0x1d2b42, roughness: 0.56, metalness: 0.36 })
    );
    const pulseGeo = track(new THREE.BoxGeometry(0.18, 0.03, 0.42));

    bridges.forEach((b, bIdx) => {
      const a = new THREE.Vector3(...b.from);
      const z = new THREE.Vector3(...b.to);
      const mid = a.clone().lerp(z, 0.5);
      const dir = z.clone().sub(a);
      const len = dir.length();
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        dir.clone().normalize()
      );

      const group = new THREE.Group();
      group.position.copy(mid);
      group.quaternion.copy(quat);

      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.1, len + 0.6)), bridgeMat);
      deck.receiveShadow = true;
      deck.castShadow = true;
      group.add(deck);

      const railMat = track(
        new THREE.MeshStandardMaterial({
          color: b.color,
          emissive: b.color,
          emissiveIntensity: 1.45,
          roughness: 0.25,
        })
      );
      for (const side of [-0.62, 0.62]) {
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.085, len + 0.6)), railMat);
        rail.position.set(side, 0.08, 0);
        group.add(rail);
      }

      // Animated light pulses racing down the center of each walkway bridge
      const pulseMat = track(
        new THREE.MeshBasicMaterial({
          color: b.color,
          transparent: true,
          opacity: 0.78,
        })
      );
      for (let p = 0; p < 2; p++) {
        const pulse = new THREE.Mesh(pulseGeo, pulseMat);
        pulse.position.set(0, 0.068, 0);
        group.add(pulse);
        bridgePulses.push({
          mesh: pulse,
          len: len + 0.1,
          offset: p * 0.5 + bIdx * 0.17,
          speed: 0.42 + (bIdx % 2) * 0.14,
          dir: bIdx % 2 === 0 ? 1 : -1,
        });
      }

      scene.add(group);
    });
  };

  const update = (elapsed: number, delta: number) => {
    for (const c of conveyorCrates) {
      const u = (elapsed * 0.22 + c.offset) % 1;
      c.mesh.position.z = c.minZ + u * (c.maxZ - c.minZ);
      c.mesh.rotation.y = Math.sin(elapsed * 1.4 + c.offset * 6) * 0.06;
    }
    for (const b of zoneBeacons) {
      b.mesh.position.y = b.baseY + Math.sin(elapsed * 2.1 + b.phase) * 0.12;
      b.mesh.rotation.y += delta * 1.65;
    }
    for (const p of bridgePulses) {
      const u = (elapsed * p.speed + p.offset) % 1;
      const t = p.dir > 0 ? u : 1 - u;
      p.mesh.position.z = (t - 0.5) * p.len;
    }
  };

  return {
    buildZoneInterior,
    buildWalkwayBridges,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
