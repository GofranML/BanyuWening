import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  ARCH_CHAPTERS,
  CAMERA_PRESETS,
  HARDWARE_HOTSPOTS,
  SIMULATION_SCENARIOS,
  type ArchChapterSpec,
  type CameraFocusPresetId,
  type CoreHubPhase,
  type HardwareHotspotSpec,
  type SimulationScenarioId,
} from "./banyuweningHardwareCatalog";

export type { CoreHubPhase, SimulationScenarioId, CameraFocusPresetId };

export interface ThreeUICoreHub3DStageProps {
  activePhase: CoreHubPhase;
  chapters?: ArchChapterSpec[];
  heading1?: string;
  heading2?: string;
  asideText?: string;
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

function createDaylightEnv(THREE: any, renderer: any): any {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const skyRoom = new THREE.Mesh(
    boxGeo,
    new THREE.MeshBasicMaterial({ color: 0xb7e4f5, side: THREE.BackSide })
  );
  skyRoom.scale.set(28, 22, 28);
  envScene.add(skyRoom);

  const panels: Array<[number, number, number, number, number, number, number, number]> = [
    [6, 10, 8, 8, 5, 0.2, 1.45, 0xfff8e6],
    [-9, 6, -6, 7, 4.5, 0.2, 1.15, 0xc8f0ff],
    [0, -9, 0, 14, 0.2, 14, 0.72, 0x5ab863],
    [7, 4, -8, 6, 3.2, 0.2, 1.05, 0xf2efe7],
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
  (skyRoom.material as any).dispose();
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
 * Cheerful HD 1024x1024 Mowed Green Grass Meadow Texture for the Toy Farm Island.
 */
function createMeadowGrassTexture(THREE: any, maxAniso: number) {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#56B856";
  ctx.fillRect(0, 0, S, S);

  // Subtle mowed lawn stripes
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(116, 214, 98, 0.24)" : "rgba(44, 128, 52, 0.14)";
    ctx.fillRect(0, i * 64, S, 64);
  }

  // Cheerful stylized clover/grass blades & tiny wildflower dots
  for (let i = 0; i < 240; i++) {
    const gx = (i * 197) % S;
    const gy = (i * 313) % S;
    ctx.fillStyle = i % 3 === 0 ? "rgba(178, 240, 146, 0.42)" : "rgba(38, 118, 48, 0.26)";
    ctx.fillRect(gx, gy, 6, 14);
    if (i % 19 === 0) {
      ctx.fillStyle = i % 38 === 0 ? "#FFF3A1" : "#FFFFFF";
      ctx.beginPath();
      ctx.arc(gx + 10, gy + 5, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm HD 1024x1024 Honey-Teak Wooden Boardwalk Plank Texture.
 */
function createHoneyBoardwalkTexture(THREE: any, maxAniso: number) {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#C78649";
  ctx.fillRect(0, 0, S, S);

  const planks = 12;
  const plankH = S / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const shift = ((i * 17) % 18) - 9;
    ctx.fillStyle = `rgb(${212 + shift}, ${148 + shift}, ${86 + shift})`;
    ctx.fillRect(0, y + 3, S, plankH - 6);

    ctx.strokeStyle = "rgba(130, 74, 28, 0.16)";
    ctx.lineWidth = 2;
    for (let g = 0; g < 4; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 14 + g * 18);
      ctx.bezierCurveTo(S * 0.3, y + 10 + g * 18, S * 0.7, y + 20 + g * 18, S, y + 14 + g * 18);
      ctx.stroke();
    }

    // Crisp plank seam
    ctx.fillStyle = "#7D4C22";
    ctx.fillRect(0, y, S, 4);

    // Warm brass nail dots
    ctx.fillStyle = "rgba(92, 54, 24, 0.45)";
    for (const sx of [56, 336, 688, 968]) {
      ctx.beginPath();
      ctx.arc(sx, y + plankH * 0.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates clean, color-coded, easy-to-read CoreHub PCB Texture.
 */
function createCoreHubV4PcbTexture(THREE: any, maxAniso: number) {
  const W = 1024;
  const H = 696;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#125E49";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(42, 168, 130, 0.28)";
  ctx.fillRect(16, 16, W - 32, H - 32);

  // Clean gold traces
  ctx.strokeStyle = "#E8C678";
  ctx.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    const y0 = 110 + i * 32;
    ctx.beginPath();
    ctx.moveTo(52, y0);
    const knee = 220 + ((i * 61) % 440);
    ctx.lineTo(knee, y0);
    ctx.lineTo(knee + 24, y0 + (i % 2 === 0 ? 18 : -18));
    ctx.lineTo(W - 52, y0 + (i % 2 === 0 ? 18 : -18));
    ctx.stroke();
  }

  // Friendly, clear section boxes
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 3;
  const boxes: Array<[number, number, number, number, string, string]> = [
    [315, 92, 215, 290, "OTAK ALAT", "#22A699"],
    [255, 505, 535, 80, "PEMBACA 4 KOLAM", "#2C82C9"],
    [570, 110, 115, 365, "SAKLAR", "#F2994A"],
    [46, 140, 215, 340, "LISTRIK & BATERAI", "#F2C94C"],
    [835, 110, 145, 390, "JALUR PAKAN", "#27AE60"],
  ];
  ctx.font = "bold 20px sans-serif";
  for (const [bx, by, bw, bh, lbl, col] of boxes) {
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(bx, by, bw, bh);
    ctx.globalAlpha = 1;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(lbl, bx + 10, by + 28);
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("PAPAN PINTAR BANYUWENING (1-4 KOLAM)", 56, 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function createPondSensorV3PcbTexture(THREE: any, maxAniso: number) {
  const W = 512;
  const H = 384;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#166D55";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#F2D184";
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const y0 = 90 + i * 40;
    ctx.beginPath();
    ctx.moveTo(45, y0);
    ctx.lineTo(465, y0);
    ctx.stroke();
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText("PAPAN SENSOR KOLAM", 42, 46);
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("PENGAWET ANTI-KARAT", 42, 345);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function createPondSignTexture(THREE: any, label: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FFF8E7";
  ctx.fillRect(0, 0, 256, 112);
  ctx.strokeStyle = "#1976D2";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 102);
  ctx.fillStyle = "#14302D";
  ctx.font = "bold 40px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, 128, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function createCapingWeaveTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#E4C178";
  ctx.fillRect(0, 0, S, S);
  for (let i = -S; i < S * 2; i += 18) {
    ctx.strokeStyle = "rgba(168, 120, 48, 0.44)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 238, 192, 0.42)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(i + 9, 0);
    ctx.lineTo(i - S + 9, S);
    ctx.stroke();
  }
  for (let y = 24; y < S; y += 36) {
    ctx.fillStyle = "rgba(138, 96, 36, 0.42)";
    ctx.fillRect(0, y, S, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function createPetambakVestTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#187E71";
  ctx.fillRect(0, 0, S, S);

  // Cream shirt V-neck collar opening
  ctx.fillStyle = "#FAF6EC";
  ctx.beginPath();
  ctx.moveTo(192, 0);
  ctx.lineTo(320, 0);
  ctx.lineTo(256, 128);
  ctx.closePath();
  ctx.fill();

  // Center zipper
  ctx.fillStyle = "#0F2F2B";
  ctx.fillRect(248, 120, 16, 392);
  ctx.fillStyle = "#F2D184";
  for (let z = 132; z < 500; z += 18) {
    ctx.fillRect(252, z, 8, 8);
  }

  // Cheerful bright reflective trim bands
  ctx.fillStyle = "#A9F2E8";
  ctx.fillRect(24, 315, 206, 22);
  ctx.fillRect(282, 315, 206, 22);

  // Stitched pockets
  ctx.strokeStyle = "#0E4A43";
  ctx.lineWidth = 6;
  ctx.strokeRect(52, 160, 150, 122);
  ctx.strokeRect(310, 160, 150, 122);

  // Water-drop BanyuWening badge
  ctx.fillStyle = "#FFE58F";
  ctx.beginPath();
  ctx.moveTo(385, 210);
  ctx.bezierCurveTo(408, 236, 408, 262, 385, 266);
  ctx.bezierCurveTo(362, 262, 362, 236, 385, 210);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function createPhoneScreenTexture(THREE: any) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0E2D29";
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = "#1DA895";
  ctx.fillRect(0, 0, 128, 36);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("BanyuWening", 14, 24);
  ctx.fillStyle = "#7FD3A0";
  ctx.fillRect(12, 48, 104, 36);
  ctx.fillStyle = "#0D2421";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText("4 KOLAM AMAN", 15, 70);
  ctx.fillStyle = "#25D366";
  ctx.fillRect(12, 136, 104, 38);
  ctx.fillStyle = "#082112";
  ctx.font = "bold 12px sans-serif";
  ctx.fillText("WA: Aktif!", 30, 160);
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Plump, lively 3D Catfish (Ikan Lele) with expressive eyes & 8 barbels.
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
  mats: { skin: any; fin: any; barbel: any; eye: any; pupil: any },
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
      rx = 0.025 + 0.105 * k;
      ry = 0.018 + 0.05 * k;
      yCenter = -0.01 * (1 - k);
    } else if (u < 0.28) {
      const k = (u - 0.08) / 0.2;
      rx = lerp(0.13, 0.148, Math.sin(k * Math.PI * 0.5));
      ry = lerp(0.068, 0.1, k);
      yCenter = lerp(-0.004, 0.008, k);
    } else if (u < 0.85) {
      const k = (u - 0.28) / 0.57;
      rx = lerp(0.148, 0.018, Math.pow(k, 1.15));
      ry = lerp(0.1, 0.04, Math.pow(k, 0.85));
      yCenter = lerp(0.008, 0, k);
    } else {
      const k = (u - 0.85) / 0.15;
      const lobe = Math.sin(clamp(k * 0.95, 0, 1) * Math.PI);
      rx = lerp(0.018, 0.005, k);
      ry = 0.04 + lobe * 0.082 * (1 - k * 0.2);
    }

    for (let j = 0; j < R_SEGS; j++) {
      const theta = (j / R_SEGS) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const bellyFlatten = sinT < 0 ? 0.8 : 1.05;
      const px = cosT * rx;
      let py = yCenter + sinT * ry * bellyFlatten;

      if (sinT > 0.86 && u > 0.28 && u < 0.88) {
        const dEnv = Math.sin(((u - 0.28) / 0.6) * Math.PI);
        py += dEnv * 0.042 * Math.pow((sinT - 0.86) / 0.14, 1.3);
      }
      if (sinT < -0.86 && u > 0.48 && u < 0.88) {
        const aEnv = Math.sin(((u - 0.48) / 0.4) * Math.PI);
        py -= aEnv * 0.03 * Math.pow((-sinT - 0.86) / 0.14, 1.3);
      }

      verts.push(px, py, z);
      uList.push(u);

      const mottle =
        0.5 + 0.5 * Math.sin(u * 21 + colorVariant * 2.1 + Math.cos(theta * 3 + u * 10) * 1.3);
      const dorsalWeight = clamp((sinT + 0.45) / 1.45, 0, 1);
      const backR = lerp(0.12, 0.2, mottle);
      const backG = lerp(0.18, 0.28, mottle);
      const backB = lerp(0.22, 0.34, mottle);
      const bellyR = 0.72;
      const bellyG = 0.76;
      const bellyB = 0.72;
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

  const snoutCenterIdx = verts.length / 3;
  verts.push(0, -0.008, zSnout + 0.008);
  uList.push(0);
  colors.push(0.16, 0.24, 0.28);
  for (let j = 0; j < R_SEGS; j++) {
    const nextJ = (j + 1) % R_SEGS;
    indices.push(snoutCenterIdx, j, nextJ);
  }

  const tailTipIdx = verts.length / 3;
  verts.push(0, 0, zSnout - totalLen - 0.01);
  uList.push(1);
  colors.push(0.16, 0.24, 0.28);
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

  // Cute expressive eyes (white sclera + dark pupil)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), mats.eye);
    eye.position.set(side * 0.095, 0.042, 0.33);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), mats.pupil);
    pupil.position.set(side * 0.106, 0.046, 0.344);
    headAnchor.add(eye, pupil);
  }

  const pShape = new THREE.Shape();
  pShape.moveTo(0, 0);
  pShape.bezierCurveTo(0.08, 0.025, 0.14, -0.025, 0.12, -0.09);
  pShape.bezierCurveTo(0.07, -0.1, 0.02, -0.06, 0, -0.02);
  const pGeo = new THREE.ShapeGeometry(pShape, 8);
  const finL = new THREE.Mesh(pGeo, mats.fin);
  finL.rotation.set(Math.PI / 2 - 0.16, 0, Math.PI - 0.22);
  finL.position.set(-0.115, -0.018, 0.18);
  const finR = new THREE.Mesh(pGeo, mats.fin);
  finR.rotation.set(Math.PI / 2 - 0.16, 0, 0.22);
  finR.position.set(0.115, -0.018, 0.18);
  headAnchor.add(finL, finR);

  const barbelDefs = [
    { sx: 0.09, sy: -0.004, sz: 0.39, reach: 0.32, drop: 0.04, back: 0.18, r: 0.007, side: 1 },
    { sx: -0.09, sy: -0.004, sz: 0.39, reach: 0.32, drop: 0.04, back: 0.18, r: 0.007, side: -1 },
    { sx: 0.05, sy: 0.024, sz: 0.395, reach: 0.16, drop: -0.02, back: 0.07, r: 0.005, side: 1 },
    { sx: -0.05, sy: 0.024, sz: 0.395, reach: 0.16, drop: -0.02, back: 0.07, r: 0.005, side: -1 },
    { sx: 0.06, sy: -0.025, sz: 0.37, reach: 0.17, drop: 0.06, back: 0.09, r: 0.005, side: 1 },
    { sx: -0.06, sy: -0.025, sz: 0.37, reach: 0.17, drop: 0.06, back: 0.09, r: 0.005, side: -1 },
    { sx: 0.028, sy: -0.03, sz: 0.38, reach: 0.11, drop: 0.055, back: 0.04, r: 0.004, side: 1 },
    { sx: -0.028, sy: -0.03, sz: 0.38, reach: 0.11, drop: 0.055, back: 0.04, r: 0.004, side: -1 },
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
    radius: 0.24 + (idxInPond % 2) * 0.08,
    baseY: -0.02 + idxInPond * 0.032,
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
 * Custom-Faced Roblox R15-Style Petambak Avatar using `/pics/petambak-roblox-head.png`
 * with explicit cylindrical UV mapping (u=0.5 dead-center +Z, upright, non-mirrored)
 * plus toggleable Woven Bamboo Caping (tilted back so 100% of face is bright) & Black Velvet Peci!
 */
interface RobloxPetambakRig {
  root: any;
  lowerTorso: any;
  upperTorso: any;
  headGroup: any;
  capingHatGroup: any;
  peciHatGroup: any;
  upperLegL: any;
  lowerLegL: any;
  upperLegR: any;
  lowerLegR: any;
  upperArmL: any;
  lowerArmL: any;
  upperArmR: any;
  lowerArmR: any;
  textures: any[];
  x: number;
  z: number;
  rotY: number;
  walkCycle: number;
}

function createRobloxPetambakAvatar(
  THREE: any,
  maxAniso: number,
  onFaceLoaded?: () => void
): RobloxPetambakRig {
  const root = new THREE.Group();
  root.scale.setScalar(1.24);

  const capingTex = createCapingWeaveTexture(THREE, maxAniso);
  const vestTex = createPetambakVestTexture(THREE, maxAniso);
  const phoneTex = createPhoneScreenTexture(THREE);

  // Matched warm skin tone (#df948a) from uploaded photo so limbs & head match seamlessly
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdf948a, roughness: 0.52, metalness: 0.02 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xdf948a,
    roughness: 0.48,
    metalness: 0.02,
  });

  const textures: any[] = [capingTex, vestTex, phoneTex];
  const loader = new THREE.TextureLoader();
  loader.load(
    "/pics/petambak-roblox-head.png",
    (loadedTex: any) => {
      loadedTex.anisotropy = Math.min(8, maxAniso || 1);
      loadedTex.encoding = THREE.sRGBEncoding;
      loadedTex.needsUpdate = true;
      headMat.color.setHex(0xffffff);
      headMat.map = loadedTex;
      headMat.needsUpdate = true;
      textures.push(loadedTex);
      onFaceLoaded?.();
    },
    undefined,
    () => {
      // Keep matched skin color if texture fails
    }
  );

  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1715, roughness: 0.78 });
  const capingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: capingTex,
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const peciMat = new THREE.MeshStandardMaterial({
    color: 0x141518,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rattanMat = new THREE.MeshStandardMaterial({ color: 0x8b6232, roughness: 0.72 });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: vestTex,
    roughness: 0.52,
    metalness: 0.04,
  });
  const vestSolidMat = new THREE.MeshStandardMaterial({ color: 0x187e71, roughness: 0.52 });
  const pocketMat = new THREE.MeshStandardMaterial({ color: 0x125e54, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xfaf6ec, roughness: 0.6 });
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xe6f4f1, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263847, roughness: 0.7 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.52 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, metalness: 0.82, roughness: 0.22 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b2b27, roughness: 0.35, metalness: 0.08 });
  const bootStripeMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.4 });
  const bootSoleMat = new THREE.MeshStandardMaterial({ color: 0x101716, roughness: 0.7 });
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0x20a495, roughness: 0.35, metalness: 0.08 });
  const pelletFillMat = new THREE.MeshStandardMaterial({ color: 0x9b6432, roughness: 0.82 });
  const phoneBodyMat = new THREE.MeshStandardMaterial({ color: 0x141e1d, roughness: 0.25, metalness: 0.45 });

  // --- LOWER TORSO ---
  const lowerTorso = new THREE.Group();
  lowerTorso.position.y = 0.46;
  root.add(lowerTorso);

  const pelvisMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.33, 0.1, 0.175, 0.024, 0.012), pantsMat);
  pelvisMesh.castShadow = true;
  lowerTorso.add(pelvisMesh);

  const belt = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.345, 0.036, 0.19, 0.02, 0.008), beltMat);
  belt.position.y = 0.036;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.024), buckleMat);
  buckle.position.set(0, 0.036, 0.095);
  const hipPouch = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.075, 0.085, 0.06, 0.014, 0.008), pocketMat);
  hipPouch.position.set(-0.185, 0.01, 0.01);
  lowerTorso.add(belt, buckle, hipPouch);

  // --- R15 ARTICULATED LEGS ---
  const buildRobloxLeg = (sideX: number) => {
    const upperLeg = new THREE.Group();
    upperLeg.position.set(sideX, -0.04, 0);

    const thigh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.145, 0.22, 0.155, 0.022, 0.012), pantsMat);
    thigh.position.y = -0.105;
    thigh.castShadow = true;
    const cargoPocket = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.022, 0.09, 0.09, 0.006, 0.004), pantsMat);
    cargoPocket.position.set(sideX < 0 ? -0.076 : 0.076, -0.1, 0.005);
    upperLeg.add(thigh, cargoPocket);

    const lowerLeg = new THREE.Group();
    lowerLeg.position.set(0, -0.21, 0);
    upperLeg.add(lowerLeg);

    const bootShaft = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.142, 0.19, 0.152, 0.026, 0.012), bootMat);
    bootShaft.position.y = -0.09;
    bootShaft.castShadow = true;
    const bootTopRim = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.15, 0.024, 0.16, 0.026, 0.006), bootStripeMat);
    bootTopRim.position.y = -0.004;
    const bootToe = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.146, 0.072, 0.21, 0.028, 0.012), bootMat);
    bootToe.position.set(0, -0.175, 0.028);
    bootToe.castShadow = true;
    const bootSole = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.154, 0.028, 0.222, 0.022, 0.006), bootSoleMat);
    bootSole.position.set(0, -0.205, 0.028);

    lowerLeg.add(bootShaft, bootTopRim, bootToe, bootSole);
    return { upperLeg, lowerLeg };
  };

  const leftLeg = buildRobloxLeg(-0.088);
  const rightLeg = buildRobloxLeg(0.088);
  lowerTorso.add(leftLeg.upperLeg, rightLeg.upperLeg);

  // --- UPPER TORSO ---
  const upperTorso = new THREE.Group();
  upperTorso.position.y = 0.055;
  lowerTorso.add(upperTorso);

  const chestMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.355, 0.29, 0.19, 0.03, 0.014), vestMat);
  chestMesh.position.y = 0.145;
  chestMesh.castShadow = true;
  upperTorso.add(chestMesh);

  for (const px of [-0.095, 0.095]) {
    const pocket = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.095, 0.082, 0.028, 0.01, 0.006), pocketMat);
    pocket.position.set(px, 0.105, 0.1);
    const flap = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.1, 0.026, 0.032, 0.008, 0.005), vestSolidMat);
    flap.position.set(px, 0.14, 0.103);
    upperTorso.add(pocket, flap);
  }

  const phPen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.085, 8),
    new THREE.MeshStandardMaterial({ color: 0x3ba7e0, roughness: 0.3 })
  );
  phPen.position.set(-0.072, 0.195, 0.105);
  phPen.rotation.z = 0.12;
  const phPenCap = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.02), buckleMat);
  phPenCap.position.set(-0.078, 0.232, 0.105);
  upperTorso.add(phPen, phPenCap);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.092, 0.05, 14), shirtMat);
  collar.position.y = 0.295;
  const neckTowel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 10, 22), towelMat);
  neckTowel.rotation.x = Math.PI / 2 + 0.12;
  neckTowel.position.set(0, 0.282, 0.01);
  const towelEndL = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.044, 0.11, 0.024, 0.008, 0.005), towelMat);
  towelEndL.position.set(-0.075, 0.23, 0.098);
  towelEndL.rotation.z = 0.08;
  upperTorso.add(collar, neckTowel, towelEndL);

  // --- R15 ARTICULATED ARMS ---
  const buildRobloxArm = (sideX: number, itemType: "bucket" | "phone") => {
    const upperArm = new THREE.Group();
    upperArm.position.set(sideX, 0.255, 0);

    const uArmMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.125, 0.175, 0.125, 0.022, 0.011), shirtMat);
    uArmMesh.position.y = -0.072;
    uArmMesh.castShadow = true;
    const cuff = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.132, 0.028, 0.132, 0.02, 0.006), shirtMat);
    cuff.position.y = -0.15;
    upperArm.add(uArmMesh, cuff);

    const lowerArm = new THREE.Group();
    lowerArm.position.set(0, -0.165, 0);
    upperArm.add(lowerArm);

    const forearm = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.11, 0.15, 0.11, 0.02, 0.01), skinMat);
    forearm.position.y = -0.072;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.102, 0.072, 0.105, 0.02, 0.009), skinMat);
    hand.position.y = -0.162;
    lowerArm.add(forearm, hand);

    if (itemType === "phone") {
      const phoneGrp = new THREE.Group();
      phoneGrp.position.set(-0.015, -0.18, 0.095);
      phoneGrp.rotation.set(-0.55, -0.12, 0.06);
      const body = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.115, 0.016, 0.175, 0.018, 0.005), phoneBodyMat);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.096, 0.15),
        new THREE.MeshBasicMaterial({ map: phoneTex })
      );
      screen.rotation.x = -Math.PI / 2;
      screen.position.y = 0.009;
      phoneGrp.add(body, screen);
      lowerArm.add(phoneGrp);
    } else {
      const bucketGrp = new THREE.Group();
      bucketGrp.position.set(-0.02, -0.28, 0.02);
      const bucketBody = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.072, 0.155, 16), bucketMat);
      bucketBody.castShadow = true;
      const bucketRim = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.008, 8, 20), shirtMat);
      bucketRim.rotation.x = Math.PI / 2;
      bucketRim.position.y = 0.076;
      const pelletTop = new THREE.Mesh(new THREE.CircleGeometry(0.084, 16), pelletFillMat);
      pelletTop.rotation.x = -Math.PI / 2;
      pelletTop.position.y = 0.052;
      const handleArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.092, 0.006, 6, 16, Math.PI),
        buckleMat
      );
      handleArc.position.y = 0.076;
      bucketGrp.add(bucketBody, bucketRim, pelletTop, handleArc);
      lowerArm.add(bucketGrp);
    }

    return { upperArm, lowerArm };
  };

  const leftArm = buildRobloxArm(-0.245, "bucket");
  const rightArm = buildRobloxArm(0.245, "phone");
  upperTorso.add(leftArm.upperArm, rightArm.upperArm);

  // --- ROBLOX BEVELED-CYLINDER HEAD WITH EXPLICIT FRONT (+Z) CYLINDRICAL UVs ---
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.31;
  upperTorso.add(headGroup);

  const headH = 0.265;
  const headPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.095, 0.005),
    new THREE.Vector2(0.132, 0.032),
    new THREE.Vector2(0.138, 0.078),
    new THREE.Vector2(0.138, 0.188),
    new THREE.Vector2(0.132, 0.232),
    new THREE.Vector2(0.095, 0.26),
    new THREE.Vector2(0.0, headH),
  ];
  const headGeo = new THREE.LatheGeometry(headPts, 36);
  // Explicit cylindrical UV projection: u = 0.5 dead-center at +Z (front face, upright, non-mirrored)
  const posAttr = headGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const angle = Math.atan2(vx, vz); // 0 at +Z, +pi/2 at +X, -pi/2 at -X
    uvArr[i * 2] = 0.5 + angle / (Math.PI * 2);
    uvArr[i * 2 + 1] = clamp(vy / headH, 0, 1);
  }
  headGeo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));

  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle side/back Roblox hair blocks
  const hairBack = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.255, 0.15, 0.145, 0.03, 0.01), hairMat);
  hairBack.position.set(0, 0.155, -0.062);
  const hairSideL = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.042, 0.11, 0.11, 0.012, 0.006), hairMat);
  hairSideL.position.set(-0.128, 0.15, -0.01);
  const hairSideR = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.042, 0.11, 0.11, 0.012, 0.006), hairMat);
  hairSideR.position.set(0.128, 0.15, -0.01);
  headGroup.add(hairBack, hairSideL, hairSideR);

  // Hat Option 1: Woven Bamboo Caping tilted slightly back so 100% of face is brightly visible
  const capingHatGroup = new THREE.Group();
  capingHatGroup.position.set(0, 0.24, -0.032);
  capingHatGroup.rotation.x = -0.28;
  const capingCone = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.165, 28), capingMat);
  capingCone.position.y = 0.082;
  capingCone.castShadow = true;
  const capingApex = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.044, 0.03, 12), rattanMat);
  capingApex.position.y = 0.168;
  const capingOuterRim = new THREE.Mesh(new THREE.TorusGeometry(0.326, 0.013, 10, 32), rattanMat);
  capingOuterRim.rotation.x = Math.PI / 2;
  capingOuterRim.position.y = 0.002;
  const capingInnerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.15, 0.038, 20), vestSolidMat);
  capingInnerBand.position.y = -0.006;
  capingHatGroup.add(capingCone, capingApex, capingOuterRim, capingInnerBand);
  headGroup.add(capingHatGroup);

  // Hat Option 2: Iconic Black Velvet Peci (Kopiah Nasional) sitting neatly above forehead
  const peciHatGroup = new THREE.Group();
  peciHatGroup.position.set(0, 0.255, 0);
  const peciBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.255, 0.155, 0.295, 0.08, 0.015), peciMat);
  peciBody.position.y = 0.055;
  peciBody.castShadow = true;
  const peciRim = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.262, 0.025, 0.302, 0.082, 0.006), peciMat);
  peciRim.position.y = -0.015;
  peciHatGroup.add(peciBody, peciRim);
  peciHatGroup.visible = false;
  headGroup.add(peciHatGroup);

  // Bright game-style player selection ring underneath Petambak
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.31, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.014;
  root.add(ring);

  return {
    root,
    lowerTorso,
    upperTorso,
    headGroup,
    capingHatGroup,
    peciHatGroup,
    upperLegL: leftLeg.upperLeg,
    lowerLegL: leftLeg.lowerLeg,
    upperLegR: rightLeg.upperLeg,
    lowerLegR: rightLeg.lowerLeg,
    upperArmL: leftArm.upperArm,
    lowerArmL: leftArm.lowerArm,
    upperArmR: rightArm.upperArm,
    lowerArmR: rightArm.lowerArm,
    textures,
    x: 0.1,
    z: 1.38,
    rotY: 0.26,
    walkCycle: 0,
  };
}

