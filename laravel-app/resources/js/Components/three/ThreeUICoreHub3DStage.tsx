import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  ChevronDown,
  CloudSun,
  FlaskConical,
  Layers,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Smartphone,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  ARCH_CHAPTERS,
  CAMERA_PRESETS,
  HARDWARE_HOTSPOTS,
  SIMULATION_SCENARIOS,
  computeMlPrediction,
  createDefaultPondsState,
  type ArchChapterSpec,
  type BubbleTargetType,
  type CameraFocusPresetId,
  type CoreHubPhase,
  type HardwareHotspotSpec,
  type PetambakAction,
  type PondSimState,
  type SimulationScenarioId,
  type TargetPondScope,
  type V2ScenarioId,
  type WaFlowStep,
} from "./banyuweningHardwareCatalog";
import {
  createContactShadowTexture,
  createPbrBoardwalkWood,
  createPbrConcrete,
  createPbrCoreHubPcb,
  createPbrCorrugatedRoof,
  createPbrFeedSack,
  createPbrMeadowGrass,
  createPbrPondSensorPcb,
  createPbrTarpaulin,
  disposePbrPack,
} from "./banyuweningPbrTextures";
import {
  buildDosingTanksStation,
  buildEnhancedFiveSensorsRig,
  buildFeedStorageStation,
  buildGensetBatteryUnit,
  buildPetambakProps,
  buildWeatherAndEffectPools,
  type DosingTankKey,
  type FiveSensorRig,
} from "./banyuweningSceneBuilders";
import {
  ContextualBubbleMenu,
  LcdZoomModal,
  PhoneNotificationMockup,
  ScenarioMiniLabDrawer,
} from "./ThreeUIScenarioOverlays";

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
  // Balanced, anti-glare natural sky dome IBL (no 5x overexposure!)
  const skyRoom = new THREE.Mesh(
    boxGeo,
    new THREE.MeshBasicMaterial({ color: 0x4b6c7a, side: THREE.BackSide })
  );
  skyRoom.scale.set(28, 22, 28);
  envScene.add(skyRoom);

  const panels: Array<[number, number, number, number, number, number, number, number]> = [
    [7, 10, 8, 8, 4.5, 0.2, 0.74, 0xffe9c8],
    [-9, 6, -6, 7, 4.0, 0.2, 0.56, 0x9bc4d4],
    [0, -9, 0, 16, 0.2, 16, 0.38, 0x3b5840],
    [7, 4, -8, 6, 3.0, 0.2, 0.48, 0xd4cfc2],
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
  const rt = pmrem.fromScene(envScene, 0.045);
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
 * Realistic 1024x1024 Tropical Rural Tambak Earth & Grass Embankment (Pematang) Texture.
 */
function createMeadowGrassTexture(THREE: any, maxAniso: number) {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#3E5B3A";
  ctx.fillRect(0, 0, S, S);

  // Natural soil & grass organic mottling (no neon toy lawn stripes!)
  for (let i = 0; i < 950; i++) {
    const gx = (i * 223 + (i % 7) * 41) % S;
    const gy = (i * 359 + (i % 11) * 29) % S;
    const rad = 18 + (i % 46);
    const col =
      i % 5 === 0
        ? "rgba(86, 72, 50, 0.16)"
        : i % 3 === 0
        ? "rgba(74, 108, 62, 0.20)"
        : "rgba(38, 62, 36, 0.18)";
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(gx, gy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine tropical grass tufts & compacted soil pebbles
  for (let i = 0; i < 620; i++) {
    const gx = (i * 197) % S;
    const gy = (i * 313) % S;
    ctx.fillStyle = i % 4 === 0 ? "rgba(116, 146, 86, 0.28)" : "rgba(34, 52, 30, 0.30)";
    ctx.fillRect(gx, gy, 3, 9);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Realistic 1024x1024 Weathered Concrete & Paving-Block Tambak Corridor Texture.
 */
function createHoneyBoardwalkTexture(THREE: any, maxAniso: number) {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#6B6F6B";
  ctx.fillRect(0, 0, S, S);

  // Subtle concrete aggregate & damp aquaculture floor variation
  for (let i = 0; i < 800; i++) {
    const x = (i * 173) % S;
    const y = (i * 281) % S;
    const r = 10 + (i % 34);
    ctx.fillStyle = i % 2 === 0 ? "rgba(92, 97, 92, 0.16)" : "rgba(58, 64, 59, 0.16)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Concrete slab expansion joints & paving blocks
  const cols = 8;
  const rows = 8;
  const cw = S / cols;
  const ch = S / rows;
  ctx.strokeStyle = "rgba(42, 47, 44, 0.55)";
  ctx.lineWidth = 4;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset;
      const by = r * ch;
      const shade = ((r * 13 + c * 7) % 14) - 7;
      ctx.fillStyle = `rgba(${104 + shade}, ${109 + shade}, ${104 + shade}, 0.35)`;
      ctx.fillRect(bx + 3, by + 3, cw - 6, ch - 6);
      ctx.strokeRect(bx, by, cw, ch);
    }
  }

  // Subtle moss/dampness tint along seams
  for (let i = 0; i < 240; i++) {
    const x = (i * 317) % S;
    const y = Math.floor((i * 193) % rows) * ch;
    ctx.fillStyle = "rgba(62, 86, 56, 0.18)";
    ctx.fillRect(x, y - 3, 28, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Galvanized Steel Wiremesh M8 Grid Texture (transparent cutout) for Round Catfish Ponds.
 */
function createWiremeshTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, S, S);

  const cells = 8;
  const step = S / cells;
  // Dark metallic shadow under wire
  ctx.strokeStyle = "#3E4A4D";
  ctx.lineWidth = 9;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, S);
    ctx.moveTo(0, p);
    ctx.lineTo(S, p);
    ctx.stroke();
  }
  // Galvanized zinc steel highlight on wire
  ctx.strokeStyle = "#B8C4C8";
  ctx.lineWidth = 5;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p - 1, 0);
    ctx.lineTo(p - 1, S);
    ctx.moveTo(0, p - 1);
    ctx.lineTo(S, p - 1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 1.4);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Authentic 70% Black Woven HDPE Paranet Shading Mesh Texture for Tambak Canopy.
 */
function createParanetTexture(THREE: any, maxAniso: number) {
  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, S, S);

  ctx.fillStyle = "rgba(18, 24, 24, 0.72)";
  for (let y = 0; y < S; y += 8) {
    ctx.fillRect(0, y, S, 4);
  }
  ctx.fillStyle = "rgba(26, 34, 34, 0.65)";
  for (let x = 0; x < S; x += 8) {
    ctx.fillRect(x, 0, 3, S);
  }
  // Subtle reinforcement seam stripe
  ctx.fillStyle = "rgba(12, 16, 16, 0.88)";
  ctx.fillRect(0, S * 0.48, S, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 10);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Corrugated Galvalume / Zinc Roof Sheet Texture for Rumah Jaga Tambak.
 */
function createCorrugatedRoofTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  const ribs = 24;
  const rw = S / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    const grad = ctx.createLinearGradient(x, 0, x + rw, 0);
    grad.addColorStop(0, "#4B5659");
    grad.addColorStop(0.35, "#839194");
    grad.addColorStop(0.55, "#6E7B7E");
    grad.addColorStop(1, "#3F494C");
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, rw + 1, S);
  }
  // Subtle horizontal overlap seam & weathered streaks
  ctx.fillStyle = "rgba(32, 38, 40, 0.35)";
  ctx.fillRect(0, S * 0.5, S, 4);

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
 * Natural Fissured Tropical Tree Bark Texture (512x512).
 */
function createTreeBarkTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#5A422D";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 220; i++) {
    const x = (i * 73) % S;
    const w = 4 + (i % 10);
    ctx.fillStyle = i % 3 === 0 ? "rgba(42, 28, 18, 0.42)" : "rgba(112, 86, 62, 0.25)";
    ctx.fillRect(x, 0, w, S);
  }
  for (let y = 0; y < S; y += 26) {
    ctx.fillStyle = "rgba(35, 24, 16, 0.22)";
    ctx.fillRect(0, y, S, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a gracefully arched, V-folded 3D tropical leaf/frond BufferGeometry
 * (used for realistic drooping Banana Fronds & Coconut Palm Fronds — zero flat plank boxes!).
 */
function createArchedLeafGeo(
  THREE: any,
  length: number,
  maxWidth: number,
  archHeight: number,
  droopEnd: number,
  segments = 10
) {
  const verts: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;
    // Graceful upward arch then natural gravity droop toward tip
    const y = Math.sin(t * Math.PI * 0.85) * archHeight - t * t * droopEnd;
    // Tapered organic leaf silhouette: narrow petiole base -> broad mid-blade -> pointed tip
    const widthEnv = t < 0.14 ? lerp(0.06, 0.55, t / 0.14) : Math.sin(Math.pow((t - 0.1) / 0.9, 0.72) * Math.PI);
    const halfW = Math.max(0.012, maxWidth * 0.5 * clamp(widthEnv, 0, 1));
    // Subtle V-fold along center midrib
    const vDrop = halfW * 0.18;
    verts.push(-halfW, y - vDrop, z); // left edge
    verts.push(0, y + 0.015, z); // center midrib
    verts.push(halfW, y - vDrop, z); // right edge
  }
  for (let i = 0; i < segments; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    // Left half blade
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    // Right half blade
    indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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

function createPetambakBadgeTexture(THREE: any) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#F4F1E8";
  ctx.fillRect(0, 0, 256, 144);
  ctx.fillStyle = "#166E63";
  ctx.fillRect(0, 0, 256, 46);
  ctx.strokeStyle = "#12524A";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 136);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BANYUWENING", 128, 31);
  ctx.fillStyle = "#14302D";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText("PETAMBAK", 128, 92);
  ctx.fillStyle = "#1D7E4E";
  ctx.font = "bold 17px sans-serif";
  ctx.fillText("4 KOLAM LELE", 128, 122);
  const tex = new THREE.CanvasTexture(canvas);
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
      const dorsalWeight = clamp((sinT + 0.42) / 1.42, 0, 1);
      // Authentic Indonesian Ikan Lele Sangkuriang / Dumbo mottled dark olive-slate skin
      const backR = lerp(0.08, 0.16, mottle);
      const backG = lerp(0.11, 0.19, mottle);
      const backB = lerp(0.11, 0.18, mottle);
      const bellyR = 0.64;
      const bellyG = 0.66;
      const bellyB = 0.60;
      const dBlend = Math.pow(dorsalWeight, 0.7);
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
  groundRing: any;
  textures: any[];
  x: number;
  z: number;
  rotY: number;
  walkCycle: number;
  jumpY: number;
  jumpVelY: number;
  landingSquash: number;
  wasAirborne: boolean;
  legLX: number;
  kneeLX: number;
  legRX: number;
  kneeRX: number;
  armLX: number;
  armLZ: number;
  elbowLX: number;
  armRX: number;
  armRZ: number;
  elbowRX: number;
  torsoPitch: number;
}

function createRobloxPetambakAvatar(
  THREE: any,
  maxAniso: number,
  onFaceLoaded?: () => void
): RobloxPetambakRig {
  const root = new THREE.Group();
  root.scale.setScalar(1.28);

  const capingTex = createCapingWeaveTexture(THREE, maxAniso);
  const vestTex = createPetambakVestTexture(THREE, maxAniso);
  const badgeTex = createPetambakBadgeTexture(THREE);
  const phoneTex = createPhoneScreenTexture(THREE);

  // Matched natural warm Indonesian skin tone (#cc9a7b) with low envMapIntensity so zero specular washout!
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xcc9a7b,
    roughness: 0.7,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xcc9a7b,
    roughness: 0.62,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const textures: any[] = [capingTex, vestTex, badgeTex, phoneTex];
  const loader = new THREE.TextureLoader();
  loader.load(
    "/pics/petambak-roblox-head.png",
    (loadedTex: any) => {
      loadedTex.anisotropy = Math.min(16, maxAniso || 1);
      loadedTex.minFilter = THREE.LinearMipmapLinearFilter;
      loadedTex.magFilter = THREE.LinearFilter;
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

  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1816, roughness: 0.82, envMapIntensity: 0.25 });
  const capingMat = new THREE.MeshStandardMaterial({
    color: 0xead8b0,
    map: capingTex,
    roughness: 0.74,
    metalness: 0.02,
    envMapIntensity: 0.3,
    side: THREE.DoubleSide,
  });
  const peciMat = new THREE.MeshStandardMaterial({
    color: 0x151619,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.22,
  });
  const rattanMat = new THREE.MeshStandardMaterial({ color: 0x7c5529, roughness: 0.75, envMapIntensity: 0.25 });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: vestTex,
    roughness: 0.58,
    metalness: 0.04,
    envMapIntensity: 0.3,
  });
  const vestSolidMat = new THREE.MeshStandardMaterial({ color: 0x187e71, roughness: 0.58, envMapIntensity: 0.3 });
  const pocketMat = new THREE.MeshStandardMaterial({ color: 0x125e54, roughness: 0.6, envMapIntensity: 0.28 });
  // Authentic Khaki Safari shirt under the BanyuWening field vest
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xcab892, roughness: 0.68, envMapIntensity: 0.25 });
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xd8e4e0, roughness: 0.86, envMapIntensity: 0.22 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263540, roughness: 0.74, envMapIntensity: 0.25 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.55, envMapIntensity: 0.3 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd9b348, metalness: 0.78, roughness: 0.25 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b2724, roughness: 0.4, metalness: 0.06, envMapIntensity: 0.35 });
  const bootStripeMat = new THREE.MeshStandardMaterial({ color: 0xe2b842, roughness: 0.45 });
  const bootSoleMat = new THREE.MeshStandardMaterial({ color: 0x101514, roughness: 0.75 });
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0x1e8a7e, roughness: 0.42, metalness: 0.06, envMapIntensity: 0.3 });
  const pelletFillMat = new THREE.MeshStandardMaterial({ color: 0x875428, roughness: 0.86 });
  const phoneBodyMat = new THREE.MeshStandardMaterial({ color: 0x141e1d, roughness: 0.28, metalness: 0.45 });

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

  // --- UPPER TORSO (CLEAN SAFARI SHIRT + BANYUWENING FIELD VEST + ID BADGE) ---
  const upperTorso = new THREE.Group();
  upperTorso.position.y = 0.055;
  lowerTorso.add(upperTorso);

  const chestMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.355, 0.29, 0.19, 0.03, 0.014), vestSolidMat);
  chestMesh.position.y = 0.145;
  chestMesh.castShadow = true;
  upperTorso.add(chestMesh);

  // Clean center Khaki Safari V-neck shirt placket & metallic vest zipper track
  const shirtPlacket = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.072, 0.115, 0.022, 0.008, 0.004), shirtMat);
  shirtPlacket.position.set(0, 0.242, 0.095);
  const vestZipper = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.195, 0.018), phoneBodyMat);
  vestZipper.position.set(0, 0.098, 0.099);
  const zipSlider = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.024), buckleMat);
  zipSlider.position.set(0, 0.188, 0.104);
  upperTorso.add(shirtPlacket, vestZipper, zipSlider);

  // Two clean symmetrical lower vest cargo pockets with buttoned flaps
  for (const px of [-0.095, 0.095]) {
    const pocket = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.095, 0.082, 0.028, 0.01, 0.006), pocketMat);
    pocket.position.set(px, 0.095, 0.1);
    const flap = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.1, 0.024, 0.032, 0.008, 0.005), vestSolidMat);
    flap.position.set(px, 0.132, 0.103);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8), buckleMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(px, 0.13, 0.12);
    upperTorso.add(pocket, flap, btn);
  }

  // Crisp BanyuWening Petambak ID Badge clipped cleanly on left chest (replaces glitchy overlapping towel/pen!)
  const badgeBack = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.086, 0.052, 0.012, 0.006, 0.002), phoneBodyMat);
  badgeBack.position.set(0.096, 0.215, 0.104);
  const badgeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.078, 0.044),
    new THREE.MeshBasicMaterial({ map: badgeTex })
  );
  badgeFace.position.set(0.096, 0.215, 0.112);
  upperTorso.add(badgeBack, badgeFace);

  // Clean Khaki Safari neck & folded shirt collar
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.055, 16), skinMat);
  neckMesh.position.y = 0.305;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.102, 0.038, 16), shirtMat);
  collar.position.y = 0.288;
  upperTorso.add(neckMesh, collar);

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

  // --- SCULPTED HIGH-RES ROUNDED-BLOCK 3D HEAD WITH PIXEL-LOCKED EXTRUDED FACIAL ANATOMY ---
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.31;
  upperTorso.add(headGroup);

  const headH = 0.278;
  const baseHeadR = 0.145;
  const ringCount = 72;
  const headPts: any[] = [];
  for (let k = 0; k <= ringCount; k++) {
    const t = k / ringCount;
    const y = t * headH;
    let r = baseHeadR;
    if (t < 0.16) {
      r = baseHeadR * Math.sin((t / 0.16) * (Math.PI / 2));
    } else if (t > 0.8) {
      r = baseHeadR * Math.cos(((t - 0.8) / 0.2) * (Math.PI / 2));
    } else {
      const midT = (t - 0.16) / 0.64;
      r = baseHeadR * (0.985 + 0.015 * Math.sin(midT * Math.PI));
    }
    headPts.push(new THREE.Vector2(Math.max(0, r), y));
  }

  // phiStart = Math.PI keeps LatheGeometry seam hidden at -Z (back of head under hair) -> zero face seam
  const radialSegs = 144;
  const headGeo = new THREE.LatheGeometry(headPts, radialSegs, Math.PI, Math.PI * 2);
  const posAttr = headGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  const ptsPerCol = headPts.length;

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const g2 = (u: number, v: number, u0: number, v0: number, su: number, sv: number) => {
    const du = (u - u0) / su;
    const dv = (v - v0) / sv;
    return Math.exp(-(du * du + dv * dv));
  };
  const segGroove = (
    u: number,
    v: number,
    u1: number,
    v1: number,
    u2: number,
    v2: number,
    widthU: number
  ) => {
    const vScale = 0.48;
    const du = u2 - u1;
    const dv = (v2 - v1) * vScale;
    const lenSq = du * du + dv * dv || 1e-6;
    const pu = u - u1;
    const pv = (v - v1) * vScale;
    const proj = clamp((pu * du + pv * dv) / lenSq, 0, 1);
    const cu = pu - du * proj;
    const cv = pv - dv * proj;
    return Math.exp(-(cu * cu + cv * cv) / (widthU * widthU));
  };

  for (let i = 0; i < posAttr.count; i++) {
    let vx = posAttr.getX(i);
    let vy = posAttr.getY(i);
    let vz = posAttr.getZ(i);
    const col = Math.floor(i / ptsPerCol);
    const u = col / radialSegs; // 0.5 dead-center at +Z, seamless 0..1 at -Z back
    const vNorm = clamp(vy / headH, 0, 1);

    // 1. Rounded-block Roblox skull & jawline silhouette (superellipse n=3.2)
    const lenXZ = Math.hypot(vx, vz);
    if (lenXZ > 0.0005) {
      const angle = Math.atan2(vx, vz); // 0 at +Z front
      const blockEnv = smoothstep(0.06, 0.2, vNorm) * (1 - smoothstep(0.78, 0.93, vNorm));
      const ca = Math.abs(Math.cos(angle));
      const sa = Math.abs(Math.sin(angle));
      const superR = 1.0 / Math.pow(Math.pow(ca, 3.2) + Math.pow(sa, 3.2), 1 / 3.2);
      const blockScale = lerp(1.0, superR * 0.985, blockEnv * 0.72);
      vx *= blockScale;
      vz *= blockScale;
    }

    // 2. Pixel-locked 3D facial extrusion & carving registered to /pics/petambak-roblox-head.png
    if (u > 0.31 && u < 0.69 && vNorm > 0.14 && vNorm < 0.86) {
      const uMask = 1 - smoothstep(0.135, 0.185, Math.abs(u - 0.5));
      const vMask = smoothstep(0.14, 0.2, vNorm) * (1 - smoothstep(0.79, 0.86, vNorm));
      const faceMask = uMask * vMask;

      if (faceMask > 0.001) {
        let dz = 0;
        let dy = 0;

        // Forehead block dome & vertical glabella frown crease
        dz += 0.007 * g2(u, vNorm, 0.5, 0.765, 0.085, 0.055);
        dz -= 0.0065 * g2(u, vNorm, 0.508, 0.735, 0.009, 0.042);

        // Arched supraorbital brow ridges (alis kiri & kanan)
        const leftBrowArch = 0.706 - 0.18 * Math.pow(u - 0.458, 2);
        const rightBrowArch = 0.696 - 0.18 * Math.pow(u - 0.55, 2);
        dz += 0.0125 * g2(u, vNorm, 0.452, leftBrowArch, 0.034, 0.017);
        dz += 0.0125 * g2(u, vNorm, 0.556, rightBrowArch, 0.034, 0.017);

        // Recessed eye sockets + 3D convex eyeballs/eyelids + under-eye bags
        dz -= 0.0135 * g2(u, vNorm, 0.455, 0.668, 0.028, 0.024);
        dz -= 0.0135 * g2(u, vNorm, 0.56, 0.656, 0.028, 0.024);
        dz += 0.0095 * g2(u, vNorm, 0.455, 0.668, 0.014, 0.011);
        dz += 0.0095 * g2(u, vNorm, 0.56, 0.656, 0.014, 0.011);
        dz += 0.0055 * g2(u, vNorm, 0.455, 0.634, 0.025, 0.011);
        dz += 0.0055 * g2(u, vNorm, 0.558, 0.624, 0.025, 0.011);

        // Prominent 3D extruded nose bridge, bulbous tip, flared nostril wings & recessed nostril cavities
        dz += 0.019 * g2(u, vNorm, 0.503, 0.595, 0.018, 0.068);
        const noseTipLobe = g2(u, vNorm, 0.501, 0.505, 0.024, 0.036);
        dz += 0.039 * noseTipLobe;
        dy -= 0.0055 * g2(u, vNorm, 0.501, 0.495, 0.024, 0.026);
        dz += 0.022 * g2(u, vNorm, 0.458, 0.494, 0.017, 0.022);
        dz += 0.022 * g2(u, vNorm, 0.541, 0.486, 0.017, 0.022);
        dz -= 0.0115 * g2(u, vNorm, 0.473, 0.472, 0.01, 0.011);
        dz -= 0.0115 * g2(u, vNorm, 0.526, 0.468, 0.01, 0.011);
        dz -= 0.007 * g2(u, vNorm, 0.5, 0.452, 0.032, 0.012);

        // Full malar cheekbones & diagonal nasolabial smile folds
        dz += 0.0165 * g2(u, vNorm, 0.412, 0.548, 0.038, 0.068);
        dz += 0.0165 * g2(u, vNorm, 0.59, 0.538, 0.038, 0.068);
        dz -= 0.0105 * segGroove(u, vNorm, 0.45, 0.495, 0.426, 0.375, 0.0105);
        dz -= 0.0105 * segGroove(u, vNorm, 0.547, 0.486, 0.568, 0.36, 0.0105);

        // Philtrum dimple, extruded Cupid's-bow upper lip, engraved mouth parting line & full lower lip
        dz -= 0.004 * g2(u, vNorm, 0.499, 0.426, 0.009, 0.018);
        dz += 0.0175 * g2(u, vNorm, 0.497, 0.392, 0.044, 0.016);
        dz +=
          0.0035 *
          (g2(u, vNorm, 0.485, 0.396, 0.012, 0.01) + g2(u, vNorm, 0.511, 0.396, 0.012, 0.01));

        const vMouth = 0.363 + 2.2 * Math.pow(u - 0.496, 2);
        const mouthCleft =
          Math.exp(-Math.pow((vNorm - vMouth) / 0.0085, 2)) *
          Math.exp(-Math.pow((u - 0.496) / 0.052, 4));
        dz -= 0.0145 * mouthCleft;
        dz -= 0.006 * g2(u, vNorm, 0.436, 0.375, 0.012, 0.012);
        dz -= 0.006 * g2(u, vNorm, 0.554, 0.361, 0.012, 0.012);

        dz += 0.0195 * g2(u, vNorm, 0.497, 0.336, 0.039, 0.017);
        dy -= 0.002 * g2(u, vNorm, 0.497, 0.33, 0.036, 0.012);

        // Labiomental chin crease, firm chin boss & blocky mandibular jaw corners
        dz -= 0.0095 * g2(u, vNorm, 0.5, 0.302, 0.036, 0.013);
        dz += 0.0175 * g2(u, vNorm, 0.497, 0.246, 0.038, 0.038);
        dz += 0.011 * g2(u, vNorm, 0.395, 0.265, 0.032, 0.048);
        dz += 0.011 * g2(u, vNorm, 0.605, 0.265, 0.032, 0.048);

        // Project primarily forward (+Z) with soft radial blending so features protrude cleanly in 3D profile
        const scaledDz = dz * faceMask;
        const curLenXZ = Math.hypot(vx, vz) || 1;
        vz += scaledDz * 0.82 + (vz / curLenXZ) * scaledDz * 0.18;
        vx += (vx / curLenXZ) * scaledDz * 0.18;
        vy += dy * faceMask;
      }
    }

    posAttr.setXYZ(i, vx, vy, vz);
    uvArr[i * 2] = u;
    uvArr[i * 2 + 1] = vNorm;
  }
  headGeo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  headGeo.computeVertexNormals();

  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Flush sculpted rounded 3D side ears matching warm skin tone
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), skinMat);
    ear.scale.set(0.55, 1.15, 0.85);
    ear.position.set(side * 0.144, 0.132, -0.012);
    headGroup.add(ear);
  }

  // Smooth wraparound sculpted dark hair cap (fits cleanly over rounded-block back cranium)
  const hairBackCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.153, 0.151, 0.168, 32, 1, false, Math.PI * 0.42, Math.PI * 1.16),
    hairMat
  );
  hairBackCap.position.set(0, 0.168, -0.004);
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.152, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), hairMat);
  hairCrown.scale.set(1.03, 0.66, 1.04);
  hairCrown.position.set(0, 0.214, -0.006);
  headGroup.add(hairBackCap, hairCrown);

  // Hat Option 1: Woven Bamboo Caping tilted back & castShadow=false so 100% of Prabowo's face is bright & shadow-free!
  const capingHatGroup = new THREE.Group();
  capingHatGroup.position.set(0, 0.256, -0.042);
  capingHatGroup.rotation.x = -0.34;
  const capingCone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.168, 32), capingMat);
  capingCone.position.y = 0.084;
  capingCone.castShadow = false;
  const capingApex = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.044, 0.03, 12), rattanMat);
  capingApex.position.y = 0.17;
  const capingOuterRim = new THREE.Mesh(new THREE.TorusGeometry(0.336, 0.013, 10, 32), rattanMat);
  capingOuterRim.rotation.x = Math.PI / 2;
  capingOuterRim.position.y = 0.002;
  const capingInnerBand = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.014, 8, 24), rattanMat);
  capingInnerBand.rotation.x = Math.PI / 2;
  capingInnerBand.position.y = -0.004;
  capingHatGroup.add(capingCone, capingApex, capingOuterRim, capingInnerBand);
  headGroup.add(capingHatGroup);

  // Hat Option 2: Iconic Black Velvet Peci Nasional sitting neatly above forehead
  const peciHatGroup = new THREE.Group();
  peciHatGroup.position.set(0, 0.254, -0.004);
  const peciBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.252, 0.148, 0.305, 0.072, 0.014), peciMat);
  peciBody.position.y = 0.056;
  peciBody.castShadow = false;
  const peciRim = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.26, 0.022, 0.312, 0.075, 0.006), peciMat);
  peciRim.position.y = -0.012;
  peciHatGroup.add(peciBody, peciRim);
  peciHatGroup.visible = false;
  headGroup.add(peciHatGroup);

  // Subtle player selection ring underneath Petambak
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.30, 32),
    new THREE.MeshBasicMaterial({
      color: 0xe6c35c,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.016;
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
    groundRing: ring,
    textures,
    x: 0.0,
    z: 1.48,
    rotY: 0.18,
    walkCycle: 0,
    jumpY: 0,
    jumpVelY: 0,
    landingSquash: 0,
    wasAirborne: false,
    legLX: 0,
    kneeLX: 0,
    legRX: 0,
    kneeRX: 0,
    armLX: 0,
    armLZ: 0,
    elbowLX: -0.18,
    armRX: -0.42,
    armRZ: 0,
    elbowRX: -0.48,
    torsoPitch: 0,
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
  const [lightingMode, setLightingMode] = useState<"comfort" | "daylight">("comfort");
  const [mossCleaned, setMossCleaned] = useState<boolean>(false);
  const [gameToast, setGameToast] = useState<string>(
    "Mode Malam Sejuk aktif · W/A/S/D jalan, Space loncat, scroll / cubit touchpad untuk zoom!"
  );
  const [showPins, setShowPins] = useState<boolean>(true);
  const [showGuideDrawer, setShowGuideDrawer] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isWorldEntered, setIsWorldEntered] = useState<boolean>(false);
  const isInteractive = isWorldEntered || isFullscreen;
  const [selectedHotspot, setSelectedHotspot] = useState<HardwareHotspotSpec | null>(null);
  const [hoveredHotspot, setHoveredHotspot] = useState<{
    id: string;
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const [nearbyStationPhase, setNearbyStationPhase] = useState<CoreHubPhase | null>(null);
  const [stageFocused, setStageFocused] = useState<boolean>(false);

  // Full 12-Scenario Interactive State (Per-Pond 5 Sensors, Bubble Menu, Offline UPS, OTA, ML)
  const [ponds, setPonds] = useState<PondSimState[]>(() => createDefaultPondsState());
  const [activePondIdx, setActivePondIdx] = useState<number>(0);
  const [bubbleTarget, setBubbleTarget] = useState<BubbleTargetType | null>(null);
  const [showMiniLab, setShowMiniLab] = useState<boolean>(false);
  const [showPhoneMockup, setShowPhoneMockup] = useState<boolean>(false);
  const [showLcdModal, setShowLcdModal] = useState<boolean>(false);
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [offlineLogsCount, setOfflineLogsCount] = useState<number>(0);
  const [lastSyncCount, setLastSyncCount] = useState<number>(0);
  const [alertAcknowledged, setAlertAcknowledged] = useState<boolean>(false);
  const [mlValidationCount, setMlValidationCount] = useState<number>(0);
  const [otaProgress, setOtaProgress] = useState<number | null>(null);
  const [petambakStatusText, setPetambakStatusText] = useState<string>("Petambak (Klik Aksi)");
  const [targetScope, setTargetScope] = useState<TargetPondScope>("all");
  const [activeV2Scenario, setActiveV2Scenario] = useState<V2ScenarioId | null>(null);
  const [waFlowStep, setWaFlowStep] = useState<WaFlowStep>("idle");
  const [gensetActive, setGensetActive] = useState<boolean>(false);

  const pondsRef = useRef<PondSimState[]>(ponds);
  const bubbleTargetRef = useRef<BubbleTargetType | null>(bubbleTarget);
  const xrayModeRef = useRef<boolean>(xrayMode);
  const offlineLogsRef = useRef<number>(offlineLogsCount);
  const otaProgressRef = useRef<number | null>(otaProgress);
  const gensetActiveRef = useRef<boolean>(gensetActive);
  const waTimersRef = useRef<number[]>([]);
  const bubbleDomRef = useRef<HTMLDivElement | null>(null);

  pondsRef.current = ponds;
  bubbleTargetRef.current = bubbleTarget;
  xrayModeRef.current = xrayMode;
  offlineLogsRef.current = offlineLogsCount;
  otaProgressRef.current = otaProgress;
  gensetActiveRef.current = gensetActive;

  const clearWaTimers = useCallback(() => {
    waTimersRef.current.forEach((id) => {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    waTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearWaTimers();
  }, [clearWaTimers]);

  // Petambak Action Queue State Machine (Feed Bucket, Flashlight LCD Check, Clean Moss, Remediate)
  const petambakActionRef = useRef<{
    active: PetambakAction | null;
    stage: "IDLE" | "WALK_STORAGE" | "SCOOP" | "WALK_TARGET" | "DO_ACTION" | "DONE";
    stageStartedAt: number;
    queueIdx: number;
    throwingPondIdx: number;
    autoSyncUntil: number;
    hardResetUntil: number;
  }>({
    active: null,
    stage: "IDLE",
    stageStartedAt: 0,
    queueIdx: 0,
    throwingPondIdx: -1,
    autoSyncUntil: 0,
    hardResetUntil: 0,
  });

  const mlState = useMemo(() => computeMlPrediction(ponds, mlValidationCount), [ponds, mlValidationCount]);

  const scenarioRef = useRef<SimulationScenarioId>(scenarioId);
  const presetRef = useRef<CameraFocusPresetId>(cameraPreset);
  const manualExplodeRef = useRef<boolean>(manualExplode);
  const hatModeRef = useRef<"caping" | "peci">(hatMode);
  const lightingModeRef = useRef<"comfort" | "daylight">(lightingMode);
  const mossCleanedRef = useRef<boolean>(mossCleaned);
  const showPinsRef = useRef<boolean>(showPins);
  const isInteractiveRef = useRef<boolean>(isInteractive);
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
  lightingModeRef.current = lightingMode;
  mossCleanedRef.current = mossCleaned;
  showPinsRef.current = showPins;
  isInteractiveRef.current = isInteractive;

  const petambakControlRef = useRef({
    targetX: 0.0,
    targetZ: 1.48,
    autoWalk: false,
    keys: { w: false, a: false, s: false, d: false, shift: false },
    jumpQueuedUntil: 0,
    joyX: 0,
    joyY: 0,
    joyActive: false,
  });

  const hadNativeFsRef = useRef<boolean>(false);

  const orbitRef = useRef({
    targetYaw: CAMERA_PRESETS.petambak_arena.yaw,
    targetPitch: CAMERA_PRESETS.petambak_arena.pitch,
    targetDist: CAMERA_PRESETS.petambak_arena.dist,
    yaw: CAMERA_PRESETS.petambak_arena.yaw,
    pitch: CAMERA_PRESETS.petambak_arena.pitch,
    dist: CAMERA_PRESETS.petambak_arena.dist,
    lookX: 0,
    lookY: 0.28,
    lookZ: 1.35,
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

  // Multi-touch 2-finger pinch tracking for touchscreens & touch-enabled laptops
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef({ active: false, lastSpan: 0 });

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
    // Unrestricted full-world exploration across the entire 90x90m tambak landscape!
    const cx = clamp(tx, -43.0, 43.0);
    const cz = clamp(tz, -43.0, 43.0);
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

  // Offline LittleFS log accumulator while PLN Power Outage is active
  useEffect(() => {
    if (scenarioId !== "power_outage") return undefined;
    setOfflineLogsCount((c) => (c === 0 ? 1 : c));
    const iv = window.setInterval(() => {
      setOfflineLogsCount((c) => c + 1);
    }, 2200);
    return () => window.clearInterval(iv);
  }, [scenarioId]);

  const handleUpdatePond = useCallback((idx: number, patch: Partial<PondSimState>) => {
    setAlertAcknowledged(false);
    setPonds((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        const next: PondSimState = { ...p, ...patch };
        if (next.controlMode === "AUTO") {
          if (next.waterLevel === "SURUT") {
            next.pumpOn = false;
            next.aeratorOn = true;
          } else if (next.ph < 6.0 || next.ph > 8.8 || next.turbidityNtu > 85 || next.tdsPpm > 600) {
            next.aeratorOn = true;
            next.pumpOn = true;
          } else if (next.tempC > 32.5) {
            next.aeratorOn = true;
          } else if (!next.mossy) {
            next.pumpOn = false;
          }
        }
        return next;
      })
    );
    setShowPhoneMockup(true);
  }, []);

  const handleFeedPonds = useCallback(
    (pondIndices: number[]) => {
      if (pondIndices.length === 0) return;
      manualOverrideUntilRef.current = performance.now() + 6000;
      setScenarioId("manual_feeding");
      setActivePondIdx(pondIndices[0]);
      petambakActionRef.current = {
        ...petambakActionRef.current,
        active: { type: "FEED_PONDS", pondIndices },
        stage: "WALK_STORAGE",
        stageStartedAt: performance.now(),
        queueIdx: 0,
        throwingPondIdx: -1,
      };
      walkPetambakTo(3.35, -0.82, false);
      setPetambakStatusText("🚶 Menuju Tong Pakan...");
      setGameToast(
        pondIndices.length > 1
          ? "🐟 Petambak berjalan ke Tong Pakan untuk memberi makan semua 4 kolam!"
          : `🐟 Petambak berjalan ke Tong Pakan untuk memberi makan Kolam ${pondIndices[0] + 1}!`
      );
      if (presetRef.current === "petambak_closeup") applyCameraPreset("petambak_arena");
    },
    [applyCameraPreset, walkPetambakTo]
  );

  const handleToggleAerator = useCallback((idx: number) => {
    setPonds((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, aeratorOn: !p.aeratorOn, controlMode: "MANUAL" } : p
      )
    );
    setGameToast(`🫧 Aerator Kolam ${idx + 1} diubah (MODE MANUAL).`);
  }, []);

  const handleTogglePump = useCallback((idx: number) => {
    setPonds((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        if (p.waterLevel === "SURUT" && !p.pumpOn) {
          setGameToast("🛡️ Proteksi Anti Dry-Run: Pompa Kolam tidak bisa dinyalakan saat air SURUT!");
          return p;
        }
        setGameToast(`💧 Pompa Sirkulasi Kolam ${idx + 1} ${!p.pumpOn ? "ON" : "OFF"} (MODE MANUAL).`);
        return { ...p, pumpOn: !p.pumpOn, controlMode: "MANUAL" };
      })
    );
  }, []);

  const handlePetambakCheckLcd = useCallback(() => {
    manualOverrideUntilRef.current = performance.now() + 5000;
    petambakActionRef.current = {
      ...petambakActionRef.current,
      active: { type: "CHECK_LCD_OFFLINE" },
      stage: "WALK_TARGET",
      stageStartedAt: performance.now(),
      queueIdx: 0,
      throwingPondIdx: -1,
    };
    walkPetambakTo(-0.35, 1.05, false);
    setPetambakStatusText("🔦 Membawa senter cek LCD CoreHub...");
    setGameToast("🔦 Petambak menyalakan senter & berjalan ke Box IP65 CoreHub untuk mengecek layar LCD lokal!");
    applyCameraPreset("corehub_pcb");
  }, [applyCameraPreset, walkPetambakTo]);

  const handleHardReset = useCallback(() => {
    petambakActionRef.current.hardResetUntil = performance.now() + 1500;
    setManualExplode(true);
    applyCameraPreset("corehub_pcb");
    setGameToast("🔄 Tombol Hard Reset SW1 ditekan! ESP32 reboot & 8 Relay Shift Register diamankan OFF.");
  }, [applyCameraPreset]);

  const handleStartOta = useCallback(() => {
    if (scenarioRef.current === "power_outage") {
      setGameToast("⚠️ Tidak bisa OTA saat listrik/internet offline. Hidupkan PLN dulu!");
      return;
    }
    setScenarioId("ota_update");
    setManualExplode(true);
    applyCameraPreset("corehub_pcb");
    setOtaProgress(0);
    setGameToast("☁️ Mengirim paket Firmware Dual-OTA Wi-Fi dari Cloud ke antena ESP32 CoreHub...");
    let pct = 0;
    const iv = window.setInterval(() => {
      pct += 10;
      if (pct >= 100) {
        window.clearInterval(iv);
        setOtaProgress(100);
        setGameToast("✅ Firmware OTA selesai (100%)! ESP32 reboot mulus tanpa cabut kabel alat.");
        window.setTimeout(() => setOtaProgress(null), 1800);
      } else {
        setOtaProgress(pct);
      }
    }, 260);
  }, [applyCameraPreset]);

  const handleTogglePowerOutage = useCallback(() => {
    if (scenarioRef.current === "power_outage") {
      const synced = Math.max(1, offlineLogsRef.current);
      setLastSyncCount(synced);
      setOfflineLogsCount(0);
      petambakActionRef.current.autoSyncUntil = performance.now() + 3000;
      setScenarioId("normal");
      setShowPhoneMockup(true);
      setPetambakStatusText("Petambak (Klik Aksi)");
      setGameToast(`☀️ Listrik PLN & Wi-Fi pulih! Auto-Sync mengirim ${synced} data LittleFS ke Cloud & WA/Telegram!`);
      applyCameraPreset("petambak_arena");
    } else {
      setLastSyncCount(0);
      setScenarioId("power_outage");
      setManualExplode(true);
      setShowPhoneMockup(true);
      setPetambakStatusText("⚡ Mati Lampu! Klik Cek LCD");
      setGameToast(SIMULATION_SCENARIOS.power_outage.gameToast);
      applyCameraPreset("ups_power");
    }
  }, [applyCameraPreset]);

  const handleTriggerV2Scenario = useCallback(
    (sid: V2ScenarioId, scope: TargetPondScope) => {
      clearWaTimers();
      manualOverrideUntilRef.current = performance.now() + 4500;
      const targetIndices = scope === "all" ? [0, 1, 2, 3] : [scope];
      const targetLabel = scope === "all" ? "Semua Kolam (1–4)" : `Kolam ${scope + 1}`;

      setTargetScope(scope);
      setActiveV2Scenario(sid);
      setWaFlowStep("alert");
      setShowPhoneMockup(true);
      setSelectedHotspot(null);
      setAlertAcknowledged(false);
      setMossCleaned(false);
      setScenarioId(sid);
      onScenarioChange?.(sid);

      if (sid === "power_outage") {
        setGensetActive(false);
        setLastSyncCount(0);
        setPetambakStatusText("⚡ Mati Lampu! Klik Hidupkan Genset");
        setGameToast("⚡ PLN padam! Sinyal terputus — klik Action Button di kanan HP untuk hidupkan Genset/Baterai.");
        applyCameraPreset("petambak_arena");
        return;
      }

      setPonds((prev) =>
        prev.map((p, idx) => {
          if (!targetIndices.includes(idx)) return p;
          if (sid === "ph_acid") return { ...p, ph: 5.5, dosingMode: "none", aeratorCount: 1, aeratorSpeed: 1 };
          if (sid === "ph_alkaline") return { ...p, ph: 9.2, dosingMode: "none", aeratorCount: 1, aeratorSpeed: 1 };
          if (sid === "temp_hot") return { ...p, tempC: 34.4, aeratorOn: true, aeratorCount: 1, aeratorSpeed: 1 };
          if (sid === "temp_cold") return { ...p, tempC: 22.0, aeratorOn: true, aeratorCount: 1, aeratorSpeed: 1 };
          if (sid === "turbid_dirty") return { ...p, turbidityNtu: 145, tdsPpm: 760, dosingMode: "none" };
          if (sid === "water_low") return { ...p, waterLevel: "SURUT", pumpOn: false, pumpFilling: false };
          if (sid === "mud_watchdog") return { ...p, mossy: true, pumpOn: false };
          return p;
        })
      );

      setPetambakStatusText(`⚠️ ${SIMULATION_SCENARIOS[sid].shortLabel} (${targetLabel})`);
      setGameToast(`⚠️ Simulasi ${SIMULATION_SCENARIOS[sid].shortLabel} aktif di ${targetLabel}! Klik Action Button di kanan HP WA.`);
      applyCameraPreset("petambak_arena");
    },
    [applyCameraPreset, clearWaTimers, onScenarioChange]
  );

  const handleSelectScenario = useCallback(
    (id: SimulationScenarioId, targetPondIdx?: number) => {
      if (
        id === "ph_acid" ||
        id === "ph_alkaline" ||
        id === "temp_hot" ||
        id === "temp_cold" ||
        id === "turbid_dirty" ||
        id === "water_low" ||
        id === "mud_watchdog" ||
        id === "power_outage"
      ) {
        const scope: TargetPondScope =
          targetPondIdx !== undefined ? (targetPondIdx as 0 | 1 | 2 | 3) : targetScope;
        handleTriggerV2Scenario(id, scope);
        return;
      }
      const pIdx = targetPondIdx ?? activePondIdx;
      manualOverrideUntilRef.current = performance.now() + 3500;
      const sc = SIMULATION_SCENARIOS[id];
      setScenarioId(id);
      setMossCleaned(false);
      setAlertAcknowledged(false);
      setGameToast(sc.gameToast);
      onScenarioChange?.(id);

      if (id === "manual_feeding") {
        const pondIndices =
          targetPondIdx !== undefined
            ? [targetPondIdx]
            : targetScope === "all"
            ? [0, 1, 2, 3]
            : [targetScope];
        handleFeedPonds(pondIndices);
        return;
      }
      if (id === "ota_update") {
        handleStartOta();
        return;
      }
      setPetambakStatusText("Petambak (Klik Aksi)");

      if (id === "normal") {
        clearWaTimers();
        setActiveV2Scenario(null);
        setWaFlowStep("idle");
        setPonds(createDefaultPondsState());
        setXrayMode(false);
        setManualExplode(false);
      } else if (id === "tds_pulse") {
        setXrayMode(true);
      }

      applyCameraPreset(sc.recommendedPreset);
      walkPetambakTo(sc.petambakTarget[0], sc.petambakTarget[1]);
      setManualExplode(id === "tds_pulse");
    },
    [activePondIdx, applyCameraPreset, clearWaTimers, handleFeedPonds, handleStartOta, handleTriggerV2Scenario, onScenarioChange, targetScope, walkPetambakTo]
  );

  const handleExecuteWaAction = useCallback(() => {
    if (!activeV2Scenario || waFlowStep !== "alert") return;
    clearWaTimers();
    const sid = activeV2Scenario;
    const scope = targetScope;
    const targetIndices = scope === "all" ? [0, 1, 2, 3] : [scope];
    const targetLabel = scope === "all" ? "Semua Kolam (1–4)" : `Kolam ${scope + 1}`;

    setWaFlowStep("typing");

    const t1 = window.setTimeout(() => {
      setWaFlowStep("sent");
    }, 1200);
    waTimersRef.current.push(t1);

    const t2 = window.setTimeout(() => {
      setWaFlowStep("executing");

      if (sid === "ph_acid" || sid === "ph_alkaline" || sid === "turbid_dirty") {
        const mode = sid === "ph_acid" ? "ph_up" : sid === "ph_alkaline" ? "ph_down" : "molasses";
        setPonds((prev) =>
          prev.map((p, idx) => (targetIndices.includes(idx) ? { ...p, dosingMode: mode } : p))
        );
        let step = 0;
        const steps = 16;
        const iv = window.setInterval(() => {
          step += 1;
          const frac = Math.min(1, step / steps);
          setPonds((prev) =>
            prev.map((p, idx) => {
              if (!targetIndices.includes(idx)) return p;
              if (sid === "ph_acid") return { ...p, ph: lerp(5.5, 7.2, frac) };
              if (sid === "ph_alkaline") return { ...p, ph: lerp(9.2, 7.2, frac) };
              return { ...p, turbidityNtu: lerp(145, 18, frac), tdsPpm: lerp(760, 285, frac) };
            })
          );
          if (step >= steps) {
            window.clearInterval(iv);
            setPonds((prev) =>
              prev.map((p, idx) => (targetIndices.includes(idx) ? { ...p, dosingMode: "none" } : p))
            );
            setScenarioId("normal");
            setWaFlowStep("resolved");
            setPetambakStatusText("Petambak (Klik Aksi)");
            setGameToast(`✅ ${targetLabel} kembali normal setelah dosing otomatis!`);
          }
        }, 200);
        waTimersRef.current.push(iv);
      } else if (sid === "temp_hot" || sid === "temp_cold") {
        setPonds((prev) =>
          prev.map((p, idx) =>
            targetIndices.includes(idx)
              ? { ...p, aeratorOn: true, aeratorCount: 2, aeratorSpeed: 2.4 }
              : p
          )
        );
        let step = 0;
        const steps = 16;
        const startTemp = sid === "temp_hot" ? 34.4 : 22.0;
        const iv = window.setInterval(() => {
          step += 1;
          const frac = Math.min(1, step / steps);
          setPonds((prev) =>
            prev.map((p, idx) =>
              targetIndices.includes(idx) ? { ...p, tempC: lerp(startTemp, 28.3, frac) } : p
            )
          );
          if (step >= steps) {
            window.clearInterval(iv);
            setScenarioId("normal");
            setWaFlowStep("resolved");
            setPetambakStatusText("Petambak (Klik Aksi)");
            setGameToast(`✅ 2 Aerator aktif kencang di ${targetLabel}, suhu kembali stabil!`);
            const tCoolDown = window.setTimeout(() => {
              setPonds((prev) =>
                prev.map((p, idx) =>
                  targetIndices.includes(idx)
                    ? { ...p, aeratorCount: 1, aeratorSpeed: 1 }
                    : p
                )
              );
            }, 1400);
            waTimersRef.current.push(tCoolDown);
          }
        }, 210);
        waTimersRef.current.push(iv);
      } else if (sid === "water_low") {
        setPonds((prev) =>
          prev.map((p, idx) =>
            targetIndices.includes(idx) ? { ...p, pumpOn: true, pumpFilling: true } : p
          )
        );
        const tRise = window.setTimeout(() => {
          setPonds((prev) =>
            prev.map((p, idx) =>
              targetIndices.includes(idx) ? { ...p, waterLevel: "NORMAL" } : p
            )
          );
        }, 1100);
        const tDone = window.setTimeout(() => {
          setPonds((prev) =>
            prev.map((p, idx) =>
              targetIndices.includes(idx) ? { ...p, pumpFilling: false, pumpOn: false } : p
            )
          );
          setScenarioId("normal");
          setWaFlowStep("resolved");
          setPetambakStatusText("Petambak (Klik Aksi)");
          setGameToast(`✅ Pompa air selesai mengisi ${targetLabel}! Ketinggian air kembali normal.`);
        }, 3200);
        waTimersRef.current.push(tRise, tDone);
      } else if (sid === "mud_watchdog") {
        const firstIdx = targetIndices[0] ?? 0;
        const pondWalkPts: Array<[number, number]> = [
          [-3.85, 1.35],
          [-1.32, 2.05],
          [1.32, 2.05],
          [3.85, 1.35],
        ];
        petambakActionRef.current = {
          ...petambakActionRef.current,
          active: { type: "CLEAN_MOSS", pondIndices: targetIndices },
          stage: "WALK_TARGET",
          stageStartedAt: performance.now(),
          queueIdx: 0,
          throwingPondIdx: -1,
        };
        const [wx, wz] = pondWalkPts[firstIdx] ?? [-1.32, 2.05];
        walkPetambakTo(wx, wz, false);
        setPetambakStatusText(`🧽 Mamang menuju Sensor Kolam ${firstIdx + 1}...`);
        applyCameraPreset("petambak_arena");
      } else if (sid === "power_outage") {
        petambakActionRef.current = {
          ...petambakActionRef.current,
          active: { type: "START_GENSET" },
          stage: "WALK_TARGET",
          stageStartedAt: performance.now(),
          queueIdx: 0,
          throwingPondIdx: -1,
        };
        walkPetambakTo(-1.68, 0.35, false);
        setPetambakStatusText("🔋 Mamang menuju Genset / Baterai...");
        applyCameraPreset("petambak_arena");
      }
    }, 1700);
    waTimersRef.current.push(t2);
  }, [activeV2Scenario, applyCameraPreset, clearWaTimers, targetScope, waFlowStep, walkPetambakTo]);

  const handleCleanMoss = useCallback(() => {
    setMossCleaned(true);
    setPonds((prev) => prev.map((p, i) => (i === 1 ? { ...p, mossy: false, sparkleUntil: performance.now() + 2200 } : p)));
    petambakActionRef.current = {
      ...petambakActionRef.current,
      active: { type: "CLEAN_MOSS", pondIndices: [1] },
      stage: "WALK_TARGET",
      stageStartedAt: performance.now(),
      queueIdx: 0,
      throwingPondIdx: -1,
    };
    walkPetambakTo(-1.05, 2.25);
    setPetambakStatusText("🧼 Membilas Sensor Kolam 2...");
    actionAnimRef.current.waveUntil = performance.now() + 1800;
    actionAnimRef.current.splashUntil = performance.now() + 2200;
    setGameToast("🧼 Hebat! Petambak membilas lumut di Kolam 2. Sensor kembali bersih!");
  }, [walkPetambakTo]);

  const handleAcknowledgeAlert = useCallback(() => {
    const idx = mlState.triggeredPondIdx;
    setAlertAcknowledged(true);
    petambakActionRef.current = {
      ...petambakActionRef.current,
      active: { type: "REMEDIATE_POND", pondIdx: idx, label: `Menangani Kolam ${idx + 1}` },
      stage: "WALK_TARGET",
      stageStartedAt: performance.now(),
      queueIdx: 0,
      throwingPondIdx: -1,
    };
    const px = [-3.85, -1.32, 1.32, 3.85][idx] ?? -1.32;
    const pz = idx === 0 || idx === 3 ? 1.55 : 2.15;
    walkPetambakTo(px, pz, false);
    setPetambakStatusText(`🔧 Menangani Kolam ${idx + 1}...`);
    setGameToast(`✅ Alert di-Acknowledge! Petambak menuju Kolam ${idx + 1} untuk menormalkan air.`);
  }, [mlState.triggeredPondIdx, walkPetambakTo]);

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
    orbitRef.current.targetDist = clamp(orbitRef.current.targetDist + deltaDist, 1.15, 28.0);
    renderOnceRef.current?.();
  }, []);

  const handleToggleLighting = useCallback(() => {
    setLightingMode((prev) => {
      const next = prev === "comfort" ? "daylight" : "comfort";
      setGameToast(
        next === "comfort"
          ? "Mode Malam Sejuk aktif — pencahayaan lembut ramah tema gelap, anti-silau."
          : "Mode Pagi Sejuk aktif — cahaya pagi natural seimbang tanpa silau."
      );
      return next;
    });
  }, []);

  const triggerJump = useCallback(() => {
    if (!isInteractiveRef.current) return;
    petambakControlRef.current.jumpQueuedUntil = performance.now() + 160;
    renderOnceRef.current?.();
  }, []);

  const handleEnterWorld = useCallback(() => {
    setIsWorldEntered(true);
    setIsFullscreen(true);
    document.body.style.overflow = "hidden";
    setGameToast("Mode Malam Sejuk · Jelajahi tambak, tekan Space / Loncat, atau klik alat 3D!");
    const el = stageContainerRef.current;
    if (el && typeof el.requestFullscreen === "function" && document.fullscreenElement !== el) {
      el.requestFullscreen()
        .then(() => {
          hadNativeFsRef.current = true;
          el.focus({ preventScroll: true });
        })
        .catch(() => {
          hadNativeFsRef.current = false;
          el.focus({ preventScroll: true });
        });
    } else {
      setTimeout(() => {
        el?.focus({ preventScroll: true });
      }, 30);
    }
  }, []);

  const handleExitWorld = useCallback(() => {
    setIsWorldEntered(false);
    setIsFullscreen(false);
    setSelectedHotspot(null);
    setShowGuideDrawer(false);
    document.body.style.overflow = "";
    petambakControlRef.current.keys = { w: false, a: false, s: false, d: false, shift: false };
    petambakControlRef.current.joyActive = false;
    petambakControlRef.current.joyX = 0;
    petambakControlRef.current.joyY = 0;
    hadNativeFsRef.current = false;
    if (document.fullscreenElement === stageContainerRef.current) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const inFs = document.fullscreenElement === stageContainerRef.current;
      if (inFs) {
        hadNativeFsRef.current = true;
        setIsFullscreen(true);
        setIsWorldEntered(true);
      } else if (hadNativeFsRef.current) {
        // User exited native browser fullscreen via Esc -> exit interactive 3D world cleanly!
        hadNativeFsRef.current = false;
        setIsFullscreen(false);
        setIsWorldEntered(false);
        setSelectedHotspot(null);
        setShowGuideDrawer(false);
        document.body.style.overflow = "";
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.body.style.overflow = "";
    };
  }, []);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isInteractiveRef.current) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    setStageFocused(true);
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStateRef.current.active = true;
      pinchStateRef.current.lastSpan = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      dragStateRef.current.dragging = false;
      setIsDragging(false);
      return;
    }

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
    if (!isInteractiveRef.current) return;
    if (activePointersRef.current.has(event.pointerId)) {
      activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    // 2-finger touchscreen / touch-laptop pinch-to-zoom
    if (activePointersRef.current.size >= 2 && pinchStateRef.current.active) {
      const pts = Array.from(activePointersRef.current.values());
      const span = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (span > 8 && pinchStateRef.current.lastSpan > 8) {
        const ratio = pinchStateRef.current.lastSpan / span;
        orbitRef.current.targetDist = clamp(orbitRef.current.targetDist * ratio, 1.15, 28.0);
        renderOnceRef.current?.();
      }
      pinchStateRef.current.lastSpan = span;
      setHoveredHotspot(null);
      return;
    }

    if (dragStateRef.current.dragging) {
      const dx = event.clientX - dragStateRef.current.lastX;
      const dy = event.clientY - dragStateRef.current.lastY;
      dragStateRef.current.lastX = event.clientX;
      dragStateRef.current.lastY = event.clientY;
      dragStateRef.current.movedDist += Math.hypot(dx, dy);
      if (dragStateRef.current.movedDist > 4) {
        orbitRef.current.targetYaw -= dx * 0.008;
        orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch + dy * 0.006, 0.06, 1.32);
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
      if (hit.hotspotId && hit.hotspotId !== "__walkway__" && hostRef.current) {
        const rect = hostRef.current.getBoundingClientRect();
        let label: string | null = null;
        if (hit.hotspotId.startsWith("pond_")) {
          label = `🐟 Kolam Lele ${hit.hotspotId.slice(5)} (Klik Buka Menu Bubble)`;
        } else if (hit.hotspotId.startsWith("pondsensor_pcb_")) {
          label = `🔬 PCB PondSensor Kolam ${hit.hotspotId.split("_pcb_")[1]} (Klik X-Ray)`;
        } else {
          const hs = HARDWARE_HOTSPOTS.find((h) => h.id === hit.hotspotId);
          if (hs) label = hs.shortLabel;
        }
        if (label) {
          raycastRef.current.setHighlight(hit.hotspotId);
          setHoveredHotspot({
            id: hit.hotspotId,
            label,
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
      activePointersRef.current.delete(event.pointerId);
      if (activePointersRef.current.size < 2 && pinchStateRef.current.active) {
        pinchStateRef.current.active = false;
        pinchStateRef.current.lastSpan = 0;
        dragStateRef.current.dragging = false;
        setIsDragging(false);
        return;
      }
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
          setBubbleTarget(null);
          walkPetambakTo(hit.point.x, hit.point.z, true);
          if (presetRef.current === "petambak_closeup") {
            applyCameraPreset("petambak_arena");
          }
        } else if (hit.hotspotId) {
          const hid = hit.hotspotId;
          if (hid.startsWith("pond_")) {
            const pIdx = Math.max(0, Math.min(3, parseInt(hid.slice(5), 10) - 1));
            setActivePondIdx(pIdx);
            setBubbleTarget({ kind: "pond", pondIdx: pIdx });
          } else if (hid === "feed_storage_station") {
            setBubbleTarget({ kind: "feed_storage" });
          } else if (hid.startsWith("pondsensor_pcb")) {
            const pIdx = hid.includes("_pcb_") ? Math.max(0, Math.min(3, parseInt(hid.split("_pcb_")[1], 10) - 1)) : 0;
            setBubbleTarget({ kind: "pondsensor", pondIdx: pIdx });
          } else if (hid === "box_ip65" || hid === "u6_rtc_lcd" || hid === "u1_esp32" || hid === "u5_u10_relays") {
            setBubbleTarget({ kind: "corehub" });
          } else if (hid === "pln_power_in" || hid === "ups_oring") {
            setBubbleTarget({ kind: "pln_pole" });
          } else if (hid === "petambak_character") {
            setBubbleTarget({ kind: "petambak" });
          } else {
            const hs = HARDWARE_HOTSPOTS.find((h) => h.id === hid);
            if (hs) handleSelectHotspot(hs);
          }
        }
      }
    },
    [applyCameraPreset, handleSelectHotspot, walkPetambakTo]
  );

  // Native { passive: false } wheel + Safari trackpad gesture listeners for smooth Mouse Scroll & Touchpad Pinch Zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const onWheel = (e: WheelEvent) => {
      // Scroll-safe rule: when outside interactive world mode, NEVER hijack website scrolling!
      if (!isInteractiveRef.current) return;
      const modeScale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 320 : 1;
      const dy = e.deltaY * modeScale;
      if (Math.abs(dy) < 0.01) return;

      // Touchpad pinch gesture on Windows/macOS Chrome/Edge/Firefox fires wheel with ctrlKey === true
      if (e.ctrlKey) {
        e.preventDefault();
        e.stopPropagation();
        const factor = Math.exp(clamp(dy, -140, 140) * 0.0095);
        orbitRef.current.targetDist = clamp(orbitRef.current.targetDist * factor, 1.15, 28.0);
        renderOnceRef.current?.();
        return;
      }

      // Mouse scroll wheel zoom directly on 3D canvas inside interactive world mode
      e.preventDefault();
      e.stopPropagation();
      const factor = Math.exp(clamp(dy, -240, 240) * 0.00125);
      orbitRef.current.targetDist = clamp(orbitRef.current.targetDist * factor, 1.15, 28.0);
      renderOnceRef.current?.();
    };

    let gestureBaseDist = orbitRef.current.targetDist;
    const onGestureStart = (e: Event) => {
      if (!isInteractiveRef.current) return;
      e.preventDefault();
      gestureBaseDist = orbitRef.current.targetDist;
    };
    const onGestureChange = (e: Event) => {
      if (!isInteractiveRef.current) return;
      e.preventDefault();
      const scale = (e as any).scale;
      if (typeof scale === "number" && scale > 0.05) {
        orbitRef.current.targetDist = clamp(gestureBaseDist / scale, 1.15, 28.0);
        renderOnceRef.current?.();
      }
    };

    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("gesturestart", onGestureStart, { passive: false });
    canvas.addEventListener("gesturechange", onGestureChange, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("gesturestart", onGestureStart);
      canvas.removeEventListener("gesturechange", onGestureChange);
    };
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isInteractiveRef.current) return;
      const k = event.key.toLowerCase();
      if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        triggerJump();
      } else if (k === "w" || k === "a" || k === "s" || k === "d") {
        event.preventDefault();
        petambakControlRef.current.autoWalk = false;
        petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = true;
        if (presetRef.current !== "petambak_arena") {
          setCameraPreset("petambak_arena");
          orbitRef.current.targetDist = Math.max(orbitRef.current.targetDist, 7.5);
        }
      } else if (event.key === "Shift") {
        petambakControlRef.current.keys.shift = true;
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
        if (selectedHotspot) {
          setSelectedHotspot(null);
          onClearFocusedHotspot?.();
        } else {
          handleExitWorld();
        }
      } else if (k === "e" && nearbyStationPhase !== null) {
        event.preventDefault();
        handleJumpStation(nearbyStationPhase);
      }
    },
    [handleExitWorld, handleJumpStation, handleResetView, nearbyStationPhase, onClearFocusedHotspot, selectedHotspot, triggerJump]
  );

  const handleKeyUp = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const k = event.key.toLowerCase();
    if (k === "w" || k === "a" || k === "s" || k === "d") {
      petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = false;
    } else if (event.key === "Shift") {
      petambakControlRef.current.keys.shift = false;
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
    renderer.setSize(initW, initH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2a464d);
    const sceneFog = new THREE.FogExp2(0x3f5b5d, 0.0145);
    scene.fog = sceneFog;

    const envRT = createDaylightEnv(THREE, renderer);
    scene.environment = envRT.texture;
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const pbrGrass = createPbrMeadowGrass(THREE, maxAniso);
    const pbrDeck = createPbrBoardwalkWood(THREE, maxAniso);
    const pbrConcrete = createPbrConcrete(THREE, maxAniso);
    const pbrTarpaulin = createPbrTarpaulin(THREE, maxAniso);
    const pbrRoof = createPbrCorrugatedRoof(THREE, maxAniso);
    const pbrFeedSack = createPbrFeedSack(THREE, maxAniso);
    const pbrCorePcb = createPbrCoreHubPcb(THREE, maxAniso);
    const pbrPondPcb = createPbrPondSensorPcb(THREE, maxAniso);
    const contactShadowTex = createContactShadowTexture(THREE);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const grassTex = pbrGrass.map;
    const deckTex = pbrDeck.map;
    const wiremeshTex = createWiremeshTexture(THREE, maxAniso);
    const paranetTex = createParanetTexture(THREE, maxAniso);
    const roofTex = pbrRoof.map;
    const barkTex = createTreeBarkTexture(THREE, maxAniso);
    const corePcbTex = pbrCorePcb.map;
    const pondPcbTex = pbrPondPcb.map;
    const signTextures: any[] = [];

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 180);

    // Eye-Comfort Balanced Sky Dome Shader + Weather Atmosphere (Sun Heat / Rain / Night)
    const skyUniforms = {
      uNight: { value: 0 },
      uComfort: { value: 1 },
      uSunHeat: { value: 0 },
      uRain: { value: 0 },
    };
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
        uniform float uComfort;
        uniform float uSunHeat;
        uniform float uRain;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp((normalize(vWorldPos).y + 0.12) / 1.12, 0.0, 1.0);

          vec3 dayLow = vec3(0.55, 0.70, 0.75);
          vec3 dayMid = vec3(0.28, 0.50, 0.62);
          vec3 dayTop = vec3(0.14, 0.33, 0.46);
          vec3 dayCol = mix(dayLow, mix(dayMid, dayTop, smoothstep(0.18, 0.88, h)), smoothstep(0.0, 0.55, h));

          vec3 comfLow = vec3(0.36, 0.47, 0.46);
          vec3 comfMid = vec3(0.18, 0.30, 0.35);
          vec3 comfTop = vec3(0.09, 0.17, 0.21);
          vec3 comfCol = mix(comfLow, mix(comfMid, comfTop, smoothstep(0.18, 0.88, h)), smoothstep(0.0, 0.55, h));

          vec3 heatCol = mix(vec3(0.76, 0.56, 0.34), vec3(0.34, 0.44, 0.52), smoothstep(0.0, 0.8, h));
          vec3 rainCol = mix(vec3(0.22, 0.28, 0.33), vec3(0.10, 0.14, 0.19), smoothstep(0.0, 0.8, h));

          vec3 nightLow = vec3(0.09, 0.16, 0.23);
          vec3 nightTop = vec3(0.03, 0.06, 0.11);
          vec3 nightCol = mix(nightLow, nightTop, smoothstep(0.0, 0.85, h));

          vec3 baseSky = mix(dayCol, comfCol, uComfort);
          baseSky = mix(baseSky, heatCol, uSunHeat * 0.72);
          baseSky = mix(baseSky, rainCol, uRain * 0.78);
          gl_FragColor = vec4(mix(baseSky, nightCol, uNight), 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(82, 28, 18), skyMat);
    scene.add(skyDome);

    // Subtle Muted Drifting Tropical Clouds (no blinding pure-white blocks)
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xc2d1d4,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });
    const clouds: Array<{ grp: any; baseX: number; speed: number }> = [];
    const cloudSpecs: Array<[number, number, number, number]> = [
      [-16, 11.5, -22, 2.2],
      [-3, 13.0, -28, 2.6],
      [14, 11.8, -24, 2.1],
      [22, 10.6, -12, 1.8],
      [-22, 10.8, -10, 1.7],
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
      clouds.push({ grp: cg, baseX: cx, speed: 0.14 + Math.abs(cz) * 0.005 });
    }

    // AAA Crisp PCFSoftShadowMap Lighting (4096px where supported, zero shadow acne / peter-panning!)
    const maxTex = renderer.capabilities?.maxTextureSize || 2048;
    const shadowRes = maxTex >= 4096 ? 4096 : 2048;
    const hemiLight = new THREE.HemisphereLight(0xd4e6ec, 0x3b4e3a, 0.58);
    const keyLight = new THREE.DirectionalLight(0xffe5c2, 1.12);
    keyLight.position.set(11.5, 17.5, 10.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = shadowRes;
    keyLight.shadow.mapSize.height = shadowRes;
    keyLight.shadow.camera.near = 3;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -12.5;
    keyLight.shadow.camera.right = 12.5;
    keyLight.shadow.camera.top = 11.5;
    keyLight.shadow.camera.bottom = -10.5;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.028;

    const rimLight = new THREE.DirectionalLight(0x8bc0d1, 0.32);
    rimLight.position.set(-11.0, 9.0, -8.5);
    // Gentle soft front fill for Prabowo's face (0.16 instead of blinding 0.72!)
    const faceFillLight = new THREE.PointLight(0xfff0dc, 0.16, 4.5, 2);
    faceFillLight.position.set(0.4, 0.7, 2.8);
    const upsGlowLight = new THREE.PointLight(0xffcf54, 0, 6.5, 2);
    upsGlowLight.position.set(-1.0, 0.9, -0.6);
    const lanternLight = new THREE.PointLight(0xffcf78, 0.45, 9.5, 2);
    lanternLight.position.set(-2.5, 1.75, -0.85);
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

    // Realistic Calibrated Aquaculture PBR Materials (controlled envMapIntensity -> rich natural tones!)
    const creamBoxMat = new THREE.MeshStandardMaterial({ color: 0xded9cc, metalness: 0.08, roughness: 0.42, envMapIntensity: 0.35 });
    const tealAccentMat = new THREE.MeshStandardMaterial({ color: 0x166e63, metalness: 0.22, roughness: 0.4, envMapIntensity: 0.42 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x263538, metalness: 0.5, roughness: 0.44, envMapIntensity: 0.5 });
    const galvanizedMat = new THREE.MeshStandardMaterial({ color: 0x9aa7aa, metalness: 0.68, roughness: 0.36, envMapIntensity: 0.58 });
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xcbd5d4, metalness: 0.78, roughness: 0.28, envMapIntensity: 0.62 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b048, metalness: 0.75, roughness: 0.28, envMapIntensity: 0.6 });
    const blackPlasticMat = new THREE.MeshStandardMaterial({ color: 0x202729, metalness: 0.14, roughness: 0.48, envMapIntensity: 0.35 });
    const redEmergencyMat = new THREE.MeshStandardMaterial({ color: 0xd6392e, roughness: 0.32, metalness: 0.1, envMapIntensity: 0.35 });
    const blueTarpaulinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrTarpaulin.map,
      normalMap: pbrTarpaulin.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.42,
      metalness: 0.05,
      envMapIntensity: 0.42,
      side: THREE.DoubleSide,
    });
    const wiremeshMat = new THREE.MeshStandardMaterial({
      map: wiremeshTex,
      transparent: true,
      alphaTest: 0.35,
      metalness: 0.65,
      roughness: 0.38,
      envMapIntensity: 0.55,
      side: THREE.DoubleSide,
    });
    const paranetMat = new THREE.MeshStandardMaterial({
      map: paranetTex,
      transparent: true,
      opacity: 0.78,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const blueTermMat = new THREE.MeshStandardMaterial({ color: 0x2072bd, roughness: 0.4, envMapIntensity: 0.35 });
    const greenTermMat = new THREE.MeshStandardMaterial({ color: 0x239652, roughness: 0.42, envMapIntensity: 0.35 });
    const blueModuleMat = new THREE.MeshStandardMaterial({ color: 0x1e6bb3, roughness: 0.4, envMapIntensity: 0.35 });
    const purpleModuleMat = new THREE.MeshStandardMaterial({ color: 0x5d3ea8, roughness: 0.42, envMapIntensity: 0.35 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc77032, metalness: 0.78, roughness: 0.28 });
    const yellowCapMat = new THREE.MeshStandardMaterial({ color: 0xdfb23c, roughness: 0.38, envMapIntensity: 0.35 });
    const clearAcrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0xc2e6f0,
      metalness: 0.04,
      roughness: 0.09,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pvcPipeMat = new THREE.MeshStandardMaterial({ color: 0xd8dcd9, roughness: 0.36, metalness: 0.04, envMapIntensity: 0.32 });
    const pvcGreyMat = new THREE.MeshStandardMaterial({ color: 0x6f7b7e, roughness: 0.44, metalness: 0.06, envMapIntensity: 0.32 });
    const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.78, envMapIntensity: 0.25 });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x8f7a44, roughness: 0.72, envMapIntensity: 0.25 });
    const roofTileMat = new THREE.MeshStandardMaterial({
      color: 0xc4d0d2,
      map: pbrRoof.map,
      normalMap: pbrRoof.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.46,
      metalness: 0.52,
      envMapIntensity: 0.52,
    });
    const foliageMat1 = new THREE.MeshStandardMaterial({ color: 0x2c5c30, roughness: 0.8, envMapIntensity: 0.22, side: THREE.DoubleSide });
    const foliageMat2 = new THREE.MeshStandardMaterial({ color: 0x3f753a, roughness: 0.78, envMapIntensity: 0.22, side: THREE.DoubleSide });
    const foliageMat3 = new THREE.MeshStandardMaterial({ color: 0x528842, roughness: 0.76, envMapIntensity: 0.22, side: THREE.DoubleSide });
    const barkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, roughness: 0.9, envMapIntensity: 0.2 });
    const earthBundMat = new THREE.MeshStandardMaterial({ color: 0x5c4b37, roughness: 0.92, envMapIntensity: 0.2 });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrConcrete.map,
      normalMap: pbrConcrete.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.84,
      envMapIntensity: 0.26,
    });
    const darkDrainMat = new THREE.MeshStandardMaterial({ color: 0x1e2c2b, roughness: 0.35, metalness: 0.12, envMapIntensity: 0.45 });
    const sackMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrFeedSack.map,
      normalMap: pbrFeedSack.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.86,
      envMapIntensity: 0.24,
    });
    const torenOrangeMat = new THREE.MeshStandardMaterial({ color: 0xc9621e, roughness: 0.42, metalness: 0.08, envMapIntensity: 0.35 });
    const drumBlueMat = new THREE.MeshStandardMaterial({ color: 0x16558f, roughness: 0.42, metalness: 0.06, envMapIntensity: 0.35 });

    // =========================================================================
    // 1. EXPANSIVE 1:1 REALISTIC INDONESIAN TAMBAK IKAN LELE COMPOUND (96x96m)
    // =========================================================================
    const ruralGround = new THREE.Mesh(
      new THREE.PlaneGeometry(96, 96),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrGrass.map,
        normalMap: pbrGrass.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: pbrGrass.roughnessMap,
        roughness: 0.9,
        envMapIntensity: 0.24,
      })
    );
    ruralGround.rotation.x = -Math.PI / 2;
    ruralGround.position.y = -0.88;
    ruralGround.receiveShadow = true;
    scene.add(ruralGround);
    tagInteractive(ruralGround, "__walkway__");

    // Smooth Multi-Layered Organic Indonesian Rolling Hills & Distant Mountain Silhouettes (NO pyramid cones!)
    const hillNearMat = new THREE.MeshStandardMaterial({ color: 0x2a4a36, roughness: 0.96, envMapIntensity: 0.14 });
    const hillFarMat = new THREE.MeshStandardMaterial({ color: 0x233e40, roughness: 0.98, envMapIntensity: 0.12 });
    const hillDomeGeo = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
    for (let h = 0; h < 20; h++) {
      const ang = (h / 20) * Math.PI * 2;
      const dist = 37 + (h % 3) * 3.5;
      const rx = 10.5 + (h % 4) * 3.2;
      const ry = 3.2 + (h % 3) * 1.4;
      const rz = 7.5 + (h % 3) * 2.4;
      const hill = new THREE.Mesh(hillDomeGeo, hillNearMat);
      hill.position.set(Math.cos(ang) * dist, -0.95, Math.sin(ang) * dist);
      hill.scale.set(rx, ry, rz);
      hill.rotation.y = ang + 0.4;
      scene.add(hill);
    }
    for (let m = 0; m < 14; m++) {
      const ang = (m / 14) * Math.PI * 2 + 0.18;
      const dist = 54 + (m % 2) * 5.0;
      const mtn = new THREE.Mesh(hillDomeGeo, hillFarMat);
      mtn.position.set(Math.cos(ang) * dist, -1.1, Math.sin(ang) * dist);
      mtn.scale.set(17 + (m % 3) * 4.5, 7.2 + (m % 3) * 2.8, 12 + (m % 2) * 3);
      mtn.rotation.y = ang;
      scene.add(mtn);
    }

    // Main Concrete & Paving-Block Pond Inspection Deck (ends cleanly at z = 4.76 before the sunken drainage channel!)
    const boardwalkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrDeck.map,
      normalMap: pbrDeck.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: pbrDeck.roughnessMap,
      roughness: 0.78,
      envMapIntensity: 0.32,
    });
    const mainWalkway = new THREE.Mesh(
      createRoundedBoxGeo(THREE, 15.0, 0.12, 8.8, 0.22, 0.02),
      boardwalkMat
    );
    mainWalkway.position.set(0, -0.84, 0.36);
    mainWalkway.receiveShadow = true;
    scene.add(mainWalkway);
    tagInteractive(mainWalkway, "__walkway__");

    // Front Walk Apron South of Drainage Trench (z = 5.42..6.55)
    const southApron = new THREE.Mesh(
      createRoundedBoxGeo(THREE, 15.0, 0.12, 1.12, 0.16, 0.02),
      boardwalkMat
    );
    southApron.position.set(0, -0.84, 5.98);
    southApron.receiveShadow = true;
    scene.add(southApron);
    tagInteractive(southApron, "__walkway__");

    // True Recessed Concrete Drainage Channel (Selokan Pembuangan Air Kolam) with Dark Water & Galvanized Grate Panels!
    const trenchGroup = new THREE.Group();
    const trenchWater = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 0.56), darkDrainMat);
    trenchWater.rotation.x = -Math.PI / 2;
    trenchWater.position.set(0.3, -0.855, 5.09);
    const trenchWallN = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.13, 0.10), concreteMat);
    trenchWallN.position.set(0.0, -0.825, 4.78);
    const trenchWallS = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.13, 0.10), concreteMat);
    trenchWallS.position.set(0.0, -0.825, 5.40);
    trenchGroup.add(trenchWater, trenchWallN, trenchWallS);
    // Steel angle rails + dense galvanized drainage grate bars spanning cleanly over the dark channel
    const grateRailN = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.025, 0.04), darkMetalMat);
    grateRailN.position.set(0.2, -0.785, 4.84);
    const grateRailS = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.025, 0.04), darkMetalMat);
    grateRailS.position.set(0.2, -0.785, 5.34);
    trenchGroup.add(grateRailN, grateRailS);
    for (let g = 0; g < 36; g++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.48), galvanizedMat);
      bar.position.set(-6.45 + g * 0.38, -0.78, 5.09);
      trenchGroup.add(bar);
    }
    scene.add(trenchGroup);

    // Side Irrigation & Settling Canal (Saluran Irigasi & Pintu Air) + Walkable Wooden Footbridge!
    const canalWaterMat = new THREE.MeshStandardMaterial({
      color: 0x264742,
      roughness: 0.2,
      metalness: 0.14,
      envMapIntensity: 0.62,
    });
    const canalBed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 28.0), earthBundMat);
    canalBed.position.set(8.8, -0.92, 1.0);
    const canalWater = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 27.6), canalWaterMat);
    canalWater.rotation.x = -Math.PI / 2;
    canalWater.position.set(8.8, -0.84, 1.0);
    const canalWallL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 28.0), concreteMat);
    canalWallL.position.set(7.78, -0.81, 1.0);
    const canalWallR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 28.0), concreteMat);
    canalWallR.position.set(9.82, -0.81, 1.0);
    // Wooden Sluice Gate (Pintu Air Tambak)
    const sluicePostL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), woodPostMat);
    sluicePostL.position.set(7.88, -0.32, 5.09);
    const sluicePostR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), woodPostMat);
    sluicePostR.position.set(9.72, -0.32, 5.09);
    const sluiceBeam = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 0.14), woodPostMat);
    sluiceBeam.position.set(8.8, 0.2, 5.09);
    const sluiceGateBoard = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.48, 0.06), bambooMat);
    sluiceGateBoard.position.set(8.8, -0.6, 5.09);
    scene.add(canalBed, canalWater, canalWallL, canalWallR, sluicePostL, sluicePostR, sluiceBeam, sluiceGateBoard);

    // Walkable Wooden Footbridge (Jembatan Kayu Irigasi) across Canal so Petambak can roam freely East!
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(8.8, -0.68, 1.4);
    for (let b = 0; b < 7; b++) {
      const plank = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.55, 0.07, 0.24, 0.02, 0.008), woodPostMat);
      plank.position.set(0, 0, -0.84 + b * 0.28);
      plank.receiveShadow = true;
      plank.castShadow = true;
      bridgeGroup.add(plank);
    }
    for (const sideZ of [-0.96, 0.96]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.06, 0.06), bambooMat);
      rail.position.set(0, 0.62, sideZ);
      bridgeGroup.add(rail);
      for (const px of [-1.1, 0, 1.1]) {
        const bp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.07), woodPostMat);
        bp.position.set(px, 0.32, sideZ);
        bridgeGroup.add(bp);
      }
    }
    scene.add(bridgeGroup);
    tagInteractive(bridgeGroup, "__walkway__");

    // Neighboring Traditional Rectangular Earthen Tambak Ponds (Kolam Tanah Pematang Lele — Walkable Bunds!)
    const earthenPondWaterMat = new THREE.MeshStandardMaterial({
      color: 0x264c38,
      roughness: 0.18,
      metalness: 0.14,
      envMapIntensity: 0.62,
    });
    const earthenPondRects: Array<{ x: number; z: number; hw: number; hd: number; bundT: number }> = [];
    const addEarthenPond = (px: number, pz: number, w: number, d: number) => {
      const grp = new THREE.Group();
      grp.position.set(px, -0.88, pz);
      const bundH = 0.42;
      const bundT = 0.85;
      earthenPondRects.push({ x: px, z: pz, hw: w * 0.5, hd: d * 0.5, bundT });
      const bundGrp = new THREE.Group();
      const topB = new THREE.Mesh(createRoundedBoxGeo(THREE, w + bundT * 2, bundH, bundT, 0.08, 0.04), earthBundMat);
      topB.position.set(0, bundH * 0.5, -d * 0.5 - bundT * 0.5);
      const botB = new THREE.Mesh(createRoundedBoxGeo(THREE, w + bundT * 2, bundH, bundT, 0.08, 0.04), earthBundMat);
      botB.position.set(0, bundH * 0.5, d * 0.5 + bundT * 0.5);
      const leftB = new THREE.Mesh(createRoundedBoxGeo(THREE, bundT, bundH, d, 0.08, 0.04), earthBundMat);
      leftB.position.set(-w * 0.5 - bundT * 0.5, bundH * 0.5, 0);
      const rightB = new THREE.Mesh(createRoundedBoxGeo(THREE, bundT, bundH, d, 0.08, 0.04), earthBundMat);
      rightB.position.set(w * 0.5 + bundT * 0.5, bundH * 0.5, 0);
      [topB, botB, leftB, rightB].forEach((m) => {
        m.receiveShadow = true;
        m.castShadow = true;
      });
      bundGrp.add(topB, botB, leftB, rightB);
      tagInteractive(bundGrp, "__walkway__");

      const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), earthenPondWaterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.25;
      // Floating water hyacinth / kangkung air cluster at pond corner
      for (let k = 0; k < 5; k++) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18 + (k % 2) * 0.06, 0.16, 0.03, 10), foliageMat2);
        pad.position.set(-w * 0.34 + (k % 3) * 0.26, 0.265, -d * 0.32 + Math.floor(k / 3) * 0.24);
        grp.add(pad);
      }
      // PVC monik standpipe & bamboo feeding jetty (ancak pakan)
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.65, 10), pvcGreyMat);
      pipe.position.set(w * 0.36, 0.42, d * 0.36);
      const jetty = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 1.55), bambooMat);
      jetty.position.set(0, 0.44, d * 0.5 + 0.12);
      grp.add(bundGrp, water, pipe, jetty);
      scene.add(grp);
    };
    addEarthenPond(-12.4, 2.2, 5.4, 7.6);
    addEarthenPond(-12.4, -7.2, 5.4, 5.6);
    addEarthenPond(14.2, 2.0, 5.6, 8.2);
    addEarthenPond(0.0, -9.4, 11.4, 5.2);

    // High-Clearance Galvanized Steel Pipe Truss & Adaptive Paranet Shading Canopy (cleanly over Round Ponds z=0.95..5.10, y=4.15)
    const paranetCanopyGroup = new THREE.Group();
    const canopyY = 4.15;
    const canopyPosts: Array<[number, number]> = [
      [-6.15, 0.95],
      [0.0, 0.95],
      [6.15, 0.95],
      [-6.15, 5.10],
      [0.0, 5.10],
      [6.15, 5.10],
    ];
    for (const [px, pz] of canopyPosts) {
      // Concrete pedestal footing + steel baseplate
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.28), concreteMat);
      foot.position.set(px, -0.74, pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, canopyY + 0.78, 12), galvanizedMat);
      pole.position.set(px, (canopyY - 0.78) * 0.5, pz);
      pole.castShadow = true;
      paranetCanopyGroup.add(foot, pole);
    }
    // Longitudinal & transverse steel truss beams + 45-degree corner knee-braces
    for (const bz of [0.95, 3.02, 5.10]) {
      const beamX = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 12.45, 10), galvanizedMat);
      beamX.rotation.z = Math.PI / 2;
      beamX.position.set(0, canopyY, bz);
      paranetCanopyGroup.add(beamX);
    }
    for (const bx of [-6.15, -3.08, 0.0, 3.08, 6.15]) {
      const beamZ = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 4.25, 10), galvanizedMat);
      beamZ.rotation.x = Math.PI / 2;
      beamZ.position.set(bx, canopyY, 3.025);
      paranetCanopyGroup.add(beamZ);
    }
    for (const [kx, kz, dirX] of [
      [-6.15, 0.95, 1],
      [6.15, 0.95, -1],
      [-6.15, 5.10, 1],
      [6.15, 5.10, -1],
    ]) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.78, 8), galvanizedMat);
      brace.position.set(kx + dirX * 0.28, canopyY - 0.28, kz);
      brace.rotation.z = dirX * (Math.PI / 4);
      paranetCanopyGroup.add(brace);
    }
    // Stretched 70% Black Woven Paranet Mesh overhead (fades smoothly at top-down pitch so ponds stay crystal clear!)
    const paranetSheet = new THREE.Mesh(new THREE.PlaneGeometry(12.35, 4.2), paranetMat);
    paranetSheet.rotation.x = -Math.PI / 2;
    paranetSheet.position.set(0, canopyY + 0.03, 3.025);
    paranetSheet.castShadow = false;
    paranetCanopyGroup.add(paranetSheet);
    scene.add(paranetCanopyGroup);

    // Elevated Water Reservoir Tower (Menara Toren Air 2000L + Cross-Bracing + Overhead Fresh-Water Header Pipe!)
    const torenGroup = new THREE.Group();
    torenGroup.position.set(-6.35, -0.82, -1.85);
    for (const [lx, lz] of [
      [-0.62, -0.62],
      [0.62, -0.62],
      [-0.62, 0.62],
      [0.62, 0.62],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.55, 0.09), galvanizedMat);
      leg.position.set(lx, 1.27, lz);
      leg.castShadow = true;
      torenGroup.add(leg);
    }
    // Horizontal cross-ties on tower frame
    for (const hy of [0.85, 1.72]) {
      const tieF = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 0.05), galvanizedMat);
      tieF.position.set(0, hy, 0.62);
      const tieB = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 0.05), galvanizedMat);
      tieB.position.set(0, hy, -0.62);
      const tieL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.32), galvanizedMat);
      tieL.position.set(-0.62, hy, 0);
      const tieR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.32), galvanizedMat);
      tieR.position.set(0.62, hy, 0);
      torenGroup.add(tieF, tieB, tieL, tieR);
    }
    const torenDeck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 1.52), darkMetalMat);
    torenDeck.position.y = 2.52;
    const torenTank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.64, 1.48, 24), torenOrangeMat);
    torenTank.position.y = 3.3;
    torenTank.castShadow = true;
    for (const ry of [2.95, 3.3, 3.65]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.635, 0.022, 8, 24), torenOrangeMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      torenGroup.add(rib);
    }
    const torenLid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.16, 16), blackPlasticMat);
    torenLid.position.y = 4.08;
    const torenDownpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.65, 10), pvcPipeMat);
    torenDownpipe.position.set(0.52, 1.32, 0.52);
    const torenValve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), redEmergencyMat);
    torenValve.position.set(0.52, 0.78, 0.58);
    torenGroup.add(torenDeck, torenTank, torenLid, torenDownpipe, torenValve);
    scene.add(torenGroup);

    // Click-to-Walk Glowing Target Ring on Ground
    const walkTargetMat = new THREE.MeshBasicMaterial({
      color: 0xe6c35c,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const walkTargetRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 24), walkTargetMat);
    walkTargetRing.rotation.x = -Math.PI / 2;
    walkTargetRing.position.set(0, -0.77, 1.48);
    scene.add(walkTargetRing);

    // =========================================================================
    // ULTRA-DETAILED TROPICAL TREES: COCONUT PALMS, CURVED BANANA CLUSTERS,
    // BRANCHING BROADLEAF SHADE TREES & EMBANKMENT FOLIAGE
    // =========================================================================
    const sharedBananaLeafGeo = createArchedLeafGeo(THREE, 1.65, 0.48, 0.42, 0.58, 10);
    const sharedPalmFrondGeo = createArchedLeafGeo(THREE, 2.45, 0.58, 0.52, 0.92, 12);
    const bananaStemMat = new THREE.MeshStandardMaterial({ color: 0x5b7c3c, roughness: 0.78, envMapIntensity: 0.22 });
    const blossomMat = new THREE.MeshStandardMaterial({ color: 0x6b2232, roughness: 0.65 });
    const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.8 });

    // 1. Realistic Curved-Frond Banana Tree Cluster (Pohon Pisang + Jantung Pisang)
    const addBananaCluster = (tx: number, tz: number, s: number) => {
      const grp = new THREE.Group();
      grp.position.set(tx, -0.88, tz);
      grp.scale.setScalar(s);
      const stems: Array<[number, number, number, number]> = [
        [0, 0, 1.95, 1.0],
        [0.42, 0.28, 1.35, 0.74],
        [-0.36, 0.34, 1.1, 0.62],
      ];
      for (const [sx, sz, sh, ss] of stems) {
        const st = new THREE.Group();
        st.position.set(sx, 0, sz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * ss, 0.14 * ss, sh, 10), bananaStemMat);
        trunk.position.y = sh * 0.5;
        trunk.castShadow = true;
        st.add(trunk);
        // 8 gracefully arched 3D banana fronds radiating at staggered heights & angles
        const leafCount = ss > 0.8 ? 9 : 6;
        for (let l = 0; l < leafCount; l++) {
          const ang = (l / leafCount) * Math.PI * 2 + sx * 2.1;
          const lf = new THREE.Mesh(sharedBananaLeafGeo, l % 3 === 0 ? foliageMat1 : l % 2 === 0 ? foliageMat2 : foliageMat3);
          lf.scale.setScalar(ss * (0.85 + (l % 3) * 0.1));
          lf.position.set(0, sh * 0.88 + (l % 3) * 0.08, 0);
          lf.rotation.set(-0.18 - (l % 3) * 0.14, ang, 0);
          lf.castShadow = true;
          st.add(lf);
        }
        // Hanging maroon Jantung Pisang + green banana bunch on main stem
        if (ss > 0.9) {
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 6), bananaStemMat);
          stalk.position.set(0.24, sh * 0.76, 0.18);
          stalk.rotation.z = -0.35;
          const bunch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.26, 8), foliageMat3);
          bunch.position.set(0.32, sh * 0.64, 0.22);
          const heart = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 8), blossomMat);
          heart.rotation.x = Math.PI;
          heart.position.set(0.35, sh * 0.44, 0.24);
          st.add(stalk, bunch, heart);
        }
        grp.add(st);
      }
      scene.add(grp);
    };

    // 2. Iconic Leaning Tropical Coconut Palm (Pohon Kelapa + Buah Kelapa + 13 Pelepah Lengkung)
    const addCoconutPalm = (tx: number, tz: number, s: number, leanAngle: number) => {
      const grp = new THREE.Group();
      grp.position.set(tx, -0.88, tz);
      grp.scale.setScalar(s);
      const leanX = Math.cos(leanAngle) * 1.15;
      const leanZ = Math.sin(leanAngle) * 1.15;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(leanX * 0.35, 1.85, leanZ * 0.35),
        new THREE.Vector3(leanX * 0.78, 3.65, leanZ * 0.78),
        new THREE.Vector3(leanX, 5.2, leanZ),
      ]);
      const trunkGeo = new THREE.TubeGeometry(curve, 14, 0.14, 8, false);
      const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
      trunkMesh.castShadow = true;
      grp.add(trunkMesh);
      // Flared root base
      const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.45, 10), barkMat);
      rootBase.position.y = 0.22;
      grp.add(rootBase);
      // Crown cluster of coconuts + 13 arching pinnate fronds
      const crown = new THREE.Group();
      crown.position.set(leanX, 5.18, leanZ);
      for (let c = 0; c < 5; c++) {
        const ca = (c / 5) * Math.PI * 2;
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), c % 2 === 0 ? coconutMat : foliageMat2);
        nut.position.set(Math.cos(ca) * 0.16, -0.14, Math.sin(ca) * 0.16);
        crown.add(nut);
      }
      for (let f = 0; f < 13; f++) {
        const ang = (f / 13) * Math.PI * 2;
        const tier = f % 3;
        const frond = new THREE.Mesh(sharedPalmFrondGeo, tier === 0 ? foliageMat1 : tier === 1 ? foliageMat2 : foliageMat3);
        frond.scale.set(0.95, 1.0, 0.88 + tier * 0.12);
        frond.rotation.set(-0.26 + tier * 0.22, ang, 0);
        frond.castShadow = true;
        crown.add(frond);
      }
      grp.add(crown);
      scene.add(grp);
    };

    // 3. Detailed Branching Broadleaf Shade Tree (Pohon Ketapang / Mangga Rindang)
    const addBranchingShadeTree = (tx: number, tz: number, s: number) => {
      const grp = new THREE.Group();
      grp.position.set(tx, -0.88, tz);
      grp.scale.setScalar(s);
      // Flared root trunk + bark texture
      const mainTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.28, 2.25, 10), barkMat);
      mainTrunk.position.y = 1.12;
      mainTrunk.castShadow = true;
      grp.add(mainTrunk);
      // 4 diverging woody branches supporting layered multi-hue foliage clusters
      const branchDirs: Array<[number, number, number, number]> = [
        [0.95, 3.05, 0.55, 1.05],
        [-0.92, 2.95, 0.42, 0.98],
        [0.35, 3.35, -0.88, 0.95],
        [-0.45, 3.2, -0.78, 0.92],
      ];
      const puffGeo = new THREE.IcosahedronGeometry(1, 1);
      for (let bi = 0; bi < branchDirs.length; bi++) {
        const [bx, by, bz, br] = branchDirs[bi];
        const bCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.75, 0),
          new THREE.Vector3(bx * 0.55, 2.42, bz * 0.55),
          new THREE.Vector3(bx, by, bz),
        ]);
        const bMesh = new THREE.Mesh(new THREE.TubeGeometry(bCurve, 6, 0.07, 7, false), barkMat);
        bMesh.castShadow = true;
        grp.add(bMesh);
        // 3 overlapping organic leaf puffs per branch tip
        const c1 = new THREE.Mesh(puffGeo, bi % 2 === 0 ? foliageMat1 : foliageMat2);
        c1.position.set(bx, by + 0.15, bz);
        c1.scale.set(br * 1.12, br * 0.68, br * 1.04);
        c1.castShadow = true;
        const c2 = new THREE.Mesh(puffGeo, foliageMat3);
        c2.position.set(bx * 0.72, by + 0.52, bz * 0.72);
        c2.scale.set(br * 0.85, br * 0.58, br * 0.85);
        grp.add(c1, c2);
      }
      // Central upper crown puff
      const crownTop = new THREE.Mesh(puffGeo, foliageMat2);
      crownTop.position.set(0, 3.65, 0);
      crownTop.scale.set(1.25, 0.74, 1.18);
      crownTop.castShadow = true;
      grp.add(crownTop);
      scene.add(grp);
    };

    // Place rich, varied tropical tambak vegetation around the compound
    addCoconutPalm(-8.8, -5.2, 1.15, 0.65);
    addCoconutPalm(-16.8, 7.2, 1.28, -0.4);
    addCoconutPalm(11.4, -5.8, 1.18, 2.3);
    addCoconutPalm(17.8, 6.8, 1.24, 2.9);
    addCoconutPalm(-4.5, -14.8, 1.22, 1.2);
    addCoconutPalm(7.2, -14.2, 1.14, 1.8);

    addBananaCluster(-8.5, 6.4, 1.05);
    addBananaCluster(10.8, -2.4, 1.0);
    addBananaCluster(11.2, 7.2, 1.08);
    addBananaCluster(-16.4, -2.8, 1.12);

    addBranchingShadeTree(-9.6, -11.5, 1.25);
    addBranchingShadeTree(10.2, -11.2, 1.18);
    addBranchingShadeTree(18.5, -3.5, 1.32);
    addBranchingShadeTree(-17.8, -9.8, 1.28);

    // Embankment Grass Tufts & Pandan Shrubs along perimeter & canal banks
    const shrubGeo = new THREE.IcosahedronGeometry(0.32, 1);
    const shrubSpots: Array<[number, number, number]> = [
      [-7.6, -3.6, 1.0],
      [-7.8, 4.8, 0.9],
      [7.4, -3.8, 0.95],
      [10.2, 5.4, 1.1],
      [10.3, -1.2, 0.85],
      [-6.8, 6.8, 1.05],
      [5.4, 7.2, 0.9],
      [-1.5, 7.4, 0.8],
    ];
    for (let si = 0; si < shrubSpots.length; si++) {
      const [sx, sz, ss] = shrubSpots[si];
      const sh = new THREE.Mesh(shrubGeo, si % 2 === 0 ? foliageMat1 : foliageMat2);
      sh.position.set(sx, -0.74, sz);
      sh.scale.set(ss * 1.25, ss * 0.72, ss * 1.1);
      scene.add(sh);
    }

    // AAA Feed Storage Station (Tong Pakan + Stacked Sacks + Landing Net — replaces X-Y Feeder!)
    const feedStation = buildFeedStorageStation(
      THREE,
      {
        woodPostMat,
        sackMat,
        drumBlueMat,
        blackPlasticMat,
        bambooMat,
        galvanizedMat,
        tealAccentMat,
        yellowCapMat,
        contactShadowMat,
      },
      createRoundedBoxGeo
    );
    signTextures.push(feedStation.signTex);
    scene.add(feedStation.group);
    tagInteractive(feedStation.group, "feed_storage_station");

    // 6 Station Floor Rings
    const stationRings: Array<{ mesh: any; mat: any; phase: CoreHubPhase; x: number; z: number }> = [];
    for (const ch of ARCH_CHAPTERS) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xd6ebe5,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
      });
      const sRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.39, 28), sMat);
      sRing.rotation.x = -Math.PI / 2;
      sRing.position.set(ch.petambakTarget[0], -0.775, ch.petambakTarget[1]);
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
    // 2. RUMAH JAGA / SAUNG KONTROL (PROPER TRUSSES & BEAMS) + COREHUB + PLN POLE
    // =========================================================================
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const hubGroup = new THREE.Group();
    hubGroup.position.set(0, -0.16, -0.85);
    rootGroup.add(hubGroup);

    // Authentic Timber & Corrugated-Roof Rumah Jaga Tambak (posts terminate cleanly into blandar beams!)
    const saungGroup = new THREE.Group();
    hubGroup.add(saungGroup);
    const saungDeck = new THREE.Mesh(createRoundedBoxGeo(THREE, 4.4, 0.16, 3.2, 0.08, 0.02), concreteMat);
    saungDeck.position.set(0, -0.61, 0);
    saungDeck.receiveShadow = true;
    saungGroup.add(saungDeck);
    // 4 Timber posts cleanly terminating at y = 1.54 (beneath blandar tie beams, NEVER poking through roof!)
    for (const [px, pz] of [
      [-1.96, -1.32],
      [1.96, -1.32],
      [-1.96, 1.32],
      [1.96, 1.32],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.08, 0.13), woodPostMat);
      post.position.set(px, 0.50, pz);
      post.castShadow = true;
      saungGroup.add(post);
    }
    // Horizontal perimeter tie-beams (blandar) + half-height rear timber wainscot wall
    for (const tz of [-1.32, 1.32]) {
      const beamX = new THREE.Mesh(new THREE.BoxGeometry(4.12, 0.11, 0.11), woodPostMat);
      beamX.position.set(0, 1.58, tz);
      saungGroup.add(beamX);
    }
    for (const tx of [-1.96, 1.96]) {
      const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 2.78), woodPostMat);
      beamZ.position.set(tx, 1.58, 0);
      saungGroup.add(beamZ);
    }
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.86, 0.08), woodPostMat);
    rearWall.position.set(0, -0.1, -1.32);
    saungGroup.add(rearWall);

    const saungRoof = new THREE.Group();
    saungRoof.position.y = 1.66;
    // Front & rear triangular wooden king-post roof trusses (kuda-kuda kayu)
    for (const kz of [-1.26, 0, 1.26]) {
      const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.09), woodPostMat);
      kingPost.position.set(0, 0.36, kz);
      const rafterL = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.08), woodPostMat);
      rafterL.position.set(-1.05, 0.36, kz);
      rafterL.rotation.z = 0.32;
      const rafterR = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.08), woodPostMat);
      rafterR.position.set(1.05, 0.36, kz);
      rafterR.rotation.z = -0.32;
      saungRoof.add(kingPost, rafterL, rafterR);
    }
    const roofSlopeL = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.68, 0.07, 3.45, 0.02, 0.012), roofTileMat);
    roofSlopeL.position.set(-1.14, 0.42, 0);
    roofSlopeL.rotation.z = 0.32;
    roofSlopeL.castShadow = true;
    const roofSlopeR = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.68, 0.07, 3.45, 0.02, 0.012), roofTileMat);
    roofSlopeR.position.set(1.14, 0.42, 0);
    roofSlopeR.rotation.z = -0.32;
    roofSlopeR.castShadow = true;
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.55, 12), darkMetalMat);
    ridgeCap.rotation.x = Math.PI / 2;
    ridgeCap.position.y = 0.84;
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
      gxPortWorldOrigins.push(new THREE.Vector3(px, -0.18, pz + 0.16 - 0.85));
    }
    baseTray.add(gxPortsGroup);
    tagInteractive(gxPortsGroup, "waterproof_cables");

    // Relocated Tiang Listrik PLN (clear of Rumah Jaga roof eave!) + Ceramic Insulators + KWh Box
    const plnPowerGroup = new THREE.Group();
    const plnPole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.105, 2.95, 12), concreteMat);
    plnPole.position.set(-3.35, 0.82, -0.35);
    plnPole.castShadow = true;
    const plnCrossArm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.06), galvanizedMat);
    plnCrossArm.position.set(-3.35, 2.15, -0.35);
    for (const ix of [-0.26, 0, 0.26]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.09, 8), pvcPipeMat);
      ins.position.set(-3.35 + ix, 2.22, -0.35);
      plnPowerGroup.add(ins);
    }
    const kwhBox = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.28, 0.36, 0.16, 0.02, 0.008), creamBoxMat);
    kwhBox.position.set(-3.2, 0.55, -0.25);
    const plnArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.055, 0.055), darkMetalMat);
    plnArm.position.set(-3.06, 1.72, -0.35);
    const plnBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffc933,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    const plnBulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), plnBulbMat);
    plnBulb.position.set(-2.82, 1.6, -0.35);
    const plnCableMat = new THREE.MeshStandardMaterial({
      color: 0x2ecc71,
      emissive: 0x27ae60,
      emissiveIntensity: 0.72,
      roughness: 0.3,
    });
    const plnCable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.92, 12), plnCableMat);
    plnCable.rotation.z = Math.PI / 2;
    plnCable.position.set(-2.38, -0.04, -0.35);
    plnPowerGroup.add(plnPole, plnCrossArm, kwhBox, plnArm, plnBulb, plnCable);
    baseTray.add(plnPowerGroup);
    tagInteractive(plnPowerGroup, "pln_power_in");

    // Industrial Hi-Blow Root Blower + 4-Way PVC Air Manifold with Red Ball Valves
    const aeratorPumpGrp = new THREE.Group();
    aeratorPumpGrp.position.set(2.65, -0.58, -0.55);
    const pumpBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.56, 0.42, 0.44, 0.08, 0.02), tealAccentMat);
    pumpBody.castShadow = true;
    const pumpCap = new THREE.Mesh(
      createRoundedBoxGeo(THREE, 0.48, 0.1, 0.38, 0.06, 0.015),
      darkMetalMat
    );
    pumpCap.position.y = 0.24;
    const pumpManifold = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.76, 12), pvcPipeMat);
    pumpManifold.rotation.z = Math.PI / 2;
    pumpManifold.position.set(0, 0.06, 0.32);
    for (let v = 0; v < 4; v++) {
      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.09, 0.045), redEmergencyMat);
      valve.position.set(-0.26 + v * 0.175, 0.12, 0.34);
      aeratorPumpGrp.add(valve);
    }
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
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrCorePcb.map,
        bumpMap: pbrCorePcb.bumpMap,
        bumpScale: 0.015,
        roughness: 0.42,
        metalness: 0.15,
      })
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
    // 3. 4 REALISTIC KOLAM TERPAL BUNDAR (WIREMESH + CENTRAL DRAIN + 22 LELE)
    // =========================================================================
    const pondGroup = new THREE.Group();
    rootGroup.add(pondGroup);

    const pondPositions = [
      new THREE.Vector3(-3.85, -0.36, 2.55),
      new THREE.Vector3(-1.32, -0.36, 3.25),
      new THREE.Vector3(1.32, -0.36, 3.25),
      new THREE.Vector3(3.85, -0.36, 2.55),
    ];

    const cableMat = new THREE.MeshStandardMaterial({ color: 0x205952, roughness: 0.48, envMapIntensity: 0.3 });
    const pondCurves: any[] = [];
    const cablesGroup = new THREE.Group();
    pondGroup.add(cablesGroup);

    const pondActors: Array<{
      group: any;
      waterDisc: any;
      waterMat: any;
      fiveSensors: FiveSensorRig;
      diffuserMat: any;
      aerator2Grp: any;
      aerator2Mat: any;
      dosingDrops: any[];
      dosingDropMat: any;
      dosingRippleRing: any;
      dosingRippleMat: any;
      pumpStreamMesh: any;
      pumpFoamRing: any;
      ip67Lid: any;
      pondPcbGroup: any;
      qTdsGlowMat: any;
      splashRing: any;
      splashMat: any;
      mossGroup: any;
      mossFlakes: any[];
      sparkleGroup: any;
      idx: number;
    }> = [];

    const catfishMats = {
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05, envMapIntensity: 0.35 }),
      fin: new THREE.MeshStandardMaterial({ color: 0x223338, roughness: 0.48, side: THREE.DoubleSide }),
      barbel: new THREE.MeshStandardMaterial({ color: 0x2e4147, roughness: 0.52 }),
      eye: new THREE.MeshBasicMaterial({ color: 0xe6ecea }),
      pupil: new THREE.MeshBasicMaterial({ color: 0x0c1012 }),
    };

    const catfishRigs: CatfishRig[] = [];

    for (let i = 0; i < 4; i++) {
      const start = gxPortWorldOrigins[i];
      const end = pondPositions[i];
      const curve = new THREE.CatmullRomCurve3([
        start,
        new THREE.Vector3(lerp(start.x, end.x, 0.35), -0.64, lerp(start.z, end.z, 0.36)),
        new THREE.Vector3(lerp(start.x, end.x, 0.72), -0.68, lerp(start.z, end.z, 0.74)),
        new THREE.Vector3(end.x, end.y + 0.62, end.z - 0.34),
      ]);
      pondCurves.push(curve);
      const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.026, 8, false), cableMat);
      cablesGroup.add(cableMesh);

      const basinGrp = new THREE.Group();
      basinGrp.position.copy(end);
      pondGroup.add(basinGrp);

      // Authentic Round Tarpaulin Pond (radius = 1.04) with 360° Rim, Wiremesh M8 Cage & Connected Central Drain
      const basinShellGrp = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.18, 0.16, 36), concreteMat);
      plinth.position.y = -0.36;
      plinth.receiveShadow = true;

      // Rear & side heavy-duty navy-teal PVC tarpaulin wall (leaving framed lower-front curved inspection window)
      const blueWall = new THREE.Mesh(
        new THREE.CylinderGeometry(1.03, 1.04, 0.58, 36, 1, true, Math.PI * 0.36, Math.PI * 1.28),
        blueTarpaulinMat
      );
      blueWall.position.y = 0.01;
      blueWall.castShadow = true;

      // Outer Galvanized Steel Wiremesh M8 Cage wrapping 230° + full 360° structural steel tension hoops & clamp seams!
      const wiremeshCage = new THREE.Mesh(
        new THREE.CylinderGeometry(1.062, 1.068, 0.56, 36, 1, true, Math.PI * 0.36, Math.PI * 1.28),
        wiremeshMat
      );
      wiremeshCage.position.y = 0.01;

      const topHoop = new THREE.Mesh(new THREE.TorusGeometry(1.066, 0.014, 8, 42), galvanizedMat);
      topHoop.rotation.x = Math.PI / 2;
      topHoop.position.y = 0.24;
      const midHoop = new THREE.Mesh(new THREE.TorusGeometry(1.068, 0.014, 8, 42), galvanizedMat);
      midHoop.rotation.x = Math.PI / 2;
      midHoop.position.y = 0.01;
      const botHoop = new THREE.Mesh(new THREE.TorusGeometry(1.072, 0.016, 8, 42), galvanizedMat);
      botHoop.rotation.x = Math.PI / 2;
      botHoop.position.y = -0.25;
      // 4 Vertical Galvanized Seam Clamp Bars framing the wiremesh & front viewing window
      for (const ang of [-Math.PI * 0.36, Math.PI * 0.36, Math.PI * 0.85, -Math.PI * 0.85]) {
        const postBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.58, 0.032), galvanizedMat);
        postBar.position.set(Math.sin(ang) * 1.065, 0.01, Math.cos(ang) * 1.065);
        postBar.rotation.y = ang;
        basinShellGrp.add(postBar);
      }

      const frontGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(1.02, 1.03, 0.54, 24, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
        clearAcrylicMat
      );
      frontGlass.position.y = 0.01;

      // Full 360° Folded Dark-Blue Tarpaulin Rim Collar + 12 Black Tie Clips (never looks like a broken white half-ring!)
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(1.045, 0.044, 12, 42), blueTarpaulinMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.3;
      for (let tc = 0; tc < 12; tc++) {
        const ta = (tc / 12) * Math.PI * 2;
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.095, 0.055), blackPlasticMat);
        clip.position.set(Math.sin(ta) * 1.05, 0.295, Math.cos(ta) * 1.05);
        clip.rotation.y = ta;
        basinShellGrp.add(clip);
      }

      // Sloped conical pond bottom (cono) + Perforated White PVC Central Drain Strainer
      const floorPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(1.01, 0.16, 0.06, 36),
        new THREE.MeshStandardMaterial({ color: 0x133e54, roughness: 0.78, envMapIntensity: 0.24 })
      );
      floorPlate.position.y = -0.26;
      const centralDrain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 14), pvcPipeMat);
      centralDrain.position.set(0, -0.22, 0);

      // Extended Central Drain PVC Pipe -> Exterior Level-Control Standpipe (Leher Angsa) -> Discharging INTO Sunken Trench (z=5.09)!
      const trenchDistZ = Math.max(1.35, 5.04 - end.z);
      const drainUnderPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.034, 0.034, trenchDistZ - 0.95, 10),
        pvcGreyMat
      );
      drainUnderPipe.rotation.x = Math.PI / 2;
      drainUnderPipe.position.set(0.28, -0.34, 0.95 + (trenchDistZ - 0.95) * 0.5);
      const drainStandpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.62, 10), pvcGreyMat);
      drainStandpipe.position.set(0.28, -0.04, trenchDistZ - 0.22);
      const drainValve = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.05), redEmergencyMat);
      drainValve.position.set(0.28, -0.24, trenchDistZ - 0.12);
      const drainSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 10), pvcGreyMat);
      drainSpout.rotation.x = Math.PI / 2;
      drainSpout.position.set(0.28, 0.22, trenchDistZ - 0.08);

      // Rim-Clamped Galvanized Bracket holding PondSensor Stilling-Well to Rear Wall (never floating!)
      const rimBracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.68), galvanizedMat);
      rimBracket.position.set(0, 0.34, -0.72);
      const rimClampVert = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.05), galvanizedMat);
      rimClampVert.position.set(0, 0.24, -1.04);

      // Fresh-Water Inlet Drop Spout + Red Ball Valve poised over Rear Pond Rim
      const inletSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), pvcPipeMat);
      inletSpout.position.set(-0.42, 0.44, -0.96);
      const inletElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), pvcPipeMat);
      inletElbow.rotation.x = Math.PI / 2;
      inletElbow.position.set(-0.42, 0.48, -0.86);
      const inletValve = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.04), redEmergencyMat);
      inletValve.position.set(-0.42, 0.56, -0.96);

      // Numbered Signboard ("KOLAM 1" .. "KOLAM 4")
      const signTex = createPondSignTexture(THREE, `KOLAM ${i + 1}`);
      signTextures.push(signTex);
      const signStake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), galvanizedMat);
      signStake.position.set(0.86, -0.1, 0.72);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.19, 0.03),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      signBoard.position.set(0.86, 0.18, 0.72);
      signBoard.rotation.y = -0.35;

      basinShellGrp.add(
        plinth,
        blueWall,
        wiremeshCage,
        topHoop,
        midHoop,
        botHoop,
        frontGlass,
        topRim,
        floorPlate,
        centralDrain,
        drainUnderPipe,
        drainStandpipe,
        drainValve,
        drainSpout,
        rimBracket,
        rimClampVert,
        inletSpout,
        inletElbow,
        inletValve,
        signStake,
        signBoard
      );
      basinGrp.add(basinShellGrp);
      // Grounded Contact Shadow beneath Pond Plinth
      const pondShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.65), contactShadowMat);
      pondShadow.rotation.x = -Math.PI / 2;
      pondShadow.position.y = -0.435;
      basinGrp.add(pondShadow);
      tagInteractive(basinShellGrp, `pond_${i + 1}`);

      // Flexible Blue Aeration Hose from Hi-Blow Manifold into this Pond's Uniring Diffuser!
      const airStart = new THREE.Vector3(2.39 + i * 0.175, -0.52, -0.22);
      const airCurve = new THREE.CatmullRomCurve3([
        airStart,
        new THREE.Vector3(lerp(airStart.x, end.x, 0.45), -0.74, lerp(airStart.z, end.z - 0.9, 0.45)),
        new THREE.Vector3(end.x + 0.35, -0.02, end.z - 1.02),
        new THREE.Vector3(end.x + 0.15, -0.5, end.z + 0.12),
      ]);
      const airHoseMesh = new THREE.Mesh(
        new THREE.TubeGeometry(airCurve, 22, 0.016, 6, false),
        blueTermMat
      );
      cablesGroup.add(airHoseMesh);

      // AAA Physical Aquaculture Water Surface Shader (pH tint, Turbidity, Fresnel & Caustics)
      const waterUniforms = {
        uTime: { value: 0 },
        uFault: { value: 0 },
        uTurbidity: { value: 0 },
        uPhShift: { value: 0 },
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
          uniform float uTurbidity;
          uniform float uPhShift;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float wave = sin(r * 18.0 - uTime * 3.2) * 0.5 + 0.5;
            float caustic = sin(p.x * 13.0 + uTime * 1.6) * cos(p.y * 13.0 - uTime * 1.4) * 0.5 + 0.5;
            vec3 healthy = mix(vec3(0.08, 0.34, 0.37), vec3(0.24, 0.54, 0.52), wave * 0.32 + caustic * 0.58);
            vec3 turbid = mix(vec3(0.32, 0.24, 0.12), vec3(0.48, 0.37, 0.20), wave * 0.4 + caustic * 0.4);
            vec3 acid = vec3(0.76, 0.16, 0.16);
            vec3 alk = vec3(0.48, 0.16, 0.72);
            vec3 fault = mix(vec3(0.22, 0.38, 0.14), vec3(0.45, 0.58, 0.22), wave * 0.5 + caustic * 0.5);

            vec3 col = mix(healthy, turbid, clamp(uTurbidity, 0.0, 1.0));
            col = mix(col, acid, clamp(-uPhShift, 0.0, 1.0) * 0.74);
            col = mix(col, alk, clamp(uPhShift, 0.0, 1.0) * 0.74);
            col = mix(col, fault, uFault * 0.65);

            float fresnel = pow(clamp(r, 0.0, 1.0), 2.4) * 0.22;
            float foam = smoothstep(0.60, 0.92, wave * caustic) * (1.0 - smoothstep(0.2, 0.75, r)) * 0.26;
            col += vec3(foam + fresnel);
            float alpha = (1.0 - smoothstep(0.95, 1.0, r)) * mix(0.56, 0.84, clamp(uTurbidity, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 36), waterMat);
      waterDisc.rotation.x = -Math.PI / 2;
      waterDisc.position.y = 0.2;
      basinGrp.add(waterDisc);

      // Expanding Water Splash Ring when feeding
      const splashMat = new THREE.MeshBasicMaterial({
        color: 0xd8ebe6,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const splashRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.25, 24), splashMat);
      splashRing.rotation.x = -Math.PI / 2;
      splashRing.position.set(0, 0.215, 0.14);
      basinGrp.add(splashRing);

      // Slotted White PVC Protection Pipe + 5 Bright Color-Coded Sensors + Moss Blob (Pond 2)
      const swGroup = new THREE.Group();
      swGroup.position.set(0, 0.14, -0.4);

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

      const fiveSensors = buildEnhancedFiveSensorsRig(THREE, pipeAndProbesGrp, {
        aluminumMat,
        yellowCapMat,
        blackPlasticMat,
      });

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

      pipeAndProbesGrp.add(mossGroup);
      swGroup.add(pipeAndProbesGrp);
      tagInteractive(pipeAndProbesGrp, `pond_${i + 1}`);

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
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: pbrPondPcb.map,
          bumpMap: pbrPondPcb.bumpMap,
          bumpScale: 0.012,
          roughness: 0.4,
        })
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
      tagInteractive(ip67BoxGrp, `pondsensor_pcb_${i + 1}`);

      basinGrp.add(swGroup);

      // Aerator Diffuser Ring #1 (left) + Aerator #2 (right, activated for Suhu Panas/Dingin)
      const aeratorGrp = new THREE.Group();
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: 0x56ccf2,
        emissive: 0x2f80ed,
        emissiveIntensity: 0.6,
      });
      const diffuser = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 8, 24), diffuserMat);
      diffuser.rotation.x = Math.PI / 2;
      diffuser.position.set(-0.26, -0.17, 0.16);
      const airStone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.1, 12),
        new THREE.MeshStandardMaterial({ color: 0x2d9cdb, roughness: 0.65 })
      );
      airStone.rotation.z = Math.PI / 2;
      airStone.position.set(-0.26, -0.15, 0.16);
      aeratorGrp.add(diffuser, airStone);
      basinGrp.add(aeratorGrp);
      tagInteractive(aeratorGrp, "aerator_diffuser");

      const aerator2Grp = new THREE.Group();
      const aerator2Mat = new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xea580c,
        emissiveIntensity: 1.4,
      });
      const diffuser2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 8, 24), aerator2Mat);
      diffuser2.rotation.x = Math.PI / 2;
      diffuser2.position.set(0.30, -0.17, 0.16);
      const airStone2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.1, 12),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 })
      );
      airStone2.rotation.z = Math.PI / 2;
      airStone2.position.set(0.30, -0.15, 0.16);
      aerator2Grp.add(diffuser2, airStone2);
      aerator2Grp.visible = false;
      basinGrp.add(aerator2Grp);

      // Automatic Dosing Dispenser Nozzle + Falling Liquid Droplets (pH Up / pH Down / Molasses)
      const dosingHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.10, 0.14),
        creamBoxMat
      );
      dosingHead.position.set(0.36, 0.52, -0.58);
      const dosingNozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.012, 0.10, 8),
        aluminumMat
      );
      dosingNozzle.position.set(0.36, 0.43, -0.58);
      basinGrp.add(dosingHead, dosingNozzle);

      const dosingDropMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      const dosingDrops: any[] = [];
      for (let d = 0; d < 5; d++) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), dosingDropMat);
        drop.scale.set(0.85, 1.35, 0.85);
        drop.position.set(0.36, 0.36 - d * 0.06, -0.58);
        drop.visible = false;
        basinGrp.add(drop);
        dosingDrops.push(drop);
      }
      const dosingRippleMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const dosingRippleRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.10, 20), dosingRippleMat);
      dosingRippleRing.rotation.x = -Math.PI / 2;
      dosingRippleRing.position.set(0.36, 0.215, -0.58);
      basinGrp.add(dosingRippleRing);

      // Visible Pump Inlet Water Stream + Foam Ring (Air Surut Recovery)
      const pumpStreamCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.42, 0.48, -0.76),
        new THREE.Vector3(-0.42, 0.38, -0.60),
        new THREE.Vector3(-0.42, 0.02, -0.48),
      ]);
      const pumpStreamMesh = new THREE.Mesh(
        new THREE.TubeGeometry(pumpStreamCurve, 14, 0.032, 8, false),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.84 })
      );
      pumpStreamMesh.visible = false;
      const pumpFoamRing = new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.14, 20),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      pumpFoamRing.rotation.x = -Math.PI / 2;
      pumpFoamRing.position.set(-0.42, 0.06, -0.48);
      pumpFoamRing.visible = false;
      basinGrp.add(pumpStreamMesh, pumpFoamRing);

      // Falling Moss Flakes + Clean Sparkle Stars around Sensor Probe
      const mossFlakes: any[] = [];
      const flakeMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.88 });
      for (let mf = 0; mf < 6; mf++) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), flakeMat);
        fl.visible = false;
        pipeAndProbesGrp.add(fl);
        mossFlakes.push(fl);
      }
      const sparkleGroup = new THREE.Group();
      const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let sp = 0; sp < 4; sp++) {
        const ang = (sp / 4) * Math.PI * 2;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), sparkleMat);
        star.position.set(Math.cos(ang) * 0.18, -0.04 + (sp % 2) * 0.12, Math.sin(ang) * 0.18);
        sparkleGroup.add(star);
      }
      sparkleGroup.visible = false;
      pipeAndProbesGrp.add(sparkleGroup);

      // Realistic Schooling 3D Ikan Lele (5-6 per pond = 22 catfish total!)
      const fishCount = i === 1 || i === 2 ? 6 : 5;
      for (let f = 0; f < fishCount; f++) {
        const rig = createOrganicCatfish(
          THREE,
          catfishMats,
          0.32 + (f % 3) * 0.04,
          i * 5 + f,
          i,
          f
        );
        rig.radius = 0.32 + (f % 3) * 0.14;
        rig.baseY = -0.10 + (f % 4) * 0.048;
        basinGrp.add(rig.root);
        tagInteractive(rig.root, "swimming_catfish");
        catfishRigs.push(rig);
      }

      pondActors.push({
        group: basinGrp,
        waterDisc,
        waterMat,
        fiveSensors,
        diffuserMat,
        aerator2Grp,
        aerator2Mat,
        dosingDrops,
        dosingDropMat,
        dosingRippleRing,
        dosingRippleMat,
        pumpStreamMesh,
        pumpFoamRing,
        ip67Lid,
        pondPcbGroup,
        qTdsGlowMat,
        splashRing,
        splashMat,
        mossGroup,
        mossFlakes,
        sparkleGroup,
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

    // 224 Instanced Sparkling White Oxygen Bubbles (supports 1 -> 2 Aerators per pond!)
    const bubbleCount = 224;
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
    // 4. 2-SIDED WHATSAPP/TELEGRAM CLOUD BILLBOARD (X-Y FEEDER REMOVED!)
    // =========================================================================
    const cloudGroup = new THREE.Group();
    cloudGroup.position.set(-0.35, 3.24, -0.85);
    rootGroup.add(cloudGroup);

    const waCardCanvas = document.createElement("canvas");
    waCardCanvas.width = 512;
    waCardCanvas.height = 176;
    const waCardCtx = waCardCanvas.getContext("2d")!;
    const waCardTex = new THREE.CanvasTexture(waCardCanvas);
    waCardTex.encoding = THREE.sRGBEncoding;

    // Sleek thin dark-slate bezel (Z extent ±0.028) so BOTH front (+0.034) and back (-0.034) screens are 100% visible!
    const waCardFrame = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.84, 0.66, 0.044, 0.08, 0.006), darkMetalMat);
    const waCardScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.56),
      new THREE.MeshBasicMaterial({ map: waCardTex })
    );
    waCardScreen.position.z = 0.034;
    const waCardBack = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.56),
      new THREE.MeshBasicMaterial({ map: waCardTex })
    );
    waCardBack.rotation.y = Math.PI;
    waCardBack.position.z = -0.034;
    cloudGroup.add(waCardFrame, waCardScreen, waCardBack);

    const signalArcs: any[] = [];
    for (let r = 0; r < 3; r++) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.22 + r * 0.12, 0.016, 8, 28, Math.PI * 0.75),
        new THREE.MeshBasicMaterial({
          color: r === 0 ? 0x25d366 : 0x7fd3a0,
          transparent: true,
          opacity: 0.85 - r * 0.18,
        })
      );
      arc.rotation.z = Math.PI * 0.125;
      arc.position.y = -0.44;
      cloudGroup.add(arc);
      signalArcs.push(arc);
    }
    tagInteractive(cloudGroup, "whatsapp_cloud_signal");

    // =========================================================================
    // 5. CUSTOM-FACED ROBLOX R15 PETAMBAK AVATAR + 3D PROPS + WEATHER & EFFECTS
    // =========================================================================
    const petambak = createRobloxPetambakAvatar(THREE, maxAniso, () => {
      renderOnceRef.current?.();
    });
    petambak.root.position.set(petambak.x, -0.8, petambak.z);
    petambak.root.rotation.y = petambak.rotY;
    scene.add(petambak.root);
    tagInteractive(petambak.root, "petambak_character");

    // Soft Contact Shadow following Petambak feet
    const petambakShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.82), contactShadowMat);
    petambakShadow.rotation.x = -Math.PI / 2;
    petambakShadow.position.set(petambak.x, -0.775, petambak.z);
    scene.add(petambakShadow);

    const petambakProps = buildPetambakProps(THREE, petambak, {
      tealAccentMat,
      yellowCapMat,
      blackPlasticMat,
      aluminumMat,
    });
    const gensetUnit = buildGensetBatteryUnit(THREE, {
      blackPlasticMat,
      aluminumMat,
      contactShadowMat,
    });
    rootGroup.add(gensetUnit.group);
    tagInteractive(gensetUnit.group, "ups_oring");

    const dosingTanks = buildDosingTanksStation(THREE, pondPositions, {
      concreteMat,
      blackPlasticMat,
      aluminumMat,
      contactShadowMat,
    });
    rootGroup.add(dosingTanks.group);
    tagInteractive(dosingTanks.tankGroups.ph_up, "tank_ph_up");
    tagInteractive(dosingTanks.tankGroups.ph_down, "tank_ph_down");
    tagInteractive(dosingTanks.tankGroups.molasses, "tank_molasses");
    const fxPool = buildWeatherAndEffectPools(THREE, scene, coreHubPcbLayer, cloudGroup);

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
      const isDanger = sc.id === "ph_acid" || sc.id === "ph_alkaline" || sc.id === "turbid_dirty" || sc.id === "water_low" || (sc.id === "mud_watchdog" && !mossCleanedRef.current);
      lcdCtx.fillStyle = isOutage ? "#3A2A08" : isDanger ? "#421515" : "#0D4738";
      lcdCtx.fillRect(0, 0, 1024, 384);
      lcdCtx.strokeStyle = isOutage ? "#FFD659" : isDanger ? "#FF9C92" : "#7FD3A0";
      lcdCtx.lineWidth = 10;
      lcdCtx.strokeRect(12, 12, 1000, 360);

      lcdCtx.fillStyle = isOutage ? "#FFE89E" : isDanger ? "#FFC2BC" : "#D6FFF0";
      lcdCtx.font = "bold 76px monospace";
      const isReset = performance.now() < petambakActionRef.current.hardResetUntil;
      const blink = Math.floor(t * 2) % 2 === 0 ? ":" : " ";
      const line1 = isReset
        ? "RESET SW1 AKTIF "
        : isOutage
        ? "PLN MATI!UPS8.2V"
        : (sc.id === "mud_watchdog" && mossCleanedRef.current ? "SENSOR 2: BERSIH" : sc.lcdLine1).replace(":", blink);
      const line2 = isReset
        ? "BOOTING ESP32..."
        : isOutage
        ? `OFFLINE LOG:${String(offlineLogsRef.current).padStart(2, "0")}  `
        : sc.id === "mud_watchdog" && mossCleanedRef.current
        ? "AIR AMAN KEMBALI"
        : sc.lcdLine2;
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
    let smoothComfort = 1;
    let smoothOutage = 0;
    let smoothFault = 0;

    const pondObstacles = [
      ...pondPositions.map((p) => ({ x: p.x, z: p.z, r: 1.34 })),
      { x: -3.25, z: -0.55, r: 0.62 },
      { x: -4.05, z: -0.55, r: 0.62 },
      { x: -4.85, z: -0.55, r: 0.62 },
    ];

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

        // 1. Unrestricted Full-World Petambak Movement (WASD + Shift / Joystick / Click Anywhere!)
        const ctrl = petambakControlRef.current;
        let vx = 0;
        let vz = 0;
        const moveSpeed = ctrl.keys.shift ? 4.2 : 2.65;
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
          if (d > 0.08) {
            const stepSpd = Math.min(3.4, Math.max(1.2, d * 2.6));
            vx = (dx / d) * stepSpd;
            vz = (dz / d) * stepSpd;
          } else {
            ctrl.autoWalk = false;
          }
        }

        const speedMag = Math.hypot(vx, vz);
        const isWalking = speedMag > 0.02;
        if (isWalking) {
          // Unrestricted roaming across the entire 86x86m tambak world!
          let nx = clamp(petambak.x + vx * dt, -43.0, 43.0);
          let nz = clamp(petambak.z + vz * dt, -43.0, 43.0);

          // Gentle sliding collision ONLY around solid 3D round ponds, CoreHub table, Toren & water interiors
          for (const ob of pondObstacles) {
            const dx = nx - ob.x;
            const dz = nz - ob.z;
            const d = Math.hypot(dx, dz);
            if (d < ob.r && d > 0.001) {
              nx = ob.x + (dx / d) * ob.r;
              nz = ob.z + (dz / d) * ob.r;
            }
          }
          // CoreHub pedestal/box table footprint inside Rumah Jaga
          if (Math.abs(nx) < 1.65 && nz > -2.05 && nz < 0.35) {
            const dFront = Math.abs(nz - 0.35);
            const dBack = Math.abs(nz - -2.05);
            const dLeft = Math.abs(nx - -1.65);
            const dRight = Math.abs(nx - 1.65);
            const m = Math.min(dFront, dBack, dLeft, dRight);
            if (m === dFront) nz = 0.35;
            else if (m === dBack) nz = -2.05;
            else if (m === dLeft) nx = -1.65;
            else nx = 1.65;
          }
          // Toren tower legs
          if (nx < -5.5 && nx > -7.2 && nz > -2.65 && nz < -1.05) {
            nx = nx > -6.35 ? -5.5 : -7.2;
          }
          // Canal water avoidance (EXCEPT on the walkable wooden footbridge z in [0.45, 2.35]!)
          const onCanalBridge = nz >= 0.45 && nz <= 2.35;
          if (!onCanalBridge && nx > 7.75 && nx < 9.85 && nz > -13.0 && nz < 15.0) {
            nx = nx < 8.8 ? 7.75 : 9.85;
          }
          // Earthen pond water interiors (walkable all around on pematang bunds!)
          for (const ep of earthenPondRects) {
            const dx = nx - ep.x;
            const dz = nz - ep.z;
            if (Math.abs(dx) < ep.hw - 0.15 && Math.abs(dz) < ep.hd - 0.15) {
              const penX = ep.hw - 0.15 - Math.abs(dx);
              const penZ = ep.hd - 0.15 - Math.abs(dz);
              if (penX < penZ) nx = ep.x + (dx >= 0 ? ep.hw - 0.15 : -(ep.hw - 0.15));
              else nz = ep.z + (dz >= 0 ? ep.hd - 0.15 : -(ep.hd - 0.15));
            }
          }

          petambak.x = nx;
          petambak.z = nz;
          const targetRot = Math.atan2(vx, vz);
          let diff = targetRot - petambak.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          petambak.rotY += diff * Math.min(1, dt * 10);
          petambak.walkCycle += dt * (ctrl.keys.shift ? 13.5 : 10.5);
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

        // Smooth ground height adaptation (rural grass / concrete deck / canal bridge / earthen pematang bunds!)
        let surfaceY = -0.88;
        if (Math.abs(petambak.x) <= 7.5 && petambak.z >= -4.1 && petambak.z <= 6.55) {
          surfaceY = -0.78;
        }
        if (Math.abs(petambak.x) <= 2.2 && petambak.z >= -2.45 && petambak.z <= 0.75) {
          surfaceY = -0.7;
        }
        if (petambak.x >= 7.5 && petambak.x <= 10.1 && petambak.z >= 0.45 && petambak.z <= 2.35) {
          surfaceY = -0.64;
        }
        for (const ep of earthenPondRects) {
          const dx = Math.abs(petambak.x - ep.x);
          const dz = Math.abs(petambak.z - ep.z);
          if (dx <= ep.hw + ep.bundT && dz <= ep.hd + ep.bundT && (dx >= ep.hw - 0.2 || dz >= ep.hd - 0.2)) {
            surfaceY = Math.max(surfaceY, -0.46);
          }
        }
        const smoothBaseY = lerp(petambak.root.position.y - petambak.jumpY, surfaceY, Math.min(1, dt * 12));

        // Fluid 4-Phase Biomechanical Jump Physics (buffered Spacebar / Touch Loncat + soft landing cushion!)
        if (now < ctrl.jumpQueuedUntil && petambak.jumpY <= 0.025 && petambak.jumpVelY <= 0) {
          ctrl.jumpQueuedUntil = 0;
          petambak.jumpVelY = 4.65;
          petambak.landingSquash = 0.25;
        }
        if (petambak.jumpY > 0 || petambak.jumpVelY > 0) {
          petambak.jumpY += petambak.jumpVelY * dt;
          petambak.jumpVelY -= 11.8 * dt;
          if (petambak.jumpY <= 0) {
            petambak.jumpY = 0;
            petambak.jumpVelY = 0;
            if (petambak.wasAirborne) {
              petambak.landingSquash = 1.0;
            }
          }
        }
        const isAirborne = petambak.jumpY > 0.025;
        petambak.wasAirborne = isAirborne;
        petambak.landingSquash *= Math.exp(-11.0 * dt);
        if (petambak.landingSquash < 0.005) petambak.landingSquash = 0;

        const smoothY = smoothBaseY + petambak.jumpY;

        // Keep ground selection ring anchored on the floor beneath Petambak & scale with jump height!
        petambak.groundRing.position.y = 0.016 - petambak.jumpY / 1.28;
        petambak.groundRing.scale.setScalar(clamp(1 - petambak.jumpY * 0.42, 0.52, 1.0));

        const isWaving = now < actionAnimRef.current.waveUntil;
        const wSin = isWalking ? Math.sin(petambak.walkCycle) : 0;
        const wCos = isWalking ? Math.cos(petambak.walkCycle) : 0;
        const limbK = isReduced ? 1 : 1 - Math.exp(-15.5 * dt);

        // Compute smooth target joint angles for Ascent -> Apex/Descent -> Landing Cushion -> Walk/Idle
        let tLegL = wSin * 0.52;
        let tKneeL = isWalking ? Math.max(0, -wCos) * 0.58 : 0;
        let tLegR = -wSin * 0.52;
        let tKneeR = isWalking ? Math.max(0, wCos) * 0.58 : 0;
        let tArmL = -wSin * 0.34;
        let tArmLZ = 0;
        let tElbowL = -0.18 - Math.abs(wSin) * 0.14;
        let tArmR = -0.42 + wSin * 0.14;
        let tArmRZ = 0;
        let tElbowR = -0.48 + Math.sin(elapsed * 2.0) * 0.04;
        let tTorsoPitch = isWalking ? 0.05 : 0;

        if (isAirborne) {
          if (petambak.jumpVelY > 0.55) {
            // Takeoff & Ascent: athletic knee drive & upward arm swing
            tLegL = -0.62;
            tKneeL = 0.72;
            tLegR = 0.24;
            tKneeR = 0.3;
            tArmL = -1.08;
            tArmLZ = 0.22;
            tElbowL = -0.48;
            tArmR = -1.04;
            tArmRZ = -0.22;
            tElbowR = -0.46;
            tTorsoPitch = -0.09;
          } else {
            // Apex & Descent: balanced open arms & landing prep
            tLegL = -0.24;
            tKneeL = 0.46;
            tLegR = -0.12;
            tKneeR = 0.34;
            tArmL = -0.66;
            tArmLZ = 0.34;
            tElbowL = -0.32;
            tArmR = -0.68;
            tArmRZ = -0.34;
            tElbowR = -0.34;
            tTorsoPitch = 0.08;
          }
        } else if (petambak.landingSquash > 0.04) {
          // Soft Landing Cushion: gentle knee flex & torso absorption
          const sq = petambak.landingSquash;
          tLegL = lerp(tLegL, -0.36, sq * 0.85);
          tKneeL = lerp(tKneeL, 0.68, sq * 0.85);
          tLegR = lerp(tLegR, -0.32, sq * 0.85);
          tKneeR = lerp(tKneeR, 0.64, sq * 0.85);
          tTorsoPitch = 0.12 * sq;
          tArmLZ = 0.16 * sq;
          tArmRZ = -0.16 * sq;
        }

        if (isWaving) {
          tArmR = -2.45;
          tArmRZ = -0.35 + Math.sin(elapsed * 12) * 0.32;
          tElbowR = -0.35;
        }

        petambak.legLX = lerp(petambak.legLX, tLegL, limbK);
        petambak.kneeLX = lerp(petambak.kneeLX, tKneeL, limbK);
        petambak.legRX = lerp(petambak.legRX, tLegR, limbK);
        petambak.kneeRX = lerp(petambak.kneeRX, tKneeR, limbK);
        petambak.armLX = lerp(petambak.armLX, tArmL, limbK);
        petambak.armLZ = lerp(petambak.armLZ, tArmLZ, limbK);
        petambak.elbowLX = lerp(petambak.elbowLX, tElbowL, limbK);
        petambak.armRX = lerp(petambak.armRX, tArmR, limbK);
        petambak.armRZ = lerp(petambak.armRZ, tArmRZ, limbK);
        petambak.elbowRX = lerp(petambak.elbowRX, tElbowR, limbK);
        petambak.torsoPitch = lerp(petambak.torsoPitch, tTorsoPitch, limbK);

        petambak.upperLegL.rotation.x = petambak.legLX;
        petambak.lowerLegL.rotation.x = petambak.kneeLX;
        petambak.upperLegR.rotation.x = petambak.legRX;
        petambak.lowerLegR.rotation.x = petambak.kneeRX;
        petambak.upperArmL.rotation.x = petambak.armLX;
        petambak.upperArmL.rotation.z = petambak.armLZ;
        petambak.lowerArmL.rotation.x = petambak.elbowLX;
        petambak.upperArmR.rotation.x = petambak.armRX;
        petambak.upperArmR.rotation.z = petambak.armRZ;
        petambak.lowerArmR.rotation.x = petambak.elbowRX;

        petambak.upperTorso.rotation.x = petambak.torsoPitch;
        petambak.upperTorso.rotation.y = isWalking ? -wSin * 0.1 : Math.sin(elapsed * 1.1) * 0.03;
        petambak.headGroup.rotation.y = isWalking
          ? wSin * 0.08
          : preset.id === "petambak_closeup"
          ? Math.sin(elapsed * 1.3) * 0.07
          : Math.sin(elapsed * 0.85) * 0.16;
        petambak.headGroup.rotation.x = isWalking ? 0.04 : 0.02 + Math.sin(elapsed * 1.6) * 0.025;
        petambak.lowerTorso.position.y =
          0.46 -
          petambak.landingSquash * 0.085 +
          (isAirborne ? 0.02 : isWalking ? Math.abs(wSin) * 0.042 : Math.sin(elapsed * 2.2) * 0.01);

        petambak.root.position.set(petambak.x, smoothY, petambak.z);
        petambak.root.rotation.y = petambak.rotY;

        // Track Petambak Contact Shadow (softly scales down when jumping)
        petambakShadow.position.set(petambak.x, -0.775, petambak.z);
        const jumpLift = Math.max(0, smoothY - (-0.8));
        petambakShadow.scale.setScalar(clamp(1.0 - jumpLift * 0.45, 0.45, 1.0));

        // Petambak Action Queue State Machine (Feed Bucket, Night Flashlight LCD Check, Clean Moss, Remediate)
        const actState = petambakActionRef.current;
        const act = actState.active;
        let showBucket = false;
        let showFlashlight = false;
        let showRinse = false;
        let showBrush = false;
        let scrubbingPondIdx = -1;
        let activeThrowPond = -1;

        if (act) {
          const distToTarget = Math.hypot(
            petambak.x - petambakControlRef.current.targetX,
            petambak.z - petambakControlRef.current.targetZ
          );
          if (act.type === "FEED_PONDS") {
            const targetIdx = act.pondIndices[actState.queueIdx] ?? 0;
            if (actState.stage === "WALK_STORAGE") {
              if (distToTarget < 0.42) {
                actState.stage = "SCOOP";
                actState.stageStartedAt = now;
                setPetambakStatusText("🪣 Mengambil Pelet dari Tong...");
              }
            } else if (actState.stage === "SCOOP") {
              showBucket = true;
              petambak.upperTorso.rotation.x = 0.28;
              if (now - actState.stageStartedAt > 850) {
                actState.stage = "WALK_TARGET";
                actState.stageStartedAt = now;
                const feedWalkPts: Array<[number, number]> = [
                  [-3.85, 1.35],
                  [-1.32, 2.05],
                  [1.32, 2.05],
                  [3.85, 1.35],
                ];
                const [fx, fz] = feedWalkPts[targetIdx] ?? [-1.32, 2.05];
                walkPetambakTo(fx, fz, false);
                setPetambakStatusText(`🚶 Membawa Pakan ke Kolam ${targetIdx + 1}...`);
              }
            } else if (actState.stage === "WALK_TARGET") {
              showBucket = true;
              if (distToTarget < 0.45) {
                actState.stage = "DO_ACTION";
                actState.stageStartedAt = now;
                actState.throwingPondIdx = targetIdx;
                actionAnimRef.current.splashUntil = now + 2400;
                setPetambakStatusText(`🐟 Menabur Pelet ke Kolam ${targetIdx + 1}!`);
              }
            } else if (actState.stage === "DO_ACTION") {
              showBucket = true;
              activeThrowPond = targetIdx;
              const tp = pondPositions[targetIdx];
              petambak.rotY = Math.atan2(tp.x - petambak.x, tp.z - petambak.z);
              petambak.upperArmR.rotation.x = -1.35 + Math.sin(elapsed * 13) * 0.55;
              if (now - actState.stageStartedAt > 2000) {
                // Overfeeding cascade check!
                const curPond = pondsRef.current[targetIdx];
                const nextCount = (curPond?.feedCountWindow ?? 0) + 1;
                if (nextCount >= 3) {
                  handleUpdatePond(targetIdx, {
                    feedCountWindow: 0,
                    turbidityNtu: Math.min(160, (curPond?.turbidityNtu ?? 20) + 75),
                    tdsPpm: Math.min(820, (curPond?.tdsPpm ?? 290) + 340),
                    aeratorOn: true,
                    pumpOn: true,
                  });
                  setGameToast(
                    `⚠️ Overfeeding di Kolam ${targetIdx + 1}! Sisa pakan mengendap menaikkan Turbidity & TDS!`
                  );
                } else {
                  setPonds((prev) =>
                    prev.map((p, i) => (i === targetIdx ? { ...p, feedCountWindow: nextCount } : p))
                  );
                }
                if (actState.queueIdx + 1 < act.pondIndices.length) {
                  actState.queueIdx += 1;
                  actState.stage = "WALK_TARGET";
                  const nextIdx = act.pondIndices[actState.queueIdx];
                  const feedWalkPts: Array<[number, number]> = [
                    [-3.85, 1.35],
                    [-1.32, 2.05],
                    [1.32, 2.05],
                    [3.85, 1.35],
                  ];
                  const [nx, nz] = feedWalkPts[nextIdx] ?? [-1.32, 2.05];
                  walkPetambakTo(nx, nz, false);
                  setPetambakStatusText(`🚶 Lanjut beri makan Kolam ${nextIdx + 1}...`);
                } else {
                  actState.active = null;
                  actState.stage = "IDLE";
                  actState.throwingPondIdx = -1;
                  setPetambakStatusText("Petambak (Klik Aksi)");
                }
              }
            }
          } else if (act.type === "CHECK_LCD_OFFLINE") {
            showFlashlight = true;
            if (actState.stage === "WALK_TARGET" && distToTarget < 0.48) {
              actState.stage = "DO_ACTION";
              actState.stageStartedAt = now;
              setShowLcdModal(true);
              setPetambakStatusText("📟 Membaca LCD Lokal (UPS Aktif)");
            } else if (actState.stage === "DO_ACTION") {
              petambak.upperArmR.rotation.x = -1.15;
              if (now - actState.stageStartedAt > 3600) {
                actState.active = null;
                actState.stage = "IDLE";
                setPetambakStatusText(scId === "power_outage" ? "⚡ Mati Lampu! Klik Cek LCD" : "Petambak (Klik Aksi)");
              }
            }
          } else if (act.type === "CLEAN_MOSS") {
            const targetIdx = act.pondIndices[actState.queueIdx] ?? 0;
            showBrush = true;
            if (actState.stage === "WALK_TARGET" && distToTarget < 0.55) {
              actState.stage = "DO_ACTION";
              actState.stageStartedAt = now;
              setPetambakStatusText(`🧽 Menyikat Sensor Kolam ${targetIdx + 1}...`);
            } else if (actState.stage === "DO_ACTION") {
              scrubbingPondIdx = targetIdx;
              const tp = pondPositions[targetIdx];
              petambak.rotY = Math.atan2(tp.x - petambak.x, tp.z - petambak.z);
              petambak.upperArmR.rotation.x = -1.25 + Math.sin(elapsed * 18) * 0.42;
              petambak.upperArmR.rotation.z = -0.25 + Math.cos(elapsed * 18) * 0.25;
              if (now - actState.stageStartedAt > 1750) {
                setPonds((prev) =>
                  prev.map((p, i) =>
                    i === targetIdx ? { ...p, mossy: false, sparkleUntil: now + 2400 } : p
                  )
                );
                if (actState.queueIdx + 1 < act.pondIndices.length) {
                  actState.queueIdx += 1;
                  actState.stage = "WALK_TARGET";
                  const nextIdx = act.pondIndices[actState.queueIdx];
                  const nextWalkPts: Array<[number, number]> = [
                    [-3.85, 1.35],
                    [-1.32, 2.05],
                    [1.32, 2.05],
                    [3.85, 1.35],
                  ];
                  const [nx, nz] = nextWalkPts[nextIdx] ?? [-1.32, 2.05];
                  walkPetambakTo(nx, nz, false);
                  setPetambakStatusText(`🚶 Lanjut bersihkan Sensor Kolam ${nextIdx + 1}...`);
                } else {
                  actState.active = null;
                  actState.stage = "IDLE";
                  setMossCleaned(true);
                  setScenarioId("normal");
                  setWaFlowStep((prev) => (prev === "executing" ? "resolved" : prev));
                  setPetambakStatusText("Petambak (Klik Aksi)");
                  setGameToast("✅ Sensor sudah bersih kinclong! Data pembacaan kembali akurat.");
                }
              }
            }
          } else if (act.type === "START_GENSET") {
            showFlashlight = true;
            if (actState.stage === "WALK_TARGET" && distToTarget < 0.55) {
              actState.stage = "DO_ACTION";
              actState.stageStartedAt = now;
              setPetambakStatusText("🔋 Menyalakan Saklar Genset / Baterai...");
            } else if (actState.stage === "DO_ACTION") {
              petambak.rotY = Math.atan2(-1.68 - petambak.x, -0.32 - petambak.z);
              petambak.upperArmR.rotation.x = -1.2 + Math.sin(elapsed * 12) * 0.3;
              if (now - actState.stageStartedAt > 1100) {
                actState.active = null;
                actState.stage = "IDLE";
                setGensetActive(true);
                setScenarioId("normal");
                setWaFlowStep((prev) => (prev === "executing" ? "resolved" : prev));
                setPetambakStatusText("Petambak (Klik Aksi)");
                setGameToast("✅ Daya cadangan Genset / Baterai aktif! Lampu tambak & sinyal kembali online.");
              }
            }
          } else if (act.type === "REMEDIATE_POND") {
            if (actState.stage === "WALK_TARGET" && distToTarget < 0.55) {
              actState.stage = "DO_ACTION";
              actState.stageStartedAt = now;
            } else if (actState.stage === "DO_ACTION") {
              petambak.upperArmR.rotation.x = -1.0 + Math.sin(elapsed * 10) * 0.3;
              if (now - actState.stageStartedAt > 1500) {
                handleUpdatePond(act.pondIdx, {
                  ph: 7.2,
                  tempC: 28.3,
                  tdsPpm: 285,
                  turbidityNtu: 18,
                  waterLevel: "NORMAL",
                  mossy: false,
                  aeratorOn: act.pondIdx % 2 === 0,
                  pumpOn: false,
                });
                setScenarioId("normal");
                actState.active = null;
                actState.stage = "IDLE";
                setPetambakStatusText("Petambak (Klik Aksi)");
                setGameToast(`✅ Kolam ${act.pondIdx + 1} sudah ditangani Petambak dan kembali normal!`);
              }
            }
          }
        }
        petambakProps.feedBucket.visible = showBucket;
        petambakProps.flashlight.visible = showFlashlight;
        petambakProps.flashlightLight.intensity = showFlashlight ? 2.4 : 0;
        petambakProps.rinseBottle.visible = showRinse;
        petambakProps.cleanBrush.visible = showBrush;

        // Genset / Backup Battery Switch & LED state
        const isGensetOn = gensetActiveRef.current;
        gensetUnit.switchMesh.rotation.x = lerp(gensetUnit.switchMesh.rotation.x, isGensetOn ? -0.45 : 0.45, k);
        gensetUnit.ledMat.color.setHex(isGensetOn ? 0x10b981 : 0xef4444);
        gensetUnit.ledMat.emissive.setHex(isGensetOn ? 0x10b981 : 0xef4444);
        gensetUnit.ledMat.emissiveIntensity = isGensetOn ? 1.8 : 0.35;

        // Gentle face fill light tracks Petambak softly (no blowout glare!)
        faceFillLight.position.set(petambak.x + 0.4, smoothY + 1.52, petambak.z + 1.25);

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

        // 2. Smooth Simulation, Weather (Sun Heat / Rain) & Day/Night Sky Blending
        const isXrayActive = xrayModeRef.current || preset.id === "sensor_xray" || scId === "tds_pulse";
        const targetHubExplode = manualExplodeRef.current || isXrayActive ? 1.0 : preset.explodeHub;
        const targetPondExplode =
          preset.id === "pondsensor_pcb" || isXrayActive
            ? 1.0
            : manualExplodeRef.current
            ? 0.7
            : preset.explodePondBox;
        const isNightScenario = scId === "power_outage";
        const isRainScenario = scId === "temp_cold" || scId === "ph_acid";
        const isHeatScenario = scId === "temp_hot";
        smoothHubExplode = lerp(smoothHubExplode, targetHubExplode, k);
        smoothPondExplode = lerp(smoothPondExplode, targetPondExplode, k);
        smoothNight = lerp(smoothNight, isNightScenario ? 1 : 0, k);
        smoothComfort = lerp(smoothComfort, lightingModeRef.current === "comfort" ? 1 : 0, k);
        smoothOutage = lerp(smoothOutage, scId === "power_outage" ? 1 : 0, k);
        smoothFault = lerp(smoothFault, scId === "mud_watchdog" && !mossCleanedRef.current ? 1 : 0, k);

        skyUniforms.uNight.value = smoothNight;
        skyUniforms.uComfort.value = smoothComfort;
        skyUniforms.uSunHeat.value = lerp(skyUniforms.uSunHeat.value, isHeatScenario ? 1 : 0, k);
        skyUniforms.uRain.value = lerp(skyUniforms.uRain.value, isRainScenario ? 1 : 0, k);

        // 3D Rain Streaks Animation
        fxPool.rainInst.visible = isRainScenario;
        if (isRainScenario) {
          for (let ri = 0; ri < fxPool.rainDrops.length; ri++) {
            const rd = fxPool.rainDrops[ri];
            rd.y -= dt * rd.speed;
            if (rd.y < -0.8) rd.y = 9.2;
            dummyObj.position.set(rd.x, rd.y, rd.z);
            dummyObj.scale.set(1, 1, 1);
            dummyObj.updateMatrix();
            fxPool.rainInst.setMatrixAt(ri, dummyObj.matrix);
          }
          fxPool.rainInst.instanceMatrix.needsUpdate = true;
        }
        const baseKey = lerp(1.18, 1.04, smoothComfort);
        const baseHemi = lerp(0.64, 0.56, smoothComfort);
        keyLight.intensity = lerp(baseKey, 0.42, smoothNight);
        hemiLight.intensity = lerp(baseHemi, 0.36, smoothNight);
        renderer.toneMappingExposure = lerp(lerp(0.98, 0.93, smoothComfort), 0.88, smoothNight);
        const fogR = lerp(lerp(0.49, 0.25, smoothComfort), 0.08, smoothNight);
        const fogG = lerp(lerp(0.64, 0.36, smoothComfort), 0.14, smoothNight);
        const fogB = lerp(lerp(0.69, 0.37, smoothComfort), 0.20, smoothNight);
        sceneFog.color.setRGB(fogR, fogG, fogB);
        lanternLight.intensity = scId === "power_outage" ? 0 : lerp(0.45, 2.0, smoothNight);
        upsGlowLight.intensity = smoothOutage * (2.0 + 0.45 * Math.sin(elapsed * 6));
        upsShieldMat.opacity = smoothOutage * (0.45 + 0.25 * Math.sin(elapsed * 7));
        upsShield.rotation.y = elapsed * 1.4;

        // Adaptive Paranet Opacity: realistic shade canopy at eye level, ultra-sheer from top-down so ponds stay crystal clear!
        const topDownFade = clamp((orbitRef.current.pitch - 0.56) / 0.46, 0, 1);
        paranetMat.opacity = lerp(0.56, 0.11, topDownFade);

        // 3. Camera Smooth Orbit + 1:1 Free-Roam Petambak Follow
        if (!isReduced && !dragStateRef.current.dragging && preset.id === "corehub_pcb") {
          orbitRef.current.targetYaw += dt * 0.06;
        }
        orbitRef.current.yaw = lerp(orbitRef.current.yaw, orbitRef.current.targetYaw, isReduced ? 1 : 0.13);
        orbitRef.current.pitch = lerp(orbitRef.current.pitch, orbitRef.current.targetPitch, isReduced ? 1 : 0.13);
        orbitRef.current.dist = lerp(orbitRef.current.dist, orbitRef.current.targetDist, isReduced ? 1 : 0.14);

        const targetLookX =
          preset.id === "petambak_closeup" || preset.followPetambak
            ? petambak.x
            : preset.lookAt[0];
        const targetLookY =
          preset.id === "petambak_closeup"
            ? petambak.root.position.y + 1.24
            : preset.followPetambak
            ? petambak.root.position.y + 1.02
            : preset.lookAt[1];
        const targetLookZ =
          preset.id === "petambak_closeup" || preset.followPetambak
            ? petambak.z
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

        // Vibrate Aerator Air Pump playfully when 2-aerator boost is running
        const livePonds = pondsRef.current;
        const aeratorBoosting = livePonds.some((p) => p.aeratorCount === 2);
        aeratorPumpGrp.position.y = -0.58 + (aeratorBoosting ? Math.sin(elapsed * 42) * 0.025 : 0);
        aeratorPumpGrp.scale.setScalar(
          aeratorBoosting ? 1.0 + Math.sin(elapsed * 20) * 0.04 : highlightedId === "aerator_diffuser" ? 1.06 : 1.0
        );

        const isHardResetting = now < petambakActionRef.current.hardResetUntil;
        const anyDanger = livePonds.some(
          (p) => p.ph < 6.0 || p.ph > 8.8 || p.turbidityNtu > 85 || p.tdsPpm > 600 || p.waterLevel === "SURUT" || p.mossy
        );
        const alarmBlink = !isHardResetting && (anyDanger || scId === "power_outage");
        ledAlmMat.emissiveIntensity = alarmBlink ? 0.5 + 1.2 * Math.max(0, Math.sin(elapsed * 9)) : 0.08;
        ledStsMat.emissiveIntensity = isHardResetting ? 0.02 : scId === "power_outage" ? 0.25 + 0.5 * Math.max(0, Math.sin(elapsed * 6)) : 0.8 + 0.4 * Math.sin(elapsed * 3.5);
        ledFdrMat.emissiveIntensity = otaProgressRef.current !== null ? 1.6 : 0.05;

        // Hard Reset SW1 visual depress + Buzzer BZ1 Acoustic Waves + LittleFS Glow + ESP32 Processing Ring
        fxPool.sw1ButtonMesh.position.y = isHardResetting ? 0.068 : 0.085;
        fxPool.littleFsMat.emissiveIntensity = scId === "power_outage" ? 0.9 + 0.7 * Math.sin(elapsed * 5) : 0.12;
        fxPool.wifiOfflineCross.visible = scId === "power_outage";
        fxPool.espProcRingMesh.rotation.z = elapsed * 2.8;
        fxPool.espProcRingMat.opacity = isXrayActive || otaProgressRef.current !== null ? 0.72 : 0;

        for (let bw = 0; bw < fxPool.buzzerWaves.length; bw++) {
          const wave = fxPool.buzzerWaves[bw];
          if (alarmBlink) {
            const cyc = ((elapsed * 2.2 + bw * 0.5) % 1 + 1) % 1;
            wave.mesh.scale.setScalar(0.8 + cyc * 2.6);
            wave.mat.opacity = (1 - cyc) * 0.78;
          } else {
            wave.mat.opacity = 0;
          }
        }

        // 8 Individual Relay LEDs (2 per pond: ch0=Aerator, ch1=Pompa)
        for (let r = 0; r < relayLedMats.length; r++) {
          const pIdx = Math.floor(r / 2);
          const isPump = r % 2 === 1;
          const pState = livePonds[pIdx];
          const active = !isHardResetting && scId !== "power_outage" && (isPump ? pState?.pumpOn : pState?.aeratorOn);
          relayLedMats[r].color.setHex(active ? 0x7fd3a0 : 0x243633);
          relayLedMats[r].emissive.setHex(active ? 0x2ecc71 : 0x0b1614);
          relayLedMats[r].emissiveIntensity = active ? 1.35 : 0.05;
        }

        // 6. Ponds, 5 Physical Sensor Animations, Water Level, Moss Blob & Splash Ripples
        const tdsPulseWindow = scId === "tds_pulse" || isXrayActive ? Math.sin(elapsed * 4.5) > 0.25 : Math.sin(elapsed * 1.4) > 0.82;
        const splashing = activeThrowPond >= 0 || now < actionAnimRef.current.splashUntil;
        for (const p of pondActors) {
          const pState = livePonds[p.idx];
          const targetWaterY = pState.waterLevel === "SURUT" ? -0.06 : 0.2;
          p.waterDisc.position.y = lerp(p.waterDisc.position.y, targetWaterY, k);

          p.waterMat.uniforms.uTime.value = elapsed;
          p.waterMat.uniforms.uFault.value = pState.mossy ? 1 : 0;
          p.waterMat.uniforms.uTurbidity.value = clamp((pState.turbidityNtu - 18) / 110, 0, 1);
          p.waterMat.uniforms.uPhShift.value = pState.ph < 6.4 ? -(6.4 - pState.ph) : pState.ph > 8.4 ? pState.ph - 8.4 : 0;

          const boxLift = p.idx === 0 || isXrayActive ? smoothPondExplode : smoothPondExplode * 0.45;
          p.pondPcbGroup.position.y = 0.49 + boxLift * 0.24;
          p.ip67Lid.position.y = 0.56 + boxLift * 0.52;

          // 5-Sensor Physical Working Animations:
          const fs = p.fiveSensors;
          // 1) pH Ionic Halo
          fs.phHaloMat.color.setHex(pState.ph < 6.2 ? 0xff5252 : pState.ph > 8.6 ? 0xa855f7 : 0x2ecc71);
          const phPulse = 0.85 + 0.35 * Math.sin(elapsed * 4 + p.idx);
          fs.phHaloMesh.scale.setScalar(phPulse);
          // 2) DS18B20 Thermal Glow
          fs.tempAuraMat.color.setHex(pState.tempC > 32 ? 0xff5722 : pState.tempC < 24.5 ? 0x38bdf8 : 0x2ecc71);
          fs.tempRingMesh.position.y = -0.22 + ((elapsed * 0.28 + p.idx * 0.2) % 0.22);
          // 3) TDS Micro-Electric Arc gated by Q_TDS BC327
          p.qTdsGlowMat.emissiveIntensity = tdsPulseWindow ? 1.85 : 0.1;
          fs.tdsProbeMat.emissiveIntensity = tdsPulseWindow ? 1.55 : 0.12;
          fs.tdsArcMat.opacity = tdsPulseWindow ? 0.78 : 0.05;
          fs.tdsArcMesh.scale.setScalar(tdsPulseWindow ? 0.9 + 0.25 * Math.sin(elapsed * 18) : 0.6);
          // 4) Turbidity Optical LED Beam + Drifting Silt Particles
          const isTurbid = pState.turbidityNtu > 50;
          fs.siltCluster.visible = isTurbid;
          if (isTurbid) fs.siltCluster.rotation.y = elapsed * 1.4;
          fs.turbBeamMat.color.setHex(pState.mossy || isTurbid ? 0xff6b4a : 0x7fd3a0);
          fs.turbBeamMat.opacity = pState.mossy ? 0.15 : isTurbid ? 0.28 : 0.9;
          fs.turbProbeMat.emissive.setHex(pState.mossy ? 0xff5e52 : 0x6fcf97);
          fs.turbProbeMat.emissiveIntensity = pState.mossy ? 1.3 + 0.6 * Math.sin(elapsed * 10) : 0.3;
          // 5) Water Level Float Switch + Dry-Run Warning
          const targetFloatY = pState.waterLevel === "SURUT" ? -0.15 : 0.03;
          fs.floatBobber.position.y = lerp(fs.floatBobber.position.y, targetFloatY, k) + Math.sin(elapsed * 2.4 + p.idx) * 0.008;
          fs.dryRunRingMat.opacity = pState.waterLevel === "SURUT" ? 0.55 + 0.35 * Math.sin(elapsed * 8) : 0;

          // 5-Color Vertical Signal Beads ascending into PondSensor IP67
          for (const sb of fs.sensorBeads) {
            const cyc = ((elapsed * 0.85 + sb.phase) % 1 + 1) % 1;
            sb.mesh.position.set(sb.x, lerp(sb.startY, sb.endY, cyc), sb.z);
            sb.mesh.visible = isXrayActive || smoothPondExplode > 0.2;
          }

          p.mossGroup.visible = pState.mossy;
          p.diffuserMat.emissiveIntensity = pState.aeratorOn ? 1.7 : 0.2;
          p.aerator2Grp.visible = pState.aeratorOn && pState.aeratorCount === 2;

          // Dosing droplets (pH Up = emerald, pH Down = sky blue, Molasses = amber)
          const isDosing = pState.dosingMode !== "none";
          if (isDosing) {
            const dHex =
              pState.dosingMode === "ph_up"
                ? 0x10b981
                : pState.dosingMode === "ph_down"
                ? 0x38bdf8
                : 0xd97706;
            p.dosingDropMat.color.setHex(dHex);
            p.dosingDropMat.emissive.setHex(dHex);
            p.dosingRippleMat.color.setHex(dHex);
            for (let d = 0; d < p.dosingDrops.length; d++) {
              const cyc = ((elapsed * 2.4 + d * 0.2) % 1 + 1) % 1;
              p.dosingDrops[d].visible = true;
              p.dosingDrops[d].position.set(0.36, lerp(0.40, 0.19, cyc), -0.58);
            }
            const rCyc = ((elapsed * 2.0 + p.idx * 0.2) % 1 + 1) % 1;
            p.dosingRippleRing.position.y = p.waterDisc.position.y + 0.015;
            p.dosingRippleRing.scale.setScalar(0.5 + rCyc * 2.2);
            p.dosingRippleMat.opacity = (1 - rCyc) * 0.85;
          } else {
            for (let d = 0; d < p.dosingDrops.length; d++) {
              p.dosingDrops[d].visible = false;
            }
            p.dosingRippleMat.opacity = 0;
          }

          // Pump Water Stream (Air Surut Recovery)
          p.pumpStreamMesh.visible = pState.pumpFilling;
          p.pumpFoamRing.visible = pState.pumpFilling;
          if (pState.pumpFilling) {
            p.pumpFoamRing.position.y = p.waterDisc.position.y + 0.015;
            p.pumpFoamRing.scale.setScalar(0.85 + Math.sin(elapsed * 14 + p.idx) * 0.28);
          }

          // Scrubbing Moss Flakes + Clean Sparkles
          const isScrubbingThis = scrubbingPondIdx === p.idx;
          for (let mf = 0; mf < p.mossFlakes.length; mf++) {
            const fl = p.mossFlakes[mf];
            fl.visible = isScrubbingThis;
            if (isScrubbingThis) {
              const cyc = ((elapsed * 2.2 + mf * 0.17) % 1 + 1) % 1;
              const ang = mf * 1.1;
              fl.position.set(Math.cos(ang) * (0.06 + cyc * 0.14), -0.04 - cyc * 0.24, Math.sin(ang) * (0.06 + cyc * 0.14));
            }
          }
          const isSparkling = now < pState.sparkleUntil;
          p.sparkleGroup.visible = isSparkling;
          if (isSparkling) {
            p.sparkleGroup.rotation.y = elapsed * 4.5;
            p.sparkleGroup.scale.setScalar(0.85 + 0.35 * Math.sin(elapsed * 12));
          }

          if (splashing && (activeThrowPond < 0 || activeThrowPond === p.idx)) {
            const cyc = ((elapsed * 1.6 + p.idx * 0.27) % 1 + 1) % 1;
            p.splashRing.scale.setScalar(0.5 + cyc * 2.4);
            p.splashMat.opacity = (1 - cyc) * 0.72;
          } else {
            p.splashMat.opacity = 0;
          }
        }

        // Swimming Ikan Lele with strict wall containment inside 1.04m radius ponds
        const innerPondWallLimit = 0.86;
        const pipeCenterZ = -0.4;
        const pipeSafeR = 0.18;
        for (const fish of catfishRigs) {
          const isFeeding = scId === "manual_feeding" || activeThrowPond === fish.pondIdx;
          const isSurfacing = false;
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
          const isPondLow = livePonds[fish.pondIdx]?.waterLevel === "SURUT";
          fy = isPondLow ? clamp(fy - 0.14, -0.18, -0.10) : clamp(fy, -0.12, 0.09);

          fish.root.position.set(fx, fy, fz);
          fish.root.rotation.y = rotY;
          fish.root.rotation.x = rotX;
          updateCatfishSwim(fish, tailPhase, swimAmp, turnBend);
        }

        // 3 Dosing Storage Tanks & 3 Distribution Pipes Flow Animation (pH Up, pH Down, Molasses)
        const dosingKeys: DosingTankKey[] = ["ph_up", "ph_down", "molasses"];
        for (const dKey of dosingKeys) {
          const activeForMode = livePonds.some((p) => p.dosingMode === dKey);
          dosingTanks.ledMats[dKey].emissiveIntensity = activeForMode
            ? 1.6 + 0.6 * Math.sin(elapsed * 10)
            : 0.25;
          dosingTanks.pipeMats[dKey].emissiveIntensity = activeForMode ? 0.85 : 0.12;
          const flowInst = dosingTanks.flowInsts[dKey];
          flowInst.visible = activeForMode;
          if (activeForMode) {
            const modeCurves = dosingTanks.curves[dKey];
            for (let fi = 0; fi < 24; fi++) {
              const pIdx = fi % 4;
              if (livePonds[pIdx]?.dosingMode !== dKey) {
                dummyObj.scale.setScalar(0.0001);
                dummyObj.position.set(0, -10, 0);
                dummyObj.updateMatrix();
                flowInst.setMatrixAt(fi, dummyObj.matrix);
                continue;
              }
              const slot = Math.floor(fi / 4) / 6;
              const u = clamp(((elapsed * 0.72 + slot) % 1 + 1) % 1, 0.002, 0.998);
              modeCurves[pIdx].getPointAt(u, tmpVec);
              dummyObj.position.copy(tmpVec);
              dummyObj.scale.setScalar(0.85 + 0.35 * Math.sin(u * Math.PI));
              dummyObj.updateMatrix();
              flowInst.setMatrixAt(fi, dummyObj.matrix);
            }
            flowInst.instanceMatrix.needsUpdate = true;
          }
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

        // Rising Sparkling Oxygen Bubbles (per-pond 1 or 2 Aerators with blubub-blubub speed!)
        for (let b = 0; b < bubbleCount; b++) {
          const pIdx = b % 4;
          const pState = livePonds[pIdx];
          const pp = pondPositions[pIdx];
          const isSecondCol = Math.floor(b / 4) % 2 === 1;
          const colActive =
            scId !== "power_outage" &&
            pState.aeratorOn &&
            (!isSecondCol || pState.aeratorCount === 2);
          if (!colActive) {
            dummyObj.scale.setScalar(0.0001);
            dummyObj.position.set(pp.x, pp.y - 0.5, pp.z);
            dummyObj.updateMatrix();
            bubbleInst.setMatrixAt(b, dummyObj.matrix);
            continue;
          }
          const bSpeed = 0.55 * (pState.aeratorSpeed || 1);
          const bScale = pState.aeratorCount === 2 ? 1.45 : 0.85;
          const cyc = ((elapsed * bSpeed + b * 0.137) % 1 + 1) % 1;
          const ang = b * 2.399;
          const rad = (pState.aeratorCount === 2 ? 0.25 : 0.20) + Math.sin(cyc * 6 + b) * 0.04;
          const colOffsetX = isSecondCol ? 0.30 : -0.26;
          dummyObj.position.set(
            pp.x + colOffsetX + Math.cos(ang) * rad,
            pp.y - 0.15 + cyc * 0.38,
            pp.z + 0.16 + Math.sin(ang) * rad
          );
          dummyObj.scale.setScalar(bScale * (0.55 + 0.55 * Math.sin(cyc * Math.PI)));
          dummyObj.updateMatrix();
          bubbleInst.setMatrixAt(b, dummyObj.matrix);
        }
        bubbleInst.instanceMatrix.needsUpdate = true;

        // Manual Petambak Parabolic Pellet Scatter (NO X-Y Feeder!)
        const throwing = activeThrowPond >= 0;
        pelletInst.visible = throwing;
        if (throwing) {
          const tp = pondPositions[activeThrowPond];
          for (let pe = 0; pe < pelletCount; pe++) {
            const cyc = ((elapsed * 1.65 + pe * 0.087) % 1 + 1) % 1;
            const sx = lerp(petambak.x, tp.x + Math.sin(pe * 12.98) * 0.48, cyc);
            const sz = lerp(petambak.z, tp.z + Math.cos(pe * 78.23) * 0.48, cyc);
            const sy = lerp(0.45, tp.y + 0.18, cyc) + Math.sin(cyc * Math.PI) * 0.65;
            dummyObj.position.set(sx, sy, sz);
            dummyObj.scale.setScalar(1 - cyc * 0.25);
            dummyObj.updateMatrix();
            pelletInst.setMatrixAt(pe, dummyObj.matrix);
          }
          pelletInst.instanceMatrix.needsUpdate = true;
        }

        // Auto-Sync Burst Particles (LittleFS -> Cloud when PLN turns back ON!)
        const syncing = now < petambakActionRef.current.autoSyncUntil;
        fxPool.autoSyncInst.visible = syncing;
        if (syncing) {
          for (let si = 0; si < 36; si++) {
            const cyc = ((elapsed * 1.8 + si * 0.07) % 1 + 1) % 1;
            dummyObj.position.set(
              lerp(0.18, -0.35, cyc) + Math.sin(si * 5.1) * 0.18,
              lerp(0.55, 3.15, cyc),
              lerp(-0.65, -0.85, cyc) + Math.cos(si * 3.7) * 0.14
            );
            dummyObj.scale.setScalar(0.8 + Math.sin(cyc * Math.PI) * 0.5);
            dummyObj.updateMatrix();
            fxPool.autoSyncInst.setMatrixAt(si, dummyObj.matrix);
          }
          fxPool.autoSyncInst.instanceMatrix.needsUpdate = true;
        }

        // OTA Firmware Download Stream (Cloud -> ESP32 Antenna!)
        const otaRunning = otaProgressRef.current !== null;
        fxPool.otaInst.visible = otaRunning;
        if (otaRunning) {
          for (let oi = 0; oi < 28; oi++) {
            const cyc = ((elapsed * 1.5 + oi * 0.09) % 1 + 1) % 1;
            dummyObj.position.set(
              lerp(-0.35, -0.26, cyc) + Math.sin(oi * 4.3) * 0.12,
              lerp(3.15, 0.72, cyc),
              lerp(-0.85, -0.85, cyc) + Math.cos(oi * 2.9) * 0.12
            );
            dummyObj.scale.setScalar(0.85);
            dummyObj.updateMatrix();
            fxPool.otaInst.setMatrixAt(oi, dummyObj.matrix);
          }
          fxPool.otaInst.instanceMatrix.needsUpdate = true;
        }

        // WhatsApp Notification Billboard Float (cleanly above Rumah Jaga ridge!)
        cloudGroup.position.y = 3.24 + smoothHubExplode * 0.55 + Math.sin(elapsed * 1.9) * 0.05;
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

        tmpVec.set(petambak.x, petambak.root.position.y + 1.72, petambak.z);
        const showPetambakBadge =
          isInteractiveRef.current &&
          preset.id !== "petambak_closeup" &&
          orbitRef.current.dist < 15.5 &&
          orbitRef.current.pitch < 0.92;
        projectAndPlace(petambakTagRef.current, tmpVec, showPetambakBadge);

        const pinsEnabled = isInteractiveRef.current && showPinsRef.current && preset.id !== "petambak_closeup";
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
          } else if (hs.anchorType === "tank_ph_up") {
            dosingTanks.tankGroups.ph_up.localToWorld(tmpVec);
          } else if (hs.anchorType === "tank_ph_down") {
            dosingTanks.tankGroups.ph_down.localToWorld(tmpVec);
          } else if (hs.anchorType === "tank_molasses") {
            dosingTanks.tankGroups.molasses.localToWorld(tmpVec);
          } else if (hs.anchorType === "cloud_signal") {
            cloudGroup.localToWorld(tmpVec);
          } else if (hs.anchorType === "feed_storage") {
            tmpVec.set(4.15, 0.55, -1.35);
          }
          projectAndPlace(btn, tmpVec, true);
        }

        // Contextual 3D Bubble Menu Projection (clamped safely inside viewport!)
        const bt = bubbleTargetRef.current;
        const bubbleEl = bubbleDomRef.current;
        if (bt && bubbleEl && isInteractiveRef.current) {
          if (bt.kind === "pond") {
            const pp = pondPositions[bt.pondIdx] ?? pondPositions[0];
            tmpVec.set(pp.x, pp.y + 0.65, pp.z);
          } else if (bt.kind === "feed_storage") {
            tmpVec.set(4.15, 0.72, -1.35);
          } else if (bt.kind === "pondsensor") {
            const pp = pondPositions[bt.pondIdx] ?? pondPositions[0];
            tmpVec.set(pp.x, pp.y + 0.9, pp.z - 0.4);
          } else if (bt.kind === "corehub") {
            tmpVec.set(0, 1.25, -0.65);
          } else if (bt.kind === "pln_pole") {
            tmpVec.set(-2.15, 1.85, -0.55);
          } else {
            tmpVec.set(petambak.x, petambak.root.position.y + 1.8, petambak.z);
          }
          projVec.copy(tmpVec).project(camera);
          const bubbleW = bubbleEl.offsetWidth || 340;
          const bubbleH = bubbleEl.offsetHeight || 300;
          const sx = clamp(
            (projVec.x * 0.5 + 0.5) * vw,
            bubbleW * 0.5 + 12,
            Math.max(bubbleW * 0.5 + 14, vw - bubbleW * 0.5 - 12)
          );
          const sy = clamp(
            (-projVec.y * 0.5 + 0.5) * vh,
            bubbleH + 64,
            Math.max(bubbleH + 66, vh - 140)
          );
          bubbleEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          bubbleEl.style.opacity = "1";
        } else if (bubbleEl) {
          bubbleEl.style.opacity = "0";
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
      const aspect = w / h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      // Portrait-adaptive FOV so mobile phones frame all 4 ponds & Petambak cleanly!
      camera.fov = aspect < 0.95 ? clamp(42 / Math.pow(aspect, 0.36), 42, 58) : 42;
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
      disposePbrPack(pbrGrass);
      disposePbrPack(pbrDeck);
      disposePbrPack(pbrConcrete);
      disposePbrPack(pbrTarpaulin);
      disposePbrPack(pbrRoof);
      disposePbrPack(pbrFeedSack);
      disposePbrPack(pbrCorePcb);
      disposePbrPack(pbrPondPcb);
      contactShadowTex.dispose();
      wiremeshTex.dispose();
      paranetTex.dispose();
      barkTex.dispose();
      lcdTex.dispose();
      voltTex.dispose();
      waCardTex.dispose();
      gensetUnit.faceplateTex.dispose();
      dosingTanks.textures.forEach((t: any) => t.dispose?.());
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
        petambakControlRef.current.keys = { w: false, a: false, s: false, d: false, shift: false };
      }}
      aria-label="Simulasi 3D Tambak Ikan Lele & Alat BanyuWening"
      className={`relative h-full w-full overflow-hidden bg-[#132527] text-[#EDEAE2] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#38B2A3] ${
        isFullscreen ? "fixed inset-0 z-[100] h-[100dvh] w-screen rounded-none" : ""
      } ${className}`.trim()}
    >
      {/* ===================================================================== */}
      {/* FULL-SCREEN 1:1 3D TAMBAK WORLD CANVAS + CALLOUT PINS + HOVER TOOLTIP */}
      {/* ===================================================================== */}
      <div ref={hostRef} className="absolute inset-0 h-full w-full overflow-hidden">
        {fallbackMode ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-[#122423] text-[#EDEAE2]">
            <div className="mono-label text-[11px] font-bold text-[#7FD3A0]">PRATINJAU 3D BANYUWENING</div>
            <div className="mt-2 text-[19px] font-bold">Tambak &amp; Kotak Pintar 4 Kolam Lele</div>
            <p className="mt-2 max-w-[46ch] text-[14px] text-[#B6C7C3]">{activeScenario.plainNarration}</p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onPointerLeave={() => setHoveredHotspot(null)}
            onDoubleClick={isInteractive ? handleResetView : undefined}
            className={`absolute inset-0 block h-full w-full ${
              !isInteractive
                ? "pointer-events-none"
                : isDragging
                ? "cursor-grabbing"
                : hoveredHotspot
                ? "cursor-pointer"
                : "cursor-grab"
            }`}
            style={{ width: "100%", height: "100%", touchAction: isInteractive ? "none" : "auto" }}
          />
        )}

        {/* Friendly Dynamic Status Bubble above Petambak */}
        <button
          ref={petambakTagRef as any}
          type="button"
          onClick={() => setBubbleTarget({ kind: "petambak" })}
          className="absolute top-0 left-0 z-10 rounded-full bg-[#102321]/92 border border-[#E6B34A]/80 px-3 py-0.5 text-[11px] font-bold text-[#F5EFE6] shadow-md whitespace-nowrap transition-opacity duration-150 hover:bg-[#1A3B37]"
          style={{ opacity: 0 }}
        >
          {petambakStatusText}
        </button>

        {/* Contextual 3D Bubble Menu (Kolam 1-4, Tong Pakan, PondSensor, CoreHub, PLN, Petambak) */}
        <ContextualBubbleMenu
          bubbleRef={bubbleDomRef}
          target={bubbleTarget}
          ponds={ponds}
          selectedTargetScope={targetScope}
          onSelectTargetScope={setTargetScope}
          onTriggerV2Scenario={handleTriggerV2Scenario}
          isPowerOutage={scenarioId === "power_outage"}
          isBoxOpen={manualExplode}
          isXrayMode={xrayMode}
          hatMode={hatMode}
          onClose={() => setBubbleTarget(null)}
          onFeedPonds={handleFeedPonds}
          onToggleAerator={handleToggleAerator}
          onTogglePump={handleTogglePump}
          onTriggerScenario={(sid, pIdx) => handleSelectScenario(sid, pIdx)}
          onToggleXray={() => {
            setXrayMode((prev) => {
              const next = !prev;
              if (next) applyCameraPreset("sensor_xray");
              return next;
            });
          }}
          onToggleBoxOpen={() => setManualExplode((prev) => !prev)}
          onOpenLcdModal={() => setShowLcdModal(true)}
          onHardReset={handleHardReset}
          onStartOta={handleStartOta}
          onTogglePowerOutage={handleTogglePowerOutage}
          onPetambakCheckLcd={handlePetambakCheckLcd}
          onCleanMoss={handleCleanMoss}
          onToggleHat={handleToggleHat}
          onZoomPetambakFace={handleZoomPetambakFace}
        />

        {/* Eye-Comfort 3D Callout Labels */}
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
              className={`absolute top-0 left-0 z-10 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-md transition-colors whitespace-nowrap border ${
                isSelected
                  ? "bg-[#197D70] text-white border-[#8CE0D4]"
                  : "bg-[#102220]/88 text-[#EDEAE2] border-[#2E5751] hover:bg-[#193834]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${isSelected ? "bg-[#F2C94C]" : "bg-[#52C48A]"}`}
              />
              <span>{hs.designator}</span>
            </button>
          );
        })}

        {/* Hover Tooltip */}
        {hoveredHotspot && !isDragging && (
          <div
            className="pointer-events-none absolute z-30 rounded-xl bg-[#0F211F]/95 border border-[#2D5B54] px-3 py-1.5 text-[11.5px] shadow-xl whitespace-nowrap"
            style={{
              left: `${Math.min(hoveredHotspot.x + 14, (hostRef.current?.clientWidth ?? 800) - 220)}px`,
              top: `${Math.max(66, hoveredHotspot.y - 44)}px`,
            }}
          >
            <div className="font-bold text-[#F3F1EC]">{hoveredHotspot.label}</div>
            <div className="text-[10.5px] font-medium text-[#7FD3A0]">Klik untuk lihat penjelasan</div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SCROLL-SAFE ENTRY GATE OVERLAY (AUTO-FULLSCREEN ON ENTER)             */}
      {/* ===================================================================== */}
      {!isInteractive && (
        <div className="pointer-events-none absolute inset-0 z-25 flex flex-col items-center justify-center bg-gradient-to-b from-[#0A1817]/35 via-transparent to-[#0A1817]/60 px-4">
          <div className="pointer-events-auto w-full max-w-[430px] rounded-2xl bg-[#0D1E1C]/92 border border-[#2C5B54] px-5 py-5 sm:px-7 sm:py-6 text-center shadow-2xl backdrop-blur-md">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7FD3A0]">
              Simulasi Interaktif BanyuWening
            </div>
            <h3 className="mt-1.5 text-[19px] sm:text-[22px] font-bold text-[#F3F1EC] leading-snug">
              Jelajahi Dunia Tambak 3D
            </h3>
            <p className="mt-2 text-[12.5px] sm:text-[13px] leading-relaxed text-[#C2D3CF]">
              Kelilingi area tambak ikan lele, uji simulasi kerja alat secara langsung, dan lihat
              cara BanyuWening menjaga kualitas air kolam.
            </p>
            <div className="mt-5 flex items-center justify-center">
              <button
                type="button"
                onClick={handleEnterWorld}
                className="min-h-[46px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#197D70] hover:bg-[#1E9283] active:scale-[0.98] text-white border border-[#7FD3A0]/60 px-6 py-2.5 text-[13.5px] font-bold shadow-lg transition-all"
              >
                <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span>Masuk ke Dunia BanyuWening</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FLOATING TOP TOOLBAR (RESPONSIVE MOBILE SCROLL-BAR + DESKTOP BAR)     */}
      {/* ===================================================================== */}
      {isInteractive && (
        <>
          <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 px-2.5 sm:px-4 pt-[max(0.6rem,env(safe-area-inset-top))]">
            <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={handleExitWorld}
                title="Keluar dari dunia 3D dan mode layar penuh"
                className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold bg-[#2B1717]/94 text-[#F5B7B1] border border-[#8C3B3B] shadow-md hover:bg-[#3E2020] active:scale-[0.97] transition-all whitespace-nowrap"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Keluar Dunia 3D</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMiniLab((prev) => {
                    const next = !prev;
                    if (next) setShowGuideDrawer(false);
                    return next;
                  });
                }}
                aria-expanded={showMiniLab}
                className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold border shadow-md transition-all whitespace-nowrap ${
                  showMiniLab
                    ? "bg-[#1A6B9E] text-white border-[#7DD3FC]"
                    : "bg-[#0F211F]/92 text-[#EDEAE2] border-[#294D47] hover:bg-[#183430]"
                }`}
              >
                <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Lab 8 Skenario</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPhoneMockup((prev) => !prev)}
                aria-pressed={showPhoneMockup}
                className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold border shadow-md transition-all whitespace-nowrap ${
                  showPhoneMockup
                    ? "bg-[#1C8547] text-white border-[#7FD3A0]"
                    : "bg-[#0F211F]/92 text-[#EDEAE2] border-[#294D47] hover:bg-[#183430]"
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">HP Notif</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowGuideDrawer((prev) => {
                    const next = !prev;
                    if (next) setShowMiniLab(false);
                    if (next && window.innerWidth < 640) setSelectedHotspot(null);
                    return next;
                  });
                }}
                aria-expanded={showGuideDrawer}
                className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold border shadow-md transition-all whitespace-nowrap ${
                  showGuideDrawer
                    ? "bg-[#197D70] text-white border-[#7FD3A0]"
                    : "bg-[#0F211F]/92 text-[#EDEAE2] border-[#294D47] hover:bg-[#183430]"
                }`}
              >
                {showGuideDrawer ? (
                  <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Panduan 6 Bagian</span>
                <span className="sm:hidden">Panduan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 640) setShowGuideDrawer(false);
                  handleZoomPetambakFace();
                }}
                className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold bg-[#2B2412]/94 text-[#F5D68A] border border-[#D49B38]/65 shadow-md hover:bg-[#3A3017] transition-all whitespace-nowrap"
              >
                <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Lihat Wajah Petambak</span>
                <span className="sm:hidden">Wajah</span>
              </button>

              <button
                type="button"
                onClick={handleToggleHat}
                className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold bg-[#0F211F]/92 text-[#EDEAE2] border border-[#294D47] shadow-md hover:bg-[#183430] transition-all whitespace-nowrap"
              >
                <span>{hatMode === "caping" ? "Topi: Caping" : "Topi: Peci"}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleLighting}
                title="Ubah tingkat pencahayaan agar nyaman di mata"
                className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold bg-[#0F211F]/92 text-[#CFE8E2] border border-[#294D47] shadow-md hover:bg-[#183430] transition-all whitespace-nowrap"
              >
                {lightingMode === "comfort" ? (
                  <Moon className="w-3.5 h-3.5 text-[#7FD3A0]" aria-hidden="true" />
                ) : (
                  <CloudSun className="w-3.5 h-3.5 text-[#F2C94C]" aria-hidden="true" />
                )}
                <span>{lightingMode === "comfort" ? "Malam Sejuk" : "Pagi Sejuk"}</span>
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                className="min-h-[40px] shrink-0 max-w-[195px] sm:max-w-[235px] rounded-xl border border-[#294D47] bg-[#0F211F]/94 px-2.5 py-1 text-[12px] font-semibold text-[#EDEAE2] shadow-md"
              >
                {cameraPresetList.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#0F211F] text-[#EDEAE2]">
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
                className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-[12px] font-bold border shadow-md transition-all whitespace-nowrap ${
                  manualExplode
                    ? "bg-[#D9822B] text-white border-[#F6C979]"
                    : "bg-[#0F211F]/92 text-[#EDEAE2] border-[#294D47] hover:bg-[#183430]"
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{manualExplode ? "Tutup Kotak" : "Buka Kotak"}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPins((prev) => !prev)}
                aria-pressed={showPins}
                className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-[12px] font-semibold border shadow-md transition-all whitespace-nowrap ${
                  showPins
                    ? "bg-[#163A35]/94 text-[#8CE0D4] border-[#2D6E64]"
                    : "bg-[#0F211F]/88 text-[#8AA39E] border-[#223C38]"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Label</span>
              </button>
            </div>
          </div>

          {/* Subtle Floating Live Status Banner (auto-hidden on small phones when a panel is open so zero overlap!) */}
          <div
            className={`pointer-events-none absolute top-[102px] lg:top-[60px] left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] sm:max-w-[540px] ${
              showGuideDrawer || selectedHotspot ? "hidden sm:block" : ""
            }`}
          >
            <div className="rounded-xl bg-[#0E1E1C]/88 border border-[#294D47] px-3.5 py-1.5 text-center text-[11.5px] sm:text-[12.5px] font-medium text-[#E8E4DB] shadow-lg backdrop-blur-sm">
              {gameToast}
            </div>
          </div>

      {/* ===================================================================== */}
      {/* INTERACTIVE 12-SCENARIO MINI-LAB DRAWER & ZOOMED LCD 16x2 MODAL       */}
      {/* ===================================================================== */}
      <ScenarioMiniLabDrawer
        open={showMiniLab}
        ponds={ponds}
        activePondIdx={activePondIdx}
        isPowerOutage={scenarioId === "power_outage"}
        offlineLogsCount={offlineLogsCount}
        isXrayMode={xrayMode}
        otaProgress={otaProgress}
        mlState={mlState}
        validationCount={mlValidationCount}
        onSelectPondIdx={setActivePondIdx}
        onUpdatePond={handleUpdatePond}
        onTriggerScenario={(sid, pIdx) => handleSelectScenario(sid, pIdx)}
        onTogglePowerOutage={handleTogglePowerOutage}
        onPetambakCheckLcd={handlePetambakCheckLcd}
        onToggleXray={() => {
          setXrayMode((prev) => {
            const next = !prev;
            if (next) applyCameraPreset("sensor_xray");
            return next;
          });
        }}
        onHardReset={handleHardReset}
        onStartOta={handleStartOta}
        onFieldValidateMl={() => {
          setMlValidationCount((v) => v + 1);
          setGameToast("🧠 Validasi lapangan tercatat! Model Random Forest Self-Learning diperbarui.");
        }}
        onClose={() => setShowMiniLab(false)}
      />

      <LcdZoomModal
        open={showLcdModal}
        line1={
          scenarioId === "power_outage"
            ? "PLN MATI!UPS8.2V"
            : activeScenario.lcdLine1
        }
        line2={
          scenarioId === "power_outage"
            ? `OFFLINE LOG:${String(offlineLogsCount).padStart(2, "0")}  `
            : activeScenario.lcdLine2
        }
        isPowerOutage={scenarioId === "power_outage"}
        isDanger={mlState.status === "BAHAYA"}
        vbusText={scenarioId === "power_outage" ? "UPS 2S 8.2V" : "PLN 12.1V"}
        offlineLogsCount={offlineLogsCount}
        onClose={() => setShowLcdModal(false)}
      />

      {/* ===================================================================== */}
      {/* IN-STAGE FLOATING LEFT GUIDEBOOK PANEL (EYE-COMFORT DARK SLATE)       */}
      {/* ===================================================================== */}
      {showGuideDrawer && (
        <aside
          aria-label="Panduan enam bagian utama alat BanyuWening"
          className="absolute top-[64px] left-3 sm:left-4 bottom-[150px] z-30 w-[calc(100%-24px)] sm:w-[360px] flex flex-col rounded-2xl bg-[#0F201E]/94 border border-[#294D47] shadow-2xl backdrop-blur-md overflow-hidden"
        >
          <div className="shrink-0 px-4 pt-3.5 pb-2.5 bg-[#142C29] border-b border-[#294D47]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] leading-tight tracking-[-0.02em] font-bold text-[#F3F1EC]">
                  {heading1}{" "}
                  <span className="editorial-serif text-[#7FD3A0] font-normal">{heading2}</span>
                </h2>
                <p className="mt-1 text-[12px] leading-snug text-[#B6C7C3]">{asideText}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideDrawer(false)}
                aria-label="Tutup panduan"
                className="min-h-[34px] min-w-[34px] rounded-xl bg-[#1B3A36] border border-[#2E5B54] grid place-items-center text-[#EDEAE2] hover:bg-[#197D70] hover:text-white shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-[#203D39] px-2.5 py-2">
            {chapters.map((item) => {
              const isOpen = activePhase === item.phase;
              const scenarioSpec = SIMULATION_SCENARIOS[item.defaultScenario];
              return (
                <div
                  key={item.phase}
                  className={`rounded-xl transition-colors my-1 ${
                    isOpen ? "bg-[#17332F]" : "hover:bg-[#142B28]"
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
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#197D70] text-[11px] font-bold text-white">
                          {item.num}
                        </span>
                        <span className="text-[13px] font-bold text-[#F3F1EC] leading-snug">
                          {item.label}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 mt-1 text-[#7FD3A0] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-0.5 space-y-2">
                      <p className="text-[12px] leading-relaxed text-[#C4D4D0]">{item.summary}</p>
                      <div className="rounded-xl bg-[#292313] border border-[#8E6A28]/55 px-2.5 py-2 text-[12px] leading-snug text-[#F0DFB6]">
                        <strong className="text-[#F2C94C]">Untungnya buat petambak:</strong>{" "}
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
                                className="rounded-lg bg-[#0F211F] border border-[#2C5852] px-2.5 py-1 text-[11px] font-semibold text-[#9BE0D3] hover:bg-[#197D70] hover:text-white transition-colors"
                              >
                                {hs.designator}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectScenario(item.defaultScenario)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#229150] hover:bg-[#1D7E45] px-3 py-1.5 text-[11.5px] font-bold text-white shadow-sm"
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
      {/* FLOATING RIGHT CAMERA CONTROLS + RESPONSIVE INSPECTOR CARD            */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute top-[102px] lg:top-[62px] right-2.5 sm:right-4 z-20 flex flex-col items-end gap-2 max-w-[calc(100%-20px)]">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-[#0F211F]/92 p-1 border border-[#294D47] shadow-lg">
          <button
            type="button"
            onClick={() => handleRotateStep(-0.32)}
            aria-label="Putar kamera ke kiri"
            title="Putar kiri"
            className="hidden sm:grid h-8 w-8 rounded-lg bg-[#16302D] hover:bg-[#1E443F] text-[15px] font-bold text-[#EDEAE2] place-items-center"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={() => handleRotateStep(0.32)}
            aria-label="Putar kamera ke kanan"
            title="Putar kanan"
            className="hidden sm:grid h-8 w-8 rounded-lg bg-[#16302D] hover:bg-[#1E443F] text-[15px] font-bold text-[#EDEAE2] place-items-center"
          >
            ↷
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(-1.15)}
            aria-label="Perbesar zoom"
            title="Perbesar (atau Scroll / Cubit)"
            className="hidden sm:grid h-8 w-8 rounded-lg bg-[#16302D] hover:bg-[#1E443F] text-[16px] font-bold text-[#EDEAE2] place-items-center"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(1.15)}
            aria-label="Perkecil zoom"
            title="Perkecil (atau Scroll / Cubit)"
            className="hidden sm:grid h-8 w-8 rounded-lg bg-[#16302D] hover:bg-[#1E443F] text-[16px] font-bold text-[#EDEAE2] place-items-center"
          >
            −
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset sudut kamera"
            title="Reset sudut"
            className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg bg-[#193D38] hover:bg-[#197D70] text-[15px] font-bold text-[#7FD3A0] hover:text-white grid place-items-center"
          >
            ⟲
          </button>
        </div>

        {/* Multi-Channel Phone Notification Mockup (Storyboard V2 Smartphone WA + Right Action Button) */}
        <PhoneNotificationMockup
          visible={showPhoneMockup && !selectedHotspot}
          activeV2Scenario={activeV2Scenario}
          targetScope={targetScope}
          waFlowStep={waFlowStep}
          onExecuteWaAction={handleExecuteWaAction}
          isPowerOutage={scenarioId === "power_outage"}
          offlineLogsCount={offlineLogsCount}
          lastSyncCount={lastSyncCount}
          pond={ponds[mlState.triggeredPondIdx] ?? ponds[0]}
          mlState={mlState}
          acknowledged={alertAcknowledged}
          onAcknowledge={handleAcknowledgeAlert}
          onClose={() => {
            clearWaTimers();
            setShowPhoneMockup(false);
            setActiveV2Scenario(null);
            setWaFlowStep("idle");
          }}
        />

        {/* Desktop Right Inspector Card (sm+) / Mobile Bottom-Sheet Card (< sm) */}
        {selectedHotspot && (
          <div className="pointer-events-auto fixed sm:static inset-x-2.5 bottom-[154px] sm:inset-auto sm:w-[350px] max-h-[42dvh] sm:max-h-[calc(100dvh-260px)] overflow-y-auto overscroll-contain rounded-2xl bg-[#0F201E]/96 border border-[#2C5B54] p-3.5 sm:p-4 shadow-2xl z-30">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded-md bg-[#163833] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#7FD3A0]">
                  {selectedHotspot.categoryLabel}
                </span>
                <div className="mt-1 text-[15.5px] font-bold text-[#F3F1EC] leading-snug">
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
                className="min-h-[32px] min-w-[32px] rounded-lg bg-[#193430] hover:bg-[#C93B3B] text-[#EDEAE2] grid place-items-center shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 rounded-xl bg-[#142D2A] border border-[#254E48] px-3 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7FD3A0]">
                INI APA?
              </div>
              <p className="mt-0.5 text-[12.5px] font-medium leading-snug text-[#F0EDE6]">
                {selectedHotspot.mainFunction}
              </p>
            </div>

            <div className="mt-2.5 rounded-xl bg-[#282213] border border-[#8A6828]/50 px-3 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2C94C]">
                GUNANYA BUAT APA?
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-[#F0DFB6]">
                {selectedHotspot.clientPitch}
              </p>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-[#BACAC6]">
              <strong className="text-[#F3F1EC]">Cara kerja gampangnya:</strong>{" "}
              {selectedHotspot.plainDetail}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {selectedHotspot.id === "petambak_character" ? (
                <button
                  type="button"
                  onClick={handleToggleHat}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#D9822B] hover:bg-[#C17020] px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm"
                >
                  <span>Ganti Topi ({hatMode === "caping" ? "Peci" : "Caping"})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSelectScenario(selectedHotspot.relatedScenario)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#229150] hover:bg-[#1C7A43] px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mainkan Aksinya</span>
                </button>
              )}
              {selectedHotspot.board === "corehub" && (
                <button
                  type="button"
                  onClick={() => setManualExplode((prev) => !prev)}
                  className="min-h-[36px] rounded-lg border border-[#2C5B54] bg-[#142D2A] px-3 py-1 text-[12px] font-semibold text-[#EDEAE2] hover:bg-[#1C3F3B]"
                >
                  {manualExplode ? "Tutup Kotak" : "Buka Isi Kotak"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Proximity Action Button when Petambak walks onto a Station */}
      {nearbyStationPhase !== null && !selectedHotspot && (
        <div className="absolute bottom-[184px] left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => handleJumpStation(nearbyStationPhase)}
            className="inline-flex items-center gap-2 rounded-full bg-[#D9A738] text-[#10201E] border border-[#F8E2A6] px-4 py-1.5 text-[12px] font-bold shadow-xl hover:bg-[#E7B84E] transition-colors whitespace-nowrap"
          >
            <span>Lihat Dekat: {ARCH_CHAPTERS[nearbyStationPhase].stationName}</span>
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FLOATING BOTTOM ACTION BAR: 5 TARGET KOLAM + JOYSTICK + SCENARIOS     */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 px-2.5 sm:px-5 pb-[max(0.55rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto rounded-2xl bg-[#0E1E1C]/94 border border-[#284B46] shadow-2xl backdrop-blur-md px-2.5 sm:px-3.5 py-2 flex flex-col gap-1.5">
          {/* Row 0: 5 Tombol Target Kolam (Semua Kolam 1-4 & Kolam 1/2/3/4) + Reset Normal */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#1f493b]/80 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Pilih Target Kolam Simulasi (5 Tombol)"
          >
            <span className="hidden md:inline-block text-[10.5px] font-extrabold uppercase tracking-wider text-[#6ee7b7] shrink-0 mr-0.5">
              Target Kolam:
            </span>
            <button
              type="button"
              onClick={() => setTargetScope("all")}
              aria-pressed={targetScope === "all"}
              className={`min-h-[34px] shrink-0 rounded-xl px-2.5 py-1 text-[11.5px] font-extrabold border transition-colors whitespace-nowrap ${
                targetScope === "all"
                  ? "bg-[#15803d] border-[#4ade80] text-white shadow-sm"
                  : "bg-[#0f241d] border-[#2d5a4b] text-[#d1fae5] hover:bg-[#1e473a]"
              }`}
            >
              [1] Semua Kolam (1–4)
            </button>
            {([0, 1, 2, 3] as const).map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setTargetScope(idx)}
                aria-pressed={targetScope === idx}
                className={`min-h-[34px] shrink-0 rounded-xl px-2.5 py-1 text-[11.5px] font-bold border transition-colors whitespace-nowrap ${
                  targetScope === idx
                    ? "bg-[#15803d] border-[#4ade80] text-white shadow-sm"
                    : "bg-[#0f241d] border-[#2d5a4b] text-[#d1fae5] hover:bg-[#1e473a]"
                }`}
              >
                [{idx + 2}] Kolam {idx + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setBubbleTarget({ kind: "petambak" })}
              className="min-h-[34px] shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold bg-[#16352b] hover:bg-[#1e473a] border border-[#34d399]/60 text-[#a7f3d0] whitespace-nowrap ml-auto"
            >
              🧑‍🌾 Menu Petambak
            </button>
            <button
              type="button"
              onClick={() => handleSelectScenario("normal")}
              className="min-h-[34px] shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold bg-[#14532d] hover:bg-[#166534] border border-[#4ade80]/70 text-[#dcfce7] whitespace-nowrap"
            >
              ☀️ Reset Normal
            </button>
          </div>
          {/* Row 1: Thumb Joystick + Touch Loncat Button + Horizontal-Scroll Scenario Strip on Mobile */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 shrink-0">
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
                className="relative h-12 w-12 sm:h-11 sm:w-11 shrink-0 rounded-full bg-[#152E2B] border-2 border-[#2D7A6E] grid place-items-center select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
              >
                <div
                  className="h-5 w-5 sm:h-4 sm:w-4 rounded-full bg-[#52C49A] shadow-md transition-transform duration-75"
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                />
              </div>

              {/* Ergonomic Mobile/Desktop Jump Button (Spacebar equivalent for touchscreens!) */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  triggerJump();
                }}
                aria-label="Loncat (Space)"
                title="Loncat (atau tekan Space)"
                className="min-h-[44px] sm:min-h-[38px] shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#183834] hover:bg-[#1E4B45] active:scale-95 text-[#8CE0D4] border border-[#2D6E64] px-2.5 sm:px-3 text-[12px] font-bold shadow-sm select-none touch-none transition-transform"
              >
                <ArrowUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Loncat</span>
              </button>

              <div className="hidden xl:block text-[11px] font-medium leading-tight text-[#AFC4BF] max-w-[215px]">
                {stageFocused
                  ? "W/A/S/D jalan · Shift lari · Space loncat · Scroll/Cubit zoom"
                  : "Joystick / klik lantai · Space loncat · Scroll/Cubit zoom"}
              </div>
            </div>

            <div
              className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="group"
              aria-label="Tombol aksi simulasi 3D BanyuWening"
            >
              {scenarioList.map((sc) => {
                const active = scenarioId === sc.id;
                const activeTone =
                  sc.tone === "waspada"
                    ? "bg-[#C77624] text-white border-[#F2BA68]"
                    : sc.tone === "bahaya"
                    ? "bg-[#C43C3C] text-white border-[#F09292]"
                    : sc.tone === "brand"
                    ? "bg-[#1A6B9E] text-white border-[#7DC2ED]"
                    : "bg-[#1D7E4E] text-white border-[#7FD3A0]";
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleSelectScenario(sc.id)}
                    aria-pressed={active}
                    className={`min-h-[40px] sm:min-h-[36px] shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold border transition-all whitespace-nowrap ${
                      active
                        ? activeTone
                        : "bg-[#152C29] text-[#E4E0D8] border-[#264843] hover:bg-[#1C3A36]"
                    }`}
                  >
                    <span>{sc.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: 3 Compact Status Pills + Concise Explanation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 sm:gap-2 items-center">
            <div className="lg:col-span-5 grid grid-cols-3 gap-1.5 text-[10.5px] sm:text-[11px]">
              <div className="rounded-xl bg-[#142A27] border border-[#234540] px-2 sm:px-2.5 py-1 sm:py-1.5 min-w-0">
                <div className="text-[9px] sm:text-[9.5px] font-bold uppercase text-[#8CA6A1]">Listrik</div>
                <div
                  className={`font-bold truncate ${
                    scenarioId === "power_outage" ? "text-[#F2C94C]" : "text-[#7FD3A0]"
                  }`}
                >
                  {activeScenario.vbusVolt}
                </div>
              </div>

              <div className="rounded-xl bg-[#142A27] border border-[#234540] px-2 sm:px-2.5 py-1 sm:py-1.5 min-w-0">
                <div className="text-[9px] sm:text-[9.5px] font-bold uppercase text-[#8CA6A1]">Air Kolam</div>
                <div className="font-bold text-[#F0EDE6] truncate">
                  pH {activeScenario.ph} · {activeScenario.tempC}
                </div>
              </div>

              <div className="rounded-xl bg-[#142A27] border border-[#234540] px-2 sm:px-2.5 py-1 sm:py-1.5 min-w-0">
                <div className="text-[9px] sm:text-[9.5px] font-bold uppercase text-[#8CA6A1]">Ikan Lele</div>
                <div className="font-bold text-[#8CE0D4] truncate">
                  {activeScenario.fishBehaviorText}
                </div>
              </div>
            </div>

            <div className="hidden sm:block lg:col-span-7 rounded-xl bg-[#142D2A] border border-[#26504A] px-3 py-1.5 text-[11.5px] leading-snug text-[#E4E0D8]">
              <strong className="text-[#7FD3A0] mr-1">Penjelasan Gampang:</strong>
              <span>{activeScenario.plainNarration}</span>
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
