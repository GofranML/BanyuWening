import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Layers, MapPin, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, Play, X } from "lucide-react";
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

function createStudioEnv(THREE: any, renderer: any): any {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const roomMat = new THREE.MeshBasicMaterial({ color: 0x101a19, side: THREE.BackSide });
  const room = new THREE.Mesh(boxGeo, roomMat);
  room.scale.set(28, 22, 28);
  envScene.add(room);

  const panels: Array<[number, number, number, number, number, number, number, number]> = [
    [-8.5, 7.2, 7.8, 7.0, 4.5, 0.2, 1.4, 0xf2efe7],
    [9.2, 5.6, -5.8, 5.8, 4.4, 0.2, 1.2, 0x8cc2ba],
    [0, 9.6, 0.8, 7.0, 0.2, 7.0, 1.32, 0xd6c39a],
    [-4.8, 2.8, -8.5, 4.8, 2.6, 0.2, 0.92, 0x33706a],
    [5.8, 3.4, 8.2, 4.4, 2.4, 0.2, 0.96, 0xf2efe7],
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
 * Procedural wood-composite boardwalk plank texture for the tambak walkway deck.
 */
function createBoardwalkDeckTexture(THREE: any, maxAniso: number) {
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1E302E";
  ctx.fillRect(0, 0, W, H);

  const planks = 12;
  const plankH = H / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const toneShift = (i % 3) * 5 - 4;
    ctx.fillStyle = `rgb(${29 + toneShift}, ${48 + toneShift}, ${45 + toneShift})`;
    ctx.fillRect(0, y + 2, W, plankH - 4);

    // Subtle wood grain lines
    ctx.strokeStyle = "rgba(140, 194, 186, 0.055)";
    ctx.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 7 + g * 8);
      ctx.bezierCurveTo(W * 0.3, y + 5 + g * 8, W * 0.7, y + 10 + g * 8, W, y + 7 + g * 8);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = "#0F1B1A";
    ctx.fillRect(0, y, W, 3);

    // Recessed stainless deck screw heads
    ctx.fillStyle = "rgba(210, 224, 220, 0.24)";
    for (const sx of [32, 168, 344, 480]) {
      ctx.beginPath();
      ctx.arc(sx, y + plankH * 0.5, 2.2, 0, Math.PI * 2);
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
 * Generates high-DPI Double-Layer FR-4 Texture for BanyuWening CoreHub PCB.
 */
function createCoreHubV4PcbTexture(THREE: any, maxAniso: number) {
  const W = 1024;
  const H = 696;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0C3B2E";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(24, 102, 78, 0.42)";
  ctx.fillRect(14, 14, W - 28, H - 28);

  // Wi-Fi Antenna keepout cutout
  ctx.fillStyle = "#08221A";
  ctx.fillRect(325, 14, 195, 76);
  ctx.strokeStyle = "rgba(214, 195, 154, 0.55)";
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(325, 14, 195, 76);
  ctx.setLineDash([]);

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
 * Generates high-DPI Double-Layer FR-4 Texture for PondSensor PCB.
 */
function createPondSensorV3PcbTexture(THREE: any, maxAniso: number) {
  const W = 512;
  const H = 384;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0D4234";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(28, 118, 92, 0.35)";
  ctx.fillRect(10, 10, W - 20, H - 20);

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
 * High-DPI Roblox Face Decal Texture (512x512) for the classic beveled-cylinder Roblox head.
 */
function createRobloxFaceTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  // Warm Indonesian farmer skin base
  ctx.fillStyle = "#DEA77B";
  ctx.fillRect(0, 0, S, S);

  // Subtle top/bottom ambient shading around cylinder
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, "rgba(110, 68, 38, 0.14)");
  grad.addColorStop(0.25, "rgba(255, 235, 210, 0.08)");
  grad.addColorStop(0.75, "rgba(255, 235, 210, 0)");
  grad.addColorStop(1, "rgba(110, 68, 38, 0.22)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Front face centered around u = 0.5 (x = 256)
  const cx = 256;
  const eyeY = 236;
  const eyeOffset = 38;

  // Soft warm cheek blush
  for (const side of [-1, 1]) {
    const cg = ctx.createRadialGradient(cx + side * 58, eyeY + 34, 4, cx + side * 58, eyeY + 34, 24);
    cg.addColorStop(0, "rgba(218, 118, 96, 0.34)");
    cg.addColorStop(1, "rgba(218, 118, 96, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx + side * 58, eyeY + 34, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Friendly curved eyebrows
  ctx.strokeStyle = "#241913";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (eyeOffset - 16), eyeY - 30);
    ctx.quadraticCurveTo(cx + side * eyeOffset, eyeY - 39, cx + side * (eyeOffset + 16), eyeY - 28);
    ctx.stroke();
  }

  // Expressive glossy Roblox eyes with specular catchlights
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOffset;
    // Eye socket outer oval
    ctx.fillStyle = "#161412";
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 13.5, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle iris highlight ring
    ctx.fillStyle = "#3A281E";
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 4, 8, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main crisp white catchlight
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(ex - 4.5, eyeY - 6, 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Secondary micro catchlight
    ctx.beginPath();
    ctx.arc(ex + 4, eyeY + 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nose bridge accent
  ctx.strokeStyle = "rgba(130, 78, 44, 0.38)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, eyeY + 14);
  ctx.quadraticCurveTo(cx + 4, eyeY + 24, cx - 2, eyeY + 28);
  ctx.stroke();

  // Confident, warm Roblox smile
  ctx.strokeStyle = "#2A1A14";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 32, eyeY + 46);
  ctx.quadraticCurveTo(cx, eyeY + 72, cx + 32, eyeY + 46);
  ctx.stroke();

  // Smile dimples
  ctx.fillStyle = "rgba(120, 68, 40, 0.35)";
  ctx.beginPath();
  ctx.arc(cx - 35, eyeY + 44, 3, 0, Math.PI * 2);
  ctx.arc(cx + 35, eyeY + 44, 3, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Woven Bamboo Caping Texture (512x512) for the Roblox HatAttachment accessory.
 */
function createCapingWeaveTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#D9B875";
  ctx.fillRect(0, 0, S, S);

  // Diagonal bamboo plait strips
  for (let i = -S; i < S * 2; i += 18) {
    ctx.strokeStyle = "rgba(155, 114, 52, 0.42)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.strokeStyle = "rgba(245, 224, 174, 0.36)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(i + 9, 0);
    ctx.lineTo(i - S + 9, S);
    ctx.stroke();
  }

  // Concentric rattan ribs
  for (let y = 24; y < S; y += 36) {
    ctx.fillStyle = "rgba(130, 92, 38, 0.45)";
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

/**
 * High-DPI Roblox Classic Shirt + Aqua-Pine BanyuWening Field Vest Texture (512x512).
 */
function createPetambakVestTexture(THREE: any, maxAniso: number) {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;

  // Aqua-Pine utility vest fabric
  ctx.fillStyle = "#19685E";
  ctx.fillRect(0, 0, S, S);

  // Subtle woven canvas texture
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  for (let y = 0; y < S; y += 8) {
    ctx.fillRect(0, y, S, 2);
  }

  // Center cream shirt V-neck opening & zipper placket
  ctx.fillStyle = "#F2EFE7";
  ctx.beginPath();
  ctx.moveTo(192, 0);
  ctx.lineTo(320, 0);
  ctx.lineTo(256, 128);
  ctx.closePath();
  ctx.fill();

  // Center heavy-duty vest zipper track
  ctx.fillStyle = "#0F2925";
  ctx.fillRect(248, 120, 16, 392);
  ctx.fillStyle = "#D6C39A";
  for (let z = 132; z < 500; z += 18) {
    ctx.fillRect(252, z, 8, 8);
  }

  // High-visibility sage reflective trim bands
  ctx.fillStyle = "#8CC2BA";
  ctx.fillRect(24, 315, 206, 20);
  ctx.fillRect(282, 315, 206, 20);

  // Left & Right stitched chest pocket outlines
  ctx.strokeStyle = "#0F3D37";
  ctx.lineWidth = 6;
  ctx.strokeRect(52, 160, 150, 122);
  ctx.strokeRect(310, 160, 150, 122);

  // Pocket flaps
  ctx.fillStyle = "#13524A";
  ctx.fillRect(52, 160, 150, 34);
  ctx.fillRect(310, 160, 150, 34);

  // BanyuWening water-drop emblem on right chest
  ctx.fillStyle = "#A9F2E8";
  ctx.beginPath();
  ctx.moveTo(385, 212);
  ctx.bezierCurveTo(405, 236, 405, 260, 385, 264);
  ctx.bezierCurveTo(365, 260, 365, 236, 385, 212);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Live Smartphone Pond Monitor Screen Texture carried by the Roblox Petambak.
 */
function createPhoneScreenTexture(THREE: any) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0D2421";
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = "#19685E";
  ctx.fillRect(0, 0, 128, 34);
  ctx.fillStyle = "#E8F7F4";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("BanyuWening", 14, 22);
  ctx.fillStyle = "#7FD3A0";
  ctx.fillRect(12, 48, 104, 34);
  ctx.fillStyle = "#0D2421";
  ctx.font = "bold 13px monospace";
  ctx.fillText("4 KOLAM AMAN", 18, 70);
  ctx.fillStyle = "#1C3A36";
  ctx.fillRect(12, 94, 48, 40);
  ctx.fillRect(68, 94, 48, 40);
  ctx.fillStyle = "#A9F2E8";
  ctx.font = "bold 12px monospace";
  ctx.fillText("pH 7.2", 16, 118);
  ctx.fillText("28.3C", 74, 118);
  ctx.fillStyle = "#25D366";
  ctx.fillRect(12, 146, 104, 32);
  ctx.fillStyle = "#0A1E12";
  ctx.font = "bold 11px sans-serif";
  ctx.fillText("WA: Terhubung", 22, 166);
  const tex = new THREE.CanvasTexture(canvas);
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
 * Authentic Roblox R15-Style Articulated "Petambak" Avatar (NO WeningBot).
 * Built with classic Roblox beveled-cylinder head, high-DPI face decal, R15 multi-joint torso/limbs,
 * layered Aqua-Pine BanyuWening field vest, woven bamboo Caping hat, rolled neck towel,
 * pond-monitor smartphone, pellet feed bucket, and knee-high rubber tambak boots.
 */
interface RobloxPetambakRig {
  root: any;
  lowerTorso: any;
  upperTorso: any;
  headGroup: any;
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

function createRobloxPetambakAvatar(THREE: any, maxAniso: number): RobloxPetambakRig {
  const root = new THREE.Group();

  const faceTex = createRobloxFaceTexture(THREE, maxAniso);
  const capingTex = createCapingWeaveTexture(THREE, maxAniso);
  const vestTex = createPetambakVestTexture(THREE, maxAniso);
  const phoneTex = createPhoneScreenTexture(THREE);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdea77b, roughness: 0.56, metalness: 0.04 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: faceTex,
    roughness: 0.52,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1d1816, roughness: 0.78 });
  const capingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: capingTex,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const rattanMat = new THREE.MeshStandardMaterial({ color: 0x8b6232, roughness: 0.75 });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: vestTex,
    roughness: 0.54,
    metalness: 0.06,
  });
  const vestSolidMat = new THREE.MeshStandardMaterial({ color: 0x176359, roughness: 0.55 });
  const pocketMat = new THREE.MeshStandardMaterial({ color: 0x124d45, roughness: 0.58 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.62 });
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xd9e7e4, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x22313b, roughness: 0.72 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2b2019, roughness: 0.55 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd6c39a, metalness: 0.8, roughness: 0.25 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1a2623, roughness: 0.36, metalness: 0.08 });
  const bootStripeMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.45 });
  const bootSoleMat = new THREE.MeshStandardMaterial({ color: 0x0f1514, roughness: 0.72 });
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0x2a8f82, roughness: 0.38, metalness: 0.1 });
  const pelletFillMat = new THREE.MeshStandardMaterial({ color: 0x8d5b2d, roughness: 0.85 });
  const phoneBodyMat = new THREE.MeshStandardMaterial({ color: 0x141d1c, roughness: 0.28, metalness: 0.45 });

  // --- LOWER TORSO (Pelvis / Waist Root at y = 0.46) ---
  const lowerTorso = new THREE.Group();
  lowerTorso.position.y = 0.46;
  root.add(lowerTorso);

  const pelvisMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.33, 0.1, 0.175, 0.024, 0.012), pantsMat);
  pelvisMesh.castShadow = true;
  lowerTorso.add(pelvisMesh);

  // Utility Belt + Brass Buckle + Side Pouch
  const belt = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.345, 0.036, 0.19, 0.02, 0.008), beltMat);
  belt.position.y = 0.036;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.024), buckleMat);
  buckle.position.set(0, 0.036, 0.095);
  const hipPouch = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.075, 0.085, 0.06, 0.014, 0.008), pocketMat);
  hipPouch.position.set(-0.185, 0.01, 0.01);
  lowerTorso.add(belt, buckle, hipPouch);

  // --- R15 ARTICULATED LEGS (UpperLeg -> Knee -> LowerLeg Boot -> Lug Foot) ---
  const buildRobloxLeg = (sideX: number) => {
    const upperLeg = new THREE.Group();
    upperLeg.position.set(sideX, -0.04, 0);

    // Blocky chamfered Roblox thigh with side cargo pocket
    const thigh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.145, 0.22, 0.155, 0.022, 0.012), pantsMat);
    thigh.position.y = -0.105;
    thigh.castShadow = true;
    const cargoPocket = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.022, 0.09, 0.09, 0.006, 0.004), pantsMat);
    cargoPocket.position.set(sideX < 0 ? -0.076 : 0.076, -0.1, 0.005);
    upperLeg.add(thigh, cargoPocket);

    // Knee Pivot -> LowerLeg (Knee-High Rubber Tambak Boot)
    const lowerLeg = new THREE.Group();
    lowerLeg.position.set(0, -0.21, 0);
    upperLeg.add(lowerLeg);

    const bootShaft = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.142, 0.19, 0.152, 0.026, 0.012), bootMat);
    bootShaft.position.y = -0.09;
    bootShaft.castShadow = true;
    const bootTopRim = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.15, 0.022, 0.16, 0.026, 0.006), bootStripeMat);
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

  // --- UPPER TORSO (Roblox R15 Chest + Layered BanyuWening Utility Vest) ---
  const upperTorso = new THREE.Group();
  upperTorso.position.y = 0.055;
  lowerTorso.add(upperTorso);

  const chestMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.355, 0.29, 0.19, 0.03, 0.014), vestMat);
  chestMesh.position.y = 0.145;
  chestMesh.castShadow = true;
  upperTorso.add(chestMesh);

  // Layered 3D utility pockets on front & back of vest
  for (const px of [-0.095, 0.095]) {
    const pocket = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.095, 0.082, 0.028, 0.01, 0.006), pocketMat);
    pocket.position.set(px, 0.105, 0.1);
    const flap = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.1, 0.026, 0.032, 0.008, 0.005), vestSolidMat);
    flap.position.set(px, 0.14, 0.103);
    upperTorso.add(pocket, flap);
  }
  // Handheld digital pH test pen clipped in left breast pocket
  const phPen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.085, 8),
    new THREE.MeshStandardMaterial({ color: 0x3ba7e0, roughness: 0.3 })
  );
  phPen.position.set(-0.072, 0.195, 0.105);
  phPen.rotation.z = 0.12;
  const phPenCap = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.02), buckleMat);
  phPenCap.position.set(-0.078, 0.232, 0.105);
  upperTorso.add(phPen, phPenCap);

  // Shirt collar + rolled farmer neck towel (kain lap leher khas petambak)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.092, 0.05, 14), shirtMat);
  collar.position.y = 0.295;
  const neckTowel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 10, 22), towelMat);
  neckTowel.rotation.x = Math.PI / 2 + 0.12;
  neckTowel.position.set(0, 0.282, 0.01);
  const towelEndL = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.044, 0.11, 0.024, 0.008, 0.005), towelMat);
  towelEndL.position.set(-0.075, 0.23, 0.098);
  towelEndL.rotation.z = 0.08;
  upperTorso.add(collar, neckTowel, towelEndL);

  // --- R15 ARTICULATED ARMS (UpperArm Sleeve -> Elbow -> LowerArm -> Blocky Roblox Hand) ---
  const buildRobloxArm = (sideX: number, itemType: "bucket" | "phone") => {
    const upperArm = new THREE.Group();
    upperArm.position.set(sideX, 0.255, 0);

    // Rolled work-shirt sleeve (blocky Roblox R15 proportion)
    const uArmMesh = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.125, 0.175, 0.125, 0.022, 0.011), shirtMat);
    uArmMesh.position.y = -0.072;
    uArmMesh.castShadow = true;
    const cuff = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.132, 0.028, 0.132, 0.02, 0.006), shirtMat);
    cuff.position.y = -0.15;
    upperArm.add(uArmMesh, cuff);

    // Elbow Pivot -> LowerArm + Iconic Roblox C-Grip Hand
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
      // Detailed BanyuWening Pond-Monitor Smartphone held in right hand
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
      // Mini Pellet Feed Bucket (Ember Pakan Lele) carried in left hand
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

  // --- AUTHENTIC ROBLOX BEVELED-CYLINDER HEAD + LAYERED HAIR + WOVEN CAPING HAT ---
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.31;
  upperTorso.add(headGroup);

  // Classic Roblox beveled-cylinder head profile via LatheGeometry
  const headPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.09, 0.004),
    new THREE.Vector2(0.125, 0.032),
    new THREE.Vector2(0.132, 0.075),
    new THREE.Vector2(0.132, 0.175),
    new THREE.Vector2(0.125, 0.218),
    new THREE.Vector2(0.09, 0.244),
    new THREE.Vector2(0.0, 0.248),
  ];
  const headGeo = new THREE.LatheGeometry(headPts, 28);
  // Rotate so UV seam sits at back (-Z) and face texture center (u=0.5) faces +Z cleanly
  headGeo.rotateY(-Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Layered Roblox blocky hair cap & side/back tufts peeking under the Caping
  const hairBack = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.255, 0.14, 0.15, 0.03, 0.01), hairMat);
  hairBack.position.set(0, 0.145, -0.055);
  const hairSideL = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.05, 0.11, 0.12, 0.012, 0.006), hairMat);
  hairSideL.position.set(-0.122, 0.14, 0.01);
  const hairSideR = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.05, 0.11, 0.12, 0.012, 0.006), hairMat);
  hairSideR.position.set(0.122, 0.14, 0.01);
  headGroup.add(hairBack, hairSideL, hairSideR);

  // HatAttachment: Woven Bamboo Caping Farmer Hat
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.215, 0);
  const capingCone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.175, 28), capingMat);
  capingCone.position.y = 0.088;
  capingCone.castShadow = true;
  const capingApex = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.048, 0.032, 12), rattanMat);
  capingApex.position.y = 0.178;
  const capingOuterRim = new THREE.Mesh(new THREE.TorusGeometry(0.356, 0.014, 10, 32), rattanMat);
  capingOuterRim.rotation.x = Math.PI / 2;
  capingOuterRim.position.y = 0.002;
  const capingInnerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.152, 0.042, 20), vestSolidMat);
  capingInnerBand.position.y = -0.005;
  // Braided chin strap
  const chinStrap = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.006, 6, 20, Math.PI), rattanMat);
  chinStrap.rotation.z = Math.PI;
  chinStrap.position.set(0, -0.075, 0.02);
  hatGroup.add(capingCone, capingApex, capingOuterRim, capingInnerBand, chinStrap);
  headGroup.add(hatGroup);

  // Ground indicator ring underneath Petambak
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.3, 32),
    new THREE.MeshBasicMaterial({
      color: 0x8cc2ba,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  root.add(ring);

  return {
    root,
    lowerTorso,
    upperTorso,
    headGroup,
    upperLegL: leftLeg.upperLeg,
    lowerLegL: leftLeg.lowerLeg,
    upperLegR: rightLeg.upperLeg,
    lowerLegR: rightLeg.lowerLeg,
    upperArmL: leftArm.upperArm,
    lowerArmL: leftArm.lowerArm,
    upperArmR: rightArm.upperArm,
    lowerArmR: rightArm.lowerArm,
    textures: [faceTex, capingTex, vestTex, phoneTex],
    x: 0.1,
    z: 1.38,
    rotY: 0,
    walkCycle: 0,
  };
}

export function ThreeUICoreHub3DStage({
  activePhase,
  chapters = ARCH_CHAPTERS,
  heading1 = "Fungsional.",
  heading2 = "Dari desain.",
  asideText = "Klik langsung bagian mana saja pada model 3D, atau pilih panduan bagian untuk melihat fungsi dan cara kerjanya.",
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
  const [showGuideDrawer, setShowGuideDrawer] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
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
  const showPinsRef = useRef<boolean>(showPins);
  const pinDomRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const petambakTagRef = useRef<HTMLDivElement | null>(null);
  const manualOverrideUntilRef = useRef<number>(0);

  // Raycasting references stored by the Three.js setup effect
  const raycastRef = useRef<{
    pick: (clientX: number, clientY: number) => { hotspotId: string | null; point: { x: number; z: number } | null };
    setHighlight: (hotspotId: string | null) => void;
  } | null>(null);
  const lastHoverCheckRef = useRef<number>(0);

  scenarioRef.current = scenarioId;
  presetRef.current = cameraPreset;
  manualExplodeRef.current = manualExplode;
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
    lookY: 0.2,
    lookZ: 0.95,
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

  const walkPetambakTo = useCallback((tx: number, tz: number) => {
    petambakControlRef.current.targetX = clamp(tx, -3.45, 3.45);
    petambakControlRef.current.targetZ = clamp(tz, -0.7, 3.25);
    petambakControlRef.current.autoWalk = true;
  }, []);

  // Sync external scenario trigger if provided
  useEffect(() => {
    if (!externalScenario) return;
    manualOverrideUntilRef.current = performance.now() + 2600;
    const sc = SIMULATION_SCENARIOS[externalScenario];
    setScenarioId(externalScenario);
    applyCameraPreset(sc.recommendedPreset);
    walkPetambakTo(sc.petambakTarget[0], sc.petambakTarget[1]);
    setManualExplode(externalScenario === "power_outage" || externalScenario === "tds_pulse");
  }, [externalScenario, applyCameraPreset, walkPetambakTo]);

  // Sync external hotspot focus if provided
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
      if (hs.requiresBoxOpen) {
        setManualExplode(true);
      } else if (hs.id === "box_ip65" || hs.id === "tarpaulin_ponds" || hs.id === "petambak_character") {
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
    orbitRef.current.targetDist = clamp(orbitRef.current.targetDist + deltaDist, 2.35, 9.8);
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

  // Pointer orbit + direct 3D raycast hover & click/tap picking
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
        orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch + dy * 0.006, 0.14, 1.24);
        renderOnceRef.current?.();
        setHoveredHotspot(null);
      }
      return;
    }

    // Throttled hover raycasting on mouse move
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
          walkPetambakTo(hit.point.x, hit.point.z);
        } else if (hit.hotspotId) {
          const hs = HARDWARE_HOTSPOTS.find((h) => h.id === hit.hotspotId);
          if (hs) {
            handleSelectHotspot(hs);
          }
        }
      }
    },
    [handleSelectHotspot, walkPetambakTo]
  );

  // Safe WASD walking for Roblox Petambak ONLY when 3D stage is focused
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const k = event.key.toLowerCase();
      if (k === "w" || k === "a" || k === "s" || k === "d") {
        event.preventDefault();
        petambakControlRef.current.autoWalk = false;
        petambakControlRef.current.keys[k as "w" | "a" | "s" | "d"] = true;
        if (presetRef.current !== "petambak_arena") {
          setCameraPreset("petambak_arena");
          orbitRef.current.targetDist = 6.5;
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
      orbitRef.current.targetDist = 6.5;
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
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1a19);
    scene.fog = new THREE.FogExp2(0x0f1a19, 0.022);

    const envRT = createStudioEnv(THREE, renderer);
    scene.environment = envRT.texture;
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const deckTex = createBoardwalkDeckTexture(THREE, maxAniso);
    const corePcbTex = createCoreHubV4PcbTexture(THREE, maxAniso);
    const pondPcbTex = createPondSensorV3PcbTexture(THREE, maxAniso);

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 120);

    // Dynamic Studio & Farm Lighting with Soft Real-Time Shadows
    const hemiLight = new THREE.HemisphereLight(0xf2efe7, 0x162926, 0.78);
    const keyLight = new THREE.DirectionalLight(0xf6f3ec, 1.85);
    keyLight.position.set(5.5, 9.8, 6.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -5.4;
    keyLight.shadow.camera.right = 5.4;
    keyLight.shadow.camera.top = 5.2;
    keyLight.shadow.camera.bottom = -4.8;
    keyLight.shadow.bias = -0.0008;

    const rimLight = new THREE.DirectionalLight(0x8cc2ba, 1.15);
    rimLight.position.set(-7.5, 6, -6);
    const upsGlowLight = new THREE.PointLight(0xf2c46b, 0, 5.5, 2);
    upsGlowLight.position.set(-1.1, 0.8, 0.1);
    const hubAccentLight = new THREE.PointLight(0x8cc2ba, 1.1, 8.5, 2);
    hubAccentLight.position.set(0, 1.8, 0.6);
    scene.add(hemiLight, keyLight, rimLight, upsGlowLight, hubAccentLight);

    // Raycast registry: maps meshes to interactive hotspot IDs
    const interactiveMeshes: any[] = [];
    const hotspotGroups: Record<string, any[]> = {};
    const tagInteractive = (obj: any, hotspotId: string) => {
      if (!hotspotGroups[hotspotId]) hotspotGroups[hotspotId] = [];
      hotspotGroups[hotspotId].push(obj);
      obj.traverse((child: any) => {
        if (child.isMesh) {
          child.userData.hotspotId = hotspotId;
          interactiveMeshes.push(child);
        }
      });
    };

    // Shared PBR Materials
    const enclosureMat = new THREE.MeshStandardMaterial({
      color: 0x203c38,
      metalness: 0.42,
      roughness: 0.4,
    });
    const enclosureDarkMat = new THREE.MeshStandardMaterial({
      color: 0x122220,
      metalness: 0.35,
      roughness: 0.54,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0xd6e2df,
      metalness: 0.88,
      roughness: 0.26,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd6c39a,
      metalness: 0.9,
      roughness: 0.24,
    });
    const blackPlasticMat = new THREE.MeshStandardMaterial({
      color: 0x181e1d,
      metalness: 0.18,
      roughness: 0.46,
    });
    const redEmergencyMat = new THREE.MeshStandardMaterial({
      color: 0xd93832,
      roughness: 0.32,
      metalness: 0.12,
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
      opacity: 0.25,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pvcPipeMat = new THREE.MeshStandardMaterial({
      color: 0xe9e7df,
      roughness: 0.4,
      metalness: 0.05,
    });
    const wiremeshMat = new THREE.MeshStandardMaterial({
      color: 0x9bb5b0,
      metalness: 0.72,
      roughness: 0.38,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });

    // =========================================================================
    // 1. TAMBAK BOARDWALK FLOOR, PLANK DECK, PIPING & 6 STATION RINGS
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
          float rings = 1.0 - smoothstep(0.015, 0.035, abs(fract(r * 0.34) - 0.5));
          float pulse = exp(-pow(fract(r * 0.14 - uTime * 0.2) - 0.5, 2.0) * 85.0) * 0.36;
          float fade = exp(-r * 0.14);
          vec3 normalCol = mix(vec3(0.14, 0.34, 0.32), vec3(0.52, 0.74, 0.70), pulse + rings * 0.35);
          vec3 outageCol = mix(vec3(0.32, 0.22, 0.09), vec3(0.92, 0.75, 0.40), pulse + rings * 0.35);
          vec3 col = mix(normalCol, outageCol, uOutage);
          float alpha = (rings * 0.28 + pulse * 0.24) * fade;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.45));
        }
      `,
    });
    const studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), floorMat);
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.84;
    scene.add(studioFloor);

    // Textured wood-composite tambak boardwalk deck with edge trim & support beams
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: deckTex,
      roughness: 0.74,
      metalness: 0.1,
    });
    const mainWalkway = new THREE.Mesh(createRoundedBoxGeo(THREE, 7.8, 0.09, 5.1, 0.32, 0.018), deckMat);
    mainWalkway.position.set(0, -0.855, 1.15);
    mainWalkway.receiveShadow = true;
    scene.add(mainWalkway);
    tagInteractive(mainWalkway, "__walkway__");

    // Under-deck steel support trim & rear water distribution manifold pipe
    const deckTrim = new THREE.Mesh(createRoundedBoxGeo(THREE, 7.92, 0.055, 5.22, 0.34, 0.012), enclosureDarkMat);
    deckTrim.position.set(0, -0.895, 1.15);
    scene.add(deckTrim);

    const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 6.2, 12), pvcPipeMat);
    headerPipe.rotation.z = Math.PI / 2;
    headerPipe.position.set(0, -0.78, 1.05);
    scene.add(headerPipe);

    // 6 Station Floor Rings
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

    // Steel pedestal stand + base flange bolts
    const pedestalGroup = new THREE.Group();
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.56, 18), enclosureDarkMat);
    pedestal.position.y = -0.38;
    pedestal.castShadow = true;
    const pedFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 18), enclosureMat);
    pedFlange.position.y = -0.62;
    pedestalGroup.add(pedestal, pedFlange);
    hubGroup.add(pedestalGroup);

    // --- STRATUM 0: Box IP65 Enclosure + Latches + Emergency Stop Button ---
    const baseTray = new THREE.Group();
    hubGroup.add(baseTray);

    const boxEnclosureGroup = new THREE.Group();
    const boxBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.86, 0.38, 2.12, 0.16, 0.036), enclosureMat);
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;
    const boxFlange = new THREE.Mesh(createRoundedBoxGeo(THREE, 3.08, 0.06, 2.32, 0.18, 0.014), enclosureDarkMat);
    boxFlange.position.y = -0.16;
    const gasket = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.016, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0xd6c39a, roughness: 0.45 })
    );
    gasket.rotation.x = Math.PI / 2;
    gasket.rotation.z = Math.PI / 4;
    gasket.scale.set(1.52, 1.12, 1);
    gasket.position.y = 0.19;
    boxEnclosureGroup.add(boxBody, boxFlange, gasket);

    // 4 Side IP65 Locking Latches (2 left, 2 right)
    for (const sx of [-1.45, 1.45]) {
      for (const sz of [-0.55, 0.55]) {
        const latch = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.08, 0.22, 0.18, 0.015, 0.008), blackPlasticMat);
        latch.position.set(sx, 0.04, sz);
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.12), aluminumMat);
        clip.position.set(sx + (sx > 0 ? 0.035 : -0.035), 0.04, sz);
        boxEnclosureGroup.add(latch, clip);
      }
    }

    // External Red/Yellow Emergency Stop Mushroom Button (Right Side of Box)
    const eStopCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 16), yellowCapMat);
    eStopCollar.rotation.z = Math.PI / 2;
    eStopCollar.position.set(1.45, 0.02, 0.0);
    const eStopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.08, 16), redEmergencyMat);
    eStopBtn.rotation.z = Math.PI / 2;
    eStopBtn.position.set(1.51, 0.02, 0.0);
    boxEnclosureGroup.add(eStopCollar, eStopBtn);

    // Rear Wi-Fi / Telemetry Articulated SMA Antenna
    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 14), brassMat);
    antBase.rotation.x = Math.PI / 2;
    antBase.position.set(-0.35, 0.04, -1.1);
    const antKnuckle = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), blackPlasticMat);
    antKnuckle.position.set(-0.35, 0.06, -1.15);
    const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.72, 12), blackPlasticMat);
    antMast.position.set(-0.35, 0.4, -1.18);
    antMast.rotation.x = -0.08;
    boxEnclosureGroup.add(antBase, antKnuckle, antMast);

    baseTray.add(boxEnclosureGroup);
    tagInteractive(boxEnclosureGroup, "box_ip65");
    tagInteractive(pedestalGroup, "box_ip65");

    // 4 Front Panel-Mount Knurled GX16-8 Waterproof Aviation Connectors (P1..P4)
    const gxPortWorldOrigins: any[] = [];
    const gxPortsGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const px = -0.84 + i * 0.56;
      const pz = 1.08;
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.045, 16), aluminumMat);
      flange.rotation.x = Math.PI / 2;
      flange.position.set(px, -0.02, pz - 0.02);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.24, 16), aluminumMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(px, -0.02, pz + 0.06);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.017, 8, 20), brassMat);
      collar.position.set(px, -0.02, pz + 0.13);
      gxPortsGroup.add(flange, barrel, collar);
      gxPortWorldOrigins.push(new THREE.Vector3(px, -0.2, pz + 0.16 - 0.25));
    }
    baseTray.add(gxPortsGroup);
    tagInteractive(gxPortsGroup, "waterproof_cables");

    // Left-Side External PLN 12V Cable Gland & Animated Power Indicator Sleeve
    const plnPowerGroup = new THREE.Group();
    const plnCableMat = new THREE.MeshStandardMaterial({
      color: 0x3bd48a,
      emissive: 0x267a4b,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    });
    const plnCable = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.78, 12), plnCableMat);
    plnCable.rotation.z = Math.PI / 2;
    plnCable.position.set(-1.78, -0.04, -0.35);
    const plnPlug = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.2, 0.18, 0.26, 0.03, 0.008), blackPlasticMat);
    plnPlug.position.set(-1.46, -0.04, -0.35);
    const plnGland = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.08, 12), aluminumMat);
    plnGland.rotation.z = Math.PI / 2;
    plnGland.position.set(-1.58, -0.04, -0.35);
    plnPowerGroup.add(plnCable, plnPlug, plnGland);
    baseTray.add(plnPowerGroup);
    tagInteractive(plnPowerGroup, "pln_power_in");

    // --- STRATUM 1: Internal Power & Actuation Bay ---
    const powerRelayDeck = new THREE.Group();
    hubGroup.add(powerRelayDeck);

    const bayPlate = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.04, 1.84), enclosureDarkMat);
    powerRelayDeck.add(bayPlate);

    // 2S Mini-UPS Battery Pack (2x 18650 Li-Ion Cells + Holder + Red/Black Leads)
    const upsGroup = new THREE.Group();
    upsGroup.position.set(-0.88, 0.12, -0.45);
    const holderTray = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.74, 0.08, 0.44, 0.03, 0.01), blackPlasticMat);
    holderTray.position.y = -0.05;
    upsGroup.add(holderTray);
    const cellMat = new THREE.MeshStandardMaterial({ color: 0x2176b8, metalness: 0.35, roughness: 0.3 });
    for (const cz of [-0.11, 0.11]) {
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.62, 18), cellMat);
      cell.rotation.z = Math.PI / 2;
      cell.position.z = cz;
      const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.024, 14), aluminumMat);
      capL.rotation.z = Math.PI / 2;
      capL.position.set(-0.315, 0, cz);
      const capR = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.024, 14), aluminumMat);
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
    tagInteractive(upsGroup, "ups_oring");

    // External LM2596S Step-Down Module + Copper Toroid + Live 7-Segment Voltmeter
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
      new THREE.PlaneGeometry(0.42, 0.21),
      new THREE.MeshBasicMaterial({ map: voltTex })
    );
    lmDisplay.rotation.x = -Math.PI / 2;
    lmDisplay.position.set(-0.06, 0.036, 0);
    const lmToroid = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.024, 10, 18), copperMat);
    lmToroid.position.set(0.22, 0.075, -0.09);
    const lmCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.115, 14), aluminumMat);
    lmCap.position.set(0.22, 0.072, 0.1);
    const lmTrim = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.045), blueTermMat);
    lmTrim.position.set(-0.26, 0.055, -0.14);
    const lmScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8), brassMat);
    lmScrew.position.set(-0.26, 0.098, -0.14);
    lmGroup.add(lmPcb, lmDisplay, lmToroid, lmCap, lmTrim, lmScrew);
    powerRelayDeck.add(lmGroup);
    tagInteractive(lmGroup, "lm2596_u9");

    // 4x 2-Channel Optocoupler Relay Modules (8 Blue Relays + Screw Terminals + Status LEDs)
    const relaysBankGroup = new THREE.Group();
    const relayLedMats: any[] = [];
    const relayCubeMat = new THREE.MeshStandardMaterial({ color: 0x1668a8, roughness: 0.3, metalness: 0.18 });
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
        for (const tsx of [-0.07, 0, 0.07]) {
          const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), aluminumMat);
          screw.position.set(tsx, 0.13, rz + 0.22);
          rMod.add(screw);
        }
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
      relaysBankGroup.add(rMod);
    }
    powerRelayDeck.add(relaysBankGroup);
    tagInteractive(relaysBankGroup, "u5_u10_relays");

    // --- STRATUM 2: BanyuWening CoreHub Main PCB ---
    const coreHubPcbLayer = new THREE.Group();
    hubGroup.add(coreHubPcbLayer);

    const corePcbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: corePcbTex,
      metalness: 0.22,
      roughness: 0.54,
    });
    const coreBoard = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.045, 1.71), corePcbMat);
    coreHubPcbLayer.add(coreBoard);
    tagInteractive(coreBoard, "u1_esp32");

    // U1: ESP32 DevKit V1 30-Pin on Female Sockets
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
    for (const bx of [-0.11, 0.11]) {
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.055), aluminumMat);
      btn.position.set(bx, 0.14, 0.27);
      espGroup.add(btn);
    }
    espGroup.add(sockL, sockR, espPcb, espCan, espAnt, espUsb);
    coreHubPcbLayer.add(espGroup);
    tagInteractive(espGroup, "u1_esp32");

    // U2, U3, U4: 3x Sensor Readers (ADS1115 Modules)
    const adsGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const ax = -0.44 + i * 0.44;
      const ads = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.16), blueModuleMat);
      ads.position.set(ax, 0.065, 0.45);
      const adsChip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.08), blackPlasticMat);
      adsChip.position.set(ax, 0.095, 0.45);
      adsGroup.add(ads, adsChip);
    }
    coreHubPcbLayer.add(adsGroup);
    tagInteractive(adsGroup, "u2_u4_ads1115");

    // Shift Registers, RTC CR2032, Logic Level Converter, Jacks, Diodes, LEDs, Buzzer
    for (const sz of [-0.34, 0.14]) {
      const dip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.36), blackPlasticMat);
      dip.position.set(0.34, 0.065, sz);
      const pinStripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.34), aluminumMat);
      pinStripe.position.set(0.34, 0.035, sz);
      coreHubPcbLayer.add(dip, pinStripe);
    }

    const rtcPcb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.22), blueModuleMat);
    rtcPcb.position.set(-0.18, 0.055, 0.24);
    const cr2032 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.038, 20), aluminumMat);
    cr2032.position.set(-0.18, 0.088, 0.24);
    const llc = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.18), purpleModuleMat);
    llc.position.set(0.08, 0.06, 0.24);
    coreHubPcbLayer.add(rtcPcb, cr2032, llc);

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

    const j10Block = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.28), blueTermMat);
    j10Block.position.set(1.14, 0.1, 0.08);
    const jp1Base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.11), yellowCapMat);
    jp1Base.position.set(0.95, 0.07, -0.44);
    const j9Hdr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.22), blackPlasticMat);
    j9Hdr.position.set(1.13, 0.08, -0.42);
    const j11Hdr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.22), blackPlasticMat);
    j11Hdr.position.set(1.13, 0.08, 0.44);
    coreHubPcbLayer.add(j10Block, jp1Base, j9Hdr, j11Hdr);

    for (let i = 0; i < 4; i++) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.095, 0.06), blackPlasticMat);
      h.position.set(-0.58 + i * 0.39, 0.07, 0.74);
      coreHubPcbLayer.add(h);

      const rh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.18), blackPlasticMat);
      rh.position.set(0.68, 0.07, -0.48 + i * 0.28);
      coreHubPcbLayer.add(rh);
    }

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

    // --- STRATUM 3: Smoked Polycarbonate IP65 Lid + Live 16x2 LCD + 4 Stainless Bolts ---
    const lidLcdLayer = new THREE.Group();
    hubGroup.add(lidLcdLayer);

    const lidGlass = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.82, 0.075, 2.08, 0.15, 0.015), smokedGlassMat);
    const lidFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.018, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0x8cc2ba, emissive: 0x285953, emissiveIntensity: 0.45 })
    );
    lidFrame.rotation.x = Math.PI / 2;
    lidFrame.rotation.z = Math.PI / 4;
    lidFrame.scale.set(1.42, 1.04, 1);
    lidLcdLayer.add(lidGlass, lidFrame);

    for (const [bx, bz] of [
      [-1.24, -0.88],
      [1.24, -0.88],
      [-1.24, 0.88],
      [1.24, 0.88],
    ]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), aluminumMat);
      bolt.position.set(bx, 0.04, bz);
      lidLcdLayer.add(bolt);
    }

    const lcdCanvas = document.createElement("canvas");
    lcdCanvas.width = 512;
    lcdCanvas.height = 192;
    const lcdCtx = lcdCanvas.getContext("2d")!;
    const lcdTex = new THREE.CanvasTexture(lcdCanvas);
    lcdTex.encoding = THREE.sRGBEncoding;

    const lcdBezel = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.52, 0.075, 0.64, 0.05, 0.012), blackPlasticMat);
    lcdBezel.position.set(0, 0.04, 0.05);
    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.34, 0.48),
      new THREE.MeshBasicMaterial({ map: lcdTex })
    );
    lcdScreen.rotation.x = -Math.PI / 2;
    lcdScreen.position.set(0, 0.082, 0.05);
    lidLcdLayer.add(lcdBezel, lcdScreen);
    tagInteractive(lidLcdLayer, "u6_rtc_lcd");

    // =========================================================================
    // 3. 4 BIOFLOC KOLAM TERPAL BUNDAR + WIRE-MESH CAGES + PONDSENSOR + 9 LELE
    // =========================================================================
    const pondGroup = new THREE.Group();
    rootGroup.add(pondGroup);

    const pondPositions = [
      new THREE.Vector3(-2.95, -0.45, 2.15),
      new THREE.Vector3(-1.05, -0.45, 3.05),
      new THREE.Vector3(1.05, -0.45, 3.05),
      new THREE.Vector3(2.95, -0.45, 2.15),
    ];

    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x1e3c38,
      metalness: 0.45,
      roughness: 0.48,
    });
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
      idx: number;
    }> = [];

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
      cablesGroup.add(cableMesh);

      const basinGrp = new THREE.Group();
      basinGrp.position.copy(end);
      pondGroup.add(basinGrp);

      // Kolam Terpal Bundar Shell (Base Plinth + Translucent Wall + Galvanized Wiremesh Frame + PVC Top Ring)
      const basinShellGrp = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.14, 32), enclosureDarkMat);
      plinth.position.y = -0.28;
      plinth.receiveShadow = true;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.81, 0.46, 32, 1, true), smokedGlassMat);
      wall.position.y = 0.02;
      const wireCage = new THREE.Mesh(new THREE.CylinderGeometry(0.825, 0.835, 0.44, 20, 4, true), wiremeshMat);
      wireCage.position.y = 0.02;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.03, 10, 40), pvcPipeMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.25;
      // 8 PVC T-joint couplers around top ring
      for (let t = 0; t < 8; t++) {
        const ang = (t / 8) * Math.PI * 2;
        const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 8), aluminumMat);
        coupler.rotation.z = Math.PI / 2;
        coupler.rotation.y = -ang;
        coupler.position.set(Math.cos(ang) * 0.8, 0.25, Math.sin(ang) * 0.8);
        basinShellGrp.add(coupler);
      }
      const floorPlate = new THREE.Mesh(
        new THREE.CircleGeometry(0.78, 32),
        new THREE.MeshStandardMaterial({ color: 0x0d2120, roughness: 0.82 })
      );
      floorPlate.rotation.x = -Math.PI / 2;
      floorPlate.position.y = -0.2;
      // Central bottom drain strainer
      const drainRing = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.03, 12), pvcPipeMat);
      drainRing.position.set(0, -0.19, 0);
      // External overflow standpipe
      const overflowPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.52, 10), pvcPipeMat);
      overflowPipe.position.set(0.86, 0.01, -0.18);
      basinShellGrp.add(plinth, wall, wireCage, topRim, floorPlate, drainRing, overflowPipe);
      basinGrp.add(basinShellGrp);
      tagInteractive(basinShellGrp, "tarpaulin_ponds");

      // Animated Translucent Water Surface Disc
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

      // Slotted Perforated PVC Stilling-Well Pipe + 5 Probes + Stainless U-Clamp
      const swGroup = new THREE.Group();
      swGroup.position.set(0, 0.12, -0.26);

      const pipeAndProbesGrp = new THREE.Group();
      const pvcPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.66, 16, 1, true, 0, Math.PI * 1.35),
        pvcPipeMat
      );
      pvcPipe.rotation.y = Math.PI * 0.8;
      const pvcCollar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 8, 20), aluminumMat);
      pvcCollar.rotation.x = Math.PI / 2;
      pvcCollar.position.y = 0.32;
      // Stainless clamp bracket linking pipe to pond rim
      const clampArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.55), aluminumMat);
      clampArm.position.set(0, 0.14, -0.28);
      pipeAndProbesGrp.add(pvcPipe, pvcCollar, clampArm);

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

      pipeAndProbesGrp.add(phProbe, tdsProbe, turbProbe, ds18Probe, floatBobber);
      swGroup.add(pipeAndProbesGrp);
      tagInteractive(pipeAndProbesGrp, "stilling_well_lele");

      // BOX IP67 + PondSensor PCB atop Stilling-Well
      const ip67BoxGrp = new THREE.Group();
      const ip67Base = new THREE.Mesh(
        createRoundedBoxGeo(THREE, 0.56, 0.16, 0.44, 0.04, 0.012),
        enclosureMat
      );
      ip67Base.position.set(0, 0.42, 0);
      ip67Base.castShadow = true;
      ip67BoxGrp.add(ip67Base);

      const pondPcbGroup = new THREE.Group();
      pondPcbGroup.position.set(0, 0.49, 0);
      const psBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.024, 0.345),
        new THREE.MeshStandardMaterial({ color: 0xffffff, map: pondPcbTex, roughness: 0.5 })
      );
      pondPcbGroup.add(psBoard);

      const j1Trunk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.06, 0.22), blackPlasticMat);
      j1Trunk.position.set(0.19, 0.04, 0);
      const j5Term = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.055), blueTermMat);
      j5Term.position.set(-0.06, 0.045, 0.13);
      const j6Term = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.055), blueTermMat);
      j6Term.position.set(0.08, 0.045, 0.13);
      const c5Elco = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.085, 10), blackPlasticMat);
      c5Elco.position.set(0.12, 0.05, -0.1);
      pondPcbGroup.add(j1Trunk, j5Term, j6Term, c5Elco);

      for (let fl = 0; fl < 4; fl++) {
        const flRes = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.075, 8), resistorMat);
        flRes.rotation.z = Math.PI / 2;
        flRes.position.set(-0.05, 0.03, -0.11 + fl * 0.055);
        const flCap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.016), yellowCapMat);
        flCap.position.set(0.03, 0.035, -0.11 + fl * 0.055);
        pondPcbGroup.add(flRes, flCap);
      }

      const qTdsGroup = new THREE.Group();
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
      qTdsGroup.add(qTds, qDrv, qPulseRing);
      pondPcbGroup.add(qTdsGroup);

      const ip67Lid = new THREE.Mesh(
        createRoundedBoxGeo(THREE, 0.58, 0.045, 0.46, 0.04, 0.01),
        smokedGlassMat
      );
      ip67Lid.position.set(0, 0.56, 0);
      ip67BoxGrp.add(pondPcbGroup, ip67Lid);
      swGroup.add(ip67BoxGrp);
      tagInteractive(ip67BoxGrp, "pondsensor_pcb");
      tagInteractive(qTdsGroup, "q_tds_filters");

      basinGrp.add(swGroup);

      // Aerator Diffuser Ring + Porous Blue Air Stone inside Pond
      const aeratorGrp = new THREE.Group();
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: 0x8cc2ba,
        emissive: 0x33706a,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      });
      const diffuser = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 24), diffuserMat);
      diffuser.rotation.x = Math.PI / 2;
      diffuser.position.set(0, -0.17, 0.16);
      const airStone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.09, 12),
        new THREE.MeshStandardMaterial({ color: 0x4ca6d8, roughness: 0.72 })
      );
      airStone.rotation.z = Math.PI / 2;
      airStone.position.set(0, -0.15, 0.16);
      aeratorGrp.add(diffuser, airStone);
      basinGrp.add(aeratorGrp);
      tagInteractive(aeratorGrp, "aerator_diffuser");

      // Real Articulated 3D Swimming Ikan Lele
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
        idx: i,
      });
    }
    tagInteractive(cablesGroup, "waterproof_cables");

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

    // 40 Instanced 3D Feed Pellets for Smart Feeder Simulation
    const pelletCount = 40;
    const pelletInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.022, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xb67b3c, roughness: 0.75 }),
      pelletCount
    );
    pelletInst.visible = false;
    pondGroup.add(pelletInst);

    // =========================================================================
    // 4. ALWAYS-VISIBLE SMART FEEDER GANTRY & SILO + WHATSAPP SIGNAL TRANSMITTER
    // =========================================================================
    const gantryGroup = new THREE.Group();
    rootGroup.add(gantryGroup);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x627c78, metalness: 0.75, roughness: 0.35 });
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.065, 0.09), railMat);
    railTop.position.set(0, 1.52, 2.55);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.38, 12), railMat);
    postL.position.set(-3.4, 0.34, 2.55);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.38, 12), railMat);
    postR.position.set(3.4, 0.34, 2.55);

    // Detailed Master Feed Silo Hopper on Right Side (with Sight-Glass Pellet Window & Legs)
    const siloTank = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.78, 18), enclosureMat);
    siloTank.position.set(3.42, 0.76, 2.1);
    siloTank.castShadow = true;
    const siloLid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.35, 0.06, 18), aluminumMat);
    siloLid.position.set(3.42, 1.17, 2.1);
    const siloWindow = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.42, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xb67b3c, roughness: 0.6 })
    );
    siloWindow.position.set(3.42, 0.76, 2.43);
    const siloCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.28, 18), brassMat);
    siloCone.rotation.x = Math.PI;
    siloCone.position.set(3.42, 0.23, 2.1);

    // Moving Carriage + Feeder Hopper
    const feederCarriage = new THREE.Group();
    feederCarriage.position.set(2.55, 1.42, 2.55);
    const carBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.38, 0.16, 0.28, 0.025, 0.008), enclosureDarkMat);
    const carHopper = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.28, 14), brassMat);
    carHopper.rotation.x = Math.PI;
    carHopper.position.y = -0.21;
    feederCarriage.add(carBody, carHopper);

    gantryGroup.add(railTop, postL, postR, siloTank, siloLid, siloWindow, siloCone, feederCarriage);
    tagInteractive(gantryGroup, "silo_feeder_gantry");

    // Clear 3D Wi-Fi Signal Arcs + Floating WhatsApp Notification Card above CoreHub
    const cloudGroup = new THREE.Group();
    cloudGroup.position.set(-0.35, 2.18, -0.92);
    rootGroup.add(cloudGroup);

    const waCardCanvas = document.createElement("canvas");
    waCardCanvas.width = 512;
    waCardCanvas.height = 176;
    const waCardCtx = waCardCanvas.getContext("2d")!;
    const waCardTex = new THREE.CanvasTexture(waCardCanvas);
    waCardTex.encoding = THREE.sRGBEncoding;

    const waCardFrame = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.72, 0.62, 0.07, 0.08, 0.012), enclosureDarkMat);
    const waCardScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.52),
      new THREE.MeshBasicMaterial({ map: waCardTex })
    );
    waCardScreen.position.z = 0.04;
    const waCardBack = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.52),
      new THREE.MeshBasicMaterial({ map: waCardTex })
    );
    waCardBack.rotation.y = Math.PI;
    waCardBack.position.z = -0.04;
    cloudGroup.add(waCardFrame, waCardScreen, waCardBack);

    const signalArcs: any[] = [];
    for (let r = 0; r < 3; r++) {
      const arcMat = new THREE.MeshBasicMaterial({
        color: r === 0 ? 0x25d366 : 0x8cc2ba,
        transparent: true,
        opacity: 0.72 - r * 0.16,
      });
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.26 + r * 0.15, 0.016, 8, 28, Math.PI * 0.75),
        arcMat
      );
      arc.rotation.z = Math.PI * 0.125;
      arc.position.y = -0.58;
      cloudGroup.add(arc);
      signalArcs.push(arc);
    }
    const uplinkBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.065, 1.25, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x8cc2ba,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    uplinkBeam.position.y = -0.98;
    cloudGroup.add(uplinkBeam);
    tagInteractive(cloudGroup, "whatsapp_cloud_signal");

    // =========================================================================
    // 5. AUTHENTIC ROBLOX R15-STYLE PETAMBAK AVATAR ON THE TAMBAK DECK
    // =========================================================================
    const petambak = createRobloxPetambakAvatar(THREE, maxAniso);
    petambak.root.position.set(petambak.x, -0.81, petambak.z);
    scene.add(petambak.root);
    tagInteractive(petambak.root, "petambak_character");

    // Raycaster & Hover Highlight Helper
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
        if (highlightedId === hotspotId) return;
        highlightedId = hotspotId;
      },
    };

    // Live Canvas Drawers (LCD 16x2, Voltmeter, and Floating WhatsApp Card)
    const drawLcd = (sc: typeof SIMULATION_SCENARIOS.normal, t: number) => {
      const isOutage = sc.id === "power_outage";
      const isDanger = sc.id === "low_do_fuzzy" || sc.id === "mud_watchdog";
      lcdCtx.fillStyle = isOutage ? "#2b2009" : isDanger ? "#291212" : "#0b2e26";
      lcdCtx.fillRect(0, 0, 512, 192);
      lcdCtx.strokeStyle = isOutage ? "#f2c46b" : isDanger ? "#ff9c92" : "#7fd3a0";
      lcdCtx.lineWidth = 4;
      lcdCtx.strokeRect(6, 6, 500, 180);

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

    const drawWaCard = (sc: typeof SIMULATION_SCENARIOS.normal) => {
      const accent =
        sc.tone === "waspada" ? "#F2C46B" : sc.tone === "bahaya" ? "#FF9C92" : "#25D366";
      waCardCtx.fillStyle = "#102422";
      waCardCtx.fillRect(0, 0, 512, 176);
      waCardCtx.fillStyle = accent;
      waCardCtx.fillRect(0, 0, 14, 176);
      waCardCtx.strokeStyle = "rgba(140,194,186,0.45)";
      waCardCtx.lineWidth = 4;
      waCardCtx.strokeRect(2, 2, 508, 172);

      // WhatsApp green circle icon
      waCardCtx.fillStyle = accent;
      waCardCtx.beginPath();
      waCardCtx.arc(54, 52, 20, 0, Math.PI * 2);
      waCardCtx.fill();
      waCardCtx.fillStyle = "#0F1A19";
      waCardCtx.font = "bold 20px sans-serif";
      waCardCtx.fillText("WA", 38, 59);

      waCardCtx.fillStyle = accent;
      waCardCtx.font = "bold 22px monospace";
      waCardCtx.fillText(sc.waTitle, 88, 60);

      waCardCtx.fillStyle = "#F3F1EC";
      waCardCtx.font = "600 22px sans-serif";
      waCardCtx.fillText(sc.waMessage, 32, 128);
      waCardTex.needsUpdate = true;
    };

    // =========================================================================
    // 6. REAL-TIME ANIMATION, ROBLOX R15 WALKING & 60 FPS PIN PROJECTION LOOP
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
    let smoothOutage = 0;
    let smoothLowDo = 0;
    let smoothFault = 0;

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

        // 1. Update Roblox R15 Petambak Walking & Multi-Joint Animation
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
        const isWalking = speedMag > 0.02;
        if (isWalking) {
          let nx = clamp(petambak.x + vx * dt, -3.45, 3.45);
          let nz = clamp(petambak.z + vz * dt, -0.7, 3.25);
          for (const ob of pondObstacles) {
            const dx = nx - ob.x;
            const dz = nz - ob.z;
            const d = Math.hypot(dx, dz);
            if (d < ob.r && d > 0.001) {
              nx = ob.x + (dx / d) * ob.r;
              nz = ob.z + (dz / d) * ob.r;
            }
          }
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
          petambak.walkCycle += dt * 10.5;
        } else {
          petambak.walkCycle = lerp(petambak.walkCycle, 0, Math.min(1, dt * 8));
        }

        // Authentic R15 articulated limb & knee/elbow pose
        const wSin = isWalking ? Math.sin(petambak.walkCycle) : 0;
        const wCos = isWalking ? Math.cos(petambak.walkCycle) : 0;
        petambak.upperLegL.rotation.x = wSin * 0.52;
        petambak.lowerLegL.rotation.x = isWalking ? Math.max(0, -wCos) * 0.58 : 0;
        petambak.upperLegR.rotation.x = -wSin * 0.52;
        petambak.lowerLegR.rotation.x = isWalking ? Math.max(0, wCos) * 0.58 : 0;

        // Left arm carries feed bucket with gentle counter-swing
        petambak.upperArmL.rotation.x = -wSin * 0.32;
        petambak.lowerArmL.rotation.x = -0.18 - Math.abs(wSin) * 0.14;

        // Right arm holds pond-monitor phone up slightly to read status
        petambak.upperArmR.rotation.x = -0.45 + wSin * 0.14;
        petambak.lowerArmR.rotation.x = -0.52 + Math.sin(elapsed * 2.0) * 0.04;

        // Subtle torso waist counter-twist & breathing bob
        petambak.upperTorso.rotation.y = isWalking ? -wSin * 0.1 : Math.sin(elapsed * 1.1) * 0.03;
        petambak.headGroup.rotation.y = isWalking ? wSin * 0.08 : Math.sin(elapsed * 0.85) * 0.18;
        petambak.headGroup.rotation.x = isWalking ? 0.04 : 0.06 + Math.sin(elapsed * 1.6) * 0.03;
        petambak.lowerTorso.position.y =
          0.46 + (isWalking ? Math.abs(wSin) * 0.04 : Math.sin(elapsed * 2.2) * 0.01);

        petambak.root.position.set(petambak.x, -0.81, petambak.z);
        petambak.root.rotation.y = petambak.rotY;

        // Proximity detection to the 6 tambak stations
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

        // 3. Camera Smooth Orbit + Follow Petambak when in Arena Mode
        if (!isReduced && !dragStateRef.current.dragging && preset.id === "corehub_pcb") {
          orbitRef.current.targetYaw += dt * 0.07;
        }
        orbitRef.current.yaw = lerp(orbitRef.current.yaw, orbitRef.current.targetYaw, isReduced ? 1 : 0.13);
        orbitRef.current.pitch = lerp(orbitRef.current.pitch, orbitRef.current.targetPitch, isReduced ? 1 : 0.13);
        orbitRef.current.dist = lerp(orbitRef.current.dist, orbitRef.current.targetDist, isReduced ? 1 : 0.12);

        const targetLookX = preset.followPetambak ? lerp(0, petambak.x, 0.36) : preset.lookAt[0];
        const targetLookY = preset.lookAt[1];
        const targetLookZ = preset.followPetambak ? lerp(1.0, petambak.z, 0.36) : preset.lookAt[2];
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

        // 4. Explode CoreHub IP65 Vertical Strata (only when user opens box or views internals)
        baseTray.position.y = 0;
        powerRelayDeck.position.y = 0.08 + 0.42 * smoothHubExplode;
        coreHubPcbLayer.position.y = 0.15 + 0.96 * smoothHubExplode;
        lidLcdLayer.position.y = 0.23 + 1.56 * smoothHubExplode;

        // 5. Realistic Electrical Simulation Effects
        keyLight.intensity = lerp(1.85, 0.65, smoothOutage);
        hemiLight.intensity = lerp(0.78, 0.34, smoothOutage);
        upsGlowLight.intensity = smoothOutage * (1.8 + 0.45 * Math.sin(elapsed * 6));
        floorUniforms.uTime.value = elapsed;
        floorUniforms.uOutage.value = smoothOutage;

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

        const alarmBlink = scId === "mud_watchdog" || scId === "low_do_fuzzy" || scId === "power_outage";
        ledAlmMat.emissiveIntensity = alarmBlink ? 0.5 + 1.2 * Math.max(0, Math.sin(elapsed * 9)) : 0.08;
        ledStsMat.emissiveIntensity = 0.7 + 0.45 * Math.sin(elapsed * 3.5);
        ledFdrMat.emissiveIntensity = scId === "feeder_cloud" ? 1.5 + 0.4 * Math.sin(elapsed * 7) : 0.08;

        for (let r = 0; r < relayLedMats.length; r++) {
          const aeratorOn = scId === "low_do_fuzzy" || (scId === "normal" && r % 2 === 0);
          const pumpOn = scId === "low_do_fuzzy" && r % 2 === 1;
          const active = aeratorOn || pumpOn;
          relayLedMats[r].color.setHex(active ? 0x7fd3a0 : 0x243633);
          relayLedMats[r].emissive.setHex(active ? 0x4de094 : 0x0b1614);
          relayLedMats[r].emissiveIntensity = active ? 1.25 : 0.05;
        }

        // 6. Ponds, PondSensor IP67 Explode, TDS Pulse Switch, Watchdog & 9 Ikan Lele
        const tdsPulseWindow = scId === "tds_pulse" ? Math.sin(elapsed * 4.2) > 0.35 : Math.sin(elapsed * 1.4) > 0.82;
        for (const p of pondActors) {
          p.waterMat.uniforms.uTime.value = elapsed;
          p.waterMat.uniforms.uFault.value = p.idx === 1 ? smoothFault : 0;
          p.waterMat.uniforms.uLowDo.value = smoothLowDo;

          const boxLift = p.idx === 0 ? smoothPondExplode : smoothPondExplode * 0.45;
          p.pondPcbGroup.position.y = 0.49 + boxLift * 0.24;
          p.ip67Lid.position.y = 0.56 + boxLift * 0.52;

          p.qTdsGlowMat.emissiveIntensity = tdsPulseWindow ? 1.75 : 0.1;
          p.tdsProbeMat.emissiveIntensity = tdsPulseWindow ? 1.45 : 0.12;

          const isFault = p.idx === 1 && smoothFault > 0.35;
          p.turbProbeMat.emissive.setHex(isFault ? 0xff5e52 : 0x7fd3a0);
          p.turbProbeMat.emissiveIntensity = isFault ? 1.3 + 0.6 * Math.sin(elapsed * 10) : 0.3;

          p.floatBobber.position.y = 0.03 + Math.sin(elapsed * 2.4 + p.idx) * 0.012;
          p.diffuserMat.emissiveIntensity = scId === "low_do_fuzzy" ? 1.65 : 0.55;
        }

        // 9 Articulated 3D Ikan Lele with strict wall & pipe containment
        const innerPondWallLimit = 0.66;
        const pipeCenterZ = -0.26;
        const pipeSafeR = 0.17;
        for (const fish of catfishRigs) {
          const isFeeding = scId === "feeder_cloud";
          const isSurfacing = scId === "low_do_fuzzy";
          const swimSpeed = isFeeding ? fish.speed * 1.55 : isSurfacing ? fish.speed * 1.3 : fish.speed;
          fish.angle += dt * swimSpeed;

          const orbitCenterZ = 0.09;
          const orbitR = isFeeding ? 0.19 + (fish.pondIdx % 2) * 0.05 : fish.radius;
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
            ? 0.06 + Math.sin(elapsed * 3 + fish.phaseOffset) * 0.02
            : isFeeding
            ? 0.05 + Math.sin(elapsed * 4.5 + fish.phaseOffset) * 0.018
            : fish.baseY + Math.sin(elapsed * 1.5 + fish.phaseOffset) * 0.018;
          let fy = lerp(fish.root.position.y, targetY, Math.min(1, dt * 4));

          const rotY = Math.atan2(-Math.sin(fish.angle), Math.cos(fish.angle));
          const rotX = isSurfacing ? -0.18 : isFeeding ? -0.12 : 0;
          const swimAmp = isSurfacing ? 1.05 : 0.82;
          const turnBend = -0.26;
          const tailPhase = elapsed * (isFeeding ? 11 : isSurfacing ? 9.5 : 6.2) + fish.phaseOffset;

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

        // 48 Instanced Telemetry Data Packets along Waterproof Cables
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

        // 96 Instanced Rising Oxygen Micro-Bubbles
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

        // Always-Visible Smart Feeder Gantry (glides & drops pellets when feeder_cloud active)
        const feederActive = scId === "feeder_cloud";
        pelletInst.visible = feederActive;
        const targetFeederX = feederActive ? Math.sin(elapsed * 0.85) * 2.6 : 2.55;
        feederCarriage.position.x = lerp(feederCarriage.position.x, targetFeederX, k);
        if (feederActive) {
          const gx = feederCarriage.position.x;
          for (let pe = 0; pe < pelletCount; pe++) {
            const cyc = ((elapsed * 1.1 + pe * 0.091) % 1 + 1) % 1;
            const spreadX = Math.sin(pe * 12.98) * 0.25 * cyc;
            const spreadZ = Math.cos(pe * 78.23) * 0.25 * cyc;
            dummyObj.position.set(gx + spreadX, 1.22 - cyc * 1.48, 2.55 + spreadZ);
            dummyObj.scale.setScalar(1 - cyc * 0.3);
            dummyObj.updateMatrix();
            pelletInst.setMatrixAt(pe, dummyObj.matrix);
          }
          pelletInst.instanceMatrix.needsUpdate = true;
        }

        // Wi-Fi Signal Arcs & WhatsApp Notification Card Gentle Float
        cloudGroup.position.y = 2.18 + Math.sin(elapsed * 1.9) * 0.06;
        cloudGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.14;
        signalArcs.forEach((arc, idx) => {
          const pulse = 0.85 + 0.2 * Math.sin(elapsed * 3.4 - idx * 0.9);
          arc.scale.setScalar(pulse);
        });

        // Redraw live LCD 16x2, Voltmeter & WhatsApp Card (~4 Hz)
        if (elapsed - lastHudCanvasDraw > 0.25 || lastHudCanvasDraw < 0) {
          lastHudCanvasDraw = elapsed;
          drawLcd(sc, elapsed);
          drawVoltmeter(sc);
          drawWaCard(sc);
        }

        renderer.render(scene, camera);

        // 7. 3D -> 2D Screen Projection for Primary Callout Pins & Petambak Tag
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
          const onScreen = inFront && sx > 32 && sx < vw - 32 && sy > 58 && sy < vh - 96;
          if (!onScreen) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
          } else {
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = "1";
            el.style.pointerEvents = "auto";
          }
        };

        // Petambak Overhead Tag (NO WeningBot!)
        tmpVec.set(petambak.x, 0.54, petambak.z);
        projectAndPlace(petambakTagRef.current, tmpVec, true);

        // Project Primary Hardware Callout Pins
        const pinsEnabled = showPinsRef.current;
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
          } else if (hs.anchorType === "cloud_signal") {
            cloudGroup.localToWorld(tmpVec);
          } else if (hs.anchorType === "feeder_gantry") {
            gantryGroup.localToWorld(tmpVec);
          }
          projectAndPlace(btn, tmpVec, true);
        }
      } catch {
        // Keep loop resilient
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
      deckTex.dispose();
      corePcbTex.dispose();
      pondPcbTex.dispose();
      lcdTex.dispose();
      voltTex.dispose();
      waCardTex.dispose();
      petambak.textures.forEach((t) => t.dispose?.());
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
      aria-label="Simulasi 3D Kolam & Alat BanyuWening"
      className={`relative h-full w-full overflow-hidden bg-[#0F1A19] text-[#E8ECE9] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#8CC2BA] ${
        isFullscreen ? "fixed inset-0 z-[100] rounded-none" : ""
      } ${className}`.trim()}
    >
      {/* ===================================================================== */}
      {/* FULL-SCREEN WEBGL 3D CANVAS + PROJECTED LABELS + HOVER TOOLTIP        */}
      {/* ===================================================================== */}
      <div ref={hostRef} className="absolute inset-0 h-full w-full overflow-hidden">
        {fallbackMode ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-[#0F1A19]">
            <div className="mono-label text-[11px] text-[#8CC2BA]">PRATINJAU ALAT BANYUWENING</div>
            <div className="mt-2 text-[18px] font-semibold text-[#F3F1EC]">
              Kotak Kendali Utama &amp; Kondisi Air 4 Kolam Lele
            </div>
            <p className="mt-2 max-w-[46ch] text-[13.5px] text-[#9DB0AB]">{activeScenario.plainNarration}</p>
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

        {/* Projected 3D Overhead Tag for Roblox Petambak */}
        <div
          ref={petambakTagRef}
          className="pointer-events-none absolute top-0 left-0 z-10 rounded-full bg-[#111918]/85 border border-[#D6C39A]/55 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#F3F1EC] shadow-md whitespace-nowrap transition-opacity duration-150"
          style={{ opacity: 0 }}
        >
          Petambak
        </div>

        {/* Projected Primary 3D Callout Pins */}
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
              className={`absolute top-0 left-0 z-10 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold shadow-lg backdrop-blur-md transition-colors whitespace-nowrap ${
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
              <span>{hs.designator}</span>
            </button>
          );
        })}

        {/* Live 3D Raycast Hover Tooltip */}
        {hoveredHotspot && !isDragging && (
          <div
            className="pointer-events-none absolute z-30 rounded-lg bg-[#0F1A19]/92 border border-[#8CC2BA]/55 px-2.5 py-1.5 text-[11px] shadow-xl backdrop-blur-md whitespace-nowrap"
            style={{
              left: `${Math.min(hoveredHotspot.x + 14, (hostRef.current?.clientWidth ?? 800) - 210)}px`,
              top: `${Math.max(58, hoveredHotspot.y - 38)}px`,
            }}
          >
            <div className="font-semibold text-[#F3F1EC]">{hoveredHotspot.label}</div>
            <div className="text-[10px] text-[#8CC2BA]">Klik untuk lihat fungsi &amp; cara kerja</div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* FLOATING TOP BAR (TITLE + STATUS + CAMERA + BOX + GUIDE + FULLSCREEN) */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#0C1514]/95 via-[#0F1A19]/82 to-transparent px-3.5 sm:px-5 pt-3 pb-5">
        <div className="pointer-events-auto flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowGuideDrawer((prev) => !prev)}
            aria-expanded={showGuideDrawer}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold border backdrop-blur-md transition-colors ${
              showGuideDrawer
                ? "bg-[#8CC2BA] text-[#0F1A19] border-[#8CC2BA]"
                : "bg-[#111918]/85 text-[#F3F1EC] border-white/15 hover:bg-[#1B2D2B]"
            }`}
          >
            {showGuideDrawer ? (
              <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Panduan 6 Bagian</span>
          </button>

          <div className="hidden md:block min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold text-[#F3F1EC] tracking-[-0.02em]">
                {heading1}{" "}
                <span className="editorial-serif text-[#8CC2BA] font-normal">{heading2}</span>
              </span>
              <span className="text-white/20" aria-hidden="true">
                |
              </span>
              <span className={`h-2 w-2 shrink-0 rounded-full ${toneClasses.dot}`} aria-hidden="true" />
              <span className={`mono-label text-[10px] font-semibold truncate ${toneClasses.text}`}>
                {activeScenario.badgeText}
              </span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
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
            className="min-h-[38px] max-w-[180px] sm:max-w-[235px] rounded-xl border border-white/15 bg-[#111918]/85 backdrop-blur-md px-2.5 py-1 text-[12px] font-medium text-[#E8ECE9] hover:border-[#8CC2BA]/50"
          >
            {cameraPresetList.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#111918]">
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
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-[12px] font-semibold border backdrop-blur-md transition-colors ${
              manualExplode
                ? "bg-[#8CC2BA] text-[#0F1A19] border-[#8CC2BA]"
                : "bg-[#111918]/85 text-[#E8ECE9] border-white/15 hover:bg-[#1B2D2B]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{manualExplode ? "Tutup Kotak" : "Buka Isi Kotak"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPins((prev) => !prev)}
            aria-pressed={showPins}
            className={`hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1 text-[12px] font-semibold border backdrop-blur-md transition-colors ${
              showPins
                ? "bg-[#16302D]/90 text-[#A9F2E8] border-[#8CC2BA]/40"
                : "bg-[#111918]/85 text-[#9DB0AB] border-white/15 hover:bg-[#1B2D2B]"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Label: {showPins ? "Aktif" : "Sembunyi"}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111918]/85 backdrop-blur-md px-3 py-1 text-[12px] font-semibold text-[#E8ECE9] hover:bg-[#1B2D2B]"
            aria-label={isFullscreen ? "Keluar layar penuh" : "Buka layar penuh"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden md:inline">{isFullscreen ? "Tutup Penuh" : "Layar Penuh"}</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* IN-STAGE FLOATING LEFT GUIDE PANEL (MOVED FROM LEFT COLUMN INTO 3D)   */}
      {/* ===================================================================== */}
      {showGuideDrawer && (
        <aside
          aria-label="Panduan enam bagian utama alat BanyuWening"
          className="absolute top-[64px] left-3 sm:left-4 bottom-[168px] sm:bottom-[154px] z-20 w-[calc(100%-24px)] sm:w-[355px] lg:w-[380px] flex flex-col rounded-2xl bg-[#0F1A19]/90 border border-white/12 shadow-2xl backdrop-blur-md overflow-hidden"
        >
          <div className="shrink-0 px-4 pt-3.5 pb-2.5 border-b border-white/10">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[20px] leading-tight tracking-[-0.03em] font-semibold text-[#F3F1EC]">
                  {heading1}{" "}
                  <span className="editorial-serif text-[#8CC2BA] font-normal">{heading2}</span>
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[#B5C4C0]">{asideText}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideDrawer(false)}
                aria-label="Sembunyikan panel panduan"
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/6 hover:bg-white/15 grid place-items-center text-[#B5C4C0] hover:text-white shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-white/10 px-2 py-1.5">
            {chapters.map((item) => {
              const isOpen = activePhase === item.phase;
              const scenarioSpec = SIMULATION_SCENARIOS[item.defaultScenario];
              return (
                <div
                  key={item.phase}
                  className={`rounded-xl transition-colors ${
                    isOpen ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleJumpStation(item.phase)}
                    aria-expanded={isOpen}
                    className="w-full text-left py-2.5 px-2.5 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="mono-label text-[10.5px] font-semibold text-[#8CC2BA]">
                          {item.num}
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#F3F1EC] leading-snug">
                          {item.label}
                        </span>
                      </div>
                      <div className="mt-0.5 mono-label text-[9.5px] text-[#8CC2BA]/80 truncate">
                        {item.specs}
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 mt-0.5 text-[#8CC2BA] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="px-2.5 pb-3 pt-0.5 space-y-2.5">
                      <p className="text-[12.5px] leading-[1.55] text-[#C5D2CE]">{item.summary}</p>

                      <div className="rounded-lg bg-[#16302D]/80 border border-[#8CC2BA]/25 px-2.5 py-2 text-[11.5px] leading-relaxed text-[#E8ECE9]">
                        <span className="mono-label text-[9.5px] font-bold text-[#7FD3A0] mr-1.5">
                          MANFAAT:
                        </span>
                        {item.clientPitch}
                      </div>

                      <div className="space-y-1.5">
                        {item.features.map((feat) => (
                          <div
                            key={feat.title}
                            className="rounded-lg bg-white/[0.035] border border-white/8 px-2.5 py-1.5"
                          >
                            <div className="text-[11.5px] font-semibold text-[#F3F1EC]">
                              {feat.title}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-[1.45] text-[#A8B9B4]">
                              {feat.desc}
                            </p>
                          </div>
                        ))}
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
                                className="rounded-md bg-white/8 hover:bg-[#8CC2BA]/25 border border-white/12 px-2 py-1 text-[10.5px] font-medium text-[#D6EAE5] transition-colors"
                              >
                                {hs.designator}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectScenario(item.defaultScenario)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8CC2BA] hover:bg-[#A9F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#0F1A19] transition-colors"
                        >
                          <Play className="w-3 h-3" aria-hidden="true" />
                          <span>Simulasi: {scenarioSpec.shortLabel}</span>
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
      {/* FLOATING RIGHT CAMERA CONTROLS + INTERACTIVE PART INSPECTOR CARD      */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute top-[64px] right-3 sm:right-4 z-20 flex flex-col items-end gap-2 max-w-[calc(100%-24px)]">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-[#111918]/85 p-1 border border-white/12 backdrop-blur-md shadow-lg">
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

        {/* Interactive Plain-Language Inspector Card for ANY Clicked 3D Model */}
        {selectedHotspot && (
          <div className="pointer-events-auto w-[310px] sm:w-[350px] max-h-[calc(100svh-290px)] overflow-y-auto overscroll-contain rounded-2xl bg-[#0F1A19]/94 border border-[#8CC2BA]/45 p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="mono-label text-[9.5px] font-semibold text-[#8CC2BA]">
                  {selectedHotspot.categoryLabel}
                </div>
                <div className="mt-0.5 text-[15px] font-semibold text-[#F3F1EC] leading-snug">
                  {selectedHotspot.shortLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedHotspot(null);
                  onClearFocusedHotspot?.();
                }}
                aria-label="Tutup keterangan bagian"
                className="min-h-[30px] min-w-[30px] rounded-lg bg-white/8 hover:bg-white/15 text-[#B5C4C0] hover:text-white grid place-items-center shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 rounded-xl bg-[#16302D]/75 border border-[#8CC2BA]/25 px-3 py-2">
              <div className="mono-label text-[9.5px] font-bold text-[#A9F2E8]">FUNGSI UTAMA</div>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#F3F1EC]">
                {selectedHotspot.mainFunction}
              </p>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-[#D6EAE5]">
              <strong className="text-[#7FD3A0]">Manfaat untuk Petambak:</strong>{" "}
              {selectedHotspot.clientPitch}
            </p>

            <p className="mt-2 rounded-xl bg-white/[0.045] border border-white/8 px-3 py-2 text-[11.5px] leading-relaxed text-[#B5C4C0]">
              {selectedHotspot.plainDetail}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSelectScenario(selectedHotspot.relatedScenario)}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#8CC2BA] px-3 py-1 text-[11.5px] font-semibold text-[#0F1A19] hover:bg-[#A9F2E8]"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Coba Simulasi Terkait</span>
              </button>
              {selectedHotspot.board === "corehub" && (
                <button
                  type="button"
                  onClick={() => setManualExplode((prev) => !prev)}
                  className="min-h-[34px] rounded-lg border border-white/15 bg-white/6 px-2.5 py-1 text-[11.5px] font-medium text-[#E8ECE9] hover:bg-white/12"
                >
                  {manualExplode ? "Tutup Isi Kotak" : "Buka Isi Kotak"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Proximity Action Button when Roblox Petambak walks onto a Station Ring */}
      {nearbyStationPhase !== null && !selectedHotspot && (
        <div className="absolute bottom-[168px] sm:bottom-[154px] left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => handleJumpStation(nearbyStationPhase)}
            className="inline-flex items-center gap-2 rounded-full bg-[#8CC2BA] text-[#0F1A19] px-4 py-1.5 text-[12px] font-bold shadow-xl hover:bg-[#A9F2E8] transition-colors whitespace-nowrap"
          >
            <span>Lihat Dekat: {ARCH_CHAPTERS[nearbyStationPhase].stationName}</span>
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FLOATING BOTTOM INTERACTIVE SIMULATION DECK & PETAMBAK JOYSTICK       */}
      {/* ===================================================================== */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-[#0C1514]/98 via-[#0F1A19]/92 to-transparent px-3.5 sm:px-5 pt-4 pb-3">
        <div className="pointer-events-auto flex flex-col gap-2">
          {/* Row 1: Joystick + 6 Simulation Scenario Buttons */}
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
                title="Geser tombol bulat untuk menggerakkan karakter Petambak"
                className="relative h-12 w-12 shrink-0 rounded-full bg-[#111918]/85 border border-[#8CC2BA]/45 backdrop-blur-md grid place-items-center select-none touch-none cursor-grab active:cursor-grabbing"
              >
                <div
                  className="h-5 w-5 rounded-full bg-[#8CC2BA] shadow-md transition-transform duration-75"
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                />
              </div>
              <div className="hidden xl:block text-[11px] leading-tight text-[#9DB0AB] max-w-[205px]">
                {stageFocused
                  ? "W/A/S/D atau geser bola untuk jalan · Klik objek 3D untuk info"
                  : "Geser bola atau klik lantai untuk jalan · Klik objek 3D mana saja"}
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Pilih skenario simulasi 3D BanyuWening"
            >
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
                        : "bg-[#162523]/90 text-[#DCE6E3] border-white/12 hover:bg-[#223936]"
                    }`}
                  >
                    {sc.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Compact Plain-Language Live Status & Explanation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
            <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
              <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5">
                <div className="text-[#8FA5A0] uppercase tracking-wider text-[9px]">Sumber Listrik</div>
                <div
                  className={`mt-0.5 font-semibold truncate ${
                    scenarioId === "power_outage" ? "text-[#F2C46B]" : "text-[#7FD3A0]"
                  }`}
                >
                  {activeScenario.vbusVolt}
                </div>
              </div>

              <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5">
                <div className="text-[#8FA5A0] uppercase tracking-wider text-[9px]">Air 4 Kolam</div>
                <div className="mt-0.5 font-semibold text-[#F3F1EC] tnum truncate">
                  pH {activeScenario.ph} · {activeScenario.tempC}
                </div>
              </div>

              <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5">
                <div className="text-[#8FA5A0] uppercase tracking-wider text-[9px]">Aerator</div>
                <div className="mt-0.5 font-semibold text-[#8CC2BA] truncate">
                  {activeScenario.relayStateText}
                </div>
              </div>

              <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5">
                <div className="text-[#8FA5A0] uppercase tracking-wider text-[9px]">Ikan Lele</div>
                <div className="mt-0.5 font-semibold text-[#F3F1EC] truncate">
                  {activeScenario.fishBehaviorText}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl bg-[#111D1C]/92 border border-[#8CC2BA]/25 px-3 py-2">
              <span className="mono-label text-[9.5px] font-bold text-[#8CC2BA] mr-1.5">
                CARA KERJA SAAT INI:
              </span>
              <span className="text-[11.5px] leading-snug text-[#DCE6E3]">
                {activeScenario.plainNarration}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
