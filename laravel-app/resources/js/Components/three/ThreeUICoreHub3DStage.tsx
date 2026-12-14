import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ARCH_CHAPTERS,
  CAMERA_PRESETS,
  HARDWARE_HOTSPOTS,
  SIMULATION_SCENARIOS,
  type CameraFocusPresetId,
  type CoreHubPhase,
  type HardwareHotspotSpec,
  type SimulationScenarioId,
} from "./banyuweningHardwareCatalog";

export type { CoreHubPhase, SimulationScenarioId, CameraFocusPresetId };

export interface ThreeUICoreHub3DStageProps {
  activePhase: CoreHubPhase;
  progress: number;
  className?: string;
  externalScenario?: SimulationScenarioId | null;
  focusedHotspotId?: string | null;
  onSelectPhaseFrom3D?: (phase: CoreHubPhase) => void;
  onScenarioChange?: (scenario: SimulationScenarioId) => void;
  onClearFocusedHotspot?: () => void;
}

declare global {
  interface Window {
    THREE?: any;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createStudioEnv(THREE: any, renderer: any): any {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const roomMat = new THREE.MeshBasicMaterial({ color: 0x101a19, side: THREE.BackSide });
  const room = new THREE.Mesh(boxGeo, roomMat);
  room.scale.set(26, 20, 26);
  envScene.add(room);

  const panels: Array<[number, number, number, number, number, number, number, number]> = [
    [-8, 6.8, 7.5, 6.5, 4.2, 0.2, 1.35, 0xf2efe7],
    [9, 5.4, -5.5, 5.5, 4.2, 0.2, 1.15, 0x8cc2ba],
    [0, 9.2, 0.5, 6.5, 0.2, 6.5, 1.28, 0xd6c39a],
    [-4.5, 2.6, -8.5, 4.5, 2.4, 0.2, 0.88, 0x33706a],
    [5.5, 3.2, 8.0, 4.2, 2.2, 0.2, 0.92, 0xf2efe7],
  ];
  const panelMats: any[] = [];
  for (const [x, y, z, sx, sy, sz, intensity, tint] of panels) {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(tint).multiplyScalar(intensity),
    });
    panelMats.push(m);
    const mesh = new THREE.Mesh(boxGeo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    envScene.add(mesh);
  }
  const rt = pmrem.fromScene(envScene, 0.035);
  boxGeo.dispose();
  roomMat.dispose();
  panelMats.forEach((m) => m.dispose());
  pmrem.dispose();
  return rt;
}

function createRoundedBoxGeo(
  THREE: any,
  w: number,
  h: number,
  d: number,
  r: number,
  bevel: number
) {
  const s = new THREE.Shape();
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  s.moveTo(-hw, -d / 2);
  s.lineTo(hw, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -hd);
  s.lineTo(w / 2, hd);
  s.quadraticCurveTo(w / 2, d / 2, hw, d / 2);
  s.lineTo(-hw, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, hd);
  s.lineTo(-w / 2, -hd);
  s.quadraticCurveTo(-w / 2, -d / 2, -hw, -d / 2);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.02, h - bevel * 2),
    steps: 1,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Generates high-DPI Double-Layer FR-4 Texture for BanyuWening_CoreHub_v4_THT_LOKAL (168 x 114 mm)
 * featuring 45-deg traces, 316 untented jumper vias, top Wi-Fi antenna cutout, MH1-MH4, & silkscreen.
 */
function createCoreHubV4PcbTexture(THREE: any, maxAniso: number) {
  const W = 1024;
  const H = 696; // matches 168 x 114 mm exact ratio
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Matte emerald FR-4 soldermask base
  ctx.fillStyle = "#0C3B2E";
  ctx.fillRect(0, 0, W, H);

  // Subtle bottom GND copper pour sheen
  ctx.fillStyle = "rgba(24, 102, 78, 0.42)";
  ctx.fillRect(14, 14, W - 28, H - 28);

  // Wi-Fi Antenna Copper Keepout Cutout under ESP32 top edge (matching Altium cutout)
  ctx.fillStyle = "#08221A";
  ctx.fillRect(325, 14, 195, 76);
  ctx.strokeStyle = "rgba(214, 195, 154, 0.55)";
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(325, 14, 195, 76);
  ctx.setLineDash([]);

  // 45-degree chamfered copper buses (Top & Bottom routing visualization)
  ctx.strokeStyle = "#1E785D";
  ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const y0 = 110 + i * 22;
    ctx.beginPath();
    ctx.moveTo(46, y0);
    const knee = 200 + ((i * 53) % 480);
    const dir = i % 2 === 0 ? 22 : -22;
    ctx.lineTo(knee, y0);
    ctx.lineTo(knee + 22, y0 + dir);
    ctx.lineTo(W - 46, y0 + dir);
    ctx.stroke();
  }

  // High-current gold-tinned power rails (VBUS_RAW, 5V_SYS, 3V3_SYS)
  ctx.strokeStyle = "#CFAF76";
  ctx.lineWidth = 4.5;
  const powerPaths: Array<Array<[number, number]>> = [
    [
      [68, 220],
      [148, 220],
      [172, 244],
      [172, 415],
      [92, 415],
    ],
    [
      [68, 305],
      [142, 305],
      [172, 275],
    ],
    [
      [255, 620],
      [340, 560],
      [640, 560],
      [790, 620],
    ],
    [
      [840, 180],
      [940, 180],
      [960, 200],
      [960, 460],
    ],
  ];
  for (const pts of powerPaths) {
    ctx.beginPath();
    pts.forEach(([px, py], idx) => {
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // Representative Untented Jumper Vias (Non-PTH local fab ready - 316 vias pattern)
  for (let i = 0; i < 120; i++) {
    const vx = 68 + ((i * 137) % (W - 136));
    const vy = 98 + ((i * 89) % (H - 160));
    ctx.fillStyle = "#DEC690";
    ctx.beginPath();
    ctx.arc(vx, vy, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#081412";
    ctx.beginPath();
    ctx.arc(vx, vy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4x M3 Mounting Holes (MH1..MH4) at corners
  for (const [mx, my] of [
    [32, 32],
    [W - 32, 32],
    [32, H - 32],
    [W - 32, H - 32],
  ]) {
    ctx.fillStyle = "#E4CFA0";
    ctx.beginPath();
    ctx.arc(mx, my, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#091312";
    ctx.beginPath();
    ctx.arc(mx, my, 9.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Component Silkscreen Outlines & Plain Labels
  ctx.strokeStyle = "rgba(244, 242, 234, 0.82)";
  ctx.lineWidth = 2;
  const silkBoxes: Array<[number, number, number, number, string]> = [
    [315, 92, 215, 290, "OTAK ALAT UTAMA"],
    [255, 510, 155, 72, "BACA SENSOR 1"],
    [445, 510, 155, 72, "BACA SENSOR 2"],
    [635, 510, 155, 72, "BACA SENSOR 3"],
    [575, 110, 95, 175, "SAKLAR 1"],
    [575, 305, 95, 175, "SAKLAR 2"],
    [360, 405, 100, 75, "JAM & MEMORI"],
    [475, 405, 85, 75, "LAYAR"],
    [46, 175, 86, 66, "LISTRIK PLN"],
    [46, 265, 86, 66, "BATERAI"],
    [46, 365, 74, 125, "STABILIZER"],
    [150, 120, 105, 65, "PENGISI BATERAI"],
    [150, 215, 110, 88, "ANTI MATI"],
    [150, 330, 85, 55, "ARUS AMAN"],
    [245, 622, 130, 44, "KOLAM 1"],
    [400, 622, 130, 44, "KOLAM 2"],
    [555, 622, 130, 44, "KOLAM 3"],
    [710, 622, 130, 44, "KOLAM 4"],
    [710, 105, 88, 360, "AERATOR/POMPA"],
    [840, 105, 145, 145, "JALUR PAKAN"],
    [840, 275, 145, 140, "TANGKI PAKAN"],
    [840, 435, 145, 145, "CADANGAN"],
  ];
  ctx.fillStyle = "#F4F2EA";
  ctx.font = "bold 13px monospace";
  for (const [bx, by, bw, bh, lbl] of silkBoxes) {
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillText(lbl, bx + 6, by + 16);
  }

  // Board Header & Developer Silkscreen
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 19px monospace";
  ctx.fillText("PAPAN UTAMA BANYUWENING (1-4 KOLAM)", 68, 44);
  ctx.font = "600 14px monospace";
  ctx.fillStyle = "#CFE8E2";
  ctx.fillText("KOTAK KENDALI OTOMATIS · RAPI & MUDAH DIRAWAT · Tim BanyuWening", 68, 678);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-DPI Double-Layer FR-4 Texture for BanyuWening_PondSensor_v3_THT_LOKAL (60 x 45 mm)
 */
function createPondSensorV3PcbTexture(THREE: any, maxAniso: number) {
  const W = 512;
  const H = 384; // matches 60 x 45 mm ratio
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0D4234";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(28, 118, 92, 0.35)";
  ctx.fillRect(10, 10, W - 20, H - 20);

  // 45-deg traces
  ctx.strokeStyle = "#CFAF76";
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const y0 = 76 + i * 32;
    ctx.beginPath();
    ctx.moveTo(54, y0);
    ctx.lineTo(205, y0);
    ctx.lineTo(228, y0 + (i % 2 === 0 ? 16 : -16));
    ctx.lineTo(445, y0 + (i % 2 === 0 ? 16 : -16));
    ctx.stroke();
  }

  // 13 Untented vias
  for (let i = 0; i < 13; i++) {
    const vx = 110 + ((i * 71) % 300);
    const vy = 70 + ((i * 53) % 240);
    ctx.fillStyle = "#E5CFA0";
    ctx.beginPath();
    ctx.arc(vx, vy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#081412";
    ctx.beginPath();
    ctx.arc(vx, vy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4 corner M2.5 mounting holes
  for (const [mx, my] of [
    [24, 24],
    [W - 24, 24],
    [24, H - 24],
    [W - 24, H - 24],
  ]) {
    ctx.fillStyle = "#E4CFA0";
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#091312";
    ctx.beginPath();
    ctx.arc(mx, my, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Silkscreen markings
  ctx.strokeStyle = "rgba(244, 242, 234, 0.85)";
  ctx.lineWidth = 2;
  ctx.strokeRect(420, 62, 56, 250);
  ctx.strokeRect(32, 62, 62, 235);
  ctx.strokeRect(128, 66, 250, 125);
  ctx.strokeRect(128, 210, 250, 96);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 15px monospace";
  ctx.fillText("PAPAN SENSOR PINGGIR KOLAM", 44, 34);
  ctx.font = "bold 12px monospace";
  ctx.fillText("SENSOR AIR", 36, 56);
  ctx.fillText("PEREDAM GANGGUAN", 136, 84);
  ctx.fillText("PENGAWET ANTI-KARAT", 136, 228);
  ctx.fillText("KABEL", 422, 56);
  ctx.fillText("SUHU AIR     PELAMPUNG", 110, 366);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an articulated 3D Catfish (Clarias gariepinus / Ikan Lele) with 8 kumis/barbels,
 * dorsal/anal ribbon fins, caudal paddle tail, and real-time undulating swimming deformation.
 */
interface CatfishRig {
  root: any;
  headAnchor: any;
  bodyGeo: any;
  basePositions: Float32Array;
  uCoords: Float32Array;
  scale: number;
  pondIdx: number;
  angle: number;
  speed: number;
  radius: number;
  baseY: number;
  phaseOffset: number;
}

function createOrganicCatfish(
  THREE: any,
  mats: { skin: any; fin: any; barbel: any; eye: any },
  scale: number,
  colorVariant: number,
  pondIdx: number,
  idxInPond: number
): CatfishRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const L_SEGS = 20;
  const R_SEGS = 12;
  const totalLen = 0.94;
  const zSnout = 0.42;

  const verts: number[] = [];
  const colors: number[] = [];
  const uList: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= L_SEGS; i++) {
    const u = i / L_SEGS;
    const z = zSnout - u * totalLen;
    let rx = 0.01;
    let ry = 0.01;
    let yCenter = 0;

    if (u < 0.08) {
      const k = Math.sqrt(u / 0.08);
      rx = 0.02 + 0.095 * k;
      ry = 0.014 + 0.044 * k;
      yCenter = -0.01 * (1 - k);
    } else if (u < 0.28) {
      const k = (u - 0.08) / 0.2;
      rx = lerp(0.115, 0.132, Math.sin(k * Math.PI * 0.5));
      ry = lerp(0.058, 0.09, k);
      yCenter = lerp(-0.004, 0.008, k);
    } else if (u < 0.85) {
      const k = (u - 0.28) / 0.57;
      rx = lerp(0.132, 0.016, Math.pow(k, 1.15));
      ry = lerp(0.09, 0.036, Math.pow(k, 0.85));
      yCenter = lerp(0.008, 0, k);
    } else {
      const k = (u - 0.85) / 0.15;
      const lobe = Math.sin(clamp(k * 0.95, 0, 1) * Math.PI);
      rx = lerp(0.016, 0.004, k);
      ry = 0.036 + lobe * 0.074 * (1 - k * 0.2);
    }

    for (let j = 0; j < R_SEGS; j++) {
      const theta = (j / R_SEGS) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const bellyFlatten = sinT < 0 ? 0.78 : 1.04;
      const px = cosT * rx;
      let py = yCenter + sinT * ry * bellyFlatten;

      if (sinT > 0.86 && u > 0.28 && u < 0.88) {
        const dEnv = Math.sin(((u - 0.28) / 0.6) * Math.PI);
        py += dEnv * 0.038 * Math.pow((sinT - 0.86) / 0.14, 1.3);
      }
      if (sinT < -0.86 && u > 0.48 && u < 0.88) {
        const aEnv = Math.sin(((u - 0.48) / 0.4) * Math.PI);
        py -= aEnv * 0.028 * Math.pow((-sinT - 0.86) / 0.14, 1.3);
      }

      verts.push(px, py, z);
      uList.push(u);

      const mottle =
        0.5 + 0.5 * Math.sin(u * 21 + colorVariant * 2.1 + Math.cos(theta * 3 + u * 10) * 1.3);
      const dorsalWeight = clamp((sinT + 0.45) / 1.45, 0, 1);
      const backR = lerp(0.05, 0.11, mottle);
      const backG = lerp(0.08, 0.16, mottle);
      const backB = lerp(0.08, 0.14, mottle);
      const bellyR = 0.48;
      const bellyG = 0.51;
      const bellyB = 0.46;
      const dBlend = Math.pow(dorsalWeight, 0.72);
      colors.push(lerp(bellyR, backR, dBlend), lerp(bellyG, backG, dBlend), lerp(bellyB, backB, dBlend));
    }
  }

  for (let i = 0; i < L_SEGS; i++) {
    for (let j = 0; j < R_SEGS; j++) {
      const nextJ = (j + 1) % R_SEGS;
      const a = i * R_SEGS + j;
      const b = i * R_SEGS + nextJ;
      const c = (i + 1) * R_SEGS + j;
      const d = (i + 1) * R_SEGS + nextJ;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Cap snout & tail cleanly so mesh has no open ends
  const snoutCenterIdx = verts.length / 3;
  verts.push(0, -0.008, zSnout + 0.008);
  uList.push(0);
  colors.push(0.08, 0.12, 0.11);
  for (let j = 0; j < R_SEGS; j++) {
    const nextJ = (j + 1) % R_SEGS;
    indices.push(snoutCenterIdx, j, nextJ);
  }

  const tailTipIdx = verts.length / 3;
  verts.push(0, 0, zSnout - totalLen - 0.01);
  uList.push(1);
  colors.push(0.09, 0.14, 0.13);
  const lastRingStart = L_SEGS * R_SEGS;
  for (let j = 0; j < R_SEGS; j++) {
    const nextJ = (j + 1) % R_SEGS;
    indices.push(tailTipIdx, lastRingStart + nextJ, lastRingStart + j);
  }

  const bodyGeo = new THREE.BufferGeometry();
  const basePositions = new Float32Array(verts);
  const posAttr = new THREE.BufferAttribute(new Float32Array(verts), 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  bodyGeo.setAttribute("position", posAttr);
  bodyGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  bodyGeo.setIndex(indices);
  bodyGeo.computeVertexNormals();

  const bodyMesh = new THREE.Mesh(bodyGeo, mats.skin);
  root.add(bodyMesh);

  const headAnchor = new THREE.Group();
  root.add(headAnchor);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), mats.eye);
    eye.position.set(side * 0.088, 0.032, 0.33);
    headAnchor.add(eye);
  }

  const pShape = new THREE.Shape();
  pShape.moveTo(0, 0);
  pShape.bezierCurveTo(0.08, 0.025, 0.14, -0.025, 0.12, -0.09);
  pShape.bezierCurveTo(0.07, -0.1, 0.02, -0.06, 0, -0.02);
  const pGeo = new THREE.ShapeGeometry(pShape, 8);
  const finL = new THREE.Mesh(pGeo, mats.fin);
  finL.rotation.set(Math.PI / 2 - 0.16, 0, Math.PI - 0.22);
  finL.position.set(-0.105, -0.018, 0.18);
  const finR = new THREE.Mesh(pGeo, mats.fin);
  finR.rotation.set(Math.PI / 2 - 0.16, 0, 0.22);
  finR.position.set(0.105, -0.018, 0.18);
  headAnchor.add(finL, finR);

  // 8 Tapered Organic Barbels (Kumis Lele)
  const barbelDefs = [
    { sx: 0.085, sy: -0.004, sz: 0.39, reach: 0.32, drop: 0.04, back: 0.18, r: 0.006, side: 1 },
    { sx: -0.085, sy: -0.004, sz: 0.39, reach: 0.32, drop: 0.04, back: 0.18, r: 0.006, side: -1 },
    { sx: 0.045, sy: 0.024, sz: 0.395, reach: 0.16, drop: -0.02, back: 0.07, r: 0.004, side: 1 },
    { sx: -0.045, sy: 0.024, sz: 0.395, reach: 0.16, drop: -0.02, back: 0.07, r: 0.004, side: -1 },
    { sx: 0.056, sy: -0.025, sz: 0.37, reach: 0.17, drop: 0.06, back: 0.09, r: 0.0042, side: 1 },
    { sx: -0.056, sy: -0.025, sz: 0.37, reach: 0.17, drop: 0.06, back: 0.09, r: 0.0042, side: -1 },
    { sx: 0.025, sy: -0.03, sz: 0.38, reach: 0.11, drop: 0.055, back: 0.04, r: 0.0035, side: 1 },
    { sx: -0.025, sy: -0.03, sz: 0.38, reach: 0.11, drop: 0.055, back: 0.04, r: 0.0035, side: -1 },
  ];
  for (const b of barbelDefs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(b.side * b.reach * 0.48, -b.drop * 0.45, 0.035),
      new THREE.Vector3(b.side * b.reach, -b.drop, -b.back),
    ]);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, b.r, 5, false), mats.barbel);
    mesh.position.set(b.sx, b.sy, b.sz);
    headAnchor.add(mesh);
  }

  return {
    root,
    headAnchor,
    bodyGeo,
    basePositions,
    uCoords: new Float32Array(uList),
    scale,
    pondIdx,
    angle: idxInPond * 2.4 + pondIdx * 1.1,
    speed: 0.65 + idxInPond * 0.16,
    radius: 0.25 + (idxInPond % 2) * 0.09,
    baseY: -0.03 + idxInPond * 0.032,
    phaseOffset: pondIdx * 1.7 + idxInPond * 2.1,
  };
}

function updateCatfishSwim(rig: CatfishRig, swimPhase: number, swimAmp: number, turnBend: number) {
  const posAttr = rig.bodyGeo.attributes.position;
  const arr = posAttr.array as Float32Array;
  const base = rig.basePositions;
  const uArr = rig.uCoords;
  const count = uArr.length;
  for (let i = 0; i < count; i++) {
    const u = uArr[i];
    const i3 = i * 3;
    const bodyEnv = 0.012 + 0.125 * u * u;
    const wave = Math.sin(u * 5.6 - swimPhase) * bodyEnv * swimAmp;
    const turn = turnBend * u * u * 0.22;
    arr[i3] = base[i3] + wave + turn;
    arr[i3 + 1] = base[i3 + 1];
    arr[i3 + 2] = base[i3 + 2];
  }
  posAttr.needsUpdate = true;
  rig.bodyGeo.computeVertexNormals();
  rig.headAnchor.rotation.y = -Math.sin(swimPhase) * 0.045 * swimAmp;
}

/**
 * Direct Single-Player 3D "Petambak" Character + Floating WeningBot Buddy
 * (No customizer, no multiplayer modal, no VR — immediately active on the tambak deck)
 */
interface PetambakRig {
  root: any;
  bodyGroup: any;
  legL: any;
  legR: any;
  armL: any;
  armR: any;
  weningBot: any;
  x: number;
  z: number;
  rotY: number;
  walkCycle: number;
}

function createPetambakCharacter(THREE: any): PetambakRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b895, roughness: 0.65 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xd6b574, roughness: 0.72, metalness: 0.05 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x1c6b60, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf2efe7, roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2f38, roughness: 0.68 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x121b1a, roughness: 0.42 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111918 });

  // Legs with rubber tambak boots
  const makeLeg = (sx: number) => {
    const g = new THREE.Group();
    g.position.set(sx, 0.34, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.24, 10), pantsMat);
    thigh.position.y = -0.11;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.16, 10), bootMat);
    boot.position.y = -0.26;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.16), bootMat);
    foot.position.set(0, -0.32, 0.03);
    g.add(thigh, boot, foot);
    return g;
  };
  const legL = makeLeg(-0.085);
  const legR = makeLeg(0.085);
  bodyGroup.add(legL, legR);

  // Torso (shirt + aqua-pine BanyuWening field vest)
  const torso = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.3, 0.34, 0.19, 0.05, 0.015), vestMat);
  torso.position.y = 0.51;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 12), shirtMat);
  collar.position.y = 0.68;
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.035, 0.012),
    new THREE.MeshBasicMaterial({ color: 0x8cc2ba })
  );
  badge.position.set(0.07, 0.57, 0.1);
  bodyGroup.add(torso, collar, badge);

  // Arms (right hand holds small digital pond monitor tablet)
  const makeArm = (sx: number, withTablet: boolean) => {
    const g = new THREE.Group();
    g.position.set(sx, 0.63, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.18, 10), shirtMat);
    sleeve.position.y = -0.09;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.15, 10), skinMat);
    forearm.position.y = -0.22;
    g.add(sleeve, forearm);
    if (withTablet) {
      const tab = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.016, 0.17),
        new THREE.MeshStandardMaterial({ color: 0x162221, roughness: 0.3 })
      );
      tab.position.set(0, -0.27, 0.1);
      tab.rotation.x = 0.35;
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.105, 0.14),
        new THREE.MeshBasicMaterial({ color: 0x7fd3a0 })
      );
      screen.rotation.x = -Math.PI / 2 + 0.35;
      screen.position.set(0, -0.26, 0.103);
      g.add(tab, screen);
    }
    return g;
  };
  const armL = makeArm(-0.195, false);
  const armR = makeArm(0.195, true);
  bodyGroup.add(armL, armR);

  // Head + Iconic Woven Caping Farmer Hat
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), skinMat);
  head.position.y = 0.81;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
  eyeL.position.set(-0.045, 0.82, 0.122);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
  eyeR.position.set(0.045, 0.82, 0.122);

  const capingCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.16, 20), hatMat);
  capingCone.position.y = 0.96;
  const capingRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.315, 0.014, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xa48046, roughness: 0.7 })
  );
  capingRim.rotation.x = Math.PI / 2;
  capingRim.position.y = 0.885;
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.035, 16), vestMat);
  hatBand.position.y = 0.895;
  bodyGroup.add(head, eyeL, eyeR, capingCone, capingRim, hatBand);

  // Floating WeningBot Companion Drone beside Petambak
  const weningBot = new THREE.Group();
  weningBot.position.set(0.42, 1.05, 0.05);
  const botShell = new THREE.Mesh(
    createRoundedBoxGeo(THREE, 0.24, 0.18, 0.16, 0.05, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xf2efe7, roughness: 0.25, metalness: 0.15 })
  );
  const botVisor = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.1, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x102422, roughness: 0.15 })
  );
  botVisor.position.z = 0.075;
  const botEyeMat = new THREE.MeshBasicMaterial({ color: 0x7fd3a0 });
  const bEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), botEyeMat);
  bEyeL.position.set(-0.04, 0, 0.088);
  const bEyeR = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), botEyeMat);
  bEyeR.position.set(0.04, 0, 0.088);
  const botAnt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8),
    new THREE.MeshStandardMaterial({ color: 0x8cc2ba, metalness: 0.6 })
  );
  botAnt.position.y = 0.125;
  const botTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.02, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x8cc2ba })
  );
  botTip.position.y = 0.175;
  weningBot.add(botShell, botVisor, bEyeL, bEyeR, botAnt, botTip);
  root.add(weningBot);

  // Soft player shadow ring underneath Petambak
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.3, 32),
    new THREE.MeshBasicMaterial({
      color: 0x8cc2ba,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  root.add(ring);

  return {
    root,
    bodyGroup,
    legL,
    legR,
    armL,
    armR,
    weningBot,
    x: 0.1,
    z: 1.35,
    rotY: 0,
    walkCycle: 0,
  };
}

export function ThreeUICoreHub3DStage({
  activePhase,
  progress,
  className = "",
  externalScenario = null,
  focusedHotspotId = null,
  onSelectPhaseFrom3D,
  onScenarioChange,
  onClearFocusedHotspot,
}: ThreeUICoreHub3DStageProps) {
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [scenarioId, setScenarioId] = useState<SimulationScenarioId>("normal");
  const [cameraPreset, setCameraPreset] = useState<CameraFocusPresetId>("petambak_arena");
  const [manualExplode, setManualExplode] = useState<boolean>(false);
  const [showPins, setShowPins] = useState<boolean>(true);
  const [showMiniMap, setShowMiniMap] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedHotspot, setSelectedHotspot] = useState<HardwareHotspotSpec | null>(null);
  const [nearbyStationPhase, setNearbyStationPhase] = useState<CoreHubPhase | null>(null);
  const [stageFocused, setStageFocused] = useState<boolean>(false);

  // Refs for 60 FPS zero-re-render projection & simulation state
  const phaseRef = useRef<CoreHubPhase>(activePhase);
  const scenarioRef = useRef<SimulationScenarioId>(scenarioId);
  const presetRef = useRef<CameraFocusPresetId>(cameraPreset);
  const manualExplodeRef = useRef<boolean>(manualExplode);
  const showPinsRef = useRef<boolean>(showPins);
  const pinDomRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const petambakTagRef = useRef<HTMLDivElement | null>(null);
  const weningBotTagRef = useRef<HTMLDivElement | null>(null);
  const manualOverrideUntilRef = useRef<number>(0);

  phaseRef.current = activePhase;
  scenarioRef.current = scenarioId;
  presetRef.current = cameraPreset;
  manualExplodeRef.current = manualExplode;
  showPinsRef.current = showPins;

  // Petambak autonomous target & manual WASD / touch analog velocity
  const petambakControlRef = useRef({
    targetX: 0.1,
    targetZ: 1.35,
    autoWalk: false,
    keys: { w: false, a: false, s: false, d: false },
    joyX: 0,
    joyY: 0,
    joyActive: false,
  });

  const orbitRef = useRef({
    targetYaw: CAMERA_PRESETS.petambak_arena.yaw,
    targetPitch: CAMERA_PRESETS.petambak_arena.pitch,
    targetDist: CAMERA_PRESETS.petambak_arena.dist,
    yaw: CAMERA_PRESETS.petambak_arena.yaw,
    pitch: CAMERA_PRESETS.petambak_arena.pitch,
    dist: CAMERA_PRESETS.petambak_arena.dist,
    lookX: 0,
    lookY: 0.25,
    lookZ: 0.95,
  });

  const dragStateRef = useRef({
    dragging: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
  });

  const renderOnceRef = useRef<(() => void) | null>(null);

  const applyCameraPreset = useCallback((presetId: CameraFocusPresetId) => {
    const p = CAMERA_PRESETS[presetId];
    setCameraPreset(presetId);
    orbitRef.current.targetYaw = p.yaw;
    orbitRef.current.targetPitch = p.pitch;
    orbitRef.current.targetDist = p.dist;
    renderOnceRef.current?.();
  }, []);

  const walkPetambakTo = useCallback((tx: number, tz: number) => {
    petambakControlRef.current.targetX = tx;
    petambakControlRef.current.targetZ = tz;
    petambakControlRef.current.autoWalk = true;
  }, []);

  // Sync external scroll/chapter phase changes (unless user recently triggered manual simulation)
  useEffect(() => {
    if (performance.now() < manualOverrideUntilRef.current) return;
    const ch = ARCH_CHAPTERS[activePhase] ?? ARCH_CHAPTERS[0];
    setScenarioId(ch.defaultScenario);
    applyCameraPreset(ch.defaultCameraPreset);
    walkPetambakTo(ch.petambakTarget[0], ch.petambakTarget[1]);
    setManualExplode(activePhase === 1 || activePhase === 2 || activePhase === 3);
  }, [activePhase, applyCameraPreset, walkPetambakTo]);

  // Sync external scenario trigger from Home.tsx dropdown buttons
  useEffect(() => {
    if (!externalScenario) return;
    manualOverrideUntilRef.current = performance.now() + 2600;
    const sc = SIMULATION_SCENARIOS[externalScenario];
    setScenarioId(externalScenario);
    applyCameraPreset(sc.recommendedPreset);
    walkPetambakTo(sc.petambakTarget[0], sc.petambakTarget[1]);
    setManualExplode(
      externalScenario === "power_outage" || externalScenario === "tds_pulse"
    );
  }, [externalScenario, applyCameraPreset, walkPetambakTo]);

  // Sync external BOM chip click from Home.tsx dropdown
  useEffect(() => {
    if (!focusedHotspotId) return;
    const hs = HARDWARE_HOTSPOTS.find((h) => h.id === focusedHotspotId);
    if (!hs) return;
    manualOverrideUntilRef.current = performance.now() + 3000;
    setSelectedHotspot(hs);
    setScenarioId(hs.relatedScenario);
    applyCameraPreset(hs.cameraPreset);
    walkPetambakTo(hs.petambakTarget[0], hs.petambakTarget[1]);
    setManualExplode(hs.board === "corehub" || hs.board === "pondsensor");
  }, [focusedHotspotId, applyCameraPreset, walkPetambakTo]);

  const handleSelectScenario = useCallback(
    (id: SimulationScenarioId) => {
      manualOverrideUntilRef.current = performance.now() + 3500;
      const sc = SIMULATION_SCENARIOS[id];
      setScenarioId(id);
      onScenarioChange?.(id);
      applyCameraPreset(sc.recommendedPreset);
      walkPetambakTo(sc.petambakTarget[0], sc.petambakTarget[1]);
      setManualExplode(id === "power_outage" || id === "tds_pulse");
    },
    [applyCameraPreset, onScenarioChange, walkPetambakTo]
  );

  const handleSelectHotspot = useCallback(
    (hs: HardwareHotspotSpec) => {
      manualOverrideUntilRef.current = performance.now() + 3500;
      setSelectedHotspot(hs);
      setScenarioId(hs.relatedScenario);
      onScenarioChange?.(hs.relatedScenario);
      applyCameraPreset(hs.cameraPreset);
      walkPetambakTo(hs.petambakTarget[0], hs.petambakTarget[1]);
      setManualExplode(hs.board === "corehub" || hs.board === "pondsensor");
    },
    [applyCameraPreset, onScenarioChange, walkPetambakTo]
  );

  const handleJumpStation = useCallback(
    (phase: CoreHubPhase) => {
      manualOverrideUntilRef.current = performance.now() + 3500;
      const ch = ARCH_CHAPTERS[phase];
      setShowMiniMap(false);
      setSelectedHotspot(null);
      onClearFocusedHotspot?.();
      onSelectPhaseFrom3D?.(phase);
      setScenarioId(ch.defaultScenario);
      applyCameraPreset(ch.defaultCameraPreset);
      walkPetambakTo(ch.petambakTarget[0], ch.petambakTarget[1]);
      setManualExplode(phase === 1 || phase === 2 || phase === 3);
    },
    [applyCameraPreset, onClearFocusedHotspot, onSelectPhaseFrom3D, walkPetambakTo]
  );

  const handleResetView = useCallback(() => {
    const p = CAMERA_PRESETS[presetRef.current];
    orbitRef.current.targetYaw = p.yaw;
    orbitRef.current.targetPitch = p.pitch;
    orbitRef.current.targetDist = p.dist;
    renderOnceRef.current?.();
  }, []);

  const handleRotateStep = useCallback((deltaYaw: number) => {
    orbitRef.current.targetYaw += deltaYaw;
    renderOnceRef.current?.();
  }, []);

  const handleZoomStep = useCallback((deltaDist: number) => {
    orbitRef.current.targetDist = clamp(orbitRef.current.targetDist + deltaDist, 2.35, 9.6);
    renderOnceRef.current?.();
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      document.exitFullscreen().catch(() => {});
    } else if (typeof el.requestFullscreen === "function") {
      el.requestFullscreen().catch(() => {
        setIsFullscreen((prev) => !prev);
      });
    } else {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === stageContainerRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Pointer orbit handlers
  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    setStageFocused(true);
    dragStateRef.current.dragging = true;
    dragStateRef.current.pointerId = event.pointerId;
    dragStateRef.current.lastX = event.clientX;
    dragStateRef.current.lastY = event.clientY;
    setIsDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = event.clientX - dragStateRef.current.lastX;
    const dy = event.clientY - dragStateRef.current.lastY;
    dragStateRef.current.lastX = event.clientX;
    dragStateRef.current.lastY = event.clientY;
    orbitRef.current.targetYaw -= dx * 0.008;
    orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch + dy * 0.006, 0.14, 1.24);
    renderOnceRef.current?.();
  }, []);

  const endPointerDrag = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    dragStateRef.current.dragging = false;
    setIsDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(dragStateRef.current.pointerId)) {
        event.currentTarget.releasePointerCapture(dragStateRef.current.pointerId);
      }
    } catch {
      // ignore
    }
  }, []);

  // Safe WASD walking for Petambak ONLY when 3D stage is focused
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const k = event.key.toLowerCase();
      if (k === "w" || k === "a" || k === "s" || k === "d") {
        event.preventDefault();
        petambakControlRef.current.autoWalk = false;
        petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = true;
        if (presetRef.current !== "petambak_arena") {
          setCameraPreset("petambak_arena");
          orbitRef.current.targetDist = 6.2;
        }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        orbitRef.current.targetYaw -= 0.16;
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        orbitRef.current.targetYaw += 0.16;
      } else if (k === "r") {
        event.preventDefault();
        handleResetView();
      } else if (k === "e" && nearbyStationPhase !== null) {
        event.preventDefault();
        handleJumpStation(nearbyStationPhase);
      }
    },
    [handleJumpStation, handleResetView, nearbyStationPhase]
  );

  const handleKeyUp = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const k = event.key.toLowerCase();
    if (k === "w" || k === "a" || k === "s" || k === "d") {
      petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = false;
    }
  }, []);

  // Touch / Mouse Mini Analog Joystick for walking the Petambak
  const joyBaseRef = useRef<HTMLDivElement>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const updateJoystick = useCallback((clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR && dist > 0 ? maxR / dist : 1;
    const nx = (dx * scale) / maxR;
    const ny = (dy * scale) / maxR;
    petambakControlRef.current.autoWalk = false;
    petambakControlRef.current.joyX = nx;
    petambakControlRef.current.joyY = ny;
    petambakControlRef.current.joyActive = true;
    setJoyKnob({ x: dx * scale, y: dy * scale });
    if (presetRef.current !== "petambak_arena") {
      setCameraPreset("petambak_arena");
      orbitRef.current.targetDist = 6.2;
    }
  }, []);

  const releaseJoystick = useCallback(() => {
    petambakControlRef.current.joyX = 0;
    petambakControlRef.current.joyY = 0;
    petambakControlRef.current.joyActive = false;
    setJoyKnob({ x: 0, y: 0 });
  }, []);

  // =========================================================================
  // THREE.JS SCENE BUILD & REAL-TIME SIMULATION ENGINE
  // =========================================================================
  useEffect(() => {
    const THREE = typeof window !== "undefined" ? window.THREE : undefined;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!THREE || !host || !canvas) {
      setFallbackMode(true);
      return undefined;
    }

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let isReduced = motionQuery.matches;

    let renderer: any;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setFallbackMode(true);
      return undefined;
    }

    const initW = Math.max(1, host.clientWidth);
    const initH = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.85));
    renderer.setSize(initW, initH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1a19);
    scene.fog = new THREE.FogExp2(0x0f1a19, 0.026);

    const envRT = createStudioEnv(THREE, renderer);
    scene.environment = envRT.texture;
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const corePcbTex = createCoreHubV4PcbTexture(THREE, maxAniso);
    const pondPcbTex = createPondSensorV3PcbTexture(THREE, maxAniso);

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 120);

    // Dynamic Studio & Farm Lighting (dims realistically during PLN Power Outage!)
    const hemiLight = new THREE.HemisphereLight(0xf2efe7, 0x152725, 0.72);
    const keyLight = new THREE.DirectionalLight(0xf5f2ea, 1.85);
    keyLight.position.set(6.5, 10, 7.5);
    const rimLight = new THREE.DirectionalLight(0x8cc2ba, 1.1);
    rimLight.position.set(-7.5, 6, -6);
    const upsGlowLight = new THREE.PointLight(0xf2c46b, 0, 5.5, 2);
    upsGlowLight.position.set(-1.1, 0.8, 0.1);
    const hubAccentLight = new THREE.PointLight(0x8cc2ba, 1.15, 8.5, 2);
    hubAccentLight.position.set(0, 1.8, 0.6);
    scene.add(hemiLight, keyLight, rimLight, upsGlowLight, hubAccentLight);

    // Shared PBR Materials
    const enclosureMat = new THREE.MeshStandardMaterial({
      color: 0x1c3532,
      metalness: 0.48,
      roughness: 0.42,
    });
    const enclosureDarkMat = new THREE.MeshStandardMaterial({
      color: 0x111f1e,
      metalness: 0.35,
      roughness: 0.55,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0xd4dfdc,
      metalness: 0.88,
      roughness: 0.28,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd6c39a,
      metalness: 0.9,
      roughness: 0.25,
    });
    const blackPlasticMat = new THREE.MeshStandardMaterial({
      color: 0x171d1c,
      metalness: 0.18,
      roughness: 0.48,
    });
    const blueTermMat = new THREE.MeshStandardMaterial({
      color: 0x1f6aa5,
      metalness: 0.12,
      roughness: 0.36,
    });
    const greenTermMat = new THREE.MeshStandardMaterial({
      color: 0x1f7d58,
      metalness: 0.1,
      roughness: 0.4,
    });
    const purpleModuleMat = new THREE.MeshStandardMaterial({
      color: 0x452b73,
      metalness: 0.2,
      roughness: 0.42,
    });
    const blueModuleMat = new THREE.MeshStandardMaterial({
      color: 0x185287,
      metalness: 0.22,
      roughness: 0.38,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xc97b42,
      metalness: 0.88,
      roughness: 0.26,
    });
    const resistorMat = new THREE.MeshStandardMaterial({
      color: 0x5c9bd1,
      metalness: 0.15,
      roughness: 0.45,
    });
    const yellowCapMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      metalness: 0.1,
      roughness: 0.35,
    });
    const smokedGlassMat = new THREE.MeshStandardMaterial({
      color: 0xa4ded6,
      metalness: 0.12,
      roughness: 0.12,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pvcPipeMat = new THREE.MeshStandardMaterial({
      color: 0xe6e4dc,
      roughness: 0.42,
      metalness: 0.05,
    });

    // =========================================================================
    // 1. TAMBAK BOARDWALK FLOOR & 6 INTERACTIVE STATION RINGS
    // =========================================================================
    const floorUniforms = { uTime: { value: 0 }, uOutage: { value: 0 } };
    const floorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOutage;
        varying vec2 vXZ;
        void main() {
          float r = length(vXZ - vec2(0.0, 1.0));
          float gx = 1.0 - smoothstep(0.012, 0.03, abs(fract(vXZ.x * 0.65) - 0.5));
          float gz = 1.0 - smoothstep(0.012, 0.03, abs(fract(vXZ.y * 0.65) - 0.5));
          float rings = 1.0 - smoothstep(0.015, 0.035, abs(fract(r * 0.38) - 0.5));
          float pulse = exp(-pow(fract(r * 0.16 - uTime * 0.22) - 0.5, 2.0) * 85.0) * 0.42;
          float fade = exp(-r * 0.13);
          vec3 normalCol = mix(vec3(0.16, 0.38, 0.36), vec3(0.55, 0.76, 0.73), pulse + rings * 0.4);
          vec3 outageCol = mix(vec3(0.35, 0.24, 0.10), vec3(0.95, 0.77, 0.42), pulse + rings * 0.4);
          vec3 col = mix(normalCol, outageCol, uOutage);
          float alpha = ((gx + gz) * 0.12 + rings * 0.32 + pulse * 0.28) * fade;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
        }
      `,
    });
    const studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), floorMat);
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.82;
    scene.add(studioFloor);

    // Architectural wooden-composite tambak deck walkway for Petambak
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x1a2c2a,
      roughness: 0.78,
      metalness: 0.12,
    });
    const mainWalkway = new THREE.Mesh(createRoundedBoxGeo(THREE, 7.6, 0.07, 4.9, 0.35, 0.015), deckMat);
    mainWalkway.position.set(0, -0.85, 1.15);
    scene.add(mainWalkway);

    // 6 Station Floor Rings (glow when Petambak walks onto them!)
    const stationRings: Array<{ mesh: any; mat: any; phase: CoreHubPhase; x: number; z: number }> = [];
    for (const ch of ARCH_CHAPTERS) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0x8cc2ba,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      });
      const sRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.39, 32), sMat);
      sRing.rotation.x = -Math.PI / 2;
      sRing.position.set(ch.petambakTarget[0], -0.805, ch.petambakTarget[1]);
      scene.add(sRing);
      stationRings.push({
        mesh: sRing,
        mat: sMat,
        phase: ch.phase,
        x: ch.petambakTarget[0],
        z: ch.petambakTarget[1],
      });
    }

    // =========================================================================
    // 2. CORE HUB IP65 ASSEMBLY (4 EXPLODABLE VERTICAL STRATA)
    // =========================================================================
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const hubGroup = new THREE.Group();
    hubGroup.position.set(0, -0.18, -0.25);
    rootGroup.add(hubGroup);

    // Pedestal stand holding Box IP65 above tambak floor
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.34, 0.56, 16),
      enclosureDarkMat
    );
    pedestal.position.y = -0.38;
    hubGroup.add(pedestal);

    // --- STRATUM 0: Box IP65 (200x155x80mm proportion -> 2.86 x 0.42 x 2.12) ---
    const baseTray = new THREE.Group();
    hubGroup.add(baseTray);
    const boxBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.86, 0.36, 2.12, 0.16, 0.036), enclosureMat);
    const boxFlange = new THREE.Mesh(createRoundedBoxGeo(THREE, 3.08, 0.06, 2.32, 0.18, 0.014), enclosureDarkMat);
    boxFlange.position.y = -0.16;
    const gasket = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.015, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0xd6c39a, roughness: 0.45 })
    );
    gasket.rotation.x = Math.PI / 2;
    gasket.rotation.z = Math.PI / 4;
    gasket.scale.set(1.52, 1.12, 1);
    gasket.position.y = 0.18;
    baseTray.add(boxBody, boxFlange, gasket);

    // 4 Front Panel-Mount Knurled GX16-8 Waterproof Aviation Connectors (P1..P4)
    const gxPortWorldOrigins: any[] = [];
    for (let i = 0; i < 4; i++) {
      const px = -0.84 + i * 0.56;
      const pz = 1.08;
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16), aluminumMat);
      flange.rotation.x = Math.PI / 2;
      flange.position.set(px, -0.02, pz - 0.02);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.22, 16), aluminumMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(px, -0.02, pz + 0.06);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.016, 8, 20), brassMat);
      collar.position.set(px, -0.02, pz + 0.13);
      baseTray.add(flange, barrel, collar);
      gxPortWorldOrigins.push(new THREE.Vector3(px, -0.2, pz + 0.16 - 0.25));
    }

    // Left-Side External PLN 12V Cable Gland & Animated Power Indicator Sleeve
    const plnCableMat = new THREE.MeshStandardMaterial({
      color: 0x3bd48a,
      emissive: 0x267a4b,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    });
    const plnCable = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.72, 12), plnCableMat);
    plnCable.rotation.z = Math.PI / 2;
    plnCable.position.set(-1.75, -0.04, -0.35);
    const plnPlug = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.24), blackPlasticMat);
    plnPlug.position.set(-1.46, -0.04, -0.35);
    baseTray.add(plnCable, plnPlug);

    // Rear Wi-Fi / Telemetry SMA Antenna
    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.08, 12), brassMat);
    antBase.rotation.x = Math.PI / 2;
    antBase.position.set(-0.35, 0.04, -1.1);
    const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.68, 10), blackPlasticMat);
    antMast.position.set(-0.35, 0.36, -1.14);
    antMast.rotation.x = -0.1;
    baseTray.add(antBase, antMast);

    // --- STRATUM 1: Internal Power & Actuation Bay (4x 2-Ch Relays + LM2596S Voltmeter + 2S 18650 UPS) ---
    const powerRelayDeck = new THREE.Group();
    hubGroup.add(powerRelayDeck);

    const bayPlate = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.04, 1.84), enclosureDarkMat);
    powerRelayDeck.add(bayPlate);

    // 2S Mini-UPS Battery Pack (2x 18650 Blue Li-Ion Cells + BMS) on Left-Rear
    const upsGroup = new THREE.Group();
    upsGroup.position.set(-0.88, 0.12, -0.45);
    const cellMat = new THREE.MeshStandardMaterial({ color: 0x2176b8, metalness: 0.35, roughness: 0.32 });
    for (const cz of [-0.11, 0.11]) {
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.62, 16), cellMat);
      cell.rotation.z = Math.PI / 2;
      cell.position.z = cz;
      const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), aluminumMat);
      capL.rotation.z = Math.PI / 2;
      capL.position.set(-0.315, 0, cz);
      const capR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), aluminumMat);
      capR.rotation.z = Math.PI / 2;
      capR.position.set(0.315, 0, cz);
      upsGroup.add(cell, capL, capR);
    }
    const upsFlowMat = new THREE.MeshStandardMaterial({
      color: 0xf2c46b,
      emissive: 0xf2c46b,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    });
    const upsBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.03, 0.045), upsFlowMat);
    upsBar.position.set(0, 0.11, 0);
    upsGroup.add(upsBar);
    powerRelayDeck.add(upsGroup);

    // External LM2596S Step-Down Module + Live CanvasTexture 7-Segment Voltmeter (Left-Front)
    const voltCanvas = document.createElement("canvas");
    voltCanvas.width = 256;
    voltCanvas.height = 128;
    const voltCtx = voltCanvas.getContext("2d")!;
    const voltTex = new THREE.CanvasTexture(voltCanvas);
    voltTex.encoding = THREE.sRGBEncoding;

    const lmGroup = new THREE.Group();
    lmGroup.position.set(-0.84, 0.08, 0.38);
    const lmPcb = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.42), blueModuleMat);
    const lmDisplay = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.21),
      new THREE.MeshBasicMaterial({ map: voltTex })
    );
    lmDisplay.rotation.x = -Math.PI / 2;
    lmDisplay.position.set(-0.04, 0.035, 0);
    const lmInductor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 14), blackPlasticMat);
    lmInductor.position.set(0.22, 0.06, -0.09);
    const lmCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12), aluminumMat);
    lmCap.position.set(0.22, 0.07, 0.1);
    lmGroup.add(lmPcb, lmDisplay, lmInductor, lmCap);
    powerRelayDeck.add(lmGroup);

    // 4x 2-Channel Optocoupler Relay Modules (8 Blue Relay Cubes + 8 Individual Status LEDs)
    const relayLedMats: any[] = [];
    const relayCubeMat = new THREE.MeshStandardMaterial({ color: 0x1668a8, roughness: 0.32, metalness: 0.18 });
    for (let m = 0; m < 4; m++) {
      const rx = -0.02 + m * 0.36;
      const rMod = new THREE.Group();
      rMod.position.set(rx, 0.05, -0.05);
      const rPcb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 1.32), blueModuleMat);
      rMod.add(rPcb);
      for (let ch = 0; ch < 2; ch++) {
        const rz = ch === 0 ? -0.3 : 0.26;
        const cube = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.28), relayCubeMat);
        cube.position.set(0, 0.11, rz);
        const term = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.13), greenTermMat);
        term.position.set(0, 0.07, rz + 0.22);
        const ledMat = new THREE.MeshStandardMaterial({
          color: 0x26423d,
          emissive: 0x26423d,
          emissiveIntensity: 0.2,
          roughness: 0.2,
        });
        const rLed = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), ledMat);
        rLed.position.set(0.09, 0.05, rz - 0.18);
        rMod.add(cube, term, rLed);
        relayLedMats.push(ledMat);
      }
      powerRelayDeck.add(rMod);
    }

    // --- STRATUM 2: Authentic BanyuWening_CoreHub_v4_THT_LOKAL PCB (168 x 114 mm -> 2.52 x 1.71) ---
    const coreHubPcbLayer = new THREE.Group();
    hubGroup.add(coreHubPcbLayer);

    const corePcbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: corePcbTex,
      metalness: 0.22,
      roughness: 0.56,
    });
    const coreBoard = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.045, 1.71), corePcbMat);
    coreHubPcbLayer.add(coreBoard);

    // U1: ESP32 DevKit V1 30-Pin on 2x15P Female Sockets
    const espGroup = new THREE.Group();
    espGroup.position.set(-0.26, 0.04, -0.22);
    const sockL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.68), blackPlasticMat);
    sockL.position.set(-0.18, 0.05, 0);
    const sockR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.68), blackPlasticMat);
    sockR.position.set(0.18, 0.05, 0);
    const espPcb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 0.74), blackPlasticMat);
    espPcb.position.y = 0.115;
    const espCan = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.26, 0.065, 0.34, 0.02, 0.008), aluminumMat);
    espCan.position.set(0, 0.16, -0.06);
    const espAnt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.14), brassMat);
    espAnt.position.set(0, 0.135, -0.31);
    const espUsb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.08), aluminumMat);
    espUsb.position.set(0, 0.145, 0.35);
    espGroup.add(sockL, sockR, espPcb, espCan, espAnt, espUsb);
    coreHubPcbLayer.add(espGroup);

    // U2, U3, U4: 3x GY-ADS1115 16-Bit ADC Modules (0x48, 0x49, 0x4A)
    for (let i = 0; i < 3; i++) {
      const ax = -0.44 + i * 0.44;
      const ads = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.16), blueModuleMat);
      ads.position.set(ax, 0.065, 0.45);
      const adsChip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.08), blackPlasticMat);
      adsChip.position.set(ax, 0.095, 0.45);
      coreHubPcbLayer.add(ads, adsChip);
    }

    // U5 & U10: 2x SN74HC595N DIP-16 Shift Registers on 16P Sockets
    for (const sz of [-0.34, 0.14]) {
      const dip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.36), blackPlasticMat);
      dip.position.set(0.34, 0.065, sz);
      const pinStripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.34), aluminumMat);
      pinStripe.position.set(0.34, 0.035, sz);
      coreHubPcbLayer.add(dip, pinStripe);
    }

    // U6: DS3231 ZS-042 RTC Module + Silver CR2032 Coin Cell
    const rtcPcb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.22), blueModuleMat);
    rtcPcb.position.set(-0.18, 0.055, 0.24);
    const cr2032 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.038, 20), aluminumMat);
    cr2032.position.set(-0.18, 0.088, 0.24);
    coreHubPcbLayer.add(rtcPcb, cr2032);

    // U7: BSS138 4-Ch I2C Logic Level Converter
    const llc = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.18), purpleModuleMat);
    llc.position.set(0.08, 0.06, 0.24);
    coreHubPcbLayer.add(llc);

    // J1 & J2: DC-005 Barrel Jacks (Left Edge) + J8 KF301-4P Screw Terminal + U11 TP5100
    for (const jz of [-0.35, -0.08]) {
      const jack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.17), blackPlasticMat);
      jack.position.set(-1.12, 0.11, jz);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), aluminumMat);
      hole.rotation.z = Math.PI / 2;
      hole.position.set(-1.24, 0.12, jz);
      coreHubPcbLayer.add(jack, hole);
    }
    const j8Block = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.36), blueTermMat);
    j8Block.position.set(-1.14, 0.1, 0.34);
    const tp5100 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.19), blueModuleMat);
    tp5100.position.set(-0.78, 0.065, -0.52);
    coreHubPcbLayer.add(j8Block, tp5100);

    // D1 (PLN 12V) & D2 (UPS 2S): 2x 1N5822 Axial Schottky OR-ing Diodes with Dynamic Glow Rings!
    const d1GlowMat = new THREE.MeshStandardMaterial({
      color: 0x7fd3a0,
      emissive: 0x7fd3a0,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const d2GlowMat = new THREE.MeshStandardMaterial({
      color: 0xf2c46b,
      emissive: 0xf2c46b,
      emissiveIntensity: 0.12,
      roughness: 0.2,
    });
    for (const [dz, glowMat] of [
      [-0.31, d1GlowMat],
      [-0.14, d2GlowMat],
    ] as Array<[number, any]>) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 12), blackPlasticMat);
      body.rotation.z = Math.PI / 2;
      body.position.set(-0.82, 0.075, dz);
      const cathode = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.032, 12), aluminumMat);
      cathode.rotation.z = Math.PI / 2;
      cathode.position.set(-0.76, 0.075, dz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 18), glowMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-0.82, 0.075, dz);
      coreHubPcbLayer.add(body, cathode, ring);
    }

    // U9 (LD1117V33) & Q2 (IRLZ44N): 2x Vertical TO-220-3 Packages with Silver Tabs + C_U9_OUT Elco
    const makeTo220 = (px: number, pz: number) => {
      const g = new THREE.Group();
      g.position.set(px, 0.03, pz);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), blackPlasticMat);
      body.position.y = 0.1;
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.02), aluminumMat);
      tab.position.set(0, 0.13, -0.035);
      g.add(body, tab);
      return g;
    };
    const u9Ldo = makeTo220(-0.82, 0.16);
    const cU9Out = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.15, 14), blackPlasticMat);
    cU9Out.position.set(-0.68, 0.1, 0.16);
    const q2Mosfet = makeTo220(0.96, 0.08);
    coreHubPcbLayer.add(u9Ldo, cU9Out, q2Mosfet);

    // Right Column Robotics/Silo: J10 KF301-3P, J9 UART, JP1 Yellow Jumper Caps, J11, J12, Q3
    const j10Block = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.28), blueTermMat);
    j10Block.position.set(1.14, 0.1, 0.08);
    const jp1Base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.11), yellowCapMat);
    jp1Base.position.set(0.95, 0.07, -0.44);
    const j9Hdr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.22), blackPlasticMat);
    j9Hdr.position.set(1.13, 0.08, -0.42);
    const j11Hdr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.22), blackPlasticMat);
    j11Hdr.position.set(1.13, 0.08, 0.44);
    coreHubPcbLayer.add(j10Block, jp1Base, j9Hdr, j11Hdr);

    // 4x J3_P1..P4 8-Pin Trunk Headers along Front Edge + 4x J4_P1..P4 Relay Headers
    for (let i = 0; i < 4; i++) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.095, 0.06), blackPlasticMat);
      h.position.set(-0.58 + i * 0.39, 0.07, 0.74);
      coreHubPcbLayer.add(h);

      const rh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.18), blackPlasticMat);
      rh.position.set(0.68, 0.07, -0.48 + i * 0.28);
      coreHubPcbLayer.add(rh);
    }

    // Standing 1/4W THT Resistors + Radial MLCCs + SW1 Hard Reset + BZ1 12mm Active Buzzer
    for (let r = 0; r < 14; r++) {
      const rx = -0.62 + (r % 7) * 0.24;
      const rz = r < 7 ? -0.62 : 0.6;
      const res = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8), resistorMat);
      res.position.set(rx, 0.08, rz);
      coreHubPcbLayer.add(res);
    }
    for (let c = 0; c < 6; c++) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.025), yellowCapMat);
      cap.position.set(-0.54 + c * 0.28, 0.06, -0.02);
      coreHubPcbLayer.add(cap);
    }
    const sw1Body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), aluminumMat);
    sw1Body.position.set(0.04, 0.055, -0.66);
    const sw1Btn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), blackPlasticMat);
    sw1Btn.position.set(0.04, 0.09, -0.66);
    const bz1 = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.14, 18), blackPlasticMat);
    bz1.position.set(0.54, 0.095, -0.58);
    coreHubPcbLayer.add(sw1Body, sw1Btn, bz1);

    // 3x Emissive 5mm THT Indicator LEDs: LED1 (Red ALM), LED2 (Green STS), LED3 (Blue FDR)
    const ledAlmMat = new THREE.MeshStandardMaterial({
      color: 0xff6258,
      emissive: 0xff4c42,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    const ledStsMat = new THREE.MeshStandardMaterial({
      color: 0x57e394,
      emissive: 0x4be08a,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    const ledFdrMat = new THREE.MeshStandardMaterial({
      color: 0x59b8ff,
      emissive: 0x4baeff,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    for (const [lx, mat] of [
      [0.38, ledAlmMat],
      [0.52, ledStsMat],
      [0.86, ledFdrMat],
    ] as Array<[number, any]>) {
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), mat);
      led.position.set(lx, 0.11, -0.72);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.06, 10), mat);
      stem.position.set(lx, 0.065, -0.72);
      coreHubPcbLayer.add(led, stem);
    }

    // --- STRATUM 3: Smoked Polycarbonate IP65 Lid + Live LCD 16x2 I2C (PCF8574 0x27) ---
    const lidLcdLayer = new THREE.Group();
    hubGroup.add(lidLcdLayer);

    const lidGlass = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.82, 0.07, 2.08, 0.15, 0.015), smokedGlassMat);
    const lidFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.018, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0x8cc2ba, emissive: 0x285953, emissiveIntensity: 0.5 })
    );
    lidFrame.rotation.x = Math.PI / 2;
    lidFrame.rotation.z = Math.PI / 4;
    lidFrame.scale.set(1.42, 1.04, 1);
    lidLcdLayer.add(lidGlass, lidFrame);

    // Live 16x2 Character LCD Module embedded in Lid
    const lcdCanvas = document.createElement("canvas");
    lcdCanvas.width = 512;
    lcdCanvas.height = 192;
    const lcdCtx = lcdCanvas.getContext("2d")!;
    const lcdTex = new THREE.CanvasTexture(lcdCanvas);
    lcdTex.encoding = THREE.sRGBEncoding;

    const lcdBezel = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.48, 0.07, 0.62, 0.05, 0.012), blackPlasticMat);
    lcdBezel.position.set(0, 0.04, 0.05);
    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.48),
      new THREE.MeshBasicMaterial({ map: lcdTex })
    );
    lcdScreen.rotation.x = -Math.PI / 2;
    lcdScreen.position.set(0, 0.08, 0.05);
    lidLcdLayer.add(lcdBezel, lcdScreen);

    // =========================================================================
    // 3. 4 CUTAWAY BIO-PONDS + PONDSENSOR v3 THT (IP67) + 9 ARTICULATED IKAN LELE
    // =========================================================================
    const pondGroup = new THREE.Group();
    rootGroup.add(pondGroup);

    const pondPositions = [
      new THREE.Vector3(-2.95, -0.45, 2.15), // Pond 1 (Hero PondSensor v3 IP67 showcase!)
      new THREE.Vector3(-1.05, -0.45, 3.05), // Pond 2 (Hero Watchdog & Stilling-Well showcase!)
      new THREE.Vector3(1.05, -0.45, 3.05),  // Pond 3
      new THREE.Vector3(2.95, -0.45, 2.15),  // Pond 4
    ];

    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x1e3c38,
      metalness: 0.45,
      roughness: 0.48,
    });
    const pondCurves: any[] = [];

    const pondActors: Array<{
      group: any;
      waterMat: any;
      turbProbeMat: any;
      tdsProbeMat: any;
      floatBobber: any;
      diffuserMat: any;
      ip67Lid: any;
      pondPcbGroup: any;
      qTdsGlowMat: any;
      idx: number;
    }> = [];

    // Shared Catfish Materials
    const catfishMats = {
      skin: new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.08,
      }),
      fin: new THREE.MeshStandardMaterial({
        color: 0x263533,
        roughness: 0.45,
        side: THREE.DoubleSide,
      }),
      barbel: new THREE.MeshStandardMaterial({ color: 0x394b48, roughness: 0.5 }),
      eye: new THREE.MeshBasicMaterial({ color: 0xe6e0c8 }),
    };

    const catfishRigs: CatfishRig[] = [];

    for (let i = 0; i < 4; i++) {
      const start = gxPortWorldOrigins[i];
      const end = pondPositions[i];
      const curve = new THREE.CatmullRomCurve3([
        start,
        new THREE.Vector3(lerp(start.x, end.x, 0.35), -0.58, lerp(start.z, end.z, 0.36)),
        new THREE.Vector3(lerp(start.x, end.x, 0.72), -0.62, lerp(start.z, end.z, 0.74)),
        new THREE.Vector3(end.x, end.y + 0.56, end.z - 0.2),
      ]);
      pondCurves.push(curve);
      const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.024, 8, false), cableMat);
      pondGroup.add(cableMesh);

      const basinGrp = new THREE.Group();
      basinGrp.position.copy(end);
      pondGroup.add(basinGrp);

      // Cutaway Crystal-Tarpaulin Pond Basin so Clients See 3D Ikan Lele Underwater!
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.14, 32), enclosureDarkMat);
      plinth.position.y = -0.28;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.81, 0.46, 32, 1, true), smokedGlassMat);
      wall.position.y = 0.02;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.028, 10, 40), aluminumMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.25;
      const floorPlate = new THREE.Mesh(
        new THREE.CircleGeometry(0.78, 32),
        new THREE.MeshStandardMaterial({ color: 0x0d2120, roughness: 0.82 })
      );
      floorPlate.rotation.x = -Math.PI / 2;
      floorPlate.position.y = -0.2;
      basinGrp.add(plinth, wall, topRim, floorPlate);

      // Animated Translucent Water Surface Disc (clear enough to see 3D catfish swimming below!)
      const waterUniforms = {
        uTime: { value: 0 },
        uFault: { value: 0 },
        uLowDo: { value: 0 },
      };
      const waterMat = new THREE.ShaderMaterial({
        uniforms: waterUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uFault;
          uniform float uLowDo;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float wave = sin(r * 16.0 - uTime * 3.0) * 0.5 + 0.5;
            float caustic = sin(p.x * 10.0 + uTime * 1.4) * cos(p.y * 10.0 - uTime * 1.2) * 0.5 + 0.5;
            vec3 healthy = mix(vec3(0.08, 0.30, 0.28), vec3(0.38, 0.72, 0.67), wave * 0.4 + caustic * 0.6);
            vec3 lowDo = mix(vec3(0.24, 0.24, 0.10), vec3(0.76, 0.62, 0.26), wave * 0.5 + caustic * 0.5);
            vec3 fault = mix(vec3(0.38, 0.14, 0.12), vec3(0.95, 0.50, 0.45), wave * 0.5 + caustic * 0.5);
            vec3 col = mix(healthy, lowDo, uLowDo);
            col = mix(col, fault, uFault);
            float alpha = (1.0 - smoothstep(0.94, 1.0, r)) * 0.42;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(0.77, 32), waterMat);
      waterDisc.rotation.x = -Math.PI / 2;
      waterDisc.position.y = 0.16;
      basinGrp.add(waterDisc);

      // Slotted Perforated PVC Stilling-Well Pipe (Cutaway translucent rear half so 5 probes are visible!)
      const swGroup = new THREE.Group();
      swGroup.position.set(0, 0.12, -0.26);
      const pvcPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.66, 16, 1, true, 0, Math.PI * 1.35),
        pvcPipeMat
      );
      pvcPipe.rotation.y = Math.PI * 0.8;
      const pvcCollar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 8, 20), aluminumMat);
      pvcCollar.rotation.x = Math.PI / 2;
      pvcCollar.position.y = 0.32;
      swGroup.add(pvcPipe, pvcCollar);

      // 5 Color-Coded Submerged Sensor Probes Inside Stilling-Well
      const phProbe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b8ce0, roughness: 0.25 })
      );
      phProbe.position.set(-0.045, -0.06, 0.02);

      const tdsProbeMat = new THREE.MeshStandardMaterial({
        color: 0x8cc2ba,
        emissive: 0x4be3d6,
        emissiveIntensity: 0.25,
        metalness: 0.65,
        roughness: 0.2,
      });
      const tdsProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 8), tdsProbeMat);
      tdsProbe.position.set(0.045, -0.08, 0.02);

      const turbProbeMat = new THREE.MeshStandardMaterial({
        color: 0xd94848,
        emissive: 0x7fd3a0,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const turbProbe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.032), turbProbeMat);
      turbProbe.position.set(0, -0.14, 0.045);

      const ds18Probe = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.44, 8), aluminumMat);
      ds18Probe.position.set(-0.01, -0.08, -0.045);

      const floatBobber = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.07, 10),
        new THREE.MeshStandardMaterial({ color: 0xf2c46b, roughness: 0.35 })
      );
      floatBobber.position.set(0.04, 0.03, -0.04);

      swGroup.add(phProbe, tdsProbe, turbProbe, ds18Probe, floatBobber);

      // BOX IP67 (80x80x50 mm) + Authentic PondSensor_v3_THT_LOKAL PCB (60x45 mm) atop Stilling-Well!
      const ip67Base = new THREE.Mesh(
        createRoundedBoxGeo(THREE, 0.56, 0.16, 0.44, 0.04, 0.012),
        enclosureMat
      );
      ip67Base.position.set(0, 0.42, 0);
      swGroup.add(ip67Base);

      const pondPcbGroup = new THREE.Group();
      pondPcbGroup.position.set(0, 0.49, 0);
      const psBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.024, 0.345),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: pondPcbTex, roughness: 0.5 })
      );
      pondPcbGroup.add(psBoard);

      // Authentic THT Components on PondSensor v3: FL1-FL4 Axial Resistors + MLCCs, Q_TDS BC327 + Q_DRV BC547B, C5, J1..J6
      const j1Trunk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.06, 0.22), blackPlasticMat);
      j1Trunk.position.set(0.19, 0.04, 0);
      const j5Term = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.055), blueTermMat);
      j5Term.position.set(-0.06, 0.045, 0.13);
      const j6Term = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.055), blueTermMat);
      j6Term.position.set(0.08, 0.045, 0.13);
      const c5Elco = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.085, 10), blackPlasticMat);
      c5Elco.position.set(0.12, 0.05, -0.1);
      pondPcbGroup.add(j1Trunk, j5Term, j6Term, c5Elco);

      // FL1-FL4 Axial RC Filters
      for (let fl = 0; fl < 4; fl++) {
        const flRes = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.075, 8), resistorMat);
        flRes.rotation.z = Math.PI / 2;
        flRes.position.set(-0.05, 0.03, -0.11 + fl * 0.055);
        const flCap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.016), yellowCapMat);
        flCap.position.set(0.03, 0.035, -0.11 + fl * 0.055);
        pondPcbGroup.add(flRes, flCap);
      }

      // Q_TDS (BC327 PNP) & Q_DRV (BC547B NPN) TO-92 Transistors + Pulse Indicator Ring
      const qTdsGlowMat = new THREE.MeshStandardMaterial({
        color: 0x4be3d6,
        emissive: 0x4be3d6,
        emissiveIntensity: 0.2,
        roughness: 0.2,
      });
      const qTds = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.065, 8), blackPlasticMat);
      qTds.position.set(0.05, 0.045, 0.05);
      const qDrv = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.065, 8), blackPlasticMat);
      qDrv.position.set(-0.02, 0.045, 0.05);
      const qPulseRing = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 8, 16), qTdsGlowMat);
      qPulseRing.rotation.x = Math.PI / 2;
      qPulseRing.position.set(0.05, 0.03, 0.05);
      pondPcbGroup.add(qTds, qDrv, qPulseRing);
      swGroup.add(pondPcbGroup);

      // Explodable Translucent IP67 Lid
      const ip67Lid = new THREE.Mesh(
        createRoundedBoxGeo(THREE, 0.58, 0.045, 0.46, 0.04, 0.01),
        smokedGlassMat
      );
      ip67Lid.position.set(0, 0.56, 0);
      swGroup.add(ip67Lid);
      basinGrp.add(swGroup);

      // Aerator Diffuser Ring inside Pond
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: 0x8cc2ba,
        emissive: 0x33706a,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      });
      const diffuser = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 24), diffuserMat);
      diffuser.rotation.x = Math.PI / 2;
      diffuser.position.set(0, -0.17, 0.16);
      basinGrp.add(diffuser);

      // Real Articulated 3D Swimming Ikan Lele (2-3 catfish per pond = 9 total!)
      const fishCount = i === 1 ? 3 : 2;
      for (let f = 0; f < fishCount; f++) {
        const rig = createOrganicCatfish(
          THREE,
          catfishMats,
          0.27 + (f % 2) * 0.04,
          i * 3 + f,
          i,
          f
        );
        basinGrp.add(rig.root);
        catfishRigs.push(rig);
      }

      pondActors.push({
        group: basinGrp,
        waterMat,
        turbProbeMat,
        tdsProbeMat,
        floatBobber,
        diffuserMat,
        ip67Lid,
        pondPcbGroup,
        qTdsGlowMat,
        idx: i,
      });
    }

    // 48 Instanced Telemetry Data Packets on GX16-8 Cables
    const packetCount = 48;
    const packetInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xa9f2e8 }),
      packetCount
    );
    pondGroup.add(packetInst);

    // 96 Instanced 3D Rising Oxygen Micro-Bubbles across 4 Ponds
    const bubbleCount = 96;
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xdffcf7,
      transparent: true,
      opacity: 0.78,
    });
    const bubbleInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.022, 6, 6),
      bubbleMat,
      bubbleCount
    );
    pondGroup.add(bubbleInst);

    // 40 Instanced 3D Feed Pellets for X-Y Smart Feeder Simulation
    const pelletCount = 40;
    const pelletInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.022, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xb67b3c, roughness: 0.75 }),
      pelletCount
    );
    pelletInst.visible = false;
    pondGroup.add(pelletInst);

    // =========================================================================
    // 4. 2-AXIS X-Y SMART FEEDER GANTRY & HYBRID CLOUD RANDOM FOREST BEACON
    // =========================================================================
    const gantryGroup = new THREE.Group();
    rootGroup.add(gantryGroup);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x627c78, metalness: 0.75, roughness: 0.35 });
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.06, 0.08), railMat);
    railTop.position.set(0, 1.48, 2.55);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.35, 10), railMat);
    postL.position.set(-3.4, 0.32, 2.55);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.35, 10), railMat);
    postR.position.set(3.4, 0.32, 2.55);
    // Master Silo Hopper on Right Side (linked to CoreHub J10)
    const siloTank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.75, 16), enclosureMat);
    siloTank.position.set(3.4, 0.72, 2.15);
    const siloCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.26, 16), brassMat);
    siloCone.rotation.x = Math.PI;
    siloCone.position.set(3.4, 0.22, 2.15);
    // Moving Carriage + Feeder Hopper
    const feederCarriage = new THREE.Group();
    feederCarriage.position.set(0, 1.38, 2.55);
    const carBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.28), enclosureDarkMat);
    const carHopper = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 12), brassMat);
    carHopper.rotation.x = Math.PI;
    carHopper.position.y = -0.2;
    feederCarriage.add(carBody, carHopper);
    gantryGroup.add(railTop, postL, postR, siloTank, siloCone, feederCarriage);

    // Hybrid Cloud Random Forest Crystal Beacon above Core Hub
    const cloudGroup = new THREE.Group();
    cloudGroup.position.set(0, 2.45, -0.25);
    rootGroup.add(cloudGroup);
    const crystalOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), smokedGlassMat);
    const crystalInner = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.21, 0),
      new THREE.MeshStandardMaterial({
        color: 0x8cc2ba,
        emissive: 0x3fa396,
        emissiveIntensity: 1.1,
        metalness: 0.6,
        roughness: 0.2,
      })
    );
    const forecastRings: any[] = [];
    for (let r = 0; r < 3; r++) {
      const fRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.75 + r * 0.22, 0.014, 8, 56, Math.PI * 1.45),
        r === 0 ? brassMat : aluminumMat
      );
      fRing.rotation.set(0.35 * (r % 2 === 0 ? 1 : -1), 0.3, 0);
      cloudGroup.add(fRing);
      forecastRings.push(fRing);
    }
    const uplinkBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.14, 1.6, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x8cc2ba,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    uplinkBeam.position.y = -0.95;
    cloudGroup.add(crystalOuter, crystalInner, uplinkBeam);

    // =========================================================================
    // 5. DIRECT SINGLE-PLAYER 3D PETAMBAK CHARACTER ON THE TAMBAK DECK
    // =========================================================================
    const petambak = createPetambakCharacter(THREE);
    petambak.root.position.set(petambak.x, -0.81, petambak.z);
    scene.add(petambak.root);

    // Live Canvas Drawers (LCD 16x2 & LM2596S 7-Segment Voltmeter)
    const drawLcd = (sc: typeof SIMULATION_SCENARIOS.normal, t: number) => {
      const isOutage = sc.id === "power_outage";
      const isDanger = sc.id === "low_do_fuzzy" || sc.id === "mud_watchdog";
      lcdCtx.fillStyle = isOutage ? "#2b2009" : isDanger ? "#291212" : "#0b2e26";
      lcdCtx.fillRect(0, 0, 512, 192);
      lcdCtx.strokeStyle = isOutage ? "#f2c46b" : isDanger ? "#ff9c92" : "#7fd3a0";
      lcdCtx.lineWidth = 4;
      lcdCtx.strokeRect(6, 6, 500, 180);

      // Subtle LCD character grid cells
      lcdCtx.fillStyle = "rgba(255,255,255,0.04)";
      for (let col = 0; col < 16; col++) {
        lcdCtx.fillRect(18 + col * 30, 26, 26, 58);
        lcdCtx.fillRect(18 + col * 30, 102, 26, 58);
      }

      lcdCtx.fillStyle = isOutage ? "#ffe099" : isDanger ? "#ffb4ac" : "#b8ffe0";
      lcdCtx.font = "bold 36px monospace";
      const blink = Math.floor(t * 2) % 2 === 0 ? ":" : " ";
      const line1 = sc.lcdLine1.replace(":", blink);
      lcdCtx.fillText(line1, 22, 68);
      lcdCtx.fillText(sc.lcdLine2, 22, 144);
      lcdTex.needsUpdate = true;
    };

    const drawVoltmeter = (sc: typeof SIMULATION_SCENARIOS.normal) => {
      voltCtx.fillStyle = "#120c0c";
      voltCtx.fillRect(0, 0, 256, 128);
      voltCtx.strokeStyle = "#3a4b48";
      voltCtx.lineWidth = 3;
      voltCtx.strokeRect(4, 4, 248, 120);

      voltCtx.fillStyle = sc.id === "power_outage" ? "#f2c46b" : "#ff6b60";
      voltCtx.font = "bold 36px monospace";
      voltCtx.fillText(`IN ${sc.voltmeterIn}V`, 16, 50);

      voltCtx.fillStyle = "#7fd3a0";
      voltCtx.fillText(`5V ${sc.voltmeterOut}`, 16, 104);
      voltTex.needsUpdate = true;
    };

    // =========================================================================
    // 6. REAL-TIME ANIMATION, PETAMBAK WALKING & 60 FPS PIN PROJECTION LOOP
    // =========================================================================
    const dummyObj = new THREE.Object3D();
    const tmpVec = new THREE.Vector3();
    const projVec = new THREE.Vector3();

    let disposed = false;
    let isVisible = true;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastHudCanvasDraw = -1;
    let lastNearCheck = -1;

    let smoothHubExplode = 0.22;
    let smoothPondExplode = 0.15;
    let smoothOutage = 0;
    let smoothLowDo = 0;
    let smoothFault = 0;
    let smoothCloud = 0;

    // Obstacle cylinders for Petambak walkway collision avoidance
    const pondObstacles = pondPositions.map((p) => ({ x: p.x, z: p.z, r: 1.05 }));

    const drawFrame = (now: number) => {
      if (disposed) return;
      try {
        const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
        lastTime = now;
        if (!isReduced) elapsed += dt;

        const scId = scenarioRef.current;
        const sc = SIMULATION_SCENARIOS[scId];
        const preset = CAMERA_PRESETS[presetRef.current];
        const k = isReduced ? 1 : 1 - Math.exp(-6.2 * dt);

        // 1. Update Petambak Walking (Manual WASD/Joystick OR Smooth Auto-Walk to Station)
        const ctrl = petambakControlRef.current;
        let vx = 0;
        let vz = 0;
        const moveSpeed = 2.05;
        const camYaw = orbitRef.current.yaw;
        const fwdX = -Math.sin(camYaw);
        const fwdZ = -Math.cos(camYaw);
        const rightX = Math.cos(camYaw);
        const rightZ = -Math.sin(camYaw);

        const inForward = (ctrl.keys.w ? 1 : 0) - (ctrl.keys.s ? 1 : 0) - ctrl.joyY;
        const inRight = (ctrl.keys.d ? 1 : 0) - (ctrl.keys.a ? 1 : 0) + ctrl.joyX;

        if (Math.abs(inForward) > 0.08 || Math.abs(inRight) > 0.08) {
          vx = (fwdX * inForward + rightX * inRight) * moveSpeed;
          vz = (fwdZ * inForward + rightZ * inRight) * moveSpeed;
        } else if (ctrl.autoWalk) {
          const dx = ctrl.targetX - petambak.x;
          const dz = ctrl.targetZ - petambak.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.07) {
            const stepSpd = Math.min(2.15, d * 2.8);
            vx = (dx / d) * stepSpd;
            vz = (dz / d) * stepSpd;
          } else {
            ctrl.autoWalk = false;
          }
        }

        const speedMag = Math.hypot(vx, vz);
        if (speedMag > 0.02) {
          let nx = clamp(petambak.x + vx * dt, -3.45, 3.45);
          let nz = clamp(petambak.z + vz * dt, -0.75, 3.25);
          // Push outside circular ponds & central pedestal
          for (const ob of pondObstacles) {
            const dx = nx - ob.x;
            const dz = nz - ob.z;
            const d = Math.hypot(dx, dz);
            if (d < ob.r && d > 0.001) {
              nx = ob.x + (dx / d) * ob.r;
              nz = ob.z + (dz / d) * ob.r;
            }
          }
          // Keep outside central CoreHub box footprint
          if (Math.abs(nx) < 1.55 && nz > -1.35 && nz < 0.72) {
            nz = 0.72;
          }
          petambak.x = nx;
          petambak.z = nz;
          const targetRot = Math.atan2(vx, vz);
          let diff = targetRot - petambak.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          petambak.rotY += diff * Math.min(1, dt * 10);
          petambak.walkCycle += dt * 11;
        } else {
          petambak.walkCycle = lerp(petambak.walkCycle, 0, Math.min(1, dt * 8));
        }

        const swing = speedMag > 0.02 ? Math.sin(petambak.walkCycle) * 0.55 : 0;
        petambak.legL.rotation.x = swing;
        petambak.legR.rotation.x = -swing;
        petambak.armL.rotation.x = -swing * 0.65;
        petambak.armR.rotation.x = -0.35 + swing * 0.2;
        petambak.bodyGroup.position.y =
          speedMag > 0.02 ? Math.abs(Math.sin(petambak.walkCycle)) * 0.045 : Math.sin(elapsed * 2.2) * 0.012;
        petambak.root.position.set(petambak.x, -0.81, petambak.z);
        petambak.root.rotation.y = petambak.rotY;

        // Floating WeningBot drone gently bobs beside Petambak
        petambak.weningBot.position.y = 1.05 + Math.sin(elapsed * 2.8) * 0.065;
        petambak.weningBot.rotation.y = Math.sin(elapsed * 1.4) * 0.25;

        // Proximity detection to the 6 tambak stations (throttled to ~6 Hz)
        if (elapsed - lastNearCheck > 0.18 || lastNearCheck < 0) {
          lastNearCheck = elapsed;
          let found: CoreHubPhase | null = null;
          let bestDist = 0.85;
          for (const sr of stationRings) {
            const d = Math.hypot(petambak.x - sr.x, petambak.z - sr.z);
            const isNear = d < 0.85;
            sr.mat.color.setHex(isNear ? 0x7fd3a0 : 0x8cc2ba);
            sr.mat.opacity = isNear ? 0.82 : 0.26;
            if (d < bestDist) {
              bestDist = d;
              found = sr.phase;
            }
          }
          setNearbyStationPhase((prev) => (prev === found ? prev : found));
        }

        // 2. Smooth Simulation State Blending
        const targetHubExplode = manualExplodeRef.current ? 1.0 : preset.explodeHub;
        const targetPondExplode =
          preset.id === "pondsensor_pcb" || scId === "tds_pulse"
            ? 1.0
            : manualExplodeRef.current
            ? 0.72
            : preset.explodePondBox;
        smoothHubExplode = lerp(smoothHubExplode, targetHubExplode, k);
        smoothPondExplode = lerp(smoothPondExplode, targetPondExplode, k);
        smoothOutage = lerp(smoothOutage, scId === "power_outage" ? 1 : 0, k);
        smoothLowDo = lerp(smoothLowDo, scId === "low_do_fuzzy" ? 1 : 0, k);
        smoothFault = lerp(smoothFault, scId === "mud_watchdog" ? 1 : 0, k);
        smoothCloud = lerp(smoothCloud, scId === "feeder_cloud" || preset.id === "feeder_cloud" ? 1 : 0.22, k);

        // 3. Camera Smooth Orbit + Follow Petambak when in Arena Mode
        if (!isReduced && !dragStateRef.current.dragging && preset.id === "corehub_pcb") {
          orbitRef.current.targetYaw += dt * 0.08;
        }
        orbitRef.current.yaw = lerp(orbitRef.current.yaw, orbitRef.current.targetYaw, isReduced ? 1 : 0.13);
        orbitRef.current.pitch = lerp(orbitRef.current.pitch, orbitRef.current.targetPitch, isReduced ? 1 : 0.13);
        orbitRef.current.dist = lerp(orbitRef.current.dist, orbitRef.current.targetDist, isReduced ? 1 : 0.12);

        const targetLookX = preset.followPetambak ? lerp(0, petambak.x, 0.42) : preset.lookAt[0];
        const targetLookY = preset.lookAt[1];
        const targetLookZ = preset.followPetambak ? lerp(1.0, petambak.z, 0.42) : preset.lookAt[2];
        orbitRef.current.lookX = lerp(orbitRef.current.lookX, targetLookX, k);
        orbitRef.current.lookY = lerp(orbitRef.current.lookY, targetLookY, k);
        orbitRef.current.lookZ = lerp(orbitRef.current.lookZ, targetLookZ, k);

        const horizR = Math.cos(orbitRef.current.pitch) * orbitRef.current.dist;
        camera.position.set(
          orbitRef.current.lookX + Math.sin(orbitRef.current.yaw) * horizR,
          orbitRef.current.lookY + Math.sin(orbitRef.current.pitch) * orbitRef.current.dist,
          orbitRef.current.lookZ + Math.cos(orbitRef.current.yaw) * horizR
        );
        camera.lookAt(orbitRef.current.lookX, orbitRef.current.lookY, orbitRef.current.lookZ);

        // 4. Explode CoreHub IP65 Vertical Strata (Dropdown Hardware Unfold!)
        baseTray.position.y = 0;
        powerRelayDeck.position.y = 0.09 + 0.42 * smoothHubExplode;
        coreHubPcbLayer.position.y = 0.17 + 0.96 * smoothHubExplode;
        lidLcdLayer.position.y = 0.26 + 1.56 * smoothHubExplode;

        // 5. Realistic Electrical Simulation Effects (PLN vs UPS 2S 0 ms, Relays, LEDs)
        keyLight.intensity = lerp(1.85, 0.65, smoothOutage);
        hemiLight.intensity = lerp(0.72, 0.34, smoothOutage);
        upsGlowLight.intensity = smoothOutage * (1.8 + 0.45 * Math.sin(elapsed * 6));
        floorUniforms.uTime.value = elapsed;
        floorUniforms.uOutage.value = smoothOutage;

        // PLN J1 Cable & Schottky D1 vs UPS J2 & Schottky D2
        if (scId === "power_outage") {
          plnCableMat.color.setHex(0x6e2522);
          plnCableMat.emissive.setHex(0x8a1c17);
          plnCableMat.emissiveIntensity = 0.25 + 0.25 * Math.sin(elapsed * 7);
          d1GlowMat.emissiveIntensity = 0.05;
          d2GlowMat.emissiveIntensity = 1.6 + 0.5 * Math.sin(elapsed * 8);
          upsFlowMat.emissiveIntensity = 1.5 + 0.45 * Math.sin(elapsed * 6);
        } else {
          plnCableMat.color.setHex(0x3bd48a);
          plnCableMat.emissive.setHex(0x267a4b);
          plnCableMat.emissiveIntensity = 0.85;
          d1GlowMat.emissiveIntensity = 1.1;
          d2GlowMat.emissiveIntensity = 0.12;
          upsFlowMat.emissiveIntensity = 0.18;
        }

        // CoreHub 5mm THT LEDs: LED1 (Red ALM), LED2 (Green STS), LED3 (Blue FDR)
        const alarmBlink = scId === "mud_watchdog" || scId === "low_do_fuzzy" || scId === "power_outage";
        ledAlmMat.emissiveIntensity = alarmBlink ? 0.5 + 1.2 * Math.max(0, Math.sin(elapsed * 9)) : 0.08;
        ledStsMat.emissiveIntensity = 0.7 + 0.45 * Math.sin(elapsed * 3.5);
        ledFdrMat.emissiveIntensity = scId === "feeder_cloud" ? 1.5 + 0.4 * Math.sin(elapsed * 7) : 0.08;

        // 8 Optocoupler Relay LEDs (Aerator & Pump channels)
        for (let r = 0; r < relayLedMats.length; r++) {
          const aeratorOn = scId === "low_do_fuzzy" || (scId === "normal" && r % 2 === 0);
          const pumpOn = scId === "low_do_fuzzy" && r % 2 === 1;
          const active = aeratorOn || pumpOn;
          relayLedMats[r].color.setHex(active ? 0x7fd3a0 : 0x243633);
          relayLedMats[r].emissive.setHex(active ? 0x4de094 : 0x0b1614);
          relayLedMats[r].emissiveIntensity = active ? 1.25 : 0.05;
        }

        // 6. Ponds, PondSensor v3 IP67 Explode, TDS Pulse Switch, Watchdog & 3D Ikan Lele
        const tdsPulseWindow = scId === "tds_pulse" ? Math.sin(elapsed * 4.2) > 0.35 : Math.sin(elapsed * 1.4) > 0.82;
        for (const p of pondActors) {
          p.waterMat.uniforms.uTime.value = elapsed;
          p.waterMat.uniforms.uFault.value = p.idx === 1 ? smoothFault : 0;
          p.waterMat.uniforms.uLowDo.value = smoothLowDo;

          // Explode IP67 PondSensor v3 Box (dramatically on Hero Pond 0 & subtly on all 4)
          const boxLift = p.idx === 0 ? smoothPondExplode : smoothPondExplode * 0.45;
          p.pondPcbGroup.position.y = 0.49 + boxLift * 0.24;
          p.ip67Lid.position.y = 0.56 + boxLift * 0.52;

          // Q_TDS (BC327) High-Side Sampling Pulse Indicator & TDS Probe Prongs
          p.qTdsGlowMat.emissiveIntensity = tdsPulseWindow ? 1.75 : 0.1;
          p.tdsProbeMat.emissiveIntensity = tdsPulseWindow ? 1.45 : 0.12;

          // Pond 2 Turbidity Watchdog SATURATED/FAULT indicator
          const isFault = p.idx === 1 && smoothFault > 0.35;
          p.turbProbeMat.emissive.setHex(isFault ? 0xff5e52 : 0x7fd3a0);
          p.turbProbeMat.emissiveIntensity = isFault ? 1.3 + 0.6 * Math.sin(elapsed * 10) : 0.3;

          // Float Switch subtle buoyancy bob
          p.floatBobber.position.y = 0.03 + Math.sin(elapsed * 2.4 + p.idx) * 0.012;

          // Diffuser aerator glow intensity
          p.diffuserMat.emissiveIntensity = scId === "low_do_fuzzy" ? 1.65 : 0.55;
        }

        // Update 9 Articulated 3D Ikan Lele across the 4 Bio-Ponds with guaranteed wall & pipe containment!
        const innerPondWallLimit = 0.66; // Well inside 0.77 waterDisc & 0.79 acrylic wall
        const pipeCenterZ = -0.26;
        const pipeSafeR = 0.17;
        for (const fish of catfishRigs) {
          const isFeeding = scId === "feeder_cloud";
          const isSurfacing = scId === "low_do_fuzzy";
          const swimSpeed = isFeeding ? fish.speed * 1.55 : isSurfacing ? fish.speed * 1.3 : fish.speed;
          fish.angle += dt * swimSpeed;

          // Center orbit slightly forward (+0.09 Z) in the open water zone away from the rear PVC pipe
          const orbitCenterZ = 0.09;
          const orbitR = isFeeding ? 0.19 + (fish.pondIdx % 2) * 0.05 : fish.radius;
          let fx = Math.cos(fish.angle) * orbitR;
          let fz = orbitCenterZ + Math.sin(fish.angle) * orbitR;

          // Gently deflect around the rear PVC pipe at (0, -0.26)
          const pDx = fx;
          const pDz = fz - pipeCenterZ;
          const pDist = Math.hypot(pDx, pDz);
          if (pDist < pipeSafeR + 0.08 && pDist > 0.001) {
            const push = pipeSafeR + 0.08 - pDist;
            fx += (pDx / pDist) * push;
            fz += (pDz / pDist) * push;
          }

          const targetY = isSurfacing
            ? 0.06 + Math.sin(elapsed * 3 + fish.phaseOffset) * 0.02
            : isFeeding
            ? 0.05 + Math.sin(elapsed * 4.5 + fish.phaseOffset) * 0.018
            : fish.baseY + Math.sin(elapsed * 1.5 + fish.phaseOffset) * 0.018;
          let fy = lerp(fish.root.position.y, targetY, Math.min(1, dt * 4));

          // Orient tangent to circular swimming path (nose at +Z) and bend INWARD (-0.26) along turn
          const rotY = Math.atan2(-Math.sin(fish.angle), Math.cos(fish.angle));
          const rotX = isSurfacing ? -0.18 : isFeeding ? -0.12 : 0;
          const swimAmp = isSurfacing ? 1.05 : 0.82;
          const turnBend = -0.26;
          const tailPhase = elapsed * (isFeeding ? 11 : isSurfacing ? 9.5 : 6.2) + fish.phaseOffset;

          // Multi-point envelope check (snout, barbels, and deformed tail tip) so no part ever clips the wall
          const cosY = Math.cos(rotY);
          const sinY = Math.sin(rotY);
          const tailLat = (Math.sin(5.6 - tailPhase) * 0.137 * swimAmp + turnBend * 0.22) * fish.scale;
          const checkPts: Array<[number, number]> = [
            [0, 0.44 * fish.scale],
            [0.36 * fish.scale, 0.25 * fish.scale],
            [-0.36 * fish.scale, 0.25 * fish.scale],
            [tailLat, -0.53 * fish.scale],
          ];
          for (let pass = 0; pass < 2; pass++) {
            let maxOver = 0;
            let pushX = 0;
            let pushZ = 0;
            for (const [lx, lz] of checkPts) {
              const wx = fx + lx * cosY + lz * sinY;
              const wz = fz - lx * sinY + lz * cosY;
              const wr = Math.hypot(wx, wz);
              if (wr > innerPondWallLimit && wr > 0.001) {
                const over = wr - innerPondWallLimit;
                if (over > maxOver) {
                  maxOver = over;
                  pushX = -(wx / wr) * over;
                  pushZ = -(wz / wr) * over;
                }
              }
            }
            if (maxOver > 0) {
              fx += pushX;
              fz += pushZ;
            } else {
              break;
            }
          }
          fy = clamp(fy, -0.13, 0.09);

          fish.root.position.set(fx, fy, fz);
          fish.root.rotation.y = rotY;
          fish.root.rotation.x = rotX;

          updateCatfishSwim(fish, tailPhase, swimAmp, turnBend);
        }

        // Update 48 Instanced Telemetry Data Packets along GX16-8 Conduits
        const pktSpeed = scId === "low_do_fuzzy" ? 0.68 : scId === "power_outage" ? 0.42 : 0.34;
        for (let i = 0; i < packetCount; i++) {
          const cIdx = i % 4;
          const offset = Math.floor(i / 4) / (packetCount / 4);
          const u = clamp(((elapsed * pktSpeed + offset) % 1 + 1) % 1, 0.002, 0.998);
          pondCurves[cIdx].getPointAt(u, tmpVec);
          dummyObj.position.copy(tmpVec);
          dummyObj.scale.setScalar(0.72 + 0.38 * Math.sin(u * Math.PI));
          dummyObj.updateMatrix();
          packetInst.setMatrixAt(i, dummyObj.matrix);
        }
        packetInst.instanceMatrix.needsUpdate = true;

        // Update 96 Instanced 3D Rising Oxygen Micro-Bubbles
        const bubbleSpeed = scId === "low_do_fuzzy" ? 1.15 : scId === "power_outage" ? 0.25 : 0.48;
        const bubbleScale = scId === "low_do_fuzzy" ? 1.35 : scId === "power_outage" ? 0.45 : 0.8;
        for (let b = 0; b < bubbleCount; b++) {
          const pIdx = b % 4;
          const pp = pondPositions[pIdx];
          const cyc = ((elapsed * bubbleSpeed + b * 0.137) % 1 + 1) % 1;
          const ang = b * 2.399;
          const rad = 0.22 + Math.sin(cyc * 6 + b) * 0.035;
          dummyObj.position.set(
            pp.x + Math.cos(ang) * rad,
            pp.y - 0.16 + cyc * 0.34,
            pp.z + 0.16 + Math.sin(ang) * rad
          );
          dummyObj.scale.setScalar(bubbleScale * (0.55 + 0.55 * Math.sin(cyc * Math.PI)));
          dummyObj.updateMatrix();
          bubbleInst.setMatrixAt(b, dummyObj.matrix);
        }
        bubbleInst.instanceMatrix.needsUpdate = true;

        // Update Overhead X-Y Smart Feeder Gantry & Falling Pellets during feeder_cloud
        const feederActive = scId === "feeder_cloud";
        gantryGroup.visible = feederActive || preset.id === "feeder_cloud";
        pelletInst.visible = feederActive;
        if (gantryGroup.visible) {
          const gx = Math.sin(elapsed * 0.85) * 2.6;
          feederCarriage.position.x = gx;
          if (feederActive) {
            for (let pe = 0; pe < pelletCount; pe++) {
              const cyc = ((elapsed * 1.1 + pe * 0.091) % 1 + 1) % 1;
              const spreadX = Math.sin(pe * 12.98) * 0.25 * cyc;
              const spreadZ = Math.cos(pe * 78.23) * 0.25 * cyc;
              dummyObj.position.set(
                gx + spreadX,
                1.18 - cyc * 1.48,
                2.55 + spreadZ
              );
              dummyObj.scale.setScalar(1 - cyc * 0.3);
              dummyObj.updateMatrix();
              pelletInst.setMatrixAt(pe, dummyObj.matrix);
            }
            pelletInst.instanceMatrix.needsUpdate = true;
          }
        }

        // Update Hybrid Cloud Random Forest Crystal Beacon
        cloudGroup.visible = smoothCloud > 0.06;
        if (cloudGroup.visible) {
          cloudGroup.scale.setScalar(smoothCloud);
          crystalOuter.rotation.y = elapsed * 0.35;
          crystalInner.rotation.y = -elapsed * 0.6;
          forecastRings.forEach((r, idx) => {
            r.rotation.z = elapsed * (0.32 + idx * 0.16) * (idx % 2 === 0 ? 1 : -1);
          });
        }

        // Redraw live LCD 16x2 & LM2596S 7-Segment Voltmeter canvases (~4 Hz)
        if (elapsed - lastHudCanvasDraw > 0.25 || lastHudCanvasDraw < 0) {
          lastHudCanvasDraw = elapsed;
          drawLcd(sc, elapsed);
          drawVoltmeter(sc);
        }

        renderer.render(scene, camera);

        // 7. Zero-React-Rerender 3D -> 2D Screen Projection for Callout Pins & Petambak/WeningBot Tags
        const vw = host.clientWidth;
        const vh = host.clientHeight;
        const projectAndPlace = (el: HTMLElement | null, worldPos: any, visible: boolean) => {
          if (!el) return;
          if (!visible) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
            return;
          }
          projVec.copy(worldPos).project(camera);
          const inFront = projVec.z >= -1 && projVec.z <= 1;
          const sx = (projVec.x * 0.5 + 0.5) * vw;
          const sy = (-projVec.y * 0.5 + 0.5) * vh;
          const onScreen = inFront && sx > 28 && sx < vw - 28 && sy > 36 && sy < vh - 44;
          if (!onScreen) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
          } else {
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = "1";
            el.style.pointerEvents = "auto";
          }
        };

        // Petambak & WeningBot Overhead Tags
        tmpVec.set(petambak.x, 0.34, petambak.z);
        projectAndPlace(petambakTagRef.current, tmpVec, true);

        petambak.weningBot.getWorldPosition(tmpVec);
        tmpVec.y += 0.24;
        projectAndPlace(weningBotTagRef.current, tmpVec, true);

        // Project Hardware BOM Callout Pins
        const pinsEnabled = showPinsRef.current;
        for (const hs of HARDWARE_HOTSPOTS) {
          const btn = pinDomRefs.current[hs.id];
          if (!btn) continue;
          if (!pinsEnabled) {
            btn.style.opacity = "0";
            btn.style.pointerEvents = "none";
            continue;
          }
          tmpVec.set(hs.localPos[0], hs.localPos[1], hs.localPos[2]);
          if (hs.anchorType === "hub_pcb") {
            coreHubPcbLayer.localToWorld(tmpVec);
          } else if (hs.anchorType === "hub_power") {
            powerRelayDeck.localToWorld(tmpVec);
          } else if (hs.anchorType === "hub_lid") {
            lidLcdLayer.localToWorld(tmpVec);
          } else if (hs.anchorType === "pondsensor_pcb") {
            pondActors[0].pondPcbGroup.localToWorld(tmpVec);
          } else if (hs.anchorType === "pond_underwater") {
            pondActors[1].group.localToWorld(tmpVec);
          } else {
            cloudGroup.localToWorld(tmpVec);
          }
          projectAndPlace(btn, tmpVec, true);
        }
      } catch {
        // Keep loop resilient against transient WebGL state
      }
    };

    renderOnceRef.current = () => drawFrame(performance.now());

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !isVisible || document.hidden || isReduced) return;
      drawFrame(now);
      rafId = requestAnimationFrame(tick);
    };

    const scheduleLoop = () => {
      if (disposed || !isVisible || document.hidden) return;
      if (isReduced) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        drawFrame(performance.now());
        return;
      }
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    let lastW = 0;
    let lastH = 0;
    const resize = () => {
      if (disposed || !host) return;
      const w = Math.max(1, Math.floor(host.clientWidth));
      const h = Math.max(1, Math.floor(host.clientHeight));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.85));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      drawFrame(performance.now());
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleLoop();
      }
    };
    const onMotion = (e: MediaQueryListEvent) => {
      isReduced = e.matches;
      scheduleLoop();
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      setFallbackMode(true);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible) scheduleLoop();
        else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.01 }
    );
    io.observe(host);

    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener("change", onMotion);
    canvas.addEventListener("webglcontextlost", onContextLost);

    resize();
    scheduleLoop();

    return () => {
      disposed = true;
      renderOnceRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotion);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      scene.traverse((obj: any) => {
        if (obj.geometry && typeof obj.geometry.dispose === "function") obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        mats.forEach((m: any) => m.dispose?.());
      });
      corePcbTex.dispose();
      pondPcbTex.dispose();
      lcdTex.dispose();
      voltTex.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  const activeScenario = SIMULATION_SCENARIOS[scenarioId];
  const toneClasses = useMemo(() => {
    if (activeScenario.tone === "aman") return { dot: "bg-[#7FD3A0]", text: "text-[#7FD3A0]" };
    if (activeScenario.tone === "waspada") return { dot: "bg-[#F2C46B]", text: "text-[#F2C46B]" };
    if (activeScenario.tone === "bahaya") return { dot: "bg-[#FF9C92]", text: "text-[#FF9C92]" };
    return { dot: "bg-[#8CC2BA]", text: "text-[#8CC2BA]" };
  }, [activeScenario.tone]);

  const scenarioList = useMemo(() => Object.values(SIMULATION_SCENARIOS), []);
  const cameraPresetList = useMemo(() => Object.values(CAMERA_PRESETS), []);

  return (
    <div
      ref={stageContainerRef}
      role="region"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onFocus={() => setStageFocused(true)}
      onBlur={() => {
        setStageFocused(false);
        petambakControlRef.current.keys = { w: false, a: false, s: false, d: false };
      }}
      aria-label="Simulasi 3D Kolam & Alat BanyuWening"
      className={`relative flex flex-col justify-between overflow-hidden bg-[#0F1A19] text-[#E8ECE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8CC2BA] ${
        isFullscreen ? "fixed inset-0 z-[100] rounded-none" : "rounded-2xl"
      } ${className}`.trim()}
    >
      {/* ===================================================================== */}
      {/* TOP BAR: STATUS + CAMERA FOCUS DROPDOWN + EXPLODE + MAP + FULLSCREEN  */}
      {/* ===================================================================== */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 bg-[#142220]/95 px-3.5 py-2.5 border-b border-white/10">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${toneClasses.dot}`} aria-hidden="true" />
            <span className={`mono-label text-[10.5px] font-semibold ${toneClasses.text}`}>
              {activeScenario.badgeText}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[14.5px] sm:text-[15.5px] font-semibold text-[#F3F1EC]">
            Simulasi 3D Kolam &amp; Alat BanyuWening
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Camera Focus Preset Select (Reference-style clean dropdown) */}
          <label className="sr-only" htmlFor="bw-3d-camera-preset">
            Pilih fokus kamera 3D
          </label>
          <select
            id="bw-3d-camera-preset"
            value={cameraPreset}
            onChange={(e) => {
              manualOverrideUntilRef.current = performance.now() + 3500;
              applyCameraPreset(e.target.value as CameraFocusPresetId);
            }}
            className="min-h-[36px] max-w-[195px] sm:max-w-[240px] rounded-lg border border-white/15 bg-[#1B2D2B] px-2.5 py-1 text-[12px] font-medium text-[#E8ECE9] hover:border-[#8CC2BA]/50"
          >
            {cameraPresetList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              manualOverrideUntilRef.current = performance.now() + 3500;
              setManualExplode((prev) => !prev);
            }}
            aria-pressed={manualExplode}
            className={`min-h-[36px] rounded-lg px-2.5 py-1 text-[12px] font-semibold border transition-colors ${
              manualExplode
                ? "bg-[#8CC2BA] text-[#111918] border-[#8CC2BA]"
                : "bg-[#1B2D2B] text-[#E8ECE9] border-white/15 hover:bg-[#243B38]"
            }`}
          >
            {manualExplode ? "Tutup Kotak" : "Buka Isi Kotak"}
          </button>

          <button
            type="button"
            onClick={() => setShowMiniMap((prev) => !prev)}
            aria-expanded={showMiniMap}
            className="min-h-[36px] rounded-lg border border-white/15 bg-[#1B2D2B] px-2.5 py-1 text-[12px] font-semibold text-[#E8ECE9] hover:bg-[#243B38]"
          >
            Pilih Bagian
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="min-h-[36px] rounded-lg border border-white/15 bg-[#1B2D2B] px-2.5 py-1 text-[12px] font-semibold text-[#E8ECE9] hover:bg-[#243B38]"
            aria-label={isFullscreen ? "Keluar layar penuh" : "Buka layar penuh presentasi"}
          >
            {isFullscreen ? "Tutup Penuh" : "Layar Penuh"}
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* INTERACTIVE 3D WEBGL CANVAS + PROJECTED 3D PINS + FLOATING CONTROLS   */}
      {/* ===================================================================== */}
      <div
        ref={hostRef}
        className={`relative w-full overflow-hidden ${
          isFullscreen ? "flex-1 min-h-[420px]" : "h-[380px] sm:h-[440px] lg:h-[470px]"
        }`}
      >
        {fallbackMode ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-[#0F1A19]">
            <div className="mono-label text-[11px] text-[#8CC2BA]">PRATINJAU ALAT BANYUWENING</div>
            <div className="mt-2 text-[17px] font-semibold text-[#F3F1EC]">
              Kotak Kendali Utama &amp; Kondisi Air 4 Kolam Lele
            </div>
            <p className="mt-2 max-w-[44ch] text-[13px] text-[#9DB0AB]">{activeScenario.weningBotNarration}</p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onDoubleClick={handleResetView}
            className={`absolute inset-0 block h-full w-full ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
            style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
          />
        )}

        {/* Projected 3D Overhead Tags for Single-Player Petambak & WeningBot Buddy */}
        <div
          ref={petambakTagRef}
          className="pointer-events-none absolute top-0 left-0 z-10 rounded-full bg-[#111918]/85 border border-[#D6C39A]/50 px-2 py-0.5 text-[10.5px] font-semibold text-[#F3F1EC] shadow-md whitespace-nowrap transition-opacity duration-150"
          style={{ opacity: 0 }}
        >
          Petambak
        </div>
        <div
          ref={weningBotTagRef}
          className="pointer-events-none absolute top-0 left-0 z-10 rounded-full bg-[#16302D]/90 border border-[#8CC2BA]/60 px-2 py-0.5 text-[10px] font-semibold text-[#A9F2E8] shadow-md whitespace-nowrap transition-opacity duration-150"
          style={{ opacity: 0 }}
        >
          WeningBot ✨
        </div>

        {/* Projected 3D Interactive BOM Callout Pins (60 FPS DOM Ref Projection) */}
        {HARDWARE_HOTSPOTS.map((hs) => {
          const isSelected = selectedHotspot?.id === hs.id;
          return (
            <button
              key={hs.id}
              ref={(el) => {
                pinDomRefs.current[hs.id] = el;
              }}
              type="button"
              onClick={() => handleSelectHotspot(hs)}
              style={{ opacity: 0 }}
              className={`absolute top-0 left-0 z-10 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold shadow-lg backdrop-blur-md transition-colors whitespace-nowrap ${
                isSelected
                  ? "bg-[#8CC2BA] text-[#0F1A19] border border-white"
                  : "bg-[#111918]/82 text-[#E8ECE9] border border-[#8CC2BA]/45 hover:bg-[#1D3633]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSelected ? "bg-[#0F1A19]" : "bg-[#7FD3A0]"
                }`}
              />
              <span>{hs.shortLabel}</span>
            </button>
          );
        })}

        {/* Floating Top-Right Camera Control Cluster (Inspired by reference HUD — NO VR/AR) */}
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
          <div className="flex items-center gap-1 rounded-xl bg-[#111918]/85 p-1 border border-white/12 backdrop-blur-md shadow-lg">
            <button
              type="button"
              onClick={() => handleRotateStep(-0.32)}
              aria-label="Putar kamera ke kiri"
              title="Putar kiri"
              className="h-8 w-8 rounded-lg bg-white/6 hover:bg-white/15 text-[14px] font-semibold text-[#F3F1EC] grid place-items-center"
            >
              ↶
            </button>
            <button
              type="button"
              onClick={() => handleRotateStep(0.32)}
              aria-label="Putar kamera ke kanan"
              title="Putar kanan"
              className="h-8 w-8 rounded-lg bg-white/6 hover:bg-white/15 text-[14px] font-semibold text-[#F3F1EC] grid place-items-center"
            >
              ↷
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(-0.75)}
              aria-label="Perbesar zoom 3D"
              title="Zoom masuk"
              className="h-8 w-8 rounded-lg bg-white/6 hover:bg-white/15 text-[15px] font-semibold text-[#F3F1EC] grid place-items-center"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.75)}
              aria-label="Perkecil zoom 3D"
              title="Zoom keluar"
              className="h-8 w-8 rounded-lg bg-white/6 hover:bg-white/15 text-[15px] font-semibold text-[#F3F1EC] grid place-items-center"
            >
              −
            </button>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset sudut kamera"
              title="Reset sudut"
              className="h-8 w-8 rounded-lg bg-white/6 hover:bg-white/15 text-[13px] font-semibold text-[#8CC2BA] grid place-items-center"
            >
              ⟲
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowPins((prev) => !prev)}
            className={`self-end rounded-lg px-2.5 py-1 text-[11px] font-semibold border backdrop-blur-md transition-colors ${
              showPins
                ? "bg-[#16302D]/90 text-[#A9F2E8] border-[#8CC2BA]/40"
                : "bg-[#111918]/80 text-[#9DB0AB] border-white/12"
            }`}
          >
            Info Bagian: {showPins ? "Tampil" : "Sembunyi"}
          </button>
        </div>

        {/* Mini-Map Station Quick-Jump Popup (Direct Single-Player Tambak Map) */}
        {showMiniMap && (
          <div className="absolute top-3 left-3 z-30 w-[235px] rounded-xl bg-[#111918]/94 border border-[#8CC2BA]/35 p-3 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="mono-label text-[10px] text-[#8CC2BA]">PILIH BAGIAN ALAT &amp; KOLAM</span>
              <button
                type="button"
                onClick={() => setShowMiniMap(false)}
                className="text-[11px] text-[#9DB0AB] hover:text-white px-1"
              >
                Tutup
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#9DB0AB]">
              Klik salah satu bagian untuk melihat cara kerjanya dari dekat:
            </p>
            <div className="mt-2 space-y-1">
              {ARCH_CHAPTERS.map((ch) => (
                <button
                  key={ch.phase}
                  type="button"
                  onClick={() => handleJumpStation(ch.phase)}
                  className={`w-full text-left rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition-colors flex items-center justify-between ${
                    activePhase === ch.phase
                      ? "bg-[#8CC2BA]/20 text-[#A9F2E8] border border-[#8CC2BA]/40"
                      : "bg-white/5 text-[#E8ECE9] hover:bg-white/10"
                  }`}
                >
                  <span className="truncate">
                    {ch.num} · {ch.stationName}
                  </span>
                  <span className="text-[10px] opacity-75">→</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Proximity Action Button when Petambak walks onto a Tambak Station */}
        {nearbyStationPhase !== null && !selectedHotspot && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20">
            <button
              type="button"
              onClick={() => handleJumpStation(nearbyStationPhase)}
              className="inline-flex items-center gap-2 rounded-full bg-[#8CC2BA] text-[#0F1A19] px-4 py-1.5 text-[12px] font-bold shadow-xl hover:bg-[#A9F2E8] transition-colors"
            >
              <span>✦ LIHAT BAGIAN: {ARCH_CHAPTERS[nearbyStationPhase].stationName}</span>
            </button>
          </div>
        )}

        {/* Compact Touch / Pointer Analog Joystick for Walking the Petambak */}
        <div className="absolute bottom-3 left-3 z-20 flex items-end gap-2">
          <div
            ref={joyBaseRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!petambakControlRef.current.joyActive) return;
              e.stopPropagation();
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              releaseJoystick();
            }}
            onPointerCancel={releaseJoystick}
            title="Geser tombol bulat untuk menggerakkan karakter Petambak"
            className="relative h-14 w-14 rounded-full bg-[#111918]/78 border border-[#8CC2BA]/40 backdrop-blur-md grid place-items-center select-none touch-none cursor-grab active:cursor-grabbing"
          >
            <div
              className="h-6 w-6 rounded-full bg-[#8CC2BA] shadow-md transition-transform duration-75"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>
          <div className="hidden sm:block rounded-lg bg-[#111918]/78 border border-white/10 px-2 py-1 text-[10.5px] text-[#9DB0AB] backdrop-blur-md">
            {stageFocused ? "Tombol W/A/S/D: Jalan · Seret layar: Putar gambar" : "Geser tombol bulat untuk jalan · Seret gambar untuk putar"}
          </div>
        </div>

        {/* Interactive Component Inspector Card (Client Pitch + Exact BOM Spec) */}
        {selectedHotspot && (
          <div className="absolute bottom-3 right-3 z-30 w-[calc(100%-24px)] sm:w-[340px] rounded-xl bg-[#111918]/95 border border-[#8CC2BA]/45 p-3.5 shadow-2xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="mono-label text-[10px] text-[#8CC2BA]">{selectedHotspot.designator}</div>
                <div className="text-[14px] font-semibold text-[#F3F1EC] leading-snug">
                  {selectedHotspot.shortLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedHotspot(null);
                  onClearFocusedHotspot?.();
                }}
                className="rounded-md bg-white/8 px-2 py-0.5 text-[11px] text-[#B5C4C0] hover:bg-white/15 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[#E8ECE9]">
              <strong className="text-[#7FD3A0]">Manfaat untuk Petambak:</strong> {selectedHotspot.clientPitch}
            </p>
            <p className="mt-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#B5C4C0]">
              {selectedHotspot.technicalSpec}
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSelectScenario(selectedHotspot.relatedScenario)}
                className="rounded-lg bg-[#8CC2BA] px-3 py-1 text-[11.5px] font-semibold text-[#0F1A19] hover:bg-[#A9F2E8]"
              >
                Lihat Simulasi Terkait
              </button>
              <span className="text-[10.5px] text-[#9DB0AB]">
                Lokasi: {selectedHotspot.board === "corehub" ? "Kotak Utama" : selectedHotspot.board === "pondsensor" ? "Kotak Pinggir Kolam" : "Dalam Kolam"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* BOTTOM INTERACTIVE SIMULATION DECK + LIVE TELEMETRY + WENINGBOT GUIDE */}
      {/* ===================================================================== */}
      <div className="relative z-20 bg-[#142220]/98 border-t border-white/10 px-3.5 py-3 space-y-2.5">
        {/* 6 Live Simulation Scenario Buttons */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pilih skenario simulasi 3D BanyuWening">
          {scenarioList.map((sc) => {
            const active = scenarioId === sc.id;
            const activeTone =
              sc.tone === "waspada"
                ? "bg-[#F2C46B] text-[#111918] border-[#F2C46B]"
                : sc.tone === "bahaya"
                ? "bg-[#FF9C92] text-[#111918] border-[#FF9C92]"
                : "bg-[#8CC2BA] text-[#111918] border-[#8CC2BA]";
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleSelectScenario(sc.id)}
                aria-pressed={active}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11.5px] font-semibold border transition-colors ${
                  active
                    ? activeTone
                    : "bg-[#1B2D2B] text-[#DCE6E3] border-white/12 hover:bg-[#243B38]"
                }`}
              >
                {sc.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Live Simulated Hardware & Bio-Pond Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div className="rounded-lg bg-white/[0.04] border border-white/8 px-2.5 py-1.5">
            <div className="text-[#8FA5A0] uppercase tracking-wider text-[9.5px]">Sumber Listrik</div>
            <div className={`mt-0.5 font-semibold truncate ${scenarioId === "power_outage" ? "text-[#F2C46B]" : "text-[#7FD3A0]"}`}>
              {activeScenario.vbusVolt} · {activeScenario.vsysVolt}
            </div>
            <div className="text-[10px] text-[#9DB0AB] truncate">{activeScenario.espUptimeText}</div>
          </div>

          <div className="rounded-lg bg-white/[0.04] border border-white/8 px-2.5 py-1.5">
            <div className="text-[#8FA5A0] uppercase tracking-wider text-[9.5px]">Sensor 4 Kolam</div>
            <div className="mt-0.5 font-semibold text-[#F3F1EC] tnum truncate">
              pH {activeScenario.ph} · {activeScenario.tempC}
            </div>
            <div className="text-[10px] text-[#9DB0AB] tnum truncate">
              Kepekatan {activeScenario.tdsPpm} · Oksigen {activeScenario.doEst}
            </div>
          </div>

          <div className="rounded-lg bg-white/[0.04] border border-white/8 px-2.5 py-1.5">
            <div className="text-[#8FA5A0] uppercase tracking-wider text-[9.5px]">Aerator &amp; Catatan Data</div>
            <div className="mt-0.5 font-semibold text-[#8CC2BA] truncate">{activeScenario.relayStateText}</div>
            <div className="text-[10px] text-[#9DB0AB] truncate">{activeScenario.littleFsText}</div>
          </div>

          <div className="rounded-lg bg-white/[0.04] border border-white/8 px-2.5 py-1.5">
            <div className="text-[#8FA5A0] uppercase tracking-wider text-[9.5px]">Kondisi Ikan Lele</div>
            <div className="mt-0.5 font-semibold text-[#F3F1EC] line-clamp-2 leading-tight">
              {activeScenario.fishBehaviorText}
            </div>
          </div>
        </div>

        {/* WeningBot Plain-Language Client Explanation Bar */}
        <div className="flex items-start justify-between gap-3 rounded-xl bg-[#0F1A19]/90 border border-[#8CC2BA]/25 px-3 py-2 lg:pr-44">
          <div className="min-w-0">
            <span className="mono-label text-[10px] font-bold text-[#8CC2BA] mr-2">
              WENINGBOT · PENJELASAN SINGKAT:
            </span>
            <span className="text-[12px] leading-relaxed text-[#DCE6E3]">
              {activeScenario.weningBotNarration}
            </span>
          </div>
          <span className="hidden sm:inline-block shrink-0 font-mono text-[11px] font-semibold text-[#8CC2BA] tnum">
            {Math.round(clamp(progress, 0, 1) * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}