export function ThreeUICoreHub3DStage({
  activePhase,
  chapters = ARCH_CHAPTERS,
  heading1 = "Fungsional.",
  heading2 = "Dari desain.",
  asideText = "Klik benda apa saja di pulau kolam, atau tekan tombol aksi di bawah untuk bermain sambil belajar cara kerjanya!",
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
  const [hatMode, setHatMode] = useState<"caping" | "peci">("caping");
  const [mossCleaned, setMossCleaned] = useState<boolean>(false);
  const [gameToast, setGameToast] = useState<string>(
    "👋 Halo! Klik benda apa saja di kolam, atau tekan tombol main di bawah!"
  );
  const [showPins, setShowPins] = useState<boolean>(true);
  const [showGuideDrawer, setShowGuideDrawer] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedHotspot, setSelectedHotspot] = useState<HardwareHotspotSpec | null>(null);
  const [hoveredHotspot, setHoveredHotspot] = useState<{
    id: string;
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const [nearbyStationPhase, setNearbyStationPhase] = useState<CoreHubPhase | null>(null);
  const [stageFocused, setStageFocused] = useState<boolean>(false);

  const scenarioRef = useRef<SimulationScenarioId>(scenarioId);
  const presetRef = useRef<CameraFocusPresetId>(cameraPreset);
  const manualExplodeRef = useRef<boolean>(manualExplode);
  const hatModeRef = useRef<"caping" | "peci">(hatMode);
  const mossCleanedRef = useRef<boolean>(mossCleaned);
  const showPinsRef = useRef<boolean>(showPins);
  const pinDomRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const petambakTagRef = useRef<HTMLDivElement | null>(null);
  const manualOverrideUntilRef = useRef<number>(0);

  // Expressive action animation timers (wave, throw pellets, clean moss)
  const actionAnimRef = useRef({
    waveUntil: 0,
    splashUntil: 0,
    walkMarkerUntil: 0,
    walkMarkerX: 0.1,
    walkMarkerZ: 1.38,
  });

  const raycastRef = useRef<{
    pick: (clientX: number, clientY: number) => { hotspotId: string | null; point: { x: number; z: number } | null };
    setHighlight: (hotspotId: string | null) => void;
  } | null>(null);
  const lastHoverCheckRef = useRef<number>(0);

  scenarioRef.current = scenarioId;
  presetRef.current = cameraPreset;
  manualExplodeRef.current = manualExplode;
  hatModeRef.current = hatMode;
  mossCleanedRef.current = mossCleaned;
  showPinsRef.current = showPins;

  const petambakControlRef = useRef({
    targetX: 0.1,
    targetZ: 1.38,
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
    lookY: 0.22,
    lookZ: 1.05,
  });

  const dragStateRef = useRef({
    dragging: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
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

  const walkPetambakTo = useCallback((tx: number, tz: number, showRing = false) => {
    const cx = clamp(tx, -3.55, 3.55);
    const cz = clamp(tz, -0.7, 3.3);
    petambakControlRef.current.targetX = cx;
    petambakControlRef.current.targetZ = cz;
    petambakControlRef.current.autoWalk = true;
    if (showRing) {
      actionAnimRef.current.walkMarkerX = cx;
      actionAnimRef.current.walkMarkerZ = cz;
      actionAnimRef.current.walkMarkerUntil = performance.now() + 1800;
    }
  }, []);

  useEffect(() => {
    if (!externalScenario) return;
    manualOverrideUntilRef.current = performance.now() + 2600;
    const sc = SIMULATION_SCENARIOS[externalScenario];
    setScenarioId(externalScenario);
    setMossCleaned(false);
    setGameToast(sc.gameToast);
    applyCameraPreset(sc.recommendedPreset);
    walkPetambakTo(sc.petambakTarget[0], sc.petambakTarget[1]);
    setManualExplode(externalScenario === "power_outage" || externalScenario === "tds_pulse");
  }, [externalScenario, applyCameraPreset, walkPetambakTo]);

  useEffect(() => {
    if (!focusedHotspotId) return;
    const hs = HARDWARE_HOTSPOTS.find((h) => h.id === focusedHotspotId);
    if (!hs) return;
    manualOverrideUntilRef.current = performance.now() + 3000;
    setSelectedHotspot(hs);
    setScenarioId(hs.relatedScenario);
    applyCameraPreset(hs.cameraPreset);
    walkPetambakTo(hs.petambakTarget[0], hs.petambakTarget[1]);
    if (hs.requiresBoxOpen) {
      setManualExplode(true);
    }
  }, [focusedHotspotId, applyCameraPreset, walkPetambakTo]);

  const handleSelectScenario = useCallback(
    (id: SimulationScenarioId) => {
      manualOverrideUntilRef.current = performance.now() + 3500;
      const sc = SIMULATION_SCENARIOS[id];
      setScenarioId(id);
      setMossCleaned(false);
      setGameToast(sc.gameToast);
      onScenarioChange?.(id);
      applyCameraPreset(sc.recommendedPreset);
      walkPetambakTo(sc.petambakTarget[0], sc.petambakTarget[1]);
      setManualExplode(id === "power_outage" || id === "tds_pulse");
      if (id === "feeder_cloud") {
        actionAnimRef.current.splashUntil = performance.now() + 4500;
      }
    },
    [applyCameraPreset, onScenarioChange, walkPetambakTo]
  );

  const handleCleanMoss = useCallback(() => {
    setMossCleaned(true);
    walkPetambakTo(-1.05, 2.25);
    actionAnimRef.current.waveUntil = performance.now() + 1800;
    actionAnimRef.current.splashUntil = performance.now() + 2200;
    setGameToast("🧼 Hebat! Petambak sudah membilas lumut di Kolam 2. Sensor kembali bersih!");
  }, [walkPetambakTo]);

  const handleZoomPetambakFace = useCallback(() => {
    manualOverrideUntilRef.current = performance.now() + 4000;
    setManualExplode(false);
    applyCameraPreset("petambak_closeup");
    actionAnimRef.current.waveUntil = performance.now() + 2600;
    setGameToast("👋 Halo! Ini karakter Petambak BanyuWening. Coba juga tombol Ganti Topi!");
    const petHs = HARDWARE_HOTSPOTS.find((h) => h.id === "petambak_character");
    if (petHs) setSelectedHotspot(petHs);
  }, [applyCameraPreset]);

  const handleToggleHat = useCallback(() => {
    setHatMode((prev) => {
      const next = prev === "caping" ? "peci" : "caping";
      setGameToast(
        next === "peci"
          ? "🎩 Topi diganti jadi Peci Hitam! Keren banget!"
          : "👒 Topi diganti jadi Caping Anyaman Petambak!"
      );
      actionAnimRef.current.waveUntil = performance.now() + 1500;
      return next;
    });
  }, []);

  const handleSelectHotspot = useCallback(
    (hs: HardwareHotspotSpec) => {
      manualOverrideUntilRef.current = performance.now() + 3500;
      setSelectedHotspot(hs);
      setGameToast(`🔍 Melihat: ${hs.shortLabel}`);
      if (hs.id === "petambak_character") {
        setManualExplode(false);
        applyCameraPreset("petambak_closeup");
        actionAnimRef.current.waveUntil = performance.now() + 2400;
        return;
      }
      setScenarioId(hs.relatedScenario);
      onScenarioChange?.(hs.relatedScenario);
      applyCameraPreset(hs.cameraPreset);
      walkPetambakTo(hs.petambakTarget[0], hs.petambakTarget[1]);
      if (hs.requiresBoxOpen) {
        setManualExplode(true);
      } else if (hs.id === "box_ip65" || hs.id === "tarpaulin_ponds") {
        setManualExplode(false);
      }
    },
    [applyCameraPreset, onScenarioChange, walkPetambakTo]
  );

  const handleJumpStation = useCallback(
    (phase: CoreHubPhase) => {
      manualOverrideUntilRef.current = performance.now() + 3500;
      const ch = chapters[phase] ?? ARCH_CHAPTERS[phase];
      setSelectedHotspot(null);
      onClearFocusedHotspot?.();
      onSelectPhaseFrom3D?.(phase);
      setScenarioId(ch.defaultScenario);
      setMossCleaned(false);
      setGameToast(SIMULATION_SCENARIOS[ch.defaultScenario].gameToast);
      applyCameraPreset(ch.defaultCameraPreset);
      walkPetambakTo(ch.petambakTarget[0], ch.petambakTarget[1]);
      setManualExplode(phase === 1 || phase === 2 || phase === 3);
    },
    [applyCameraPreset, chapters, onClearFocusedHotspot, onSelectPhaseFrom3D, walkPetambakTo]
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
    orbitRef.current.targetDist = clamp(orbitRef.current.targetDist + deltaDist, 1.75, 10.2);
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

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    setStageFocused(true);
    dragStateRef.current.dragging = true;
    dragStateRef.current.pointerId = event.pointerId;
    dragStateRef.current.startX = event.clientX;
    dragStateRef.current.startY = event.clientY;
    dragStateRef.current.lastX = event.clientX;
    dragStateRef.current.lastY = event.clientY;
    dragStateRef.current.movedDist = 0;
    setIsDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.dragging) {
      const dx = event.clientX - dragStateRef.current.lastX;
      const dy = event.clientY - dragStateRef.current.lastY;
      dragStateRef.current.lastX = event.clientX;
      dragStateRef.current.lastY = event.clientY;
      dragStateRef.current.movedDist += Math.hypot(dx, dy);
      if (dragStateRef.current.movedDist > 4) {
        orbitRef.current.targetYaw -= dx * 0.008;
        orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch + dy * 0.006, 0.1, 1.24);
        renderOnceRef.current?.();
        setHoveredHotspot(null);
      }
      return;
    }

    if (event.pointerType === "mouse" && raycastRef.current) {
      const now = performance.now();
      if (now - lastHoverCheckRef.current < 36) return;
      lastHoverCheckRef.current = now;
      const hit = raycastRef.current.pick(event.clientX, event.clientY);
      if (hit.hotspotId && hit.hotspotId !== "__walkway__") {
        const hs = HARDWARE_HOTSPOTS.find((h) => h.id === hit.hotspotId);
        if (hs && hostRef.current) {
          const rect = hostRef.current.getBoundingClientRect();
          raycastRef.current.setHighlight(hs.id);
          setHoveredHotspot({
            id: hs.id,
            label: hs.shortLabel,
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
          return;
        }
      }
      raycastRef.current.setHighlight(null);
      setHoveredHotspot((prev) => (prev ? null : prev));
    }
  }, []);

  const endPointerDrag = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragStateRef.current.dragging) return;
      const wasClick = dragStateRef.current.movedDist < 6;
      dragStateRef.current.dragging = false;
      setIsDragging(false);
      try {
        if (event.currentTarget.hasPointerCapture(dragStateRef.current.pointerId)) {
          event.currentTarget.releasePointerCapture(dragStateRef.current.pointerId);
        }
      } catch {
        // ignore
      }

      if (wasClick && raycastRef.current) {
        const hit = raycastRef.current.pick(event.clientX, event.clientY);
        if (hit.hotspotId === "__walkway__" && hit.point) {
          walkPetambakTo(hit.point.x, hit.point.z, true);
          if (presetRef.current === "petambak_closeup") {
            applyCameraPreset("petambak_arena");
          }
        } else if (hit.hotspotId) {
          const hs = HARDWARE_HOTSPOTS.find((h) => h.id === hit.hotspotId);
          if (hs) {
            handleSelectHotspot(hs);
          }
        }
      }
    },
    [applyCameraPreset, handleSelectHotspot, walkPetambakTo]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const k = event.key.toLowerCase();
      if (k === "w" || k === "a" || k === "s" || k === "d") {
        event.preventDefault();
        petambakControlRef.current.autoWalk = false;
        petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = true;
        if (presetRef.current !== "petambak_arena") {
          setCameraPreset("petambak_arena");
          orbitRef.current.targetDist = 6.8;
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
      } else if (event.key === "Escape") {
        setSelectedHotspot(null);
        onClearFocusedHotspot?.();
      } else if (k === "e" && nearbyStationPhase !== null) {
        event.preventDefault();
        handleJumpStation(nearbyStationPhase);
      }
    },
    [handleJumpStation, handleResetView, nearbyStationPhase, onClearFocusedHotspot]
  );

  const handleKeyUp = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const k = event.key.toLowerCase();
    if (k === "w" || k === "a" || k === "s" || k === "d") {
      petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = false;
    }
  }, []);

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
      orbitRef.current.targetDist = 6.8;
    }
  }, []);

  const releaseJoystick = useCallback(() => {
    petambakControlRef.current.joyX = 0;
    petambakControlRef.current.joyY = 0;
    petambakControlRef.current.joyActive = false;
    setJoyKnob({ x: 0, y: 0 });
  }, []);

  // =========================================================================
  // THREE.JS HD FARM-TYCOON 3D DIORAMA & INTERACTIVE GAME ENGINE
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.4));
    renderer.setSize(initW, initH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9bdcf2);

    const envRT = createDaylightEnv(THREE, renderer);
    scene.environment = envRT.texture;
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const grassTex = createMeadowGrassTexture(THREE, maxAniso);
    const deckTex = createHoneyBoardwalkTexture(THREE, maxAniso);
    const corePcbTex = createCoreHubV4PcbTexture(THREE, maxAniso);
    const pondPcbTex = createPondSensorV3PcbTexture(THREE, maxAniso);
    const signTextures: any[] = [];

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 140);

    // Dynamic Sunny Morning / Starry Twilight Sky Dome Shader
    const skyUniforms = { uNight: { value: 0 } };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uNight;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp((normalize(vWorldPos).y + 0.15) / 1.15, 0.0, 1.0);
          vec3 dayLow = vec3(0.86, 0.96, 0.99);
          vec3 dayMid = vec3(0.56, 0.84, 0.96);
          vec3 dayTop = vec3(0.30, 0.67, 0.90);
          vec3 dayCol = mix(dayLow, mix(dayMid, dayTop, smoothstep(0.2, 0.9, h)), smoothstep(0.0, 0.6, h));

          vec3 nightLow = vec3(0.14, 0.25, 0.42);
          vec3 nightTop = vec3(0.05, 0.10, 0.20);
          vec3 nightCol = mix(nightLow, nightTop, smoothstep(0.0, 0.85, h));

          gl_FragColor = vec4(mix(dayCol, nightCol, uNight), 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 16), skyMat);
    scene.add(skyDome);

    // 5 Drifting Stylized Fluffy 3D Clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    });
    const clouds: Array<{ grp: any; baseX: number; speed: number }> = [];
    const cloudSpecs: Array<[number, number, number, number]> = [
      [-9, 5.2, -10, 1.1],
      [-2, 6.2, -13, 1.35],
      [7, 5.5, -11, 1.05],
      [12, 4.8, -6, 0.95],
      [-12, 4.6, -4, 0.9],
    ];
    for (const [cx, cy, cz, cs] of cloudSpecs) {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.scale.setScalar(cs);
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), cloudMat);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), cloudMat);
      p2.position.set(-0.75, -0.12, 0.08);
      const p3 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), cloudMat);
      p3.position.set(0.78, -0.15, -0.05);
      cg.add(p1, p2, p3);
      scene.add(cg);
      clouds.push({ grp: cg, baseX: cx, speed: 0.16 + Math.abs(cz) * 0.006 });
    }

    // Bright Daylight & Dynamic Nighttime Farm Lighting (2048x2048 crisp shadows!)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x6abf69, 0.98);
    const keyLight = new THREE.DirectionalLight(0xfff9ec, 1.9);
    keyLight.position.set(6.2, 11.5, 7.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -6.5;
    keyLight.shadow.camera.right = 6.5;
    keyLight.shadow.camera.top = 6.2;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;

    const rimLight = new THREE.DirectionalLight(0xaee6f7, 0.85);
    rimLight.position.set(-7.5, 6.2, -5.5);
    const faceFillLight = new THREE.PointLight(0xfff5e4, 0.72, 7, 2);
    faceFillLight.position.set(0.5, 0.8, 3.2);
    const upsGlowLight = new THREE.PointLight(0xffcf54, 0, 6.0, 2);
    upsGlowLight.position.set(-1.0, 0.9, 0.0);
    const lanternLight = new THREE.PointLight(0xffd27a, 0.4, 7.5, 2);
    lanternLight.position.set(-2.35, 1.55, -0.35);
    scene.add(hemiLight, keyLight, rimLight, faceFillLight, upsGlowLight, lanternLight);

    // Raycast Registry
    const interactiveMeshes: any[] = [];
    const tagInteractive = (obj: any, hotspotId: string) => {
      obj.traverse((child: any) => {
        if (child.isMesh) {
          child.userData.hotspotId = hotspotId;
          interactiveMeshes.push(child);
        }
      });
    };

    // Cheerful Stylized PBR Materials
    const creamBoxMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, metalness: 0.1, roughness: 0.34 });
    const tealAccentMat = new THREE.MeshStandardMaterial({ color: 0x197d70, metalness: 0.22, roughness: 0.36 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x26383b, metalness: 0.45, roughness: 0.42 });
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xe3ecea, metalness: 0.82, roughness: 0.24 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, metalness: 0.78, roughness: 0.25 });
    const blackPlasticMat = new THREE.MeshStandardMaterial({ color: 0x22292b, metalness: 0.15, roughness: 0.44 });
    const redEmergencyMat = new THREE.MeshStandardMaterial({ color: 0xeb4034, roughness: 0.28, metalness: 0.1 });
    const blueTarpaulinMat = new THREE.MeshStandardMaterial({
      color: 0x1b7ced,
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const blueTermMat = new THREE.MeshStandardMaterial({ color: 0x2482d6, roughness: 0.35 });
    const greenTermMat = new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 0.38 });
    const blueModuleMat = new THREE.MeshStandardMaterial({ color: 0x2176c7, roughness: 0.36 });
    const purpleModuleMat = new THREE.MeshStandardMaterial({ color: 0x6b46c1, roughness: 0.38 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97d3a, metalness: 0.82, roughness: 0.26 });
    const yellowCapMat = new THREE.MeshStandardMaterial({ color: 0xf6c945, roughness: 0.32 });
    const clearAcrylicMat = new THREE.MeshStandardMaterial({
      color: 0xd4f4ff,
      metalness: 0.08,
      roughness: 0.1,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pvcPipeMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.32, metalness: 0.04 });
    const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.72 });
    const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xc85a32, roughness: 0.62 });
    const foliageMat1 = new THREE.MeshStandardMaterial({ color: 0x3ea84b, roughness: 0.72 });
    const foliageMat2 = new THREE.MeshStandardMaterial({ color: 0x5cc458, roughness: 0.7 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xead6a7, roughness: 0.85 });

    // =========================================================================
    // 1. LUSH 2-TIER FLOATING FARM ISLAND + HONEY-TEAK BOARDWALK + PROPS
    // =========================================================================
    const islandGrassTop = new THREE.Mesh(
      createRoundedBoxGeo(THREE, 10.6, 0.26, 7.6, 0.95, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: grassTex, roughness: 0.82 })
    );
    islandGrassTop.position.set(0, -1.0, 1.18);
    islandGrassTop.receiveShadow = true;
    scene.add(islandGrassTop);
    tagInteractive(islandGrassTop, "__walkway__");

    const islandEarthBase = new THREE.Mesh(
      createRoundedBoxGeo(THREE, 10.2, 0.68, 7.2, 0.9, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x9c683b, roughness: 0.88 })
    );
    islandEarthBase.position.set(0, -1.42, 1.18);
    scene.add(islandEarthBase);

    // Warm Honey-Teak Wooden Boardwalk Deck
    const mainWalkway = new THREE.Mesh(
      createRoundedBoxGeo(THREE, 8.0, 0.1, 5.2, 0.36, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: deckTex, roughness: 0.68 })
    );
    mainWalkway.position.set(0, -0.84, 1.15);
    mainWalkway.receiveShadow = true;
    scene.add(mainWalkway);
    tagInteractive(mainWalkway, "__walkway__");

    // Click-to-Walk Glowing Target Ring on Deck
    const walkTargetMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const walkTargetRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 24), walkTargetMat);
    walkTargetRing.rotation.x = -Math.PI / 2;
    walkTargetRing.position.set(0, -0.78, 1.38);
    scene.add(walkTargetRing);

    // Stylized Low-Poly Tropical Trees & Bushes around Island Perimeter
    const addToyTree = (tx: number, tz: number, s: number) => {
      const tg = new THREE.Group();
      tg.position.set(tx, -0.87, tz);
      tg.scale.setScalar(s);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.05, 8), woodPostMat);
      trunk.position.y = 0.52;
      trunk.castShadow = true;
      const crown1 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), foliageMat1);
      crown1.position.set(0, 1.25, 0);
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), foliageMat2);
      crown2.position.set(0.32, 1.05, 0.18);
      const crown3 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), foliageMat2);
      crown3.position.set(-0.3, 1.02, -0.15);
      tg.add(trunk, crown1, crown2, crown3);
      scene.add(tg);
    };
    addToyTree(-4.45, -1.65, 1.05);
    addToyTree(4.45, -1.55, 0.95);
    addToyTree(-4.6, 3.8, 0.78);
    addToyTree(4.55, 3.75, 0.85);

    // Cute Stacked "PAKAN LELE" Feed Sacks near the Silo
    const sacksGrp = new THREE.Group();
    sacksGrp.position.set(3.85, -0.78, 0.95);
    for (let s = 0; s < 3; s++) {
      const sack = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.42, 0.16, 0.58, 0.08, 0.03), sackMat);
      sack.position.set((s % 2) * 0.06, 0.08 + s * 0.15, (s % 2) * -0.05);
      sack.rotation.y = s * 0.25;
      sack.castShadow = true;
      sacksGrp.add(sack);
    }
    scene.add(sacksGrp);
    tagInteractive(sacksGrp, "silo_feeder_gantry");

    // 6 Station Floor Rings
    const stationRings: Array<{ mesh: any; mat: any; phase: CoreHubPhase; x: number; z: number }> = [];
    for (const ch of ARCH_CHAPTERS) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      });
      const sRing = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.37, 28), sMat);
      sRing.rotation.x = -Math.PI / 2;
      sRing.position.set(ch.petambakTarget[0], -0.785, ch.petambakTarget[1]);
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
    // 2. SAUNG SHELTER + BRIGHT COREHUB SMART BOX + PLN POLE + AERATOR PUMP
    // =========================================================================
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const hubGroup = new THREE.Group();
    hubGroup.position.set(0, -0.16, -0.35);
    rootGroup.add(hubGroup);

    // Cute Wooden Saung Shelter Framing the Control Box (lifts smoothly when box opens!)
    const saungGroup = new THREE.Group();
    hubGroup.add(saungGroup);
    for (const [px, pz] of [
      [-1.78, -1.25],
      [1.78, -1.25],
      [-1.78, 1.25],
      [1.78, 1.25],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.25, 10), woodPostMat);
      post.position.set(px, 0.46, pz);
      post.castShadow = true;
      saungGroup.add(post);
    }
    const saungRoof = new THREE.Group();
    saungRoof.position.y = 1.62;
    const roofSlopeL = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.35, 0.09, 3.05, 0.04, 0.02), roofTileMat);
    roofSlopeL.position.set(-1.02, 0.32, 0);
    roofSlopeL.rotation.z = 0.34;
    roofSlopeL.castShadow = true;
    const roofSlopeR = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.35, 0.09, 3.05, 0.04, 0.02), roofTileMat);
    roofSlopeR.position.set(1.02, 0.32, 0);
    roofSlopeR.rotation.z = -0.34;
    roofSlopeR.castShadow = true;
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.12, 10), woodPostMat);
    ridgeCap.rotation.x = Math.PI / 2;
    ridgeCap.position.y = 0.72;
    saungRoof.add(roofSlopeL, roofSlopeR, ridgeCap);
    saungGroup.add(saungRoof);

    // Pedestal stand
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.58, 18), darkMetalMat);
    pedestal.position.y = -0.39;
    pedestal.castShadow = true;
    hubGroup.add(pedestal);

    // --- STRATUM 0: Bright Cream & Teal Smart Box Enclosure ---
    const baseTray = new THREE.Group();
    hubGroup.add(baseTray);

    const boxEnclosureGroup = new THREE.Group();
    const boxBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.86, 0.38, 2.12, 0.16, 0.036), creamBoxMat);
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;
    const boxTrim = new THREE.Mesh(createRoundedBoxGeo(THREE, 3.06, 0.08, 2.32, 0.18, 0.016), tealAccentMat);
    boxTrim.position.y = -0.15;
    const gasket = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.018, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0xf2994a, roughness: 0.4 })
    );
    gasket.rotation.x = Math.PI / 2;
    gasket.rotation.z = Math.PI / 4;
    gasket.scale.set(1.52, 1.12, 1);
    gasket.position.y = 0.19;
    boxEnclosureGroup.add(boxBody, boxTrim, gasket);

    for (const sx of [-1.45, 1.45]) {
      for (const sz of [-0.55, 0.55]) {
        const latch = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.08, 0.22, 0.18, 0.015, 0.008), tealAccentMat);
        latch.position.set(sx, 0.04, sz);
        boxEnclosureGroup.add(latch);
      }
    }

    // Chunky Red Emergency Button on Right Side
    const eStopCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.05, 16), yellowCapMat);
    eStopCollar.rotation.z = Math.PI / 2;
    eStopCollar.position.set(1.45, 0.02, 0.0);
    const eStopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.085, 16), redEmergencyMat);
    eStopBtn.rotation.z = Math.PI / 2;
    eStopBtn.position.set(1.52, 0.02, 0.0);
    boxEnclosureGroup.add(eStopCollar, eStopBtn);

    // Wi-Fi Antenna
    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.09, 14), brassMat);
    antBase.rotation.x = Math.PI / 2;
    antBase.position.set(-0.35, 0.04, -1.1);
    const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, 0.72, 12), blackPlasticMat);
    antMast.position.set(-0.35, 0.4, -1.16);
    boxEnclosureGroup.add(antBase, antMast);

    baseTray.add(boxEnclosureGroup);
    tagInteractive(boxEnclosureGroup, "box_ip65");

    // 4 Waterproof Aviation Connectors on Front
    const gxPortWorldOrigins: any[] = [];
    const gxPortsGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const px = -0.84 + i * 0.56;
      const pz = 1.08;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.09, 0.24, 16), aluminumMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(px, -0.02, pz + 0.05);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 20), brassMat);
      collar.position.set(px, -0.02, pz + 0.13);
      gxPortsGroup.add(barrel, collar);
      gxPortWorldOrigins.push(new THREE.Vector3(px, -0.18, pz + 0.16 - 0.35));
    }
    baseTray.add(gxPortsGroup);
    tagInteractive(gxPortsGroup, "waterproof_cables");

    // Mini Tiang Listrik PLN + Glowing Lampu Taman on Left Side
    const plnPowerGroup = new THREE.Group();
    const plnPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.35, 12), darkMetalMat);
    plnPole.position.set(-2.55, 0.52, -0.35);
    plnPole.castShadow = true;
    const plnArm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.06), darkMetalMat);
    plnArm.position.set(-2.35, 1.62, -0.35);
    const plnBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffc933,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const plnBulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), plnBulbMat);
    plnBulb.position.set(-2.16, 1.5, -0.35);
    const plnCableMat = new THREE.MeshStandardMaterial({
      color: 0x2ecc71,
      emissive: 0x27ae60,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const plnCable = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 1.1, 12), plnCableMat);
    plnCable.rotation.z = Math.PI / 2;
    plnCable.position.set(-1.98, -0.04, -0.35);
    plnPowerGroup.add(plnPole, plnArm, plnBulb, plnCable);
    baseTray.add(plnPowerGroup);
    tagInteractive(plnPowerGroup, "pln_power_in");

    // Visible Cheerful Teal/Orange Mesin Pompa Gelembung (Aerator Air Pump) Right of Box
    const aeratorPumpGrp = new THREE.Group();
    aeratorPumpGrp.position.set(2.35, -0.58, -0.15);
    const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.42, 18), tealAccentMat);
    pumpBody.castShadow = true;
    const pumpCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.24, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: 0xf2994a, roughness: 0.35 })
    );
    pumpCap.position.y = 0.24;
    const pumpManifold = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.32, 10), brassMat);
    pumpManifold.rotation.z = Math.PI / 2;
    pumpManifold.position.set(0, 0.08, 0.24);
    aeratorPumpGrp.add(pumpBody, pumpCap, pumpManifold);
    rootGroup.add(aeratorPumpGrp);
    tagInteractive(aeratorPumpGrp, "aerator_diffuser");

    // --- STRATUM 1: Color-Coded Internal Power & Relay Bay ---
    const powerRelayDeck = new THREE.Group();
    hubGroup.add(powerRelayDeck);
    const bayPlate = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.04, 1.84), darkMetalMat);
    powerRelayDeck.add(bayPlate);

    // 2S Mini-UPS Battery Pack + Golden Shield Aura when Active!
    const upsGroup = new THREE.Group();
    upsGroup.position.set(-0.88, 0.12, -0.45);
    const cellMat = new THREE.MeshStandardMaterial({ color: 0x2d9cdb, metalness: 0.3, roughness: 0.28 });
    for (const cz of [-0.11, 0.11]) {
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.62, 18), cellMat);
      cell.rotation.z = Math.PI / 2;
      cell.position.z = cz;
      upsGroup.add(cell);
    }
    const upsFlowMat = new THREE.MeshStandardMaterial({
      color: 0xffcf40,
      emissive: 0xffb800,
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    const upsBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.06), upsFlowMat);
    upsBar.position.set(0, 0.12, 0);
    const upsShieldMat = new THREE.MeshBasicMaterial({
      color: 0xffd645,
      transparent: true,
      opacity: 0,
      wireframe: true,
    });
    const upsShield = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), upsShieldMat);
    upsGroup.add(upsBar, upsShield);
    powerRelayDeck.add(upsGroup);
    tagInteractive(upsGroup, "ups_oring");

    // LM2596S Voltage Stabilizer + Live Voltmeter
    const voltCanvas = document.createElement("canvas");
    voltCanvas.width = 256;
    voltCanvas.height = 128;
    const voltCtx = voltCanvas.getContext("2d")!;
    const voltTex = new THREE.CanvasTexture(voltCanvas);
    voltTex.encoding = THREE.sRGBEncoding;

    const lmGroup = new THREE.Group();
    lmGroup.position.set(-0.84, 0.08, 0.38);
    const lmPcb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.44), blueModuleMat);
    const lmDisplay = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.22),
      new THREE.MeshBasicMaterial({ map: voltTex })
    );
    lmDisplay.rotation.x = -Math.PI / 2;
    lmDisplay.position.set(-0.06, 0.036, 0);
    const lmToroid = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.024, 10, 18), copperMat);
    lmToroid.position.set(0.22, 0.075, -0.09);
    lmGroup.add(lmPcb, lmDisplay, lmToroid);
    powerRelayDeck.add(lmGroup);
    tagInteractive(lmGroup, "lm2596_u9");

    // 8 Automatic Relay Switches
    const relaysBankGroup = new THREE.Group();
    const relayLedMats: any[] = [];
    const relayCubeMat = new THREE.MeshStandardMaterial({ color: 0x2482d6, roughness: 0.28 });
    for (let m = 0; m < 4; m++) {
      const rx = -0.02 + m * 0.36;
      const rMod = new THREE.Group();
      rMod.position.set(rx, 0.05, -0.05);
      const rPcb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 1.32), blueModuleMat);
      rMod.add(rPcb);
      for (let ch = 0; ch < 2; ch++) {
        const rz = ch === 0 ? -0.3 : 0.26;
        const cube = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.22, 0.19, 0.28, 0.015, 0.008), relayCubeMat);
        cube.position.set(0, 0.11, rz);
        const term = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.13), greenTermMat);
        term.position.set(0, 0.07, rz + 0.22);
        const ledMat = new THREE.MeshStandardMaterial({
          color: 0x26423d,
          emissive: 0x26423d,
          emissiveIntensity: 0.2,
        });
        const rLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), ledMat);
        rLed.position.set(0.09, 0.06, rz - 0.18);
        rMod.add(cube, term, rLed);
        relayLedMats.push(ledMat);
      }
      relaysBankGroup.add(rMod);
    }
    powerRelayDeck.add(relaysBankGroup);
    tagInteractive(relaysBankGroup, "u5_u10_relays");

    // --- STRATUM 2: CoreHub Main PCB ---
    const coreHubPcbLayer = new THREE.Group();
    hubGroup.add(coreHubPcbLayer);

    const coreBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.52, 0.045, 1.71),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: corePcbTex, roughness: 0.5 })
    );
    coreHubPcbLayer.add(coreBoard);
    tagInteractive(coreBoard, "u1_esp32");

    const espGroup = new THREE.Group();
    espGroup.position.set(-0.26, 0.04, -0.22);
    const espPcb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.76), blackPlasticMat);
    espPcb.position.y = 0.08;
    const espCan = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.28, 0.07, 0.36, 0.02, 0.008), aluminumMat);
    espCan.position.set(0, 0.13, -0.06);
    const espAnt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.14), brassMat);
    espAnt.position.set(0, 0.105, -0.32);
    espGroup.add(espPcb, espCan, espAnt);
    coreHubPcbLayer.add(espGroup);
    tagInteractive(espGroup, "u1_esp32");

    const adsGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const ax = -0.44 + i * 0.44;
      const ads = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.17), blueModuleMat);
      ads.position.set(ax, 0.065, 0.45);
      adsGroup.add(ads);
    }
    coreHubPcbLayer.add(adsGroup);
    tagInteractive(adsGroup, "u2_u4_ads1115");

    const rtcPcb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.22), purpleModuleMat);
    rtcPcb.position.set(-0.18, 0.055, 0.24);
    const cr2032 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 18), aluminumMat);
    cr2032.position.set(-0.18, 0.09, 0.24);
    coreHubPcbLayer.add(rtcPcb, cr2032);

    const ledAlmMat = new THREE.MeshStandardMaterial({ color: 0xff5e52, emissive: 0xff3b30, emissiveIntensity: 0.1 });
    const ledStsMat = new THREE.MeshStandardMaterial({ color: 0x2ecc71, emissive: 0x27ae60, emissiveIntensity: 1.0 });
    const ledFdrMat = new THREE.MeshStandardMaterial({ color: 0x4baeff, emissive: 0x2f9eff, emissiveIntensity: 0.1 });
    for (const [lx, mat] of [
      [0.38, ledAlmMat],
      [0.52, ledStsMat],
      [0.86, ledFdrMat],
    ] as Array<[number, any]>) {
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mat);
      led.position.set(lx, 0.11, -0.72);
      coreHubPcbLayer.add(led);
    }

    // --- STRATUM 3: Clear Lid + Big HD 1024x384 Digital Screen ---
    const lidLcdLayer = new THREE.Group();
    hubGroup.add(lidLcdLayer);

    const lidGlass = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.82, 0.075, 2.08, 0.15, 0.015), clearAcrylicMat);
    const lidFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.022, 8, 4),
      tealAccentMat
    );
    lidFrame.rotation.x = Math.PI / 2;
    lidFrame.rotation.z = Math.PI / 4;
    lidFrame.scale.set(1.42, 1.04, 1);
    lidLcdLayer.add(lidGlass, lidFrame);

    const lcdCanvas = document.createElement("canvas");
    lcdCanvas.width = 1024;
    lcdCanvas.height = 384;
    const lcdCtx = lcdCanvas.getContext("2d")!;
    const lcdTex = new THREE.CanvasTexture(lcdCanvas);
    lcdTex.encoding = THREE.sRGBEncoding;

    const lcdBezel = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.66, 0.08, 0.72, 0.06, 0.014), darkMetalMat);
    lcdBezel.position.set(0, 0.04, 0.05);
    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.56),
      new THREE.MeshBasicMaterial({ map: lcdTex })
    );
    lcdScreen.rotation.x = -Math.PI / 2;
    lcdScreen.position.set(0, 0.085, 0.05);
    lidLcdLayer.add(lcdBezel, lcdScreen);
    tagInteractive(lidLcdLayer, "u6_rtc_lcd");

    // =========================================================================
    // 3. 4 BRIGHT ROYAL-BLUE KOLAM TERPAL BUNDAR + SIGNS + MOSS + 9 LELE
    // =========================================================================
    const pondGroup = new THREE.Group();
    rootGroup.add(pondGroup);

    const pondPositions = [
      new THREE.Vector3(-2.95, -0.44, 2.15),
      new THREE.Vector3(-1.05, -0.44, 3.05),
      new THREE.Vector3(1.05, -0.44, 3.05),
      new THREE.Vector3(2.95, -0.44, 2.15),
    ];

    const cableMat = new THREE.MeshStandardMaterial({ color: 0x26756b, roughness: 0.4 });
    const pondCurves: any[] = [];
    const cablesGroup = new THREE.Group();
    pondGroup.add(cablesGroup);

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
      splashRing: any;
      splashMat: any;
      mossGroup: any;
      idx: number;
    }> = [];

    const catfishMats = {
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.06 }),
      fin: new THREE.MeshStandardMaterial({ color: 0x2c424d, roughness: 0.42, side: THREE.DoubleSide }),
      barbel: new THREE.MeshStandardMaterial({ color: 0x3b535e, roughness: 0.48 }),
      eye: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      pupil: new THREE.MeshBasicMaterial({ color: 0x111518 }),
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
      const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.026, 8, false), cableMat);
      cablesGroup.add(cableMesh);

      const basinGrp = new THREE.Group();
      basinGrp.position.copy(end);
      pondGroup.add(basinGrp);

      // Vibrant Royal-Blue Kolam Terpal Bundar (rear/side blue tarpaulin + clear front viewing window!)
      const basinShellGrp = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.14, 32), darkMetalMat);
      plinth.position.y = -0.28;
      plinth.receiveShadow = true;

      // Rear & sides vibrant blue tarpaulin wall (leaving clear front cutaway arc to see fish!)
      const blueWall = new THREE.Mesh(
        new THREE.CylinderGeometry(0.81, 0.82, 0.48, 32, 1, true, Math.PI * 0.42, Math.PI * 1.16),
        blueTarpaulinMat
      );
      blueWall.position.y = 0.02;
      blueWall.castShadow = true;
      const frontGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 0.81, 0.46, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
        clearAcrylicMat
      );
      frontGlass.position.y = 0.02;

      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.036, 10, 40), pvcPipeMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.26;

      const floorPlate = new THREE.Mesh(
        new THREE.CircleGeometry(0.79, 32),
        new THREE.MeshStandardMaterial({ color: 0x165e8a, roughness: 0.7 })
      );
      floorPlate.rotation.x = -Math.PI / 2;
      floorPlate.position.y = -0.2;

      // Cute Numbered Wooden Signboard ("KOLAM 1" .. "KOLAM 4")
      const signTex = createPondSignTexture(THREE, `KOLAM ${i + 1}`);
      signTextures.push(signTex);
      const signStake = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), woodPostMat);
      signStake.position.set(0.68, -0.08, 0.56);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.18, 0.03),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      signBoard.position.set(0.68, 0.16, 0.56);
      signBoard.rotation.y = -0.35;

      basinShellGrp.add(plinth, blueWall, frontGlass, topRim, floorPlate, signStake, signBoard);
      basinGrp.add(basinShellGrp);
      tagInteractive(basinShellGrp, "tarpaulin_ponds");

      // Crystal Sparkling Aqua Water Surface Shader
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
            float wave = sin(r * 16.0 - uTime * 3.2) * 0.5 + 0.5;
            float caustic = sin(p.x * 11.0 + uTime * 1.6) * cos(p.y * 11.0 - uTime * 1.4) * 0.5 + 0.5;
            vec3 healthy = mix(vec3(0.10, 0.62, 0.82), vec3(0.54, 0.92, 0.98), wave * 0.35 + caustic * 0.65);
            vec3 lowDo = mix(vec3(0.48, 0.44, 0.14), vec3(0.92, 0.78, 0.32), wave * 0.5 + caustic * 0.5);
            vec3 fault = mix(vec3(0.32, 0.52, 0.18), vec3(0.65, 0.82, 0.28), wave * 0.5 + caustic * 0.5);
            vec3 col = mix(healthy, lowDo, uLowDo);
            col = mix(col, fault, uFault);
            float alpha = (1.0 - smoothstep(0.94, 1.0, r)) * 0.48;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 32), waterMat);
      waterDisc.rotation.x = -Math.PI / 2;
      waterDisc.position.y = 0.17;
      basinGrp.add(waterDisc);

      // Expanding Water Splash Ring when feeding
      const splashMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const splashRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.22, 24), splashMat);
      splashRing.rotation.x = -Math.PI / 2;
      splashRing.position.set(0, 0.185, 0.12);
      basinGrp.add(splashRing);

      // Slotted White PVC Protection Pipe + 5 Bright Color-Coded Sensors + Moss Blob (Pond 2)
      const swGroup = new THREE.Group();
      swGroup.position.set(0, 0.12, -0.26);

      const pipeAndProbesGrp = new THREE.Group();
      const pvcPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.66, 18, 1, true, 0, Math.PI * 1.35),
        pvcPipeMat
      );
      pvcPipe.rotation.y = Math.PI * 0.8;
      const pvcCollar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.016, 8, 20), aluminumMat);
      pvcCollar.rotation.x = Math.PI / 2;
      pvcCollar.position.y = 0.32;
      pipeAndProbesGrp.add(pvcPipe, pvcCollar);

      const phProbe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8),
        new THREE.MeshStandardMaterial({ color: 0x2f80ed, roughness: 0.25 })
      );
      phProbe.position.set(-0.045, -0.06, 0.02);

      const tdsProbeMat = new THREE.MeshStandardMaterial({
        color: 0x56ccf2,
        emissive: 0x2f80ed,
        emissiveIntensity: 0.25,
        metalness: 0.5,
        roughness: 0.2,
      });
      const tdsProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 8), tdsProbeMat);
      tdsProbe.position.set(0.045, -0.08, 0.02);

      const turbProbeMat = new THREE.MeshStandardMaterial({
        color: 0xeb5757,
        emissive: 0x6fcf97,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const turbProbe = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.15, 0.036), turbProbeMat);
      turbProbe.position.set(0, -0.14, 0.045);

      const ds18Probe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 8), aluminumMat);
      ds18Probe.position.set(-0.01, -0.08, -0.045);

      const floatBobber = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.075, 10),
        yellowCapMat
      );
      floatBobber.position.set(0.04, 0.03, -0.04);

      // Visible 3D Green Moss Clumps on Pond 2 sensor when "Sensor Kotor" active!
      const mossGroup = new THREE.Group();
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x4f9d28, roughness: 0.92 });
      for (const [mx, my, mz, mr] of [
        [0, -0.12, 0.06, 0.075],
        [-0.05, -0.06, 0.05, 0.055],
        [0.06, -0.16, 0.04, 0.06],
      ]) {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(mr, 8, 8), mossMat);
        blob.position.set(mx, my, mz);
        mossGroup.add(blob);
      }
      mossGroup.visible = false;

      pipeAndProbesGrp.add(phProbe, tdsProbe, turbProbe, ds18Probe, floatBobber, mossGroup);
      swGroup.add(pipeAndProbesGrp);
      tagInteractive(pipeAndProbesGrp, "stilling_well_lele");

      // Bright Cream IP67 Junction Box atop Pipe
      const ip67BoxGrp = new THREE.Group();
      const ip67Base = new THREE.Mesh(
        createRoundedBoxGeo(THREE, 0.56, 0.16, 0.44, 0.04, 0.012),
        creamBoxMat
      );
      ip67Base.position.set(0, 0.42, 0);
      ip67Base.castShadow = true;
      ip67BoxGrp.add(ip67Base);

      const pondPcbGroup = new THREE.Group();
      pondPcbGroup.position.set(0, 0.49, 0);
      const psBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.024, 0.345),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: pondPcbTex, roughness: 0.45 })
      );
      pondPcbGroup.add(psBoard);

      const qTdsGroup = new THREE.Group();
      const qTdsGlowMat = new THREE.MeshStandardMaterial({
        color: 0x56ccf2,
        emissive: 0x2f80ed,
        emissiveIntensity: 0.2,
      });
      const qPulseRing = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 18), qTdsGlowMat);
      qPulseRing.rotation.x = Math.PI / 2;
      qPulseRing.position.set(0.05, 0.03, 0.05);
      qTdsGroup.add(qPulseRing);
      pondPcbGroup.add(qTdsGroup);

      const ip67Lid = new THREE.Mesh(
        createRoundedBoxGeo(THREE, 0.58, 0.045, 0.46, 0.04, 0.01),
        clearAcrylicMat
      );
      ip67Lid.position.set(0, 0.56, 0);
      ip67BoxGrp.add(pondPcbGroup, ip67Lid);
      swGroup.add(ip67BoxGrp);
      tagInteractive(ip67BoxGrp, "pondsensor_pcb");
      tagInteractive(qTdsGroup, "q_tds_filters");

      basinGrp.add(swGroup);

      // Aerator Diffuser Ring + Blue Porous Air Stone inside Pond
      const aeratorGrp = new THREE.Group();
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: 0x56ccf2,
        emissive: 0x2f80ed,
        emissiveIntensity: 0.6,
      });
      const diffuser = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 8, 24), diffuserMat);
      diffuser.rotation.x = Math.PI / 2;
      diffuser.position.set(0, -0.17, 0.16);
      const airStone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12),
        new THREE.MeshStandardMaterial({ color: 0x2d9cdb, roughness: 0.65 })
      );
      airStone.rotation.z = Math.PI / 2;
      airStone.position.set(0, -0.15, 0.16);
      aeratorGrp.add(diffuser, airStone);
      basinGrp.add(aeratorGrp);
      tagInteractive(aeratorGrp, "aerator_diffuser");

      // Plump Articulated 3D Ikan Lele (scaled up for joyful readability!)
      const fishCount = i === 1 ? 3 : 2;
      for (let f = 0; f < fishCount; f++) {
        const rig = createOrganicCatfish(
          THREE,
          catfishMats,
          0.32 + (f % 2) * 0.04,
          i * 3 + f,
          i,
          f
        );
        basinGrp.add(rig.root);
        tagInteractive(rig.root, "swimming_catfish");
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
        splashRing,
        splashMat,
        mossGroup,
        idx: i,
      });
    }
    tagInteractive(cablesGroup, "waterproof_cables");

    // 48 Instanced Data Packets
    const packetCount = 48;
    const packetInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.036, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      packetCount
    );
    pondGroup.add(packetInst);

    // 112 Instanced Sparkling White Oxygen Bubbles
    const bubbleCount = 112;
    const bubbleInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.026, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 }),
      bubbleCount
    );
    pondGroup.add(bubbleInst);

    // 48 Instanced Golden Feed Pellets
    const pelletCount = 48;
    const pelletInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.028, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xc97b32, roughness: 0.65 }),
      pelletCount
    );
    pelletInst.visible = false;
    pondGroup.add(pelletInst);

    // =========================================================================
    // 4. ALWAYS-VISIBLE SMART FEEDER GANTRY & SILO + BRIGHT 3D WHATSAPP CARD
    // =========================================================================
    const gantryGroup = new THREE.Group();
    rootGroup.add(gantryGroup);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xdbe6e4, metalness: 0.6, roughness: 0.3 });
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.075, 0.095), railMat);
    railTop.position.set(0, 1.54, 2.55);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 12), railMat);
    postL.position.set(-3.4, 0.34, 2.55);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 12), railMat);
    postR.position.set(3.4, 0.34, 2.55);

    const siloTank = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.82, 18), tealAccentMat);
    siloTank.position.set(3.42, 0.78, 2.1);
    siloTank.castShadow = true;
    const siloLid = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.37, 0.07, 18), yellowCapMat);
    siloLid.position.set(3.42, 1.2, 2.1);
    const siloWindow = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.44, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xc97b32, roughness: 0.55 })
    );
    siloWindow.position.set(3.42, 0.78, 2.46);
    const siloCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.28, 18), brassMat);
    siloCone.rotation.x = Math.PI;
    siloCone.position.set(3.42, 0.23, 2.1);

    const feederCarriage = new THREE.Group();
    feederCarriage.position.set(2.55, 1.44, 2.55);
    const carBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.4, 0.17, 0.3, 0.03, 0.01), yellowCapMat);
    const carHopper = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 14), tealAccentMat);
    carHopper.rotation.x = Math.PI;
    carHopper.position.y = -0.22;
    feederCarriage.add(carBody, carHopper);
    gantryGroup.add(railTop, postL, postR, siloTank, siloLid, siloWindow, siloCone, feederCarriage);
    tagInteractive(gantryGroup, "silo_feeder_gantry");

    // Bright Floating 3D WhatsApp Notification Billboard
    const cloudGroup = new THREE.Group();
    cloudGroup.position.set(-0.35, 2.68, -0.78);
    rootGroup.add(cloudGroup);

    const waCardCanvas = document.createElement("canvas");
    waCardCanvas.width = 512;
    waCardCanvas.height = 176;
    const waCardCtx = waCardCanvas.getContext("2d")!;
    const waCardTex = new THREE.CanvasTexture(waCardCanvas);
    waCardTex.encoding = THREE.sRGBEncoding;

    const waCardFrame = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.82, 0.66, 0.08, 0.1, 0.014), creamBoxMat);
    const waCardScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.56),
      new THREE.MeshBasicMaterial({ map: waCardTex })
    );
    waCardScreen.position.z = 0.044;
    const waCardBack = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.56),
      new THREE.MeshBasicMaterial({ map: waCardTex })
    );
    waCardBack.rotation.y = Math.PI;
    waCardBack.position.z = -0.044;
    cloudGroup.add(waCardFrame, waCardScreen, waCardBack);

    const signalArcs: any[] = [];
    for (let r = 0; r < 3; r++) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.24 + r * 0.14, 0.018, 8, 28, Math.PI * 0.75),
        new THREE.MeshBasicMaterial({
          color: r === 0 ? 0x25d366 : 0xffffff,
          transparent: true,
          opacity: 0.85 - r * 0.18,
        })
      );
      arc.rotation.z = Math.PI * 0.125;
      arc.position.y = -0.58;
      cloudGroup.add(arc);
      signalArcs.push(arc);
    }
    tagInteractive(cloudGroup, "whatsapp_cloud_signal");

    // =========================================================================
    // 5. CUSTOM-FACED ROBLOX R15 PETAMBAK AVATAR
    // =========================================================================
    const petambak = createRobloxPetambakAvatar(THREE, maxAniso, () => {
      renderOnceRef.current?.();
    });
    petambak.root.position.set(petambak.x, -0.8, petambak.z);
    petambak.root.rotation.y = petambak.rotY;
    scene.add(petambak.root);
    tagInteractive(petambak.root, "petambak_character");

    // Raycaster
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let highlightedId: string | null = null;

    raycastRef.current = {
      pick: (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return { hotspotId: null, point: null };
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        for (const h of hits) {
          if (!h.object.visible) continue;
          const id = h.object.userData?.hotspotId as string | undefined;
          if (id) {
            return { hotspotId: id, point: { x: h.point.x, z: h.point.z } };
          }
        }
        return { hotspotId: null, point: null };
      },
      setHighlight: (hotspotId: string | null) => {
        highlightedId = hotspotId;
      },
    };

    // Crisp HD Canvas Drawers
    const drawLcd = (sc: typeof SIMULATION_SCENARIOS.normal, t: number) => {
      const isOutage = sc.id === "power_outage";
      const isDanger = sc.id === "low_do_fuzzy" || (sc.id === "mud_watchdog" && !mossCleanedRef.current);
      lcdCtx.fillStyle = isOutage ? "#3A2A08" : isDanger ? "#421515" : "#0D4738";
      lcdCtx.fillRect(0, 0, 1024, 384);
      lcdCtx.strokeStyle = isOutage ? "#FFD659" : isDanger ? "#FF9C92" : "#7FD3A0";
      lcdCtx.lineWidth = 10;
      lcdCtx.strokeRect(12, 12, 1000, 360);

      lcdCtx.fillStyle = isOutage ? "#FFE89E" : isDanger ? "#FFC2BC" : "#D6FFF0";
      lcdCtx.font = "bold 76px monospace";
      const blink = Math.floor(t * 2) % 2 === 0 ? ":" : " ";
      const line1 = (sc.id === "mud_watchdog" && mossCleanedRef.current ? "SENSOR 2: BERSIH" : sc.lcdLine1).replace(
        ":",
        blink
      );
      const line2 = sc.id === "mud_watchdog" && mossCleanedRef.current ? "AIR AMAN KEMBALI" : sc.lcdLine2;
      lcdCtx.fillText(line1, 44, 148);
      lcdCtx.fillText(line2, 44, 294);
      lcdTex.needsUpdate = true;
    };

    const drawVoltmeter = (sc: typeof SIMULATION_SCENARIOS.normal) => {
      voltCtx.fillStyle = "#120c0c";
      voltCtx.fillRect(0, 0, 256, 128);
      voltCtx.strokeStyle = "#3a4b48";
      voltCtx.lineWidth = 3;
      voltCtx.strokeRect(4, 4, 248, 120);
      voltCtx.fillStyle = sc.id === "power_outage" ? "#FFD659" : "#ff6b60";
      voltCtx.font = "bold 36px monospace";
      voltCtx.fillText(`IN ${sc.voltmeterIn}V`, 16, 50);
      voltCtx.fillStyle = "#7fd3a0";
      voltCtx.fillText(`5V ${sc.voltmeterOut}`, 16, 104);
      voltTex.needsUpdate = true;
    };

    const drawWaCard = (sc: typeof SIMULATION_SCENARIOS.normal) => {
      const cleaned = sc.id === "mud_watchdog" && mossCleanedRef.current;
      const accent =
        cleaned
          ? "#25D366"
          : sc.tone === "waspada"
          ? "#F2994A"
          : sc.tone === "bahaya"
          ? "#EB5757"
          : "#25D366";
      waCardCtx.fillStyle = "#FFFFFF";
      waCardCtx.fillRect(0, 0, 512, 176);
      waCardCtx.fillStyle = accent;
      waCardCtx.fillRect(0, 0, 18, 176);

      waCardCtx.fillStyle = accent;
      waCardCtx.beginPath();
      waCardCtx.arc(58, 54, 22, 0, Math.PI * 2);
      waCardCtx.fill();
      waCardCtx.fillStyle = "#FFFFFF";
      waCardCtx.font = "bold 20px sans-serif";
      waCardCtx.fillText("WA", 42, 61);

      waCardCtx.fillStyle = "#14302D";
      waCardCtx.font = "bold 22px sans-serif";
      waCardCtx.fillText(cleaned ? "KABAR WA · SENSOR BERSIH" : sc.waTitle, 92, 62);

      waCardCtx.fillStyle = "#334744";
      waCardCtx.font = "600 22px sans-serif";
      waCardCtx.fillText(cleaned ? "Sensor Kolam 2 sudah bersih & normal!" : sc.waMessage, 34, 132);
      waCardTex.needsUpdate = true;
    };

    // =========================================================================
    // 6. REAL-TIME 60 FPS GAME LOOP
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

    let smoothHubExplode = 0;
    let smoothPondExplode = 0;
    let smoothNight = 0;
    let smoothOutage = 0;
    let smoothLowDo = 0;
    let smoothFault = 0;

    const pondObstacles = pondPositions.map((p) => ({ x: p.x, z: p.z, r: 1.08 }));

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

        // Toggle Caping vs Peci headwear
        petambak.capingHatGroup.visible = hatModeRef.current === "caping";
        petambak.peciHatGroup.visible = hatModeRef.current === "peci";

        // Drift clouds gently across sky
        for (const cl of clouds) {
          cl.grp.position.x = ((cl.baseX + elapsed * cl.speed + 16) % 32) - 16;
        }

        // 1. Roblox R15 Petambak Movement & Expressive Animation
        const ctrl = petambakControlRef.current;
        let vx = 0;
        let vz = 0;
        const moveSpeed = 2.15;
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
            const stepSpd = Math.min(2.25, d * 2.9);
            vx = (dx / d) * stepSpd;
            vz = (dz / d) * stepSpd;
          } else {
            ctrl.autoWalk = false;
          }
        }

        const speedMag = Math.hypot(vx, vz);
        const isWalking = speedMag > 0.02;
        if (isWalking) {
          let nx = clamp(petambak.x + vx * dt, -3.55, 3.55);
          let nz = clamp(petambak.z + vz * dt, -0.7, 3.3);
          for (const ob of pondObstacles) {
            const dx = nx - ob.x;
            const dz = nz - ob.z;
            const d = Math.hypot(dx, dz);
            if (d < ob.r && d > 0.001) {
              nx = ob.x + (dx / d) * ob.r;
              nz = ob.z + (dz / d) * ob.r;
            }
          }
          if (Math.abs(nx) < 1.65 && nz > -1.45 && nz < 0.72) {
            nz = 0.72;
          }
          petambak.x = nx;
          petambak.z = nz;
          const targetRot = Math.atan2(vx, vz);
          let diff = targetRot - petambak.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          petambak.rotY += diff * Math.min(1, dt * 10);
          petambak.walkCycle += dt * 10.5;
        } else {
          petambak.walkCycle = lerp(petambak.walkCycle, 0, Math.min(1, dt * 8));
          // In closeup mode, smoothly turn Petambak to face camera so face is front & center!
          if (preset.id === "petambak_closeup") {
            const faceCamRot = orbitRef.current.yaw;
            let diff = faceCamRot - petambak.rotY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            petambak.rotY += diff * Math.min(1, dt * 6);
          }
        }

        const isWaving = now < actionAnimRef.current.waveUntil;
        const wSin = isWalking ? Math.sin(petambak.walkCycle) : 0;
        const wCos = isWalking ? Math.cos(petambak.walkCycle) : 0;
        petambak.upperLegL.rotation.x = wSin * 0.52;
        petambak.lowerLegL.rotation.x = isWalking ? Math.max(0, -wCos) * 0.58 : 0;
        petambak.upperLegR.rotation.x = -wSin * 0.52;
        petambak.lowerLegR.rotation.x = isWalking ? Math.max(0, wCos) * 0.58 : 0;

        petambak.upperArmL.rotation.x = -wSin * 0.34;
        petambak.lowerArmL.rotation.x = -0.18 - Math.abs(wSin) * 0.14;

        if (isWaving) {
          petambak.upperArmR.rotation.x = -2.45;
          petambak.upperArmR.rotation.z = -0.35 + Math.sin(elapsed * 12) * 0.32;
          petambak.lowerArmR.rotation.x = -0.35;
        } else {
          petambak.upperArmR.rotation.z = lerp(petambak.upperArmR.rotation.z, 0, k);
          petambak.upperArmR.rotation.x = -0.42 + wSin * 0.14;
          petambak.lowerArmR.rotation.x = -0.48 + Math.sin(elapsed * 2.0) * 0.04;
        }

        petambak.upperTorso.rotation.y = isWalking ? -wSin * 0.1 : Math.sin(elapsed * 1.1) * 0.03;
        petambak.headGroup.rotation.y = isWalking
          ? wSin * 0.08
          : preset.id === "petambak_closeup"
          ? Math.sin(elapsed * 1.3) * 0.07
          : Math.sin(elapsed * 0.85) * 0.16;
        petambak.headGroup.rotation.x = isWalking ? 0.04 : 0.02 + Math.sin(elapsed * 1.6) * 0.025;
        petambak.lowerTorso.position.y =
          0.46 + (isWalking ? Math.abs(wSin) * 0.042 : Math.sin(elapsed * 2.2) * 0.01);

        petambak.root.position.set(petambak.x, -0.8, petambak.z);
        petambak.root.rotation.y = petambak.rotY;

        // Keep face fill light gently tracking Petambak so his face is always bright HD!
        faceFillLight.position.set(petambak.x + 0.5, 0.75, petambak.z + 1.35);

        // Click-to-walk target ring pulse
        if (now < actionAnimRef.current.walkMarkerUntil) {
          const rem = (actionAnimRef.current.walkMarkerUntil - now) / 1800;
          walkTargetRing.position.set(actionAnimRef.current.walkMarkerX, -0.78, actionAnimRef.current.walkMarkerZ);
          walkTargetRing.scale.setScalar(0.8 + (1 - rem) * 0.8);
          walkTargetMat.opacity = rem * 0.85;
        } else {
          walkTargetMat.opacity = 0;
        }

        // Proximity detection
        if (elapsed - lastNearCheck > 0.18 || lastNearCheck < 0) {
          lastNearCheck = elapsed;
          let found: CoreHubPhase | null = null;
          let bestDist = 0.85;
          for (const sr of stationRings) {
            const d = Math.hypot(petambak.x - sr.x, petambak.z - sr.z);
            const isNear = d < 0.85;
            sr.mat.color.setHex(isNear ? 0xffe066 : 0xffffff);
            sr.mat.opacity = isNear ? 0.9 : 0.35;
            if (d < bestDist) {
              bestDist = d;
              found = sr.phase;
            }
          }
          setNearbyStationPhase((prev) => (prev === found ? prev : found));
        }

        // 2. Smooth Simulation & Day/Night Sky Blending
        const targetHubExplode = manualExplodeRef.current ? 1.0 : preset.explodeHub;
        const targetPondExplode =
          preset.id === "pondsensor_pcb" || scId === "tds_pulse"
            ? 1.0
            : manualExplodeRef.current
            ? 0.7
            : preset.explodePondBox;
        const isNightScenario = scId === "power_outage" || scId === "low_do_fuzzy";
        smoothHubExplode = lerp(smoothHubExplode, targetHubExplode, k);
        smoothPondExplode = lerp(smoothPondExplode, targetPondExplode, k);
        smoothNight = lerp(smoothNight, isNightScenario ? 1 : 0, k);
        smoothOutage = lerp(smoothOutage, scId === "power_outage" ? 1 : 0, k);
        smoothLowDo = lerp(smoothLowDo, scId === "low_do_fuzzy" ? 1 : 0, k);
        smoothFault = lerp(smoothFault, scId === "mud_watchdog" && !mossCleanedRef.current ? 1 : 0, k);

        skyUniforms.uNight.value = smoothNight;
        keyLight.intensity = lerp(1.9, 0.52, smoothNight);
        hemiLight.intensity = lerp(0.98, 0.42, smoothNight);
        lanternLight.intensity = scId === "power_outage" ? 0 : lerp(0.35, 2.2, smoothNight);
        upsGlowLight.intensity = smoothOutage * (2.2 + 0.5 * Math.sin(elapsed * 6));
        upsShieldMat.opacity = smoothOutage * (0.45 + 0.25 * Math.sin(elapsed * 7));
        upsShield.rotation.y = elapsed * 1.4;

        // 3. Camera Smooth Orbit + Follow Petambak
        if (!isReduced && !dragStateRef.current.dragging && preset.id === "corehub_pcb") {
          orbitRef.current.targetYaw += dt * 0.06;
        }
        orbitRef.current.yaw = lerp(orbitRef.current.yaw, orbitRef.current.targetYaw, isReduced ? 1 : 0.13);
        orbitRef.current.pitch = lerp(orbitRef.current.pitch, orbitRef.current.targetPitch, isReduced ? 1 : 0.13);
        orbitRef.current.dist = lerp(orbitRef.current.dist, orbitRef.current.targetDist, isReduced ? 1 : 0.12);

        const targetLookX =
          preset.id === "petambak_closeup"
            ? petambak.x
            : preset.followPetambak
            ? lerp(0, petambak.x, 0.35)
            : preset.lookAt[0];
        const targetLookY = preset.id === "petambak_closeup" ? 0.18 : preset.lookAt[1];
        const targetLookZ =
          preset.id === "petambak_closeup"
            ? petambak.z
            : preset.followPetambak
            ? lerp(1.05, petambak.z, 0.35)
            : preset.lookAt[2];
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

        // 4. Smoothly Lift Saung Roof & Explode CoreHub Strata when opened
        saungRoof.position.y = 1.62 + smoothHubExplode * 1.45;
        saungRoof.visible = smoothHubExplode < 0.72;
        baseTray.position.y = 0;
        powerRelayDeck.position.y = 0.08 + 0.42 * smoothHubExplode;
        coreHubPcbLayer.position.y = 0.15 + 0.96 * smoothHubExplode;
        lidLcdLayer.position.y = 0.23 + 1.56 * smoothHubExplode;

        // 5. PLN Pole Lamp & Aerator Pump Vibration
        if (scId === "power_outage") {
          plnBulbMat.color.setHex(0x4a4a4a);
          plnBulbMat.emissive.setHex(0x000000);
          plnBulbMat.emissiveIntensity = 0;
          plnCableMat.color.setHex(0xc0392b);
          plnCableMat.emissive.setHex(0xe74c3c);
          plnCableMat.emissiveIntensity = 0.4 + 0.3 * Math.sin(elapsed * 8);
          upsFlowMat.emissiveIntensity = 1.6 + 0.5 * Math.sin(elapsed * 6);
        } else {
          plnBulbMat.color.setHex(0xffe066);
          plnBulbMat.emissive.setHex(0xffc933);
          plnBulbMat.emissiveIntensity = 1.1;
          plnCableMat.color.setHex(0x2ecc71);
          plnCableMat.emissive.setHex(0x27ae60);
          plnCableMat.emissiveIntensity = 0.75;
          upsFlowMat.emissiveIntensity = 0.15;
        }

        // Vibrate Aerator Air Pump playfully when oxygen boost is running
        const aeratorBoosting = scId === "low_do_fuzzy";
        aeratorPumpGrp.position.y = -0.58 + (aeratorBoosting ? Math.sin(elapsed * 42) * 0.025 : 0);
        aeratorPumpGrp.scale.setScalar(
          aeratorBoosting ? 1.0 + Math.sin(elapsed * 20) * 0.04 : highlightedId === "aerator_diffuser" ? 1.06 : 1.0
        );

        const alarmBlink =
          (scId === "mud_watchdog" && !mossCleanedRef.current) || scId === "low_do_fuzzy" || scId === "power_outage";
        ledAlmMat.emissiveIntensity = alarmBlink ? 0.5 + 1.2 * Math.max(0, Math.sin(elapsed * 9)) : 0.08;
        ledStsMat.emissiveIntensity = 0.8 + 0.4 * Math.sin(elapsed * 3.5);
        ledFdrMat.emissiveIntensity = scId === "feeder_cloud" ? 1.5 + 0.4 * Math.sin(elapsed * 7) : 0.08;

        for (let r = 0; r < relayLedMats.length; r++) {
          const active = scId === "low_do_fuzzy" || (scId === "normal" && r % 2 === 0);
          relayLedMats[r].color.setHex(active ? 0x7fd3a0 : 0x243633);
          relayLedMats[r].emissive.setHex(active ? 0x2ecc71 : 0x0b1614);
          relayLedMats[r].emissiveIntensity = active ? 1.35 : 0.05;
        }

        // 6. Ponds, Moss Blob, Splash Ripples & 9 Expressive Ikan Lele
        const tdsPulseWindow = scId === "tds_pulse" ? Math.sin(elapsed * 4.5) > 0.3 : Math.sin(elapsed * 1.4) > 0.82;
        const splashing = scId === "feeder_cloud" || now < actionAnimRef.current.splashUntil;
        for (const p of pondActors) {
          p.waterMat.uniforms.uTime.value = elapsed;
          p.waterMat.uniforms.uFault.value = p.idx === 1 ? smoothFault : 0;
          p.waterMat.uniforms.uLowDo.value = smoothLowDo;

          const boxLift = p.idx === 0 ? smoothPondExplode : smoothPondExplode * 0.45;
          p.pondPcbGroup.position.y = 0.49 + boxLift * 0.24;
          p.ip67Lid.position.y = 0.56 + boxLift * 0.52;

          p.qTdsGlowMat.emissiveIntensity = tdsPulseWindow ? 1.85 : 0.1;
          p.tdsProbeMat.emissiveIntensity = tdsPulseWindow ? 1.55 : 0.12;

          const isMossy = p.idx === 1 && scId === "mud_watchdog" && !mossCleanedRef.current;
          p.mossGroup.visible = isMossy;
          p.turbProbeMat.emissive.setHex(isMossy ? 0xff5e52 : 0x6fcf97);
          p.turbProbeMat.emissiveIntensity = isMossy ? 1.3 + 0.6 * Math.sin(elapsed * 10) : 0.3;

          p.floatBobber.position.y = 0.03 + Math.sin(elapsed * 2.4 + p.idx) * 0.014;
          p.diffuserMat.emissiveIntensity = aeratorBoosting ? 1.8 : 0.55;

          if (splashing) {
            const cyc = ((elapsed * 1.6 + p.idx * 0.27) % 1 + 1) % 1;
            p.splashRing.scale.setScalar(0.5 + cyc * 2.4);
            p.splashMat.opacity = (1 - cyc) * 0.72;
          } else {
            p.splashMat.opacity = 0;
          }
        }

        // Swimming Ikan Lele with strict wall containment
        const innerPondWallLimit = 0.66;
        const pipeCenterZ = -0.26;
        const pipeSafeR = 0.17;
        for (const fish of catfishRigs) {
          const isFeeding = scId === "feeder_cloud";
          const isSurfacing = scId === "low_do_fuzzy";
          const swimSpeed = isFeeding ? fish.speed * 1.6 : isSurfacing ? fish.speed * 1.35 : fish.speed;
          fish.angle += dt * swimSpeed;

          const orbitCenterZ = 0.1;
          const orbitR = isFeeding ? 0.18 + (fish.pondIdx % 2) * 0.05 : fish.radius;
          let fx = Math.cos(fish.angle) * orbitR;
          let fz = orbitCenterZ + Math.sin(fish.angle) * orbitR;

          const pDx = fx;
          const pDz = fz - pipeCenterZ;
          const pDist = Math.hypot(pDx, pDz);
          if (pDist < pipeSafeR + 0.08 && pDist > 0.001) {
            const push = pipeSafeR + 0.08 - pDist;
            fx += (pDx / pDist) * push;
            fz += (pDz / pDist) * push;
          }

          const targetY = isSurfacing
            ? 0.07 + Math.sin(elapsed * 3.2 + fish.phaseOffset) * 0.02
            : isFeeding
            ? 0.06 + Math.sin(elapsed * 5 + fish.phaseOffset) * 0.022
            : fish.baseY + Math.sin(elapsed * 1.5 + fish.phaseOffset) * 0.018;
          let fy = lerp(fish.root.position.y, targetY, Math.min(1, dt * 4));

          const rotY = Math.atan2(-Math.sin(fish.angle), Math.cos(fish.angle));
          const rotX = isSurfacing ? -0.2 : isFeeding ? -0.14 : 0;
          const swimAmp = isSurfacing ? 1.05 : 0.84;
          const turnBend = -0.26;
          const tailPhase = elapsed * (isFeeding ? 11.5 : isSurfacing ? 9.5 : 6.4) + fish.phaseOffset;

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
          fy = clamp(fy, -0.12, 0.09);

          fish.root.position.set(fx, fy, fz);
          fish.root.rotation.y = rotY;
          fish.root.rotation.x = rotX;
          updateCatfishSwim(fish, tailPhase, swimAmp, turnBend);
        }

        // Data Packets along cables
        const pktSpeed = aeratorBoosting ? 0.68 : scId === "power_outage" ? 0.42 : 0.34;
        for (let i = 0; i < packetCount; i++) {
          const cIdx = i % 4;
          const offset = Math.floor(i / 4) / (packetCount / 4);
          const u = clamp(((elapsed * pktSpeed + offset) % 1 + 1) % 1, 0.002, 0.998);
          pondCurves[cIdx].getPointAt(u, tmpVec);
          dummyObj.position.copy(tmpVec);
          dummyObj.scale.setScalar(0.75 + 0.4 * Math.sin(u * Math.PI));
          dummyObj.updateMatrix();
          packetInst.setMatrixAt(i, dummyObj.matrix);
        }
        packetInst.instanceMatrix.needsUpdate = true;

        // Rising Sparkling Oxygen Bubbles
        const bubbleSpeed = aeratorBoosting ? 1.28 : scId === "power_outage" ? 0.28 : 0.52;
        const bubbleScale = aeratorBoosting ? 1.5 : scId === "power_outage" ? 0.5 : 0.85;
        for (let b = 0; b < bubbleCount; b++) {
          const pIdx = b % 4;
          const pp = pondPositions[pIdx];
          const cyc = ((elapsed * bubbleSpeed + b * 0.137) % 1 + 1) % 1;
          const ang = b * 2.399;
          const rad = 0.22 + Math.sin(cyc * 6 + b) * 0.04;
          dummyObj.position.set(
            pp.x + Math.cos(ang) * rad,
            pp.y - 0.15 + cyc * 0.38,
            pp.z + 0.16 + Math.sin(ang) * rad
          );
          dummyObj.scale.setScalar(bubbleScale * (0.55 + 0.55 * Math.sin(cyc * Math.PI)));
          dummyObj.updateMatrix();
          bubbleInst.setMatrixAt(b, dummyObj.matrix);
        }
        bubbleInst.instanceMatrix.needsUpdate = true;

        // Smart Feeder Gantry & Falling Pellets
        const feederActive = scId === "feeder_cloud";
        pelletInst.visible = feederActive;
        const targetFeederX = feederActive ? Math.sin(elapsed * 0.9) * 2.65 : 2.55;
        feederCarriage.position.x = lerp(feederCarriage.position.x, targetFeederX, k);
        if (feederActive) {
          const gx = feederCarriage.position.x;
          for (let pe = 0; pe < pelletCount; pe++) {
            const cyc = ((elapsed * 1.15 + pe * 0.091) % 1 + 1) % 1;
            const spreadX = Math.sin(pe * 12.98) * 0.28 * cyc;
            const spreadZ = Math.cos(pe * 78.23) * 0.28 * cyc;
            dummyObj.position.set(gx + spreadX, 1.24 - cyc * 1.52, 2.55 + spreadZ);
            dummyObj.scale.setScalar(1 - cyc * 0.25);
            dummyObj.updateMatrix();
            pelletInst.setMatrixAt(pe, dummyObj.matrix);
          }
          pelletInst.instanceMatrix.needsUpdate = true;
        }

        // WhatsApp Notification Billboard Float
        cloudGroup.position.y = 2.68 + smoothHubExplode * 0.55 + Math.sin(elapsed * 1.9) * 0.06;
        cloudGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.12;
        signalArcs.forEach((arc, idx) => {
          arc.scale.setScalar(0.86 + 0.2 * Math.sin(elapsed * 3.4 - idx * 0.9));
        });

        if (elapsed - lastHudCanvasDraw > 0.22 || lastHudCanvasDraw < 0) {
          lastHudCanvasDraw = elapsed;
          drawLcd(sc, elapsed);
          drawVoltmeter(sc);
          drawWaCard(sc);
        }

        renderer.render(scene, camera);

        // 7. 3D -> 2D Screen Projection for Callout Pins & Petambak Nameplate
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
          const onScreen = inFront && sx > 32 && sx < vw - 32 && sy > 60 && sy < vh - 110;
          if (!onScreen) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
          } else {
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = "1";
            el.style.pointerEvents = "auto";
          }
        };

        tmpVec.set(petambak.x, 0.86, petambak.z);
        projectAndPlace(petambakTagRef.current, tmpVec, preset.id !== "petambak_closeup");

        const pinsEnabled = showPinsRef.current && preset.id !== "petambak_closeup";
        for (const hs of HARDWARE_HOTSPOTS) {
          if (!hs.showPin) continue;
          const btn = pinDomRefs.current[hs.id];
          if (!btn) continue;
          if (!pinsEnabled) {
            btn.style.opacity = "0";
            btn.style.pointerEvents = "none";
            continue;
          }
          tmpVec.set(hs.localPos[0], hs.localPos[1], hs.localPos[2]);
          if (hs.anchorType === "hub_box" || hs.anchorType === "pln_cable") {
            baseTray.localToWorld(tmpVec);
          } else if (hs.anchorType === "hub_pcb") {
            coreHubPcbLayer.localToWorld(tmpVec);
          } else if (hs.anchorType === "hub_power") {
            powerRelayDeck.localToWorld(tmpVec);
          } else if (hs.anchorType === "hub_lid") {
            lidLcdLayer.localToWorld(tmpVec);
          } else if (hs.anchorType === "pondsensor_pcb") {
            pondActors[0].pondPcbGroup.localToWorld(tmpVec);
          } else if (hs.anchorType === "pond_underwater") {
            pondActors[1].group.localToWorld(tmpVec);
          } else if (hs.anchorType === "pond_aerator") {
            aeratorPumpGrp.localToWorld(tmpVec.set(0, 0.45, 0));
          } else if (hs.anchorType === "cloud_signal") {
            cloudGroup.localToWorld(tmpVec);
          } else if (hs.anchorType === "feeder_gantry") {
            gantryGroup.localToWorld(tmpVec);
          }
          projectAndPlace(btn, tmpVec, true);
        }
      } catch {
        // Resilient loop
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.4));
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
      raycastRef.current = null;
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
      grassTex.dispose();
      deckTex.dispose();
      corePcbTex.dispose();
      pondPcbTex.dispose();
      lcdTex.dispose();
      voltTex.dispose();
      waCardTex.dispose();
      signTextures.forEach((t) => t.dispose?.());
      petambak.textures.forEach((t) => t.dispose?.());
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  const activeScenario = SIMULATION_SCENARIOS[scenarioId];
  const scenarioList = useMemo(() => Object.values(SIMULATION_SCENARIOS), []);
  const cameraPresetList = useMemo(() => Object.values(CAMERA_PRESETS), []);
  const primaryPinHotspots = useMemo(() => HARDWARE_HOTSPOTS.filter((h) => h.showPin), []);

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
      aria-label="Simulasi Game 3D Kolam & Alat BanyuWening"
      className={`relative h-full w-full overflow-hidden bg-[#87CEEB] text-[#14302D] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#197D70] ${
        isFullscreen ? "fixed inset-0 z-[100] rounded-none" : ""
      } ${className}`.trim()}
    >
      {/* ===================================================================== */}
      {/* FULL-SCREEN HD 3D GAME WORLD CANVAS + CALLOUT PINS + HOVER TOOLTIP    */}
      {/* ===================================================================== */}
      <div ref={hostRef} className="absolute inset-0 h-full w-full overflow-hidden">
        {fallbackMode ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-[#E3F5FA] text-[#14302D]">
            <div className="mono-label text-[11px] font-bold text-[#197D70]">PRATINJAU 3D BANYUWENING</div>
            <div className="mt-2 text-[19px] font-bold">Pulau Tambak &amp; Kotak Pintar 4 Kolam Lele</div>
            <p className="mt-2 max-w-[46ch] text-[14px] text-[#35524E]">{activeScenario.plainNarration}</p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onPointerLeave={() => setHoveredHotspot(null)}
            onDoubleClick={handleResetView}
            className={`absolute inset-0 block h-full w-full ${
              isDragging ? "cursor-grabbing" : hoveredHotspot ? "cursor-pointer" : "cursor-grab"
            }`}
            style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
          />
        )}

        {/* Friendly Nameplate above Roblox Petambak */}
        <button
          ref={petambakTagRef as any}
          type="button"
          onClick={handleZoomPetambakFace}
          className="absolute top-0 left-0 z-10 rounded-full bg-[#FFFDF7]/95 border-2 border-[#F2994A] px-3 py-0.5 text-[11px] font-extrabold text-[#14302D] shadow-md whitespace-nowrap transition-opacity duration-150 hover:bg-[#FFE8A3]"
          style={{ opacity: 0 }}
        >
          👤 Petambak (Klik!)
        </button>

        {/* Cheerful Toy-Style 3D Callout Labels */}
        {primaryPinHotspots.map((hs) => {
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
              className={`absolute top-0 left-0 z-10 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-lg transition-colors whitespace-nowrap border-2 ${
                isSelected
                  ? "bg-[#197D70] text-white border-white"
                  : "bg-[#FFFDF7]/92 text-[#14302D] border-[#197D70]/55 hover:bg-[#E3F7F4]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${isSelected ? "bg-[#FFE066]" : "bg-[#27AE60]"}`}
              />
              <span>{hs.designator}</span>
            </button>
          );
        })}

        {/* Hover Tooltip */}
        {hoveredHotspot && !isDragging && (
          <div
            className="pointer-events-none absolute z-30 rounded-xl bg-[#FFFDF7]/96 border-2 border-[#197D70] px-3 py-1.5 text-[11.5px] shadow-xl whitespace-nowrap"
            style={{
              left: `${Math.min(hoveredHotspot.x + 14, (hostRef.current?.clientWidth ?? 800) - 220)}px`,
              top: `${Math.max(66, hoveredHotspot.y - 44)}px`,
            }}
          >
            <div className="font-extrabold text-[#14302D]">{hoveredHotspot.label}</div>
            <div className="text-[10.5px] font-semibold text-[#197D70]">👆 Klik untuk tahu gunanya!</div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* FLOATING TOP GAME TOOLBAR (KID-FRIENDLY, HIGH-CONTRAST PILLS)         */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 pt-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuideDrawer((prev) => !prev)}
            aria-expanded={showGuideDrawer}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-1.5 text-[12.5px] font-extrabold border-2 shadow-md transition-all ${
              showGuideDrawer
                ? "bg-[#197D70] text-white border-white"
                : "bg-[#FFFDF7]/95 text-[#14302D] border-[#197D70]/40 hover:bg-[#E7F7F4]"
            }`}
          >
            {showGuideDrawer ? (
              <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>📖 Panduan 6 Bagian</span>
          </button>

          <button
            type="button"
            onClick={handleZoomPetambakFace}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-1.5 text-[12.5px] font-extrabold bg-[#FFF2CC] text-[#5C3A00] border-2 border-[#F2994A] shadow-md hover:bg-[#FFE399] transition-all"
          >
            <User className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Lihat Wajah Petambak</span>
          </button>

          <button
            type="button"
            onClick={handleToggleHat}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-[12px] font-extrabold bg-[#FFFDF7]/95 text-[#14302D] border-2 border-[#14302D]/20 shadow-md hover:bg-[#F2EFE7] transition-all"
          >
            <span>{hatMode === "caping" ? "👒 Topi: Caping" : "🎩 Topi: Peci"}</span>
          </button>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="bw-3d-camera-preset">
            Pilih sudut kamera 3D
          </label>
          <select
            id="bw-3d-camera-preset"
            value={cameraPreset}
            onChange={(e) => {
              manualOverrideUntilRef.current = performance.now() + 3500;
              applyCameraPreset(e.target.value as CameraFocusPresetId);
            }}
            className="min-h-[40px] max-w-[180px] sm:max-w-[225px] rounded-2xl border-2 border-[#14302D]/20 bg-[#FFFDF7]/95 px-3 py-1 text-[12px] font-bold text-[#14302D] shadow-md"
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
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-1 text-[12px] font-extrabold border-2 shadow-md transition-all ${
              manualExplode
                ? "bg-[#F2994A] text-white border-white"
                : "bg-[#FFFDF7]/95 text-[#14302D] border-[#14302D]/20 hover:bg-[#FFF2CC]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{manualExplode ? "Tutup Kotak" : "Buka Isi Kotak"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPins((prev) => !prev)}
            aria-pressed={showPins}
            className={`hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl px-3 py-1 text-[12px] font-bold border-2 shadow-md transition-all ${
              showPins
                ? "bg-[#E7F7F4] text-[#14534B] border-[#197D70]/50"
                : "bg-[#FFFDF7]/90 text-[#55645F] border-[#14302D]/15"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Label</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#14302D]/20 bg-[#FFFDF7]/95 px-3 py-1 text-[12px] font-bold text-[#14302D] shadow-md hover:bg-[#E7F7F4]"
            aria-label={isFullscreen ? "Keluar layar penuh" : "Buka layar penuh"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Playful Floating Live Game Speech Banner (Top Center) */}
      <div className="pointer-events-none absolute top-[62px] left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] sm:max-w-[540px]">
        <div className="rounded-2xl bg-[#FFFDF7]/95 border-2 border-[#197D70]/45 px-4 py-2 text-center text-[12.5px] sm:text-[13px] font-bold text-[#14302D] shadow-lg backdrop-blur-sm">
          {gameToast}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* IN-STAGE FLOATING LEFT GUIDEBOOK PANEL (MOVED INSIDE 3D SCOPE)        */}
      {/* ===================================================================== */}
      {showGuideDrawer && (
        <aside
          aria-label="Panduan enam bagian utama alat BanyuWening"
          className="absolute top-[64px] left-3 sm:left-4 bottom-[150px] z-30 w-[calc(100%-24px)] sm:w-[360px] flex flex-col rounded-3xl bg-[#FFFDF7]/96 border-2 border-[#197D70]/40 shadow-2xl backdrop-blur-md overflow-hidden"
        >
          <div className="shrink-0 px-4 pt-3.5 pb-2.5 bg-[#E7F7F4] border-b border-[#197D70]/20">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[19px] leading-tight tracking-[-0.02em] font-extrabold text-[#14302D]">
                  {heading1}{" "}
                  <span className="editorial-serif text-[#197D70] font-normal">{heading2}</span>
                </h2>
                <p className="mt-1 text-[12px] leading-snug text-[#35524E]">{asideText}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideDrawer(false)}
                aria-label="Tutup panduan"
                className="min-h-[34px] min-w-[34px] rounded-xl bg-white border border-[#197D70]/25 grid place-items-center text-[#14302D] hover:bg-[#197D70] hover:text-white shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[#14302D]/10 px-2.5 py-2">
            {chapters.map((item) => {
              const isOpen = activePhase === item.phase;
              const scenarioSpec = SIMULATION_SCENARIOS[item.defaultScenario];
              return (
                <div
                  key={item.phase}
                  className={`rounded-2xl transition-colors my-1 ${
                    isOpen ? "bg-[#E7F7F4]/80" : "hover:bg-[#F5F2EA]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleJumpStation(item.phase)}
                    aria-expanded={isOpen}
                    className="w-full text-left py-2.5 px-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#197D70] text-[11px] font-extrabold text-white">
                          {item.num}
                        </span>
                        <span className="text-[13.5px] font-extrabold text-[#14302D] leading-snug">
                          {item.label}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 mt-1 text-[#197D70] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-0.5 space-y-2">
                      <p className="text-[12.5px] leading-relaxed text-[#2C4440]">{item.summary}</p>
                      <div className="rounded-xl bg-[#FFF4D6] border border-[#F2994A]/45 px-2.5 py-2 text-[12px] leading-snug text-[#4A2E00]">
                        <strong className="text-[#B85D00]">Untungnya buat petambak:</strong>{" "}
                        {item.clientPitch}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                        <div className="flex flex-wrap gap-1">
                          {item.bomHotspotIds.map((hid) => {
                            const hs = HARDWARE_HOTSPOTS.find((h) => h.id === hid);
                            if (!hs) return null;
                            return (
                              <button
                                key={hid}
                                type="button"
                                onClick={() => handleSelectHotspot(hs)}
                                className="rounded-xl bg-white border border-[#197D70]/35 px-2.5 py-1 text-[11px] font-bold text-[#14534B] hover:bg-[#197D70] hover:text-white transition-colors"
                              >
                                {hs.designator}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectScenario(item.defaultScenario)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#27AE60] hover:bg-[#219150] px-3 py-1.5 text-[11.5px] font-extrabold text-white shadow-sm"
                        >
                          <Play className="w-3 h-3" aria-hidden="true" />
                          <span>Coba: {scenarioSpec.shortLabel}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* ===================================================================== */}
      {/* FLOATING RIGHT CAMERA CONTROLS + KID-FRIENDLY GAME INSPECTOR CARD     */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute top-[64px] right-3 sm:right-4 z-20 flex flex-col items-end gap-2 max-w-[calc(100%-24px)]">
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl bg-[#FFFDF7]/95 p-1 border-2 border-[#14302D]/15 shadow-lg">
          <button
            type="button"
            onClick={() => handleRotateStep(-0.32)}
            aria-label="Putar kamera ke kiri"
            title="Putar kiri"
            className="h-8 w-8 rounded-xl bg-[#F2EFE7] hover:bg-[#DDF2EE] text-[15px] font-bold text-[#14302D] grid place-items-center"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={() => handleRotateStep(0.32)}
            aria-label="Putar kamera ke kanan"
            title="Putar kanan"
            className="h-8 w-8 rounded-xl bg-[#F2EFE7] hover:bg-[#DDF2EE] text-[15px] font-bold text-[#14302D] grid place-items-center"
          >
            ↷
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(-0.75)}
            aria-label="Perbesar zoom"
            title="Perbesar"
            className="h-8 w-8 rounded-xl bg-[#F2EFE7] hover:bg-[#DDF2EE] text-[16px] font-extrabold text-[#14302D] grid place-items-center"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(0.75)}
            aria-label="Perkecil zoom"
            title="Perkecil"
            className="h-8 w-8 rounded-xl bg-[#F2EFE7] hover:bg-[#DDF2EE] text-[16px] font-extrabold text-[#14302D] grid place-items-center"
          >
            −
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset sudut kamera"
            title="Reset sudut"
            className="h-8 w-8 rounded-xl bg-[#E7F7F4] hover:bg-[#197D70] hover:text-white text-[14px] font-bold text-[#197D70] grid place-items-center"
          >
            ⟲
          </button>
        </div>

        {/* Cheerful, Ultra-Simple Game Explanation Card for ANY Clicked 3D Object */}
        {selectedHotspot && (
          <div className="pointer-events-auto w-[315px] sm:w-[355px] max-h-[calc(100svh-280px)] overflow-y-auto overscroll-contain rounded-3xl bg-[#FFFDF7]/97 border-2 border-[#197D70] p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-[#E7F7F4] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#197D70]">
                  {selectedHotspot.categoryLabel}
                </span>
                <div className="mt-1 text-[16px] font-extrabold text-[#14302D] leading-snug">
                  {selectedHotspot.shortLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedHotspot(null);
                  onClearFocusedHotspot?.();
                }}
                aria-label="Tutup kartu info"
                className="min-h-[32px] min-w-[32px] rounded-xl bg-[#F2EFE7] hover:bg-[#EB5757] hover:text-white text-[#14302D] grid place-items-center shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 rounded-2xl bg-[#E7F7F4] border border-[#197D70]/25 px-3 py-2.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#197D70]">
                💡 INI APA?
              </div>
              <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[#14302D]">
                {selectedHotspot.mainFunction}
              </p>
            </div>

            <div className="mt-2.5 rounded-2xl bg-[#FFF4D6] border border-[#F2994A]/40 px-3 py-2.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#B85D00]">
                ⭐ GUNANYA BUAT APA?
              </div>
              <p className="mt-0.5 text-[12.5px] leading-snug text-[#3D2600]">
                {selectedHotspot.clientPitch}
              </p>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-[#35524E]">
              <strong className="text-[#14302D]">Cara kerja gampangnya:</strong>{" "}
              {selectedHotspot.plainDetail}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {selectedHotspot.id === "petambak_character" ? (
                <button
                  type="button"
                  onClick={handleToggleHat}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#F2994A] hover:bg-[#E08434] px-3.5 py-1.5 text-[12px] font-extrabold text-white shadow-sm"
                >
                  <span>🎩 Ganti Topi ({hatMode === "caping" ? "Peci" : "Caping"})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSelectScenario(selectedHotspot.relatedScenario)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#27AE60] hover:bg-[#219150] px-3.5 py-1.5 text-[12px] font-extrabold text-white shadow-sm"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mainkan Aksinya!</span>
                </button>
              )}
              {selectedHotspot.board === "corehub" && (
                <button
                  type="button"
                  onClick={() => setManualExplode((prev) => !prev)}
                  className="min-h-[38px] rounded-xl border-2 border-[#197D70]/35 bg-white px-3 py-1 text-[12px] font-bold text-[#14302D] hover:bg-[#E7F7F4]"
                >
                  {manualExplode ? "Tutup Kotak" : "Buka Isi Kotak"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Interactive "🧼 Bilas Sensor Sekarang!" Mini-Game Button when Sensor is Mossy */}
      {scenarioId === "mud_watchdog" && !mossCleaned && (
        <div className="absolute bottom-[148px] left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={handleCleanMoss}
            className="inline-flex items-center gap-2 rounded-full bg-[#27AE60] text-white border-2 border-white px-5 py-2.5 text-[13.5px] font-extrabold shadow-2xl hover:bg-[#219150] animate-bounce"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>🧼 Klik untuk Bilas Lumut Sensor Kolam 2!</span>
          </button>
        </div>
      )}

      {/* Proximity Action Button when Roblox Petambak walks onto a Station */}
      {nearbyStationPhase !== null && !selectedHotspot && !(scenarioId === "mud_watchdog" && !mossCleaned) && (
        <div className="absolute bottom-[148px] left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => handleJumpStation(nearbyStationPhase)}
            className="inline-flex items-center gap-2 rounded-full bg-[#FFE066] text-[#14302D] border-2 border-white px-4 py-1.5 text-[12.5px] font-extrabold shadow-xl hover:bg-[#FFD43B] transition-colors whitespace-nowrap"
          >
            <span>👀 Lihat Dekat: {ARCH_CHAPTERS[nearbyStationPhase].stationName}</span>
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FLOATING BOTTOM KIDS-GAME ACTION BAR + JOYSTICK + 3 SIMPLE GAUGES     */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 px-3 sm:px-5 pb-3">
        <div className="pointer-events-auto rounded-3xl bg-[#FFFDF7]/94 border-2 border-white/90 shadow-2xl backdrop-blur-md px-3.5 py-2.5 flex flex-col gap-2">
          {/* Row 1: Joystick + 6 Big Playful Interactive Game Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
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
                title="Geser tombol bulat untuk menggerakkan Petambak"
                className="relative h-12 w-12 shrink-0 rounded-full bg-[#E7F7F4] border-2 border-[#197D70] grid place-items-center select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
              >
                <div
                  className="h-5 w-5 rounded-full bg-[#197D70] shadow-md transition-transform duration-75"
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                />
              </div>
              <div className="hidden xl:block text-[11px] font-semibold leading-tight text-[#35524E] max-w-[185px]">
                {stageFocused
                  ? "W/A/S/D atau klik lantai untuk jalan · Klik benda 3D!"
                  : "Geser bola / klik lantai untuk jalan · Klik benda 3D!"}
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Tombol aksi permainan simulasi 3D BanyuWening"
            >
              {scenarioList.map((sc) => {
                const active = scenarioId === sc.id;
                const activeTone =
                  sc.tone === "waspada"
                    ? "bg-[#F2994A] text-white border-[#D97C2B]"
                    : sc.tone === "bahaya"
                    ? "bg-[#EB5757] text-white border-[#C93B3B]"
                    : sc.tone === "brand"
                    ? "bg-[#1B7CED] text-white border-[#125DB8]"
                    : "bg-[#27AE60] text-white border-[#1E874B]";
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleSelectScenario(sc.id)}
                    aria-pressed={active}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-[12px] font-extrabold border-2 transition-all shadow-xs ${
                      active
                        ? activeTone
                        : "bg-[#F4F2EA] text-[#14302D] border-[#14302D]/12 hover:bg-[#E7F7F4]"
                    }`}
                  >
                    <span aria-hidden="true">{sc.gameEmoji}</span>
                    <span>{sc.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: 3 Super-Simple Traffic-Light Status Pills + 1-Line Explanation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
            <div className="lg:col-span-5 grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="rounded-xl bg-[#F4F2EA] border border-[#14302D]/10 px-2.5 py-1.5">
                <div className="text-[9.5px] font-bold uppercase text-[#55645F]">⚡ Listrik</div>
                <div
                  className={`font-extrabold truncate ${
                    scenarioId === "power_outage" ? "text-[#C96B00]" : "text-[#1E874B]"
                  }`}
                >
                  {activeScenario.vbusVolt}
                </div>
              </div>

              <div className="rounded-xl bg-[#F4F2EA] border border-[#14302D]/10 px-2.5 py-1.5">
                <div className="text-[9.5px] font-bold uppercase text-[#55645F]">💧 Air Kolam</div>
                <div className="font-extrabold text-[#14302D] truncate">
                  pH {activeScenario.ph} · {activeScenario.tempC}
                </div>
              </div>

              <div className="rounded-xl bg-[#F4F2EA] border border-[#14302D]/10 px-2.5 py-1.5">
                <div className="text-[9.5px] font-bold uppercase text-[#55645F]">🐟 Ikan Lele</div>
                <div className="font-extrabold text-[#197D70] truncate">
                  {activeScenario.fishBehaviorText}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl bg-[#E7F7F4] border border-[#197D70]/25 px-3 py-1.5 text-[12px] leading-snug text-[#14302D]">
              <strong className="text-[#14534B] mr-1">Penjelasan Gampang:</strong>
              <span>{activeScenario.plainNarration}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
