import * as React from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cn } from '../../packages/ui/utils.ts';
import type { MissionShredEvent } from '../../packages/domains/missionAbort.ts';
import {
  createMissionPaperTexture,
  createShredderAssembly,
  type ShredderAssembly,
} from './shredderProp.ts';

export interface HoloDepartmentNode {
  id: string;
  name: string;
  shortName: string;
  code: string;
  accentHex: string;
  activeCount: number;
  healthPct: number;
  position: [number, number, number];
  radius: number;
  isHub?: boolean;
  agentsCount: number;
}

export const DEFAULT_HOLO_NODES: HoloDepartmentNode[] = [
  {
    id: 'executive',
    name: 'Executive Command',
    shortName: 'Executive Command',
    code: 'EXC',
    accentHex: '#E6B85C',
    activeCount: 2,
    healthPct: 91,
    position: [0, 0.85, 0],
    radius: 3.3,
    isHub: true,
    agentsCount: 3,
  },
  {
    id: 'research',
    name: 'Research & Strategy',
    shortName: 'Research & Strategy',
    code: 'RSC',
    accentHex: '#3B9EFF',
    activeCount: 2,
    healthPct: 89,
    position: [0, 0.05, -8.8],
    radius: 2.55,
    agentsCount: 3,
  },
  {
    id: 'editorial',
    name: 'Editorial & Outreach',
    shortName: 'Editorial & Outreach',
    code: 'EDO',
    accentHex: '#19D5C5',
    activeCount: 1,
    healthPct: 86,
    position: [9.0, 0.05, -2.2],
    radius: 2.55,
    agentsCount: 3,
  },
  {
    id: 'creative',
    name: 'Creative & QA',
    shortName: 'Creative & QA',
    code: 'CQA',
    accentHex: '#7A8BFF',
    activeCount: 2,
    healthPct: 88,
    position: [5.5, 0.05, 7.2],
    radius: 2.55,
    agentsCount: 3,
  },
  {
    id: 'operations',
    name: 'Operations',
    shortName: 'Operations',
    code: 'OPS',
    accentHex: '#28C7B7',
    activeCount: 1,
    healthPct: 95,
    position: [-5.5, 0.05, 7.2],
    radius: 2.55,
    agentsCount: 2,
  },
  {
    id: 'development',
    name: 'Development',
    shortName: 'Development',
    code: 'DEV',
    accentHex: '#19D5F4',
    activeCount: 1,
    healthPct: 98,
    position: [-9.0, 0.05, -2.2],
    radius: 2.55,
    agentsCount: 2,
  },
];

const BORED_IDLE_QUIPS: string[] = [
  'Zero tickets. Might sort pixels.',
  'Anyone got a task? I’m bored!',
  'Still waiting on that prompt...',
  'Is it tea break yet?',
  'Refreshed the queue 47 times.',
  'My tablet is basically a coaster.',
  'Just vibing in low-power mode.',
  'Could use a HeyGen credit right now.',
  'Practicing my dramatic blinking.',
  'Counting floating particles again...',
  'My RAM is daydreaming.',
  'Send a mission before I nap.',
  'Need work. Coffee isn’t cutting it.',
  'All dressed up, nowhere to deploy.',
];

interface IdleBubbleMeta {
  id: string;
  deptId: string;
  agentIndex: number;
  accentHex: string;
  quipOffset: number;
}

