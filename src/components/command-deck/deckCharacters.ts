import * as THREE from 'three';

export interface StyledWorkerRigParts {
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export interface CharacterAssetLibrary {
  buildWorker: (
    roleKey: string,
    opts: { isStanding: boolean; scale?: number; includeHeldProps?: boolean }
  ) => StyledWorkerRigParts;
  dispose: () => void;
}

interface RoleStyleSpec {
  skin: number;
  hairColor: number;
  hairStyle: 'wavy_long' | 'short_dark' | 'short_parted' | 'cap_short';
  shirt: number;
  outer?: number;
  outerStyle: 'long_coat' | 'vest' | 'blazer' | 'field_jacket' | 'apron' | 'zip_jacket' | 'none';
  pants: number;
  boots: number;
  belt: number;
  trim?: number;
  accent: number;
  capColor?: number;
  scarfColor?: number;
  hasBeard?: boolean;
  hasHeadset?: boolean;
  hasGlasses?: boolean;
  hasMessengerBag?: boolean;
  hasMailSatchel?: boolean;
  hasRibbonBadge?: boolean;
  hasCompassBadge?: boolean;
  hasSeoPatch?: boolean;
  hasShieldBadge?: boolean;
}

const ROLE_STYLES: Record<string, RoleStyleSpec> = {
  executive_director: {
    skin: 0xf1c7a4,
    hairColor: 0x3b2619,
    hairStyle: 'wavy_long',
    shirt: 0x1a2230,
    outer: 0x162b49,
    outerStyle: 'long_coat',
    pants: 0x16202e,
    boots: 0x11161f,
    belt: 0x241d18,
    trim: 0xd9a441,
    accent: 0x3b82f6,
    hasHeadset: true,
  },
  project_manager: {
    skin: 0xe6b28c,
    hairColor: 0x231d19,
    hairStyle: 'short_dark',
    shirt: 0x2d6699,
    outer: 0x6b5c3e,
    outerStyle: 'vest',
    pants: 0x222c3a,
    boots: 0x1c1714,
    belt: 0x3a2a1d,
    trim: 0x3b82f6,
    accent: 0x60a5fa,
  },
  knowledge_manager: {
    skin: 0xf0c6a2,
    hairColor: 0x4b301f,
    hairStyle: 'wavy_long',
    shirt: 0x1d2636,
    outer: 0x2f6096,
    outerStyle: 'blazer',
    pants: 0x202a38,
    boots: 0x18191e,
    belt: 0x2b211a,
    trim: 0xe5b13a,
    accent: 0x818cf8,
    hasRibbonBadge: true,
  },
  research_director: {
    skin: 0xe5b189,
    hairColor: 0x1f1a16,
    hairStyle: 'short_dark',
    shirt: 0x252b30,
    outer: 0x6a5a3a,
    outerStyle: 'field_jacket',
    pants: 0x2c342e,
    boots: 0x281e16,
    belt: 0x3c2c1f,
    trim: 0x3b82f6,
    accent: 0x14b8a6,
  },
  brand_strategist: {
    skin: 0xe6b086,
    hairColor: 0x211b17,
    hairStyle: 'short_dark',
    shirt: 0x1f2833,
    outer: 0x2c5c88,
    outerStyle: 'field_jacket',
    pants: 0x202a38,
    boots: 0x221b16,
    belt: 0x3d2a1c,
    scarfColor: 0xe07a22,
    trim: 0xe5b13a,
    accent: 0x06b6d4,
    hasCompassBadge: true,
  },
  copy_chief: {
    skin: 0xebb995,
    hairColor: 0x251f1b,
    hairStyle: 'short_parted',
    shirt: 0x5c82aa,
    outer: 0x3c4754,
    outerStyle: 'vest',
    pants: 0x232d3b,
    boots: 0x2a1f16,
    belt: 0x453020,
    accent: 0xf59e0b,
    hasMessengerBag: true,
  },
  seo_specialist: {
    skin: 0xdca075,
    hairColor: 0x1d1814,
    hairStyle: 'cap_short',
    capColor: 0x765e41,
    shirt: 0x262a2e,
    outer: 0x7d613f,
    outerStyle: 'field_jacket',
    pants: 0x2c3035,
    boots: 0x231b15,
    belt: 0x3b2c1d,
    trim: 0xfbbf24,
    accent: 0x2dd4bf,
    hasBeard: true,
    hasSeoPatch: true,
  },
  email_specialist: {
    skin: 0xedc09c,
    hairColor: 0x261f1a,
    hairStyle: 'cap_short',
    capColor: 0x2c4b6e,
    shirt: 0x9aa4ae,
    outer: 0x3d638a,
    outerStyle: 'zip_jacket',
    pants: 0x263140,
    boots: 0x241d17,
    belt: 0x3f2d1f,
    accent: 0xf97316,
    hasMailSatchel: true,
  },
  graphic_designer: {
    skin: 0xf1c7a4,
    hairColor: 0x462d1e,
    hairStyle: 'wavy_long',
    shirt: 0x7b3ca3,
    outer: 0x315a82,
    outerStyle: 'apron',
    pants: 0x233347,
    boots: 0x241d18,
    belt: 0x3d2e24,
    accent: 0xa855f7,
  },
  video_producer: {
    skin: 0xe3ad82,
    hairColor: 0x1e1a16,
    hairStyle: 'cap_short',
    capColor: 0x323a42,
    shirt: 0x25282c,
    outer: 0x40443c,
    outerStyle: 'field_jacket',
    pants: 0x212428,
    boots: 0x18181b,
    belt: 0x2a241e,
    accent: 0x8b5cf6,
  },
  qa_director: {
    skin: 0xe9b790,
    hairColor: 0x211b17,
    hairStyle: 'short_parted',
    shirt: 0x20242c,
    outer: 0x6a3c9c,
    outerStyle: 'zip_jacket',
    pants: 0x232732,
    boots: 0x19181d,
    belt: 0x2f251e,
    trim: 0xe5b13a,
    accent: 0x10b981,
    hasGlasses: true,
    hasShieldBadge: true,
  },
};

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCharacterAssetLibrary(): CharacterAssetLibrary {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const matCache = new Map<string, THREE.Material>();
  const getStdMat = (
    color: number,
    roughness = 0.62,
    metalness = 0.08,
    emissive = 0x000000,
    emissiveIntensity = 0
  ): THREE.MeshStandardMaterial => {
    const key = `${color}-${roughness}-${metalness}-${emissive}-${emissiveIntensity}`;
    let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      m = track(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          emissive,
          emissiveIntensity,
        })
      );
      matCache.set(key, m);
    }
    return m;
  };

  // Shared geometry primitives
  const legGeo = track(new THREE.CapsuleGeometry(0.072, 0.28, 4, 8));
  const bootGeo = track(new THREE.BoxGeometry(0.13, 0.09, 0.2));
  const torsoGeo = track(new THREE.CapsuleGeometry(0.175, 0.34, 6, 12));
  const outerBoxGeo = track(new THREE.BoxGeometry(0.39, 0.44, 0.26));
  const coatSkirtGeo = track(new THREE.CylinderGeometry(0.19, 0.26, 0.42, 12));
  const beltGeo = track(new THREE.BoxGeometry(0.38, 0.055, 0.25));
  const buckleGeo = track(new THREE.BoxGeometry(0.07, 0.065, 0.04));
  const shoulderGeo = track(new THREE.SphereGeometry(0.082, 8, 8));
  const armGeo = track(new THREE.CapsuleGeometry(0.055, 0.26, 4, 8));
  const cuffGeo = track(new THREE.CylinderGeometry(0.059, 0.059, 0.05, 10));
  const handGeo = track(new THREE.SphereGeometry(0.05, 8, 8));
  const neckGeo = track(new THREE.CylinderGeometry(0.058, 0.066, 0.09, 10));
  const headGeo = track(new THREE.SphereGeometry(0.17, 14, 12));
  const hairTopGeo = track(new THREE.SphereGeometry(0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const hairBackShortGeo = track(new THREE.SphereGeometry(0.178, 12, 10));
  const hairLongGeo = track(new THREE.CapsuleGeometry(0.115, 0.24, 5, 10));
  const capCrownGeo = track(new THREE.SphereGeometry(0.186, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const capBrimGeo = track(new THREE.BoxGeometry(0.28, 0.025, 0.19));
  const lapelGeo = track(new THREE.BoxGeometry(0.065, 0.25, 0.04));
  const scarfGeo = track(new THREE.TorusGeometry(0.145, 0.05, 8, 18));
  const bagGeo = track(new THREE.BoxGeometry(0.24, 0.22, 0.11));
  const strapGeo = track(new THREE.BoxGeometry(0.045, 0.44, 0.28));
  const tabletGeo = track(new THREE.BoxGeometry(0.22, 0.28, 0.022));
  const clipboardGeo = track(new THREE.BoxGeometry(0.24, 0.3, 0.025));

  // Crisp procedural CanvasTextures for style-sheet details
  const faceTexMap = new Map<string, THREE.CanvasTexture>();
  const getFaceTex = (skinHex: string, hasBeard: boolean) => {
    const key = `${skinHex}-${hasBeard}`;
    let t = faceTexMap.get(key);
    if (!t) {
      t = track(
        makeCanvasTex(128, 128, (ctx) => {
          ctx.fillStyle = skinHex;
          ctx.fillRect(0, 0, 128, 128);
          // Soft cheeks
          ctx.fillStyle = 'rgba(215, 110, 95, 0.18)';
          ctx.beginPath();
          ctx.arc(36, 76, 11, 0, Math.PI * 2);
          ctx.arc(92, 76, 11, 0, Math.PI * 2);
          ctx.fill();
          // Eyebrows
          ctx.strokeStyle = '#2c2017';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(31, 46);
          ctx.lineTo(49, 44);
          ctx.moveTo(79, 44);
          ctx.lineTo(97, 46);
          ctx.stroke();
          // Friendly eyes
          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.arc(41, 60, 5.5, 0, Math.PI * 2);
          ctx.arc(87, 60, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(43, 58, 1.9, 0, Math.PI * 2);
          ctx.arc(89, 58, 1.9, 0, Math.PI * 2);
          ctx.fill();
          // Subtle beard stubble for SEO Specialist
          if (hasBeard) {
            ctx.fillStyle = 'rgba(35, 27, 22, 0.38)';
            ctx.beginPath();
            ctx.arc(64, 96, 30, 0, Math.PI);
            ctx.fill();
          }
          // Warm smile
          ctx.strokeStyle = '#6c3c2f';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(64, 82, 14, 0.18 * Math.PI, 0.82 * Math.PI);
          ctx.stroke();
        })
      );
      faceTexMap.set(key, t);
    }
    return t;
  };

  const apronTex = track(
    makeCanvasTex(128, 160, (ctx) => {
      ctx.fillStyle = '#315a82';
      ctx.fillRect(0, 0, 128, 160);
      // Apron pocket & seams
      ctx.strokeStyle = '#1e3c5a';
      ctx.lineWidth = 3;
      ctx.strokeRect(20, 86, 88, 46);
      // Colorful paint splatters matching style sheet
      const splatters: Array<[number, number, number, string]> = [
        [34, 48, 14, '#f59e0b'],
        [78, 38, 11, '#ec4899'],
        [62, 68, 15, '#22d3ee'],
        [96, 78, 10, '#a855f7'],
        [38, 104, 13, '#ef4444'],
        [74, 118, 12, '#10b981'],
        [52, 92, 8, '#facc15'],
        [86, 56, 7, '#f97316'],
      ];
      splatters.forEach(([x, y, r, c]) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + r * 0.9, y - r * 0.4, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      });
    })
  );
  const apronMat = track(
    new THREE.MeshStandardMaterial({ map: apronTex, roughness: 0.78, metalness: 0.04 })
  );

  const paletteTex = track(
    makeCanvasTex(128, 128, (ctx) => {
      ctx.fillStyle = '#efe5d0';
      ctx.beginPath();
      ctx.ellipse(64, 64, 56, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b9a37d';
      ctx.lineWidth = 4;
      ctx.stroke();
      const dots: Array<[number, number, string]> = [
        [44, 38, '#ef4444'],
        [72, 32, '#f59e0b'],
        [96, 52, '#3b82f6'],
        [92, 82, '#8b5cf6'],
        [66, 98, '#10b981'],
        [38, 86, '#ec4899'],
      ];
      dots.forEach(([x, y, c]) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(38, 60, 9, 0, Math.PI * 2);
      ctx.fill();
    })
  );
  const paletteMat = track(
    new THREE.MeshStandardMaterial({ map: paletteTex, roughness: 0.45, metalness: 0.05 })
  );

  const clapperTex = track(
    makeCanvasTex(128, 96, (ctx) => {
      ctx.fillStyle = '#181b20';
      ctx.fillRect(0, 0, 128, 96);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 120, 88);
      // Diagonal white stripes on top bar
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(6 + i * 22, 6);
        ctx.lineTo(18 + i * 22, 6);
        ctx.lineTo(10 + i * 22, 24);
        ctx.lineTo(-2 + i * 22, 24);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(10, 38, 108, 3);
      ctx.fillRect(10, 58, 70, 3);
      ctx.fillRect(10, 74, 92, 3);
    })
  );
  const clapperMat = track(
    new THREE.MeshStandardMaterial({ map: clapperTex, roughness: 0.42, metalness: 0.15 })
  );

  const checklistTex = track(
    makeCanvasTex(128, 160, (ctx) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 128, 160);
      ctx.fillStyle = '#475569';
      ctx.fillRect(36, 4, 56, 16);
      for (let i = 0; i < 4; i++) {
        const y = 34 + i * 30;
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.strokeRect(16, y, 20, 20);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(19, y + 10);
        ctx.lineTo(25, y + 16);
        ctx.lineTo(35, y + 4);
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.fillRect(46, y + 6, 64, 7);
      }
    })
  );
  const checklistMat = track(
    new THREE.MeshStandardMaterial({ map: checklistTex, roughness: 0.65, metalness: 0.02 })
  );

  const mapTex = track(
    makeCanvasTex(160, 112, (ctx) => {
      ctx.fillStyle = '#d9cfa8';
      ctx.fillRect(0, 0, 160, 112);
      ctx.fillStyle = '#9bc4b5';
      ctx.beginPath();
      ctx.ellipse(42, 46, 26, 20, 0.3, 0, Math.PI * 2);
      ctx.ellipse(116, 68, 28, 22, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8b7355';
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, 148, 100);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#c2410c';
      ctx.beginPath();
      ctx.moveTo(26, 78);
      ctx.quadraticCurveTo(78, 32, 130, 62);
      ctx.stroke();
    })
  );
  const mapMat = track(
    new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.82, metalness: 0.02 })
  );

  const seoBadgeTex = track(
    makeCanvasTex(96, 48, (ctx) => {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 0, 96, 48);
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 92, 44);
      ctx.fillStyle = '#18181b';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SEO', 48, 26);
    })
  );
  const seoPatchMat = track(
    new THREE.MeshStandardMaterial({ map: seoBadgeTex, roughness: 0.55, metalness: 0.1 })
  );

  const glassVisorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );

  const buildWorker = (
    roleKey: string,
    opts: { isStanding: boolean; scale?: number; includeHeldProps?: boolean }
  ): StyledWorkerRigParts => {
    const spec = ROLE_STYLES[roleKey] ?? ROLE_STYLES.executive_director;
    const isStanding = opts.isStanding;
    const scaleBoost = opts.scale ?? (roleKey === 'executive_director' ? 1.08 : 1.0);
    const includeHeldProps = opts.includeHeldProps ?? true;

    const skinMat = getStdMat(spec.skin, 0.58, 0.02);
    const hairMat = getStdMat(spec.hairColor, 0.72, 0.05);
    const shirtMat = getStdMat(spec.shirt, 0.74, 0.05);
    const outerMat = getStdMat(spec.outer ?? spec.shirt, 0.68, 0.08);
    const pantsMat = getStdMat(spec.pants, 0.78, 0.05);
    const bootsMat = getStdMat(spec.boots, 0.42, 0.18);
    const beltMat = getStdMat(spec.belt, 0.52, 0.12);
    const leatherMat = getStdMat(0x6e472b, 0.56, 0.08);
    const trimMat = getStdMat(spec.trim ?? spec.accent, 0.3, 0.72);
    const metalMat = getStdMat(0x94a3b8, 0.28, 0.85);
    const darkMetalMat = getStdMat(0x1f2937, 0.38, 0.7);
    const whiteMat = getStdMat(0xf8fafc, 0.75, 0.02);

    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(scaleBoost);

    // Legs (with boots)
    const makeLeg = (side: -1 | 1) => {
      const legPivot = new THREE.Group();
      if (isStanding) {
        legPivot.position.set(side * 0.1, -0.02, 0);
        const legMesh = new THREE.Mesh(legGeo, pantsMat);
        legMesh.position.set(0, -0.24, 0);
        legMesh.castShadow = true;
        legPivot.add(legMesh);
        const boot = new THREE.Mesh(bootGeo, bootsMat);
        boot.position.set(0, -0.45, 0.045);
        boot.castShadow = true;
        legPivot.add(boot);
      } else {
        legPivot.position.set(side * 0.1, -0.04, 0.15);
        const legMesh = new THREE.Mesh(legGeo, pantsMat);
        legMesh.rotation.x = Math.PI / 2.2;
        legMesh.castShadow = true;
        legPivot.add(legMesh);
        const boot = new THREE.Mesh(bootGeo, bootsMat);
        boot.position.set(0, -0.18, 0.18);
        boot.castShadow = true;
        legPivot.add(boot);
      }
      return legPivot;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    bodyGroup.add(leftLeg, rightLeg);

    // Core inner shirt torso
    const innerTorso = new THREE.Mesh(torsoGeo, shirtMat);
    innerTorso.position.y = 0.31;
    innerTorso.castShadow = true;
    bodyGroup.add(innerTorso);

    // Styled outer garment matching the style sheet
    if (spec.outerStyle !== 'none') {
      const jacket = new THREE.Mesh(outerBoxGeo, outerMat);
      jacket.position.set(0, 0.31, -0.005);
      jacket.castShadow = true;
      bodyGroup.add(jacket);

      // Open front shirt peek strip
      const frontPeek = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.11, 0.41, 0.03)),
        shirtMat
      );
      frontPeek.position.set(0, 0.31, 0.125);
      bodyGroup.add(frontPeek);

      // Crisp lapels / collars
      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(
          lapelGeo,
          roleKey === 'executive_director' ? trimMat : outerMat
        );
        lapel.position.set(side * 0.09, 0.41, 0.132);
        lapel.rotation.z = side * 0.22;
        bodyGroup.add(lapel);
      }
    }

    // Executive Director long tailored trench coat skirt with gold hem trim
    if (spec.outerStyle === 'long_coat') {
      const skirt = new THREE.Mesh(coatSkirtGeo, outerMat);
      skirt.position.set(0, 0.0, -0.01);
      skirt.castShadow = true;
      bodyGroup.add(skirt);
      const hemTrim = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.245, 0.016, 8, 20)),
        trimMat
      );
      hemTrim.rotation.x = Math.PI / 2;
      hemTrim.position.set(0, -0.18, -0.01);
      bodyGroup.add(hemTrim);
    }

    // Graphic Designer paint-splattered denim apron front
    if (spec.outerStyle === 'apron') {
      const apronFront = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.56, 0.045)),
        apronMat
      );
      apronFront.position.set(0, 0.19, 0.128);
      apronFront.castShadow = true;
      bodyGroup.add(apronFront);
    }

    // Waist belt + metallic buckle
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.set(0, 0.11, 0.0);
    bodyGroup.add(belt);
    const buckle = new THREE.Mesh(buckleGeo, trimMat);
    buckle.position.set(0, 0.11, 0.125);
    bodyGroup.add(buckle);

    // Brand Strategist bright orange scarf/bandana
    if (spec.scarfColor) {
      const scarfMat = getStdMat(spec.scarfColor, 0.8, 0.02);
      const scarf = new THREE.Mesh(scarfGeo, scarfMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.set(0, 0.54, 0.01);
      bodyGroup.add(scarf);
      const scarfTail = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.08, 0.18, 6)),
        scarfMat
      );
      scarfTail.rotation.x = Math.PI;
      scarfTail.position.set(0, 0.44, 0.155);
      bodyGroup.add(scarfTail);
    }

    // Role chest emblems/badges
    if (spec.hasRibbonBadge) {
      const ribbon = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.055, 0.095, 0.02)),
        trimMat
      );
      ribbon.position.set(0.11, 0.4, 0.135);
      bodyGroup.add(ribbon);
    }
    if (spec.hasCompassBadge) {
      const compass = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 14)),
        trimMat
      );
      compass.rotation.x = Math.PI / 2;
      compass.position.set(-0.1, 0.36, 0.135);
      bodyGroup.add(compass);
    }
    if (spec.hasSeoPatch) {
      const patch = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.11, 0.06)),
        seoPatchMat
      );
      patch.position.set(0.11, 0.36, 0.135);
      bodyGroup.add(patch);
    }
    if (spec.hasShieldBadge) {
      const shield = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.05, 0.032, 0.025, 5)),
        trimMat
      );
      shield.rotation.x = Math.PI / 2;
      shield.position.set(0.11, 0.36, 0.135);
      bodyGroup.add(shield);
    }

    // Copy Chief brown crossbody messenger bag
    if (spec.hasMessengerBag) {
      const strap = new THREE.Mesh(strapGeo, leatherMat);
      strap.position.set(0.02, 0.32, 0);
      strap.rotation.z = 0.58;
      bodyGroup.add(strap);
      const bag = new THREE.Mesh(bagGeo, leatherMat);
      bag.position.set(-0.24, 0.08, 0.03);
      bag.castShadow = true;
      bodyGroup.add(bag);
    }

    // Email Specialist leather mail satchel overflowing with stamped white envelopes
    if (spec.hasMailSatchel) {
      const strap = new THREE.Mesh(strapGeo, leatherMat);
      strap.position.set(-0.02, 0.32, 0);
      strap.rotation.z = -0.58;
      bodyGroup.add(strap);
      const bag = new THREE.Mesh(bagGeo, leatherMat);
      bag.position.set(0.24, 0.1, 0.04);
      bag.castShadow = true;
      bodyGroup.add(bag);
      for (let e = 0; e < 3; e++) {
        const env = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.16, 0.11, 0.02)),
          whiteMat
        );
        env.position.set(0.24 + (e - 1) * 0.04, 0.22 + (e % 2) * 0.03, 0.03 + e * 0.015);
        env.rotation.z = (e - 1) * 0.18;
        bodyGroup.add(env);
      }
      const stamp = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.035, 0.04, 0.025)),
        getStdMat(0xef4444, 0.5, 0.05)
      );
      stamp.position.set(0.28, 0.24, 0.068);
      bodyGroup.add(stamp);
    }

    // Articulated arms with sleeve color + optional trim cuff + hands + held style-sheet props
    const sleeveMat =
      spec.outerStyle === 'apron' || spec.outerStyle === 'vest'
        ? shirtMat
        : spec.outerStyle === 'none'
          ? shirtMat
          : outerMat;

    const buildArm = (side: -1 | 1) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.24, 0.48, 0);
      const shoulder = new THREE.Mesh(shoulderGeo, sleeveMat);
      armPivot.add(shoulder);
      const limb = new THREE.Mesh(armGeo, sleeveMat);
      limb.position.set(0, -0.16, 0.08);
      limb.rotation.x = -Math.PI / 3.4;
      limb.castShadow = true;
      armPivot.add(limb);
      if (roleKey === 'executive_director' || roleKey === 'seo_specialist') {
        const cuff = new THREE.Mesh(
          cuffGeo,
          roleKey === 'executive_director' ? trimMat : getStdMat(0x2563eb, 0.5, 0.1)
        );
        cuff.position.set(0, -0.24, 0.18);
        cuff.rotation.x = Math.PI / 2 - Math.PI / 3.4;
        armPivot.add(cuff);
      }
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.26, 0.22);
      armPivot.add(hand);
      return armPivot;
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // Signature style-sheet held props
    if (includeHeldProps) {
      if (roleKey === 'project_manager') {
        const board = new THREE.Mesh(clipboardGeo, leatherMat);
        board.position.set(-0.02, -0.22, 0.3);
        board.rotation.x = -0.35;
        rightArm.add(board);
        const tab = new THREE.Mesh(tabletGeo, darkMetalMat);
        tab.position.set(0.02, -0.22, 0.3);
        tab.rotation.x = -0.35;
        leftArm.add(tab);
      } else if (roleKey === 'research_director') {
        // Folded topographic map held in front + binoculars in right hand
        const map = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.28, 0.025)), mapMat);
        map.position.set(0.18, -0.22, 0.34);
        map.rotation.x = -0.5;
        leftArm.add(map);
        const binoL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.045, 0.13, 10)), darkMetalMat);
        const binoR = binoL.clone();
        binoL.rotation.x = Math.PI / 2;
        binoR.rotation.x = Math.PI / 2;
        binoL.position.set(-0.03, -0.24, 0.29);
        binoR.position.set(0.05, -0.24, 0.29);
        rightArm.add(binoL, binoR);
      } else if (roleKey === 'brand_strategist') {
        const tab = new THREE.Mesh(tabletGeo, darkMetalMat);
        tab.position.set(0, -0.2, 0.31);
        tab.rotation.x = -0.3;
        leftArm.add(tab);
      } else if (roleKey === 'copy_chief') {
        const pen = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.01, 0.24, 8)), trimMat);
        pen.position.set(0, -0.14, 0.28);
        pen.rotation.x = 0.4;
        rightArm.add(pen);
        const notebook = new THREE.Mesh(clipboardGeo, darkMetalMat);
        notebook.position.set(0, -0.22, 0.3);
        notebook.rotation.x = -0.35;
        leftArm.add(notebook);
      } else if (roleKey === 'seo_specialist') {
        // Large silver magnifying glass
        const magHandle = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8)),
          darkMetalMat
        );
        magHandle.position.set(0, -0.15, 0.28);
        rightArm.add(magHandle);
        const magRim = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.11, 0.018, 8, 18)),
          metalMat
        );
        magRim.position.set(0, 0.04, 0.28);
        rightArm.add(magRim);
        const magLens = new THREE.Mesh(
          track(new THREE.CircleGeometry(0.095, 16)),
          glassVisorMat
        );
        magLens.position.set(0, 0.04, 0.28);
        rightArm.add(magLens);
      } else if (roleKey === 'graphic_designer') {
        // Painter's palette with rainbow dots + brush
        const pal = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.18, 0.18, 0.022, 16)),
          paletteMat
        );
        pal.position.set(0, -0.22, 0.32);
        pal.rotation.x = Math.PI / 2 - 0.35;
        leftArm.add(pal);
        const brush = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.012, 0.01, 0.28, 8)),
          darkMetalMat
        );
        brush.position.set(0, -0.14, 0.28);
        brush.rotation.x = 0.5;
        rightArm.add(brush);
      } else if (roleKey === 'video_producer') {
        // Cinema clapperboard + spiral storyboard pad
        const clap = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.32, 0.24, 0.028)),
          clapperMat
        );
        clap.position.set(0.04, -0.18, 0.32);
        clap.rotation.y = -0.18;
        rightArm.add(clap);
        const pad = new THREE.Mesh(clipboardGeo, checklistMat);
        pad.position.set(0, -0.22, 0.3);
        pad.rotation.x = -0.2;
        leftArm.add(pad);
      } else if (roleKey === 'qa_director') {
        // QA checklist clipboard with green checkmarks + purple approval seal
        const board = new THREE.Mesh(clipboardGeo, checklistMat);
        board.position.set(0, -0.2, 0.32);
        board.rotation.y = 0.15;
        rightArm.add(board);
        const seal = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18)),
          getStdMat(0x7c3aed, 0.35, 0.25, 0x8b5cf6, 0.35)
        );
        seal.rotation.x = Math.PI / 2;
        seal.position.set(0, -0.18, 0.32);
        leftArm.add(seal);
      }
    }

    bodyGroup.add(leftArm, rightArm);

    // Head group: warm neck, skin sphere, friendly CanvasTexture face, hair/cap, headset/glasses
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.72, 0);

    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.y = -0.15;
    headGroup.add(neck);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.castShadow = true;
    headGroup.add(head);

    // Front face decal curved slightly on front of head
    const skinHex = `#${spec.skin.toString(16).padStart(6, '0')}`;
    const faceMat = track(
      new THREE.MeshStandardMaterial({
        map: getFaceTex(skinHex, Boolean(spec.hasBeard)),
        roughness: 0.6,
        metalness: 0.02,
      })
    );
    const facePlane = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.172, 12, 10, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.25, Math.PI * 0.5)),
      faceMat
    );
    facePlane.rotation.y = 0;
    headGroup.add(facePlane);

    // Hair / Caps (smooth rounded silhouettes matching style sheet)
    if (spec.hairStyle === 'cap_short') {
      const capMat = getStdMat(spec.capColor ?? 0x334155, 0.74, 0.05);
      const crown = new THREE.Mesh(capCrownGeo, capMat);
      crown.position.y = 0.025;
      headGroup.add(crown);
      const brim = new THREE.Mesh(capBrimGeo, capMat);
      brim.position.set(0, 0.052, 0.165);
      brim.rotation.x = 0.1;
      headGroup.add(brim);
      const hairSide = new THREE.Mesh(hairBackShortGeo, hairMat);
      hairSide.position.set(0, 0.0, -0.028);
      hairSide.scale.set(1.0, 0.96, 0.95);
      headGroup.add(hairSide);
    } else {
      const topHair = new THREE.Mesh(hairTopGeo, hairMat);
      topHair.position.set(0, 0.024, -0.01);
      headGroup.add(topHair);
      if (spec.hairStyle === 'wavy_long') {
        for (const side of [-1, 1]) {
          const locks = new THREE.Mesh(hairLongGeo, hairMat);
          locks.position.set(side * 0.125, -0.095, -0.045);
          locks.rotation.z = side * -0.14;
          headGroup.add(locks);
        }
        const backHair = new THREE.Mesh(hairBackShortGeo, hairMat);
        backHair.position.set(0, -0.04, -0.048);
        backHair.scale.set(1.04, 1.15, 0.92);
        headGroup.add(backHair);
      } else {
        const backHair = new THREE.Mesh(hairBackShortGeo, hairMat);
        backHair.position.set(0, 0.018, -0.032);
        backHair.scale.set(1.01, 0.98, 0.95);
        headGroup.add(backHair);
      }
    }

    // Executive Director command headset + boom mic
    if (spec.hasHeadset) {
      const band = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.19, 0.016, 8, 18, Math.PI)),
        darkMetalMat
      );
      band.position.y = 0.02;
      headGroup.add(band);
      const earMat = getStdMat(0x2563eb, 0.35, 0.5, 0x3b82f6, 0.3);
      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 10)),
          earMat
        );
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * 0.185, 0.0, 0.01);
        headGroup.add(cup);
      }
      const boom = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.015, 0.015, 0.18)),
        darkMetalMat
      );
      boom.position.set(0.12, -0.05, 0.11);
      boom.rotation.y = -0.55;
      headGroup.add(boom);
    }

    // QA Director clear blue safety glasses
    if (spec.hasGlasses) {
      const frame = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.08, 0.04)),
        glassVisorMat
      );
      frame.position.set(0, 0.025, 0.168);
      headGroup.add(frame);
      const bar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.29, 0.015, 0.046)),
        metalMat
      );
      bar.position.set(0, 0.064, 0.17);
      headGroup.add(bar);
    }

    bodyGroup.add(headGroup);

    return {
      bodyGroup,
      headGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
    };
  };

  return {
    buildWorker,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