function createFloorDiscTexture(hex: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Radial glass base gradient
  const grad = ctx.createRadialGradient(c, c, 12, c, c, c);
  grad.addColorStop(0, `${hex}44`);
  grad.addColorStop(0.55, 'rgba(18, 42, 76, 0.58)');
  grad.addColorStop(0.88, `${hex}38`);
  grad.addColorStop(1, `${hex}99`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c - 4, 0, Math.PI * 2);
  ctx.fill();

  // Concentric technical rings
  ctx.strokeStyle = `${hex}66`;
  [0.28, 0.52, 0.74, 0.92].forEach((r, idx) => {
    ctx.lineWidth = idx === 3 ? 4 : 1.5;
    ctx.setLineDash(idx === 1 ? [8, 10] : []);
    ctx.beginPath();
    ctx.arc(c, c, (c - 6) * r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Subtle radial segments
  ctx.strokeStyle = `${hex}2E`;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 64, c + Math.sin(a) * 64);
    ctx.lineTo(c + Math.cos(a) * (c - 18), c + Math.sin(a) * (c - 18));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScreenTexture(hex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(8, 22, 42, 0.92)';
  ctx.fillRect(0, 0, 256, 144);
  ctx.strokeStyle = hex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 136);

  // Header lines
  ctx.fillStyle = `${hex}CC`;
  ctx.fillRect(20, 20, 96, 8);
  ctx.fillStyle = 'rgba(226, 240, 255, 0.45)';
  ctx.fillRect(20, 36, 148, 5);

  // Glowing bar chart
  const heights = [38, 62, 48, 76, 58, 84, 68, 52];
  heights.forEach((h, i) => {
    const x = 24 + i * 26;
    const barGrad = ctx.createLinearGradient(0, 124 - h, 0, 124);
    barGrad.addColorStop(0, '#FFFFFF');
    barGrad.addColorStop(0.35, hex);
    barGrad.addColorStop(1, `${hex}33`);
    ctx.fillStyle = barGrad;
    ctx.fillRect(x, 124 - h, 16, h);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKIN_TONES = [0xecc6a8, 0xd49c76, 0xa87450, 0xf2d5be, 0xbc825b];
const HAIR_TONES = [0x1c1715, 0x3b281c, 0x262321, 0x5d3d26, 0x4b515c];
const SUIT_TONES = [0x16243b, 0x1e2e49, 0x152236, 0x24344d];
const TROUSER_TONES = [0x0f1a2c, 0x162336, 0x111d30, 0x1a273c];
const EYE_TINTS = [0x2c4257, 0x38281c, 0x26483e, 0x2a2f3d];

export function createAgentFigure(accentHex: string, index: number, seed = 0): THREE.Group {
  const group = new THREE.Group();
  const variant = Math.abs(index + seed);
  const accent = new THREE.Color(accentHex);
  const skinColor = SKIN_TONES[variant % SKIN_TONES.length];
  const hairColor = HAIR_TONES[(variant * 2 + 1) % HAIR_TONES.length];
  const suitColor = SUIT_TONES[variant % SUIT_TONES.length];
  const trouserColor = TROUSER_TONES[(variant + 1) % TROUSER_TONES.length];
  const eyeColor = EYE_TINTS[variant % EYE_TINTS.length];
  const hairStyle = variant % 4; // 0: side-part crop, 1: sleek bob, 2: quiff, 3: tied-back bun
  const wearsGlasses = variant % 3 === 0;
  const usesTie = variant % 2 === 0;

  const ringMat = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.72,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: suitColor,
    roughness: 0.7,
    metalness: 0.14,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: trouserColor,
    roughness: 0.76,
    metalness: 0.1,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fc,
    roughness: 0.56,
    metalness: 0.04,
  });
  const tieMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.16,
    roughness: 0.36,
    metalness: 0.25,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x161210,
    roughness: 0.42,
    metalness: 0.2,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x101620,
    roughness: 0.32,
    metalness: 0.28,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.88,
    metalness: 0.06,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.58,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.8,
    metalness: 0.05,
  });
  const browMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.18,
    metalness: 0.02,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: eyeColor,
    roughness: 0.15,
    metalness: 0.1,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lipColor = new THREE.Color(skinColor).lerp(new THREE.Color(0x9b4f4a), 0.52);
  const lipMat = new THREE.MeshStandardMaterial({
    color: lipColor,
    roughness: 0.52,
    metalness: 0.04,
  });
  const cheekColor = new THREE.Color(skinColor).lerp(new THREE.Color(0xd97d76), 0.22);
  const cheekMat = new THREE.MeshStandardMaterial({
    color: cheekColor,
    roughness: 0.68,
    metalness: 0.02,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: 0x0c1320,
    roughness: 0.9,
    metalness: 0.02,
  });
  const glassesMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.26,
    metalness: 0.82,
  });

  // Glowing holodeck stand ring on floor
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 10, 32), ringMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.014;
  group.add(baseRing);

  // Subtle sculpted shoes (sole + upper + rounded toe cap) and articulated legs
  [-0.095, 0.095].forEach((side, idx) => {
    const yawOut = idx === 0 ? 0.08 : -0.08;
    const shoe = new THREE.Group();
    shoe.position.set(side, 0, 0.02);
    shoe.rotation.y = yawOut;

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.022, 0.215), soleMat);
    sole.position.set(0, 0.011, 0.025);
    shoe.add(sole);

    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.055, 12), shoeMat);
    heel.position.set(0, 0.044, -0.032);
    shoe.add(heel);

    const vamp = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.048, 0.125), shoeMat);
    vamp.position.set(0, 0.042, 0.02);
    shoe.add(vamp);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), shoeMat);
    toe.scale.set(1.0, 0.62, 1.32);
    toe.position.set(0, 0.038, 0.082);
    shoe.add(toe);

    group.add(shoe);

    // Ankle / sock peek
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.055, 10), sockMat);
    sock.position.set(side, 0.088, -0.005);
    group.add(sock);

    // Lower calf trouser
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.05, 0.31, 12), trouserMat);
    calf.position.set(side, 0.26, -0.008);
    group.add(calf);

    // Subtle ankle cuff hem
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.051, 0.008, 8, 16), trouserMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side, 0.112, -0.008);
    group.add(cuff);

    // Knee joint contour
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.061, 12, 10), trouserMat);
    knee.scale.set(0.96, 1.0, 1.05);
    knee.position.set(side, 0.425, 0.006);
    group.add(knee);

    // Upper thigh trouser
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.063, 0.3, 12), trouserMat);
    thigh.position.set(side, 0.565, 0);
    group.add(thigh);
  });

  // Hips / pelvis block
  const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.15, 0.15, 14), trouserMat);
  hip.scale.set(1.12, 1, 0.72);
  hip.position.y = 0.715;
  group.add(hip);

  // Leather waist belt + brushed metallic buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.155, 0.042, 16), beltMat);
  belt.scale.set(1.1, 1, 0.73);
  belt.position.y = 0.785;
  group.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.044, 0.022), metalMat);
  buckle.position.set(0, 0.785, 0.112);
  group.add(buckle);

  // Articulated tailored blazer torso (scale baked into geometry so rotating torso never shears attached jacket details)
  const torsoGeo = new THREE.CylinderGeometry(0.205, 0.148, 0.5, 16);
  torsoGeo.scale(1.14, 1, 0.7);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 1.03;
  group.add(torso);

  const torsoDetails = new THREE.Group();
  torso.add(torsoDetails);

  // Lower blazer jacket skirt flaps (gives crisp fitted jacket silhouette over belt)
  const blazerHemGeo = new THREE.CylinderGeometry(0.168, 0.184, 0.16, 16);
  blazerHemGeo.scale(1.08, 1, 0.73);
  const blazerHem = new THREE.Mesh(blazerHemGeo, suitMat);
  blazerHem.position.y = -0.25;
  torsoDetails.add(blazerHem);

  // Subtle jacket center buttons
  const btnGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10);
  [0.01, -0.075].forEach((by) => {
    const btn = new THREE.Mesh(btnGeo, beltMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, by, 0.136);
    torsoDetails.add(btn);
  });

  // Dress shirt V-front & crisp collar
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.255, 0.08), shirtMat);
  shirtFront.position.set(0, 0.135, 0.108);
  torsoDetails.add(shirtFront);

  const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.09, 0.052, 14), shirtMat);
  collarRing.position.set(0, 0.245, 0.004);
  torsoDetails.add(collarRing);

  // Department-colored tie or sleek executive scarf accent
  if (usesTie) {
    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.026), tieMat);
    tieKnot.position.set(0, 0.228, 0.148);
    tieKnot.rotation.x = -0.08;
    torsoDetails.add(tieKnot);

    const tieBlade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.016), tieMat);
    tieBlade.position.set(0, 0.13, 0.148);
    torsoDetails.add(tieBlade);
  } else {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.019, 8, 18), tieMat);
    scarf.rotation.x = Math.PI / 2 + 0.2;
    scarf.position.set(0, 0.228, 0.028);
    torsoDetails.add(scarf);
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.125, 0.016), tieMat);
    scarfTail.position.set(0.022, 0.155, 0.146);
    scarfTail.rotation.z = -0.1;
    torsoDetails.add(scarfTail);
  }

  // Dual sculpted blazer lapels
  [-1, 1].forEach((dir) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.24, 0.028), suitMat);
    lapel.position.set(dir * 0.068, 0.145, 0.132);
    lapel.rotation.z = dir * -0.22;
    lapel.rotation.y = dir * 0.18;
    torsoDetails.add(lapel);
  });

  // Pocket square accent on left breast
  const pocketSquare = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.016), tieMat);
  pocketSquare.position.set(0.118, 0.098, 0.138);
  torsoDetails.add(pocketSquare);

  // Subtle metallic ID badge
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.03, 0.012), metalMat);
  badge.position.set(-0.112, 0.115, 0.14);
  torsoDetails.add(badge);
  const badgeDot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.014), ringMat);
  badgeDot.position.set(-0.122, 0.115, 0.145);
  torsoDetails.add(badgeDot);

  // Sculpted shoulder pads + rounded shoulder joints
  const shoulderGeo = new THREE.SphereGeometry(0.082, 12, 12);
  [-0.228, 0.228].forEach((side) => {
    const shoulder = new THREE.Mesh(shoulderGeo, suitMat);
    shoulder.scale.set(1.06, 0.92, 0.94);
    shoulder.position.set(side, 1.225, 0);
    group.add(shoulder);
  });

  // Articulated arms with elbows, crisp shirt cuffs, and sculpted hands with thumbs
  const upperArmGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.28, 12);
  const elbowGeo = new THREE.SphereGeometry(0.047, 10, 10);
  const forearmGeo = new THREE.CylinderGeometry(0.047, 0.039, 0.25, 12);

  const buildHand = (sideSign: number) => {
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.038), skinMat);
    const cuffShirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.041, 0.039, 0.03, 12),
      shirtMat
    );
    cuffShirt.rotation.x = Math.PI / 2;
    cuffShirt.position.set(0, 0.012, -0.028);
    hand.add(cuffShirt);

    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.044, 0.028), skinMat);
    fingers.position.set(0, -0.04, 0.012);
    fingers.rotation.x = -0.35;
    hand.add(fingers);

    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.044, 8), skinMat);
    thumb.position.set(sideSign * -0.03, 0.004, 0.012);
    thumb.rotation.z = sideSign * 0.65;
    thumb.rotation.x = -0.3;
    hand.add(thumb);
    return hand;
  };

  // Left arm steadying tablet
  const lUpper = new THREE.Mesh(upperArmGeo, suitMat);
  lUpper.position.set(-0.245, 1.07, 0.03);
  lUpper.rotation.x = -0.25;
  lUpper.rotation.z = 0.08;
  group.add(lUpper);

  const lElbow = new THREE.Mesh(elbowGeo, suitMat);
  lElbow.position.set(0, -0.14, 0);
  lUpper.add(lElbow);

  const lFore = new THREE.Mesh(forearmGeo, suitMat);
  lFore.position.set(-0.205, 0.94, 0.19);
  lFore.rotation.x = -1.18;
  lFore.rotation.z = -0.3;
  group.add(lFore);

  const lHand = buildHand(-1);
  lHand.position.set(-0.14, 0.99, 0.3);
  group.add(lHand);

  // Right arm gesturing/tapping/feeding
  const rUpper = new THREE.Mesh(upperArmGeo, suitMat);
  rUpper.position.set(0.245, 1.07, 0.02);
  rUpper.rotation.x = -0.2;
  rUpper.rotation.z = -0.08;
  group.add(rUpper);

  const rElbow = new THREE.Mesh(elbowGeo, suitMat);
  rElbow.position.set(0, -0.14, 0);
  rUpper.add(rElbow);

  const rFore = new THREE.Mesh(forearmGeo, suitMat);
  rFore.position.set(0.21, 0.93, 0.16);
  rFore.rotation.x = -1.05;
  rFore.rotation.z = 0.28;
  group.add(rFore);

  const rHand = buildHand(1);
  rHand.position.set(0.14, 0.98, 0.27);
  group.add(rHand);

  // Slim glowing holographic tablet with subtle thin bezel frame
  const tabletMat = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.72,
  });
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.012), tabletMat);
  tablet.position.set(0, 1.04, 0.33);
  tablet.rotation.x = -0.55;
  const tabletFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.258, 0.176, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.3, metalness: 0.8 })
  );
  tabletFrame.position.z = -0.005;
  tablet.add(tabletFrame);
  group.add(tablet);

  // Articulated upper head pivot group (pivot kept at y = 1.31)
  const upperGroup = new THREE.Group();
  upperGroup.position.set(0, 1.31, 0);
  group.add(upperGroup);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.115, 12), skinMat);
  neck.position.y = 0.01;
  upperGroup.add(neck);

  // Sculpted human head (cranium + softly tapered jawline/chin)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.132, 20, 18), skinMat);
  head.scale.set(0.92, 1.05, 0.95);
  head.position.set(0, 0.168, 0.008);
  upperGroup.add(head);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), skinMat);
  jaw.scale.set(0.96, 0.9, 0.88);
  jaw.position.set(0, 0.112, 0.025);
  upperGroup.add(jaw);

  // Subtle ears
  [-0.122, 0.122].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), skinMat);
    ear.scale.set(0.55, 1.08, 0.72);
    ear.position.set(ex, 0.158, -0.004);
    upperGroup.add(ear);
  });

  // Sculpted nose bridge & soft tip
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.056, 10), skinMat);
  nose.scale.set(0.82, 1.0, 0.85);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.152, 0.136);
  upperGroup.add(nose);

  // Subtle warm cheek blush planes
  [-0.064, 0.064].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), cheekMat);
    cheek.scale.set(1.12, 0.62, 0.35);
    cheek.position.set(cx, 0.132, 0.106);
    upperGroup.add(cheek);
  });

  // Expressive eyes (sclera + colored iris + pupil + white specular catchlight)
  [-0.044, 0.044].forEach((ex, eyeIdx) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, 0.174, 0.125);
    eyeGroup.rotation.y = eyeIdx === 0 ? -0.14 : 0.14;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), scleraMat);
    sclera.scale.set(1.16, 0.84, 0.55);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 10, 10), irisMat);
    iris.scale.set(1.0, 1.0, 0.45);
    iris.position.set(0, 0, 0.0085);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 8, 8), pupilMat);
    pupil.scale.set(1.0, 1.0, 0.4);
    pupil.position.set(0, 0, 0.0122);
    eyeGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 6), glintMat);
    glint.position.set(0.0045, 0.0048, 0.0145);
    eyeGroup.add(glint);

    upperGroup.add(eyeGroup);

    // Distinct expressive eyebrow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.0095, 0.012), browMat);
    brow.position.set(ex, 0.205, 0.125);
    brow.rotation.z = (eyeIdx === 0 ? 1 : -1) * (variant % 2 === 0 ? 0.08 : 0.14);
    brow.rotation.y = eyeIdx === 0 ? -0.16 : 0.16;
    upperGroup.add(brow);
  });

  // Gentle curved smile/mouth seated cleanly on the jaw front surface
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.026, 0.0068, 8, 14, Math.PI * 0.72),
    lipMat
  );
  mouth.position.set(0, 0.118, 0.112);
  mouth.rotation.z = Math.PI + Math.PI * 0.14;
  mouth.rotation.x = 0.22;
  upperGroup.add(mouth);

  // Optional stylish thin glasses frame
  if (wearsGlasses) {
    [-0.044, 0.044].forEach((gx) => {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0038, 8, 18), glassesMat);
      frame.scale.set(1.12, 0.88, 1);
      frame.position.set(gx, 0.174, 0.145);
      upperGroup.add(frame);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.146), glassesMat);
      temple.position.set(gx < 0 ? gx - 0.032 : gx + 0.032, 0.176, 0.072);
      upperGroup.add(temple);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.004, 0.004), glassesMat);
    bridge.position.set(0, 0.178, 0.146);
    upperGroup.add(bridge);
  }

  // Varied sculpted 3D hairstyles (4 distinct silhouettes)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.141, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.95, 1.06, 1.0);
  hairCap.position.set(0, 0.185, -0.008);
  hairCap.rotation.x = -0.22;
  upperGroup.add(hairCap);

  if (hairStyle === 0) {
    // Classic side-part executive crop
    const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.095), hairMat);
    sweep.position.set(0.018, 0.278, 0.062);
    sweep.rotation.z = -0.14;
    sweep.rotation.x = 0.22;
    upperGroup.add(sweep);
    const backFade = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.105, 0.11, 14), hairMat);
    backFade.position.set(0, 0.145, -0.036);
    upperGroup.add(backFade);
  } else if (hairStyle === 1) {
    // Sleek shoulder-length bob framing face
    const backBob = new THREE.Mesh(new THREE.BoxGeometry(0.242, 0.215, 0.13), hairMat);
    backBob.position.set(0, 0.105, -0.062);
    upperGroup.add(backBob);
    [-0.116, 0.116].forEach((sx) => {
      const sideLock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.115), hairMat);
      sideLock.position.set(sx, 0.128, 0.008);
      upperGroup.add(sideLock);
    });
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.044, 0.062), hairMat);
    fringe.position.set(-0.025, 0.258, 0.088);
    fringe.rotation.z = 0.16;
    upperGroup.add(fringe);
  } else if (hairStyle === 2) {
    // Modern textured brushed-up quiff
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), hairMat);
    quiff.scale.set(1.12, 0.56, 1.05);
    quiff.position.set(0, 0.296, 0.048);
    quiff.rotation.x = -0.35;
    upperGroup.add(quiff);
    const backCrop = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.098, 0.105, 14), hairMat);
    backCrop.position.set(0, 0.15, -0.038);
    upperGroup.add(backCrop);
  } else {
    // Tied-back executive bun
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), hairMat);
    bun.position.set(0, 0.225, -0.145);
    upperGroup.add(bun);
    const hairBand = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 8, 16), tieMat);
    hairBand.position.set(0, 0.222, -0.108);
    upperGroup.add(hairBand);
    const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.11, 14), hairMat);
    backHair.position.set(0, 0.162, -0.034);
    upperGroup.add(backHair);
  }

  // Slight natural height diversity across the team
  const s = 0.96 + (variant % 3) * 0.042;
  group.scale.set(s, s, s);
  group.userData = {
    bobOffset: index * 1.37 + seed * 0.7,
    isWorking: true,
    baseScale: s,
    parts: {
      torso,
      headGroup: upperGroup,
      lUpper,
      lFore,
      lHand,
      rUpper,
      rFore,
      rHand,
      tablet,
      tabletMat,
      badge,
    },
  };
  return group;
}

export interface HoloHeadquarters3DProps {
  nodes?: HoloDepartmentNode[];
  selectedId?: string;
  onSelectDepartment?: (id: string | undefined) => void;
  motionPlaying?: boolean;
  autoOrbit?: boolean;
  showHud?: boolean;
  activeShredEvent?: MissionShredEvent | null;
  className?: string;
}

export function HoloHeadquarters3D({
  nodes = DEFAULT_HOLO_NODES,
  selectedId,
  onSelectDepartment,
  motionPlaying = true,
  autoOrbit = false,
  showHud = true,
  activeShredEvent = null,
  className,
}: HoloHeadquarters3DProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const labelRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const bubbleRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const shredBubbleRef = React.useRef<HTMLDivElement | null>(null);
  const onSelectRef = React.useRef(onSelectDepartment);
  const motionRef = React.useRef(motionPlaying);
  const autoOrbitRef = React.useRef(autoOrbit);
  const selectedIdRef = React.useRef(selectedId);
  const shredEventRef = React.useRef<MissionShredEvent | null>(activeShredEvent);

  const [depthLabel, setDepthLabel] = React.useState<'OVERVIEW' | 'DEPARTMENT' | 'WORKSTATION'>('OVERVIEW');
  const [quipTick, setQuipTick] = React.useState(0);

  // Cycle funny idle dialogue every 7 seconds
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setQuipTick((t) => t + 1);
    }, 7000);
    return () => window.clearInterval(timer);
  }, []);

  // Build deterministic list of idle workers who should display speech bubbles
  const idleBubbles = React.useMemo<IdleBubbleMeta[]>(() => {
    const list: IdleBubbleMeta[] = [];
    nodes.forEach((node, nIdx) => {
      const agentCount = Math.min(3, Math.max(1, node.agentsCount));
      const activeWorkers = Math.min(agentCount, Math.max(0, node.activeCount));
      for (let i = 0; i < agentCount; i++) {
        if (i >= activeWorkers) {
          list.push({
            id: `${node.id}-agent-${i}`,
            deptId: node.id,
            agentIndex: i,
            accentHex: node.accentHex,
            quipOffset: (nIdx * 3 + i * 5) % BORED_IDLE_QUIPS.length,
          });
        }
      }
    });
    return list;
  }, [nodes]);

  const cameraGoalRef = React.useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  React.useEffect(() => {
    onSelectRef.current = onSelectDepartment;
  }, [onSelectDepartment]);

  React.useEffect(() => {
    motionRef.current = motionPlaying;
  }, [motionPlaying]);

  React.useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  React.useEffect(() => {
    shredEventRef.current = activeShredEvent;
    if (!activeShredEvent) return;
    const found = nodes.find((n) => n.id === activeShredEvent.deptId);
    if (found) {
      const [x, y, z] = found.position;
      const dist = found.isHub ? 7.8 : 6.8;
      const offsetX = x === 0 ? 0.4 : (x / Math.hypot(x, z)) * dist * 0.55;
      cameraGoalRef.current = {
        pos: new THREE.Vector3(x + offsetX, y + 4.3, z + dist),
        target: new THREE.Vector3(x, y + 0.85, z),
      };
    }
  }, [activeShredEvent, nodes]);

  React.useEffect(() => {
    selectedIdRef.current = selectedId;
    if (!selectedId) {
      cameraGoalRef.current = {
        pos: new THREE.Vector3(0, 14.5, 22.8),
        target: new THREE.Vector3(0, 0.3, 0.5),
      };
      return;
    }
    const found = nodes.find((n) => n.id === selectedId);
    if (found) {
      const [x, y, z] = found.position;
      const dist = found.isHub ? 8.8 : 7.6;
      const offsetX = x === 0 ? 0.5 : (x / Math.hypot(x, z)) * dist * 0.6;
      cameraGoalRef.current = {
        pos: new THREE.Vector3(x + offsetX, y + 5.2, z + dist),
        target: new THREE.Vector3(x, y + 0.9, z),
      };
    }
  }, [selectedId, nodes]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x061024, 0.017);

    const isNarrow = width < 640;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    camera.position.set(0, isNarrow ? 18.5 : 14.5, isNarrow ? 30.5 : 22.8);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 6.2;
    controls.maxDistance = 34;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.target.set(0, 0.3, 0.5);
    controls.update();

    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    // Studio holographic lighting
    scene.add(new THREE.AmbientLight(0x88b4e8, 0.95));
    const keyLight = new THREE.DirectionalLight(0xd9eeff, 1.8);
    keyLight.position.set(12, 24, 16);
    scene.add(keyLight);

    const cyanRim = new THREE.PointLight(0x19d5f4, 48, 38, 1.6);
    cyanRim.position.set(-12, 6, -10);
    scene.add(cyanRim);

    const goldHubLight = new THREE.PointLight(0xf0c973, 38, 22, 1.6);
    goldHubLight.position.set(0, 4.5, 0);
    scene.add(goldHubLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const animatedRings: THREE.Object3D[] = [];
    const animatedAgents: THREE.Object3D[] = [];
    const labelAnchors: Array<{ id: string; anchor: THREE.Vector3 }> = [];
    const bubbleAnchors: Array<{
      id: string;
      deptId: string;
      agentIndex: number;
      fig: THREE.Object3D;
      localOffsetY: number;
    }> = [];
    const pulses: Array<{ curve: THREE.CatmullRomCurve3; mesh: THREE.Mesh; offset: number; speed: number }> = [];
    const shredders: Record<string, { assembly: ShredderAssembly; worker: THREE.Object3D; defaultLook: THREE.Vector3; lastEventId: string | null }> = {};

    // Ground concentric holodeck rings
    const ringRadii = [5.2, 9.6, 13.4, 17.5];
    ringRadii.forEach((r, i) => {
      const geo = new THREE.RingGeometry(r - 0.04, r + 0.04, 128);
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xe6b85c : 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: i === 0 ? 0.35 : 0.16 - i * 0.025,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = -0.58;
      scene.add(mesh);
      disposables.push(geo, mat);
    });

    // Subtle dark floor disc under the entire orbital station
    const baseDiscGeo = new THREE.CircleGeometry(22, 96);
    const baseDiscMat = new THREE.MeshBasicMaterial({
      color: 0x061329,
      transparent: true,
      opacity: 0.42,
    });
    const baseDisc = new THREE.Mesh(baseDiscGeo, baseDiscMat);
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.y = -0.62;
    scene.add(baseDisc);
    disposables.push(baseDiscGeo, baseDiscMat);

    // Floating ambient particles
    const moteCount = 140;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const angle = (i / moteCount) * Math.PI * 2 * 5.3;
      const dist = 3 + ((i * 73) % 100) / 100 * 17;
      motePositions[i * 3] = Math.cos(angle) * dist;
      motePositions[i * 3 + 1] = -0.2 + ((i * 41) % 100) / 100 * 7.5;
      motePositions[i * 3 + 2] = Math.sin(angle) * dist;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.12,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);
    disposables.push(moteGeo, moteMat);

    // Build department platforms
    const hubNode = nodes.find((n) => n.isHub) ?? nodes[0];

    nodes.forEach((node) => {
      const pod = new THREE.Group();
      pod.position.set(node.position[0], node.position[1], node.position[2]);
      const accent = new THREE.Color(node.accentHex);

      // Textured glowing floor disc
      const floorTex = createFloorDiscTexture(node.accentHex);
      const topGeo = new THREE.CircleGeometry(node.radius, 64);
      const topMat = new THREE.MeshBasicMaterial({
        map: floorTex,
        transparent: true,
        opacity: 0.96,
      });
      const topDisc = new THREE.Mesh(topGeo, topMat);
      topDisc.rotation.x = -Math.PI / 2;
      topDisc.position.y = 0.02;
      topDisc.userData = { deptId: node.id };
      pod.add(topDisc);
      clickableMeshes.push(topDisc);
      disposables.push(floorTex, topGeo, topMat);

      // Thick translucent glass cylinder body
      const cylH = node.isHub ? 0.85 : 0.42;
      const cylGeo = new THREE.CylinderGeometry(node.radius, node.radius * 0.96, cylH, 64, 1, true);
      const cylMat = new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: node.isHub ? 0.35 : 0.25,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        roughness: 0.25,
        metalness: 0.5,
      });
      const cyl = new THREE.Mesh(cylGeo, cylMat);
      cyl.position.y = -cylH / 2;
      cyl.userData = { deptId: node.id };
      pod.add(cyl);
      clickableMeshes.push(cyl);
      disposables.push(cylGeo, cylMat);

      // Glowing outer neon rim torus
      const rimGeo = new THREE.TorusGeometry(node.radius, node.isHub ? 0.095 : 0.075, 14, 96);
      const rimMat = new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.95,
      });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.02;
      pod.add(rim);
      disposables.push(rimGeo, rimMat);

      // Bottom glow ring
      const botRimGeo = new THREE.TorusGeometry(node.radius * 0.96, 0.04, 10, 80);
      const botRimMat = new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.55,
      });
      const botRim = new THREE.Mesh(botRimGeo, botRimMat);
      botRim.rotation.x = Math.PI / 2;
      botRim.position.y = -cylH;
      pod.add(botRim);
      disposables.push(botRimGeo, botRimMat);

      // Underside radial energy pool
      const poolGeo = new THREE.CircleGeometry(node.radius * 1.18, 48);
      const poolMat = new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.14,
      });
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = -cylH - 0.05;
      pod.add(pool);
      disposables.push(poolGeo, poolMat);

      // Central console or hub table
      if (node.isHub) {
        // Tiered executive command table
        const pedGeo = new THREE.CylinderGeometry(1.15, 1.35, 0.55, 32);
        const pedMat = new THREE.MeshStandardMaterial({
          color: 0x0e213e,
          emissive: accent,
          emissiveIntensity: 0.25,
          roughness: 0.3,
          metalness: 0.65,
        });
        const ped = new THREE.Mesh(pedGeo, pedMat);
        ped.position.y = 0.28;
        pod.add(ped);
        disposables.push(pedGeo, pedMat);

        // Rotating holographic core ring above table
        const holoRingGeo = new THREE.TorusGeometry(0.92, 0.045, 12, 64);
        const holoRingMat = new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.9,
        });
        const holoRing = new THREE.Mesh(holoRingGeo, holoRingMat);
        holoRing.rotation.x = Math.PI / 2;
        holoRing.position.y = 0.92;
        pod.add(holoRing);
        animatedRings.push(holoRing);
        disposables.push(holoRingGeo, holoRingMat);

        // Outer gold halo orbiting core
        const goldHaloGeo = new THREE.TorusGeometry(1.25, 0.03, 10, 64);
        const goldHaloMat = new THREE.MeshBasicMaterial({
          color: 0xffe4a1,
          transparent: true,
          opacity: 0.65,
        });
        const goldHalo = new THREE.Mesh(goldHaloGeo, goldHaloMat);
        goldHalo.rotation.x = Math.PI / 2.6;
        goldHalo.position.y = 1.15;
        pod.add(goldHalo);
        animatedRings.push(goldHalo);
        disposables.push(goldHaloGeo, goldHaloMat);

        // Floating glowing central core gem
        const coreGeo = new THREE.OctahedronGeometry(0.28, 0);
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8 });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.position.y = 1.15;
        pod.add(core);
        animatedRings.push(core);
        disposables.push(coreGeo, coreMat);
      } else {
        // Curved desk / console arc
        const deskGeo = new THREE.BoxGeometry(1.6, 0.48, 0.65);
        const deskMat = new THREE.MeshStandardMaterial({
          color: 0x102744,
          emissive: accent,
          emissiveIntensity: 0.18,
          roughness: 0.35,
          metalness: 0.55,
        });
        const desk = new THREE.Mesh(deskGeo, deskMat);
        desk.position.set(0, 0.24, -0.55);
        pod.add(desk);
        disposables.push(deskGeo, deskMat);

        // Floating holographic UI screen above desk
        const scrTex = createScreenTexture(node.accentHex);
        const scrGeo = new THREE.PlaneGeometry(1.85, 1.05);
        const scrMat = new THREE.MeshBasicMaterial({
          map: scrTex,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        });
        const scr = new THREE.Mesh(scrGeo, scrMat);
        scr.position.set(0, 1.25, -0.95);
        pod.add(scr);
        disposables.push(scrTex, scrGeo, scrMat);

        // Secondary angled holographic side display
        const sideScrGeo = new THREE.PlaneGeometry(0.95, 0.62);
        const sideScr = new THREE.Mesh(sideScrGeo, scrMat);
        sideScr.position.set(1.05, 1.05, -0.45);
        sideScr.rotation.y = -0.6;
        pod.add(sideScr);
        disposables.push(sideScrGeo);
      }

      // Stylized human agents standing on each platform facing the central table/console
      const agentCount = Math.min(3, Math.max(1, node.agentsCount));
      const activeWorkers = Math.min(agentCount, Math.max(0, node.activeCount));
      let primaryWorker: THREE.Object3D | null = null;
      let primaryDefaultQuat = new THREE.Quaternion();
      for (let i = 0; i < agentCount; i++) {
        const isWorking = i < activeWorkers;
        const fig = createAgentFigure(node.accentHex, i, node.id.charCodeAt(0));
        fig.userData.isWorking = isWorking;
        fig.userData.agentId = `${node.id}-agent-${i}`;
        fig.userData.deptId = node.id;
        fig.userData.idleSlot = i;

        const ang = node.isHub
          ? (i / agentCount) * Math.PI * 2 + 0.45
          : Math.PI * 0.28 + (i / Math.max(1, agentCount - 1 || 1)) * Math.PI * 0.44;
        const dist = node.isHub ? 1.85 : 1.08;
        const fx = Math.cos(ang) * dist;
        const fz = Math.sin(ang) * dist + (node.isHub ? 0 : 0.22);
        fig.position.set(fx, 0.02, fz);
        // Face inward toward the table/console (local pod direction)
        const lookX = 0;
        const lookZ = node.isHub ? 0 : -0.75;
        fig.rotation.y = Math.atan2(lookX - fx, lookZ - fz);
        pod.add(fig);
        animatedAgents.push(fig);

        if (i === 0) {
          primaryWorker = fig;
          primaryDefaultQuat = fig.quaternion.clone();
        }

        if (!isWorking) {
          bubbleAnchors.push({
            id: `${node.id}-agent-${i}`,
            deptId: node.id,
            agentIndex: i,
            fig,
            localOffsetY: 1.92,
          });
        }
      }

      // Office paper shredder stationed right inside each department pod
      const shredderAssembly = createShredderAssembly(node.accentHex, {
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      });
      const shredOffset = node.isHub
        ? new THREE.Vector3(1.55, 0.02, 1.35)
        : new THREE.Vector3(-1.35, 0.02, 0.45);
      shredderAssembly.group.position.copy(shredOffset);
      shredderAssembly.group.scale.setScalar(0.86);
      shredderAssembly.group.rotation.y = Math.atan2(-shredOffset.x, 1.6 - shredOffset.z);
      shredderAssembly.group.visible = false;
      pod.add(shredderAssembly.group);
      disposables.push(shredderAssembly);
      if (primaryWorker) {
        shredders[node.id] = {
          assembly: shredderAssembly,
          worker: primaryWorker,
          defaultLook: new THREE.Vector3(primaryDefaultQuat.x, primaryDefaultQuat.y, primaryDefaultQuat.z),
          lastEventId: null,
        };
        primaryWorker.userData.defaultRotY = primaryWorker.rotation.y;
      }

      // Invisible hit target cylinder for easy clicking
      const hitGeo = new THREE.CylinderGeometry(node.radius * 1.05, node.radius * 1.05, 2.2, 24);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 0.8;
      hit.userData = { deptId: node.id };
      pod.add(hit);
      clickableMeshes.push(hit);
      disposables.push(hitGeo, hitMat);

      scene.add(pod);
      labelAnchors.push({
        id: node.id,
        anchor: new THREE.Vector3(node.position[0], node.position[1] + (node.isHub ? 2.55 : 2.35), node.position[2]),
      });

      // Curved glowing conduit bridges from Executive hub to each surrounding pod
      if (!node.isHub && hubNode) {
        const start = new THREE.Vector3(hubNode.position[0], hubNode.position[1] - 0.3, hubNode.position[2]);
        const end = new THREE.Vector3(node.position[0], node.position[1] - 0.12, node.position[2]);
        const dir = new THREE.Vector3().subVectors(end, start).normalize();
        const p1 = start.clone().addScaledVector(dir, hubNode.radius - 0.1);
        const p4 = end.clone().addScaledVector(dir, -(node.radius - 0.1));
        const mid = new THREE.Vector3().lerpVectors(p1, p4, 0.5);
        mid.y += 0.35;

        const curve = new THREE.CatmullRomCurve3([p1, mid, p4]);
        const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.08, 10, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.42,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        scene.add(tube);
        disposables.push(tubeGeo, tubeMat);

        // Two traveling light pulse orbs per bridge
        for (let p = 0; p < 2; p++) {
          const orbGeo = new THREE.SphereGeometry(0.14, 12, 12);
          const orbMat = new THREE.MeshBasicMaterial({ color: 0xeefbff });
          const orb = new THREE.Mesh(orbGeo, orbMat);
          scene.add(orb);
          pulses.push({ curve, mesh: orb, offset: p * 0.5, speed: 0.22 + (p * 0.05) });
          disposables.push(orbGeo, orbMat);
        }
      }
    });

    // Raycaster click handler
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const deptId = hits[0].object.userData.deptId as string | undefined;
        if (deptId) {
          onSelectRef.current?.(selectedIdRef.current === deptId ? undefined : deptId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp viewport sizing
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Animation loop
    let rafId = 0;
    let lastDepth: 'OVERVIEW' | 'DEPARTMENT' | 'WORKSTATION' = 'OVERVIEW';
    const clock = new THREE.Clock();
    const tmpVec = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (cameraGoalRef.current) {
        camera.position.lerp(cameraGoalRef.current.pos, 0.065);
        controls.target.lerp(cameraGoalRef.current.target, 0.065);
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.08 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.08
        ) {
          cameraGoalRef.current = null;
        }
      } else if (autoOrbitRef.current && motionRef.current) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.55;
      } else {
        controls.autoRotate = false;
      }

      controls.update();

      if (motionRef.current) {
        animatedRings.forEach((r, i) => {
          r.rotation.z = elapsed * (i % 2 === 0 ? 0.5 : -0.35);
          r.rotation.y = elapsed * 0.45;
        });
        const activeShred = shredEventRef.current;
        const nowMs = Date.now();
        const isShredLive = Boolean(activeShred && nowMs < activeShred.expiresAt);
        const shredProgress = isShredLive && activeShred
          ? ((nowMs - activeShred.startedAt) % 5200) / 5200
          : 0;

        Object.entries(shredders).forEach(([deptId, entry]) => {
          const isThisDept = Boolean(isShredLive && activeShred && activeShred.deptId === deptId);
          entry.assembly.group.visible = isThisDept;
          if (isThisDept && activeShred) {
            if (entry.lastEventId !== activeShred.eventId) {
              entry.lastEventId = activeShred.eventId;
              entry.assembly.setPaperTexture(
                createMissionPaperTexture(
                  activeShred.missionTitle,
                  activeShred.departmentName,
                  activeShred.accentHex
                )
              );
            }
            entry.assembly.update(shredProgress, elapsed, true);
            const sx = entry.assembly.group.position.x - entry.worker.position.x;
            const sz = entry.assembly.group.position.z - entry.worker.position.z;
            entry.worker.rotation.y = Math.atan2(sx, sz);
            entry.worker.userData.isShreddingNow = true;
          } else {
            entry.assembly.update(0, elapsed, false);
            if (entry.worker.userData.isShreddingNow) {
              entry.worker.rotation.y = (entry.worker.userData.defaultRotY as number) || 0;
              entry.worker.userData.isShreddingNow = false;
            }
          }
        });

        animatedAgents.forEach((fig) => {
          const off = (fig.userData.bobOffset as number) || 0;
          const isWorking = Boolean(fig.userData.isWorking);
          const isShreddingNow = Boolean(fig.userData.isShreddingNow);
          const parts = fig.userData.parts as
            | {
                torso: THREE.Mesh;
                headGroup: THREE.Group;
                lUpper: THREE.Mesh;
                lFore: THREE.Mesh;
                lHand: THREE.Mesh;
                rUpper: THREE.Mesh;
                rFore: THREE.Mesh;
                rHand: THREE.Mesh;
                tablet: THREE.Mesh;
                tabletMat: THREE.MeshBasicMaterial;
                badge: THREE.Mesh;
              }
            | undefined;

          if (isShreddingNow) {
            fig.position.y = 0.02 + Math.abs(Math.sin(elapsed * 8.5)) * 0.03;
            if (parts) {
              parts.tablet.visible = false;
              parts.torso.rotation.x = 0.16 + Math.sin(elapsed * 6) * 0.04;
              parts.headGroup.rotation.x = 0.24 + Math.sin(elapsed * 7) * 0.06;
              parts.headGroup.rotation.y = Math.sin(elapsed * 4) * 0.08;
              // Pump both arms downward feeding the mission sheet into the shredder
              const feedBob = Math.sin(shredProgress * Math.PI * 2) * 0.12;
              parts.lUpper.rotation.x = -0.78 + feedBob;
              parts.rUpper.rotation.x = -0.78 + feedBob;
              parts.lFore.rotation.x = -1.25 + feedBob * 0.6;
              parts.rFore.rotation.x = -1.25 + feedBob * 0.6;
              parts.lHand.position.y = 1.06 - feedBob * 0.45;
              parts.rHand.position.y = 1.06 - feedBob * 0.45;
            }
          } else if (isWorking) {
            if (parts) parts.tablet.visible = true;
            // Active assignment motion: energetic breathing, nodding, leaning forward, tapping tablet
            fig.position.y = 0.02 + Math.abs(Math.sin(elapsed * 3.4 + off)) * 0.045;
            if (parts) {
              parts.torso.rotation.x = 0.08 + Math.sin(elapsed * 2.8 + off) * 0.03;
              parts.torso.rotation.y = Math.sin(elapsed * 1.9 + off) * 0.08;
              parts.headGroup.rotation.x = 0.14 + Math.sin(elapsed * 4.2 + off) * 0.07;
              parts.headGroup.rotation.y = Math.sin(elapsed * 2.3 + off) * 0.18;

              // Right arm actively typing/gesturing on holographic tablet
              parts.rUpper.rotation.x = -0.35 + Math.sin(elapsed * 6.5 + off) * 0.1;
              parts.rFore.rotation.x = -1.1 + Math.sin(elapsed * 7.8 + off) * 0.18;
              parts.rHand.position.y = 0.99 + Math.sin(elapsed * 9.0 + off) * 0.045;
              parts.rHand.position.x = 0.12 + Math.cos(elapsed * 5.0 + off) * 0.04;

              // Left arm steadying tablet
              parts.lFore.rotation.x = -1.18 + Math.sin(elapsed * 3.2 + off) * 0.05;
              parts.tablet.position.y = 1.04 + Math.sin(elapsed * 3.4 + off) * 0.02;
              parts.tabletMat.opacity = 0.72 + Math.sin(elapsed * 5.5 + off) * 0.2;
            }
          } else {
            if (parts) parts.tablet.visible = true;
            // Idle bored motion: slow lazy sway, head turning left/right, slightly dropped tablet
            fig.position.y = 0.02 + Math.sin(elapsed * 1.2 + off) * 0.015;
            if (parts) {
              parts.torso.rotation.x = -0.04 + Math.sin(elapsed * 0.9 + off) * 0.025;
              parts.torso.rotation.y = Math.sin(elapsed * 0.7 + off) * 0.12;
              parts.headGroup.rotation.x = -0.03 + Math.sin(elapsed * 1.1 + off) * 0.05;
              parts.headGroup.rotation.y = Math.sin(elapsed * 0.85 + off) * 0.42;

              // Relaxed arms, bored sighing rhythm
              parts.rUpper.rotation.x = -0.08 + Math.sin(elapsed * 1.2 + off) * 0.03;
              parts.rFore.rotation.x = -0.78 + Math.sin(elapsed * 1.2 + off) * 0.04;
              parts.rHand.position.y = 0.91 + Math.sin(elapsed * 1.2 + off) * 0.02;
              parts.lFore.rotation.x = -0.92;
              parts.tablet.position.y = 0.96;
              parts.tabletMat.opacity = 0.26 + Math.sin(elapsed * 1.5 + off) * 0.08;
            }
          }
        });
        pulses.forEach((p) => {
          const t = (elapsed * p.speed + p.offset) % 1;
          p.curve.getPointAt(t, p.mesh.position);
        });
        motes.rotation.y = elapsed * 0.018;
      }

      renderer.render(scene, camera);

      // Update projected billboard labels directly (zero React re-render overhead)
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      labelAnchors.forEach(({ id, anchor }) => {
        const el = labelRefs.current[id];
        if (!el) return;
        tmpVec.copy(anchor).project(camera);
        if (tmpVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const x = (tmpVec.x * 0.5 + 0.5) * cw;
        const y = (-tmpVec.y * 0.5 + 0.5) * ch;
        el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
      });

      // Project funny bored speech bubbles right above idle workers' heads
      const activeDeptFilter = selectedIdRef.current;
      bubbleAnchors.forEach(({ id, deptId, fig, localOffsetY }) => {
        const el = bubbleRefs.current[id];
        if (!el) return;
        // When focused on a specific department, show that pod's idle bubbles prominently;
        // in Overview, show at most one rotating idle bubble per pod to stay crisp & readable
        const isFocusedPod = activeDeptFilter === deptId;
        const slotIndex = (fig.userData.idleSlot as number) || 0;
        const currentPhaseSlot = Math.floor(elapsed / 7 + deptId.charCodeAt(0)) % 3;
        const showInOverview = !activeDeptFilter && (slotIndex === currentPhaseSlot || slotIndex === 2);

        if (activeDeptFilter && !isFocusedPod) {
          el.style.opacity = '0';
          return;
        }
        if (!activeDeptFilter && !showInOverview) {
          el.style.opacity = '0';
          return;
        }

        fig.getWorldPosition(tmpVec);
        tmpVec.y += localOffsetY;
        tmpVec.project(camera);
        if (tmpVec.z > 1) {
          el.style.opacity = '0';
          return;
        }
        const x = (tmpVec.x * 0.5 + 0.5) * cw;
        const y = (-tmpVec.y * 0.5 + 0.5) * ch;
        const clampedX = Math.max(62, Math.min(cw - 62, x));
        const clampedY = Math.max(38, Math.min(ch - 38, y));
        el.style.transform = `translate(-50%, -100%) translate(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px)`;
        el.style.opacity = isFocusedPod ? '1' : cw < 640 ? '0.88' : '0.94';
      });

      // Project live shredding speech bubble above active department worker
      const shredEl = shredBubbleRef.current;
      const curShred = shredEventRef.current;
      if (shredEl) {
        if (curShred && Date.now() < curShred.expiresAt && shredders[curShred.deptId]) {
          shredders[curShred.deptId].worker.getWorldPosition(tmpVec);
          tmpVec.y += 2.05;
          tmpVec.project(camera);
          if (tmpVec.z <= 1) {
            const x = (tmpVec.x * 0.5 + 0.5) * cw;
            const y = (-tmpVec.y * 0.5 + 0.5) * ch;
            const cx = Math.max(82, Math.min(cw - 82, x));
            const cy = Math.max(46, Math.min(ch - 46, y));
            shredEl.style.transform = `translate(-50%, -100%) translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
            shredEl.style.opacity = '1';
          } else {
            shredEl.style.opacity = '0';
          }
        } else {
          shredEl.style.opacity = '0';
        }
      }

      const dist = camera.position.distanceTo(controls.target);
      const nextDepth = dist < 9.5 ? 'WORKSTATION' : dist < 16 ? 'DEPARTMENT' : 'OVERVIEW';
      if (nextDepth !== lastDepth) {
        lastDepth = nextDepth;
        setDepthLabel(nextDepth);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      const disposedSet = new Set<{ dispose: () => void }>();
      const safeDispose = (obj: { dispose?: () => void } | null | undefined) => {
        if (obj && typeof obj.dispose === 'function' && !disposedSet.has(obj as { dispose: () => void })) {
          disposedSet.add(obj as { dispose: () => void });
          obj.dispose();
        }
      };
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
          safeDispose(child.geometry);
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => safeDispose(m));
        }
      });
      disposables.forEach((d) => safeDispose(d));
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [nodes]);

  return (
    <div
      className={cn('relative h-full w-full overflow-hidden select-none', className)}
      style={{
        background:
          'radial-gradient(ellipse 75% 65% at 50% 42%, rgba(28, 72, 130, 0.52) 0%, rgba(9, 20, 42, 0.92) 56%, #040914 100%)',
      }}
    >
      {/* Subtle architectural perspective grid haze */}
      <div className="ambient-grid pointer-events-none absolute inset-0 opacity-25" />

      {/* WebGL Canvas Host */}
      <div ref={containerRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

      {/* Floating Crisp Department Callout Pills */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {nodes.map((node) => {
          const isSelected = selectedId === node.id;
          return (
            <button
              key={node.id}
              ref={(el) => {
                labelRefs.current[node.id] = el;
              }}
              type="button"
              onClick={() => onSelectDepartment?.(isSelected ? undefined : node.id)}
              className={cn(
                'absolute left-0 top-0 rounded-lg border px-1.5 py-1 sm:px-2.5 sm:py-1.5 text-left backdrop-blur-md transition-shadow cursor-pointer',
                isSelected ? 'ring-1 ring-white/40' : 'hover:border-white/45'
              )}
              style={{
                borderColor: isSelected ? node.accentHex : `${node.accentHex}77`,
                background: isSelected
                  ? 'rgba(11, 26, 48, 0.92)'
                  : 'rgba(8, 19, 38, 0.80)',
                boxShadow: isSelected
                  ? `0 0 22px -2px ${node.accentHex}99`
                  : `0 6px 20px -8px rgba(0,0,0,0.85), 0 0 12px -6px ${node.accentHex}66`,
                willChange: 'transform',
                opacity: 0,
              }}
            >
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: node.accentHex,
                    boxShadow: `0 0 8px ${node.accentHex}`,
                  }}
                />
                <span className="text-[9.5px] sm:text-[11px] font-semibold tracking-wide text-white">
                  {node.shortName}
                </span>
              </div>
              <div className="mt-0.5 pl-3 sm:pl-3.5 font-mono text-[7.5px] sm:text-[8.5px] tracking-[0.12em] sm:tracking-[0.14em] text-[#9EB7D4] uppercase">
                {node.activeCount} ACTIVE · {node.healthPct}%
              </div>
            </button>
          );
        })}

        {/* Funny bored speech bubbles projected above idle workers */}
        {idleBubbles.map((bubble) => {
          const text = BORED_IDLE_QUIPS[(bubble.quipOffset + quipTick) % BORED_IDLE_QUIPS.length];
          return (
            <div
              key={bubble.id}
              ref={(el) => {
                bubbleRefs.current[bubble.id] = el;
              }}
              className="pointer-events-none absolute left-0 top-0 max-w-[116px] sm:max-w-[152px] rounded-xl border border-slate-300/35 bg-white/95 px-2 py-1 text-[8.5px] sm:text-[9.5px] font-medium leading-snug text-slate-900 shadow-lg transition-opacity duration-300"
              style={{
                opacity: 0,
                willChange: 'transform, opacity',
                boxShadow: `0 6px 18px -6px rgba(0,0,0,0.65), 0 0 0 1px ${bubble.accentHex}33`,
              }}
            >
              <span className="block">{text}</span>
              <span
                aria-hidden="true"
                className="absolute left-1/2 -bottom-1.5 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-slate-300/35 bg-white/95"
              />
            </div>
          );
        })}

        {/* Active Shredding Mission speech bubble */}
        {activeShredEvent ? (
          <div
            ref={shredBubbleRef}
            className="pointer-events-none absolute left-0 top-0 max-w-[190px] rounded-xl border border-red-400/70 bg-red-950/95 px-2.5 py-1.5 text-[10px] font-semibold leading-snug text-red-50 shadow-xl transition-opacity duration-200"
            style={{ opacity: 0, willChange: 'transform, opacity' }}
          >
            <span className="block text-[8.5px] font-mono tracking-wider text-red-300 uppercase">
              Shredding Mission
            </span>
            <span className="block">{activeShredEvent.quip}</span>
            <span
              aria-hidden="true"
              className="absolute left-1/2 -bottom-1.5 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-red-400/70 bg-red-950/95"
            />
          </div>
        ) : null}
      </div>

      {/* Top-Left Depth Indicator matching reference screenshot */}
      {showHud ? (
        <div className="pointer-events-none absolute top-4 left-4 z-20 flex flex-col gap-2">
          <div className="inline-flex items-center gap-2 rounded-lg border border-sky-400/30 bg-[#071426]/80 px-3 py-1.5 backdrop-blur-md">
            <span className="font-mono text-[10px] tracking-[0.16em] text-slate-300 uppercase">
              Depth:
            </span>
            <span className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#38BDF8] uppercase">
              {depthLabel}
            </span>
          </div>
        </div>
      ) : null}

      {/* Vignette edge polish */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ boxShadow: 'inset 0 0 140px 28px rgba(4, 9, 20, 0.72)' }}
      />
    </div>
  );
}

export default HoloHeadquarters3D;
