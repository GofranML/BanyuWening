import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { ThreeUITopoBathymetryCanvas } from "./ThreeUITopoBathymetryCanvas";

export interface CatfishPondInteractionState {
  fedCount: number;
  aerationBoost: boolean;
  activeBehaviors: string;
}

export interface ApricodePortal3DSceneProps {
  scrollProgress: number;
  progressRef?: MutableRefObject<number>;
  paused?: boolean;
  className?: string;
  onPrewarmProgress?: (progress: number, done: boolean) => void;
  feedTrigger?: number;
  aerationBoost?: boolean;
  onPondStatusChange?: (status: CatfishPondInteractionState) => void;
}

declare global {
  interface Window {
    THREE?: any;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const _splineDx = new Float64Array(16);
const _splineSlope = new Float64Array(16);
const _splineTan = new Float64Array(16);

/**
 * Zero-allocation Hermite cubic spline evaluator matching story-DP2NF7b1.js camera keyframes.
 */
function sampleMonotoneSpline(keys: [number, number][], x: number): number {
  const t = clamp(x, 0, 1);
  const n = keys.length;
  for (let i = 0; i < n - 1; i++) {
    const h = Math.max(1e-5, keys[i + 1][0] - keys[i][0]);
    _splineDx[i] = h;
    _splineSlope[i] = (keys[i + 1][1] - keys[i][1]) / h;
  }
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1 || _splineSlope[i - 1] * _splineSlope[i] <= 0) {
      _splineTan[i] = 0;
    } else {
      const w1 = 2 * _splineDx[i] + _splineDx[i - 1];
      const w2 = _splineDx[i] + 2 * _splineDx[i - 1];
      _splineTan[i] = (w1 + w2) / (w1 / _splineSlope[i - 1] + w2 / _splineSlope[i]);
    }
  }
  let idx = 0;
  while (idx < n - 2 && t > keys[idx + 1][0]) idx++;
  const dx = _splineDx[idx];
  const u = clamp((t - keys[idx][0]) / dx, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * keys[idx][1] +
    (u3 - 2 * u2 + u) * dx * _splineTan[idx] +
    (-2 * u3 + 3 * u2) * keys[idx + 1][1] +
    (u3 - u2) * dx * _splineTan[idx + 1]
  );
}

/**
 * Procedural Studio Light-Box IBL calibrated to BanyuWening's cool chalk (--kapur #F2EFE7)
 * and mist-aqua (--embun #8CC2BA) dual-tone studio reflections on pine-titanium plates.
 */
function createStudioEnvironment(THREE: any, renderer: any): any {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.position.y = -3.5;

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const roomMat = new THREE.MeshBasicMaterial({
    color: 0x0f2321,
    side: THREE.BackSide,
  });
  const room = new THREE.Mesh(boxGeo, roomMat);
  room.position.set(-0.75, 13.2, 0.72);
  room.scale.set(32, 28, 29);
  envScene.add(room);

  const areaMats: any[] = [];
  const panels: Array<[number, number, number, number, number, number, number, number]> = [
    [-16.1, 14.37, 8.2, 0.1, 2.43, 2.74, 1.15, 0xf2efe7],
    [-16.1, 18.02, -8.2, 0.1, 2.43, 2.75, 0.78, 0x8cc2ba],
    [14.9, 12.2, -1.83, 0.15, 4.26, 6.33, 0.82, 0xf2efe7],
    [-0.46, 8.89, 14.52, 4.38, 5.44, 0.1, 0.85, 0xf2efe7],
    [-4.8, 5.2, 16.2, 6.2, 3.8, 0.1, 0.95, 0xf2efe7],
    [3.24, 11.49, -12.54, 2.5, 2.0, 0.1, 0.62, 0x8cc2ba],
    [0, 20, 0, 2.6, 0.1, 2.6, 1.15, 0xf2efe7],
  ];
  for (const [x, y, z, sx, sy, sz, intensity, tint] of panels) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(tint).multiplyScalar(intensity),
    });
    areaMats.push(mat);
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    envScene.add(mesh);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  boxGeo.dispose();
  roomMat.dispose();
  areaMats.forEach((m) => m.dispose());
  pmrem.dispose();
  return rt;
}

/**
 * Generates an in-memory seamless cumulus cloud DataTexture tinted in BanyuWening kapur (#F2EFE7)
 * & soft mist so drifting Stage 03 cloud volumes render cleanly with zero network fetches.
 */
function createCloudDataTexture(THREE: any): any {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const hash = (ix: number, iy: number) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vnoise = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 2 - 1;
      const v = (y / size) * 2 - 1;
      const radial = clamp(1 - Math.hypot(u * 0.92, v * 1.15), 0, 1);
      const n =
        0.55 * vnoise(x * 0.045, y * 0.045) +
        0.3 * vnoise(x * 0.095 + 4.1, y * 0.095 + 2.7) +
        0.15 * vnoise(x * 0.19 + 9.2, y * 0.19 + 7.4);
      const alpha = clamp(radial * smoothstep(0.28, 0.78, n) * 1.25, 0, 1);
      const shade = Math.round(lerp(224, 246, smoothstep(0.3, 0.8, n)));
      const idx = (y * size + x) * 4;
      data[idx] = shade;
      data[idx + 1] = Math.round(shade * 0.988);
      data[idx + 2] = Math.round(shade * 0.955);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

interface PeriodicOctave {
  px: number;
  py: number;
  grid: Float32Array;
  amp: number;
}

function makePeriodicOctave(px: number, py: number, seed: number, amp: number): PeriodicOctave {
  const grid = new Float32Array(px * py);
  for (let y = 0; y < py; y++) {
    for (let x = 0; x < px; x++) {
      let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      grid[y * px + x] = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
  }
  return { px, py, grid, amp };
}

function samplePeriodicOctaves(nx: number, ny: number, octs: PeriodicOctave[]): number {
  let sum = 0;
  for (let o = 0; o < octs.length; o++) {
    const { px, py, grid, amp } = octs[o];
    const gx = nx * px;
    const gy = ny * py;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const x0 = ix % px;
    const x1 = (x0 + 1) % px;
    const y0 = iy % py;
    const y1 = (y0 + 1) % py;
    const row0 = y0 * px;
    const row1 = y1 * px;
    const v00 = grid[row0 + x0];
    const v10 = grid[row0 + x1];
    const v01 = grid[row1 + x0];
    const v11 = grid[row1 + x1];
    const ix0 = v00 + (v10 - v00) * ux;
    const ix1 = v01 + (v11 - v01) * ux;
    sum += (ix0 + (ix1 - ix0) * uy) * amp;
  }
  return sum;
}

/**
 * Bakes a strictly periodic 512x512 RGBA DataTexture once during pre-warm so clouds,
 * tidal capillary ripples, and the liquid-silk vortex sample 10+ octaves with hardware
 * mipmapping + anisotropic filtering at full native DPR and zero per-frame fBM stall.
 */
function createTileableNoiseTexture(THREE: any, maxAnisotropy: number): any {
  const size = 512;
  const data = new Uint8Array(size * size * 4);

  const rOcts = [
    makePeriodicOctave(4, 4, 11, 0.5),
    makePeriodicOctave(8, 8, 13, 0.25),
    makePeriodicOctave(16, 16, 17, 0.13),
    makePeriodicOctave(32, 32, 19, 0.07),
    makePeriodicOctave(64, 64, 23, 0.05),
  ];
  const gOcts = [
    makePeriodicOctave(8, 8, 37, 0.46),
    makePeriodicOctave(16, 16, 41, 0.26),
    makePeriodicOctave(32, 32, 43, 0.15),
    makePeriodicOctave(64, 64, 47, 0.08),
    makePeriodicOctave(128, 128, 53, 0.05),
  ];
  const bOcts = [
    makePeriodicOctave(6, 6, 73, 0.52),
    makePeriodicOctave(12, 12, 79, 0.26),
    makePeriodicOctave(24, 24, 83, 0.14),
    makePeriodicOctave(48, 48, 89, 0.08),
  ];
  const aOcts = [
    makePeriodicOctave(12, 12, 131, 0.48),
    makePeriodicOctave(24, 24, 137, 0.27),
    makePeriodicOctave(48, 48, 139, 0.15),
    makePeriodicOctave(96, 96, 149, 0.1),
  ];

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(samplePeriodicOctaves(nx, ny, rOcts) * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(samplePeriodicOctaves(nx, ny, gOcts) * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(samplePeriodicOctaves(nx, ny, bOcts) * 255)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(samplePeriodicOctaves(nx, ny, aOcts) * 255)));
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bakes a 4-map seamless 512x512 forged + anisotropic brushed titanium PBR texture suite
 * (darkAlbedoMap, kapurAlbedoMap, roughnessMap, tangent-space normalMap) once during pre-warm
 * for rich tactile metallic grain at full 60 FPS with zero per-pixel static speckles.
 */
function createBrushedMetalTextures(
  THREE: any,
  maxAnisotropy: number
): {
  darkAlbedoMap: any;
  kapurAlbedoMap: any;
  roughnessMap: any;
  normalMap: any;
} {
  const size = 512;
  const mask = size - 1;
  const count = size * size;

  const patinaOcts = [
    makePeriodicOctave(3, 3, 211, 0.46),
    makePeriodicOctave(6, 6, 223, 0.28),
    makePeriodicOctave(12, 12, 227, 0.16),
    makePeriodicOctave(24, 24, 229, 0.1),
  ];
  const brushOcts = [
    makePeriodicOctave(4, 48, 307, 0.45),
    makePeriodicOctave(8, 96, 311, 0.33),
    makePeriodicOctave(16, 192, 313, 0.22),
  ];
  const grainOcts = [
    makePeriodicOctave(24, 24, 401, 0.5),
    makePeriodicOctave(48, 48, 409, 0.32),
    makePeriodicOctave(96, 96, 419, 0.18),
  ];

  const patinaArr = new Float32Array(count);
  const brushArr = new Float32Array(count);
  const grainArr = new Float32Array(count);
  const heightArr = new Float32Array(count);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = row + x;
      const p = samplePeriodicOctaves(nx, ny, patinaOcts);
      const b = samplePeriodicOctaves(nx, ny, brushOcts);
      const g = samplePeriodicOctaves(nx, ny, grainOcts);
      patinaArr[idx] = p;
      brushArr[idx] = b;
      grainArr[idx] = g;
      heightArr[idx] = p * 0.36 + b * 0.46 + g * 0.18;
    }
  }

  const normalData = new Uint8Array(count * 4);
  const roughData = new Uint8Array(count * 4);
  const darkData = new Uint8Array(count * 4);
  const kapurData = new Uint8Array(count * 4);

  for (let y = 0; y < size; y++) {
    const row = y * size;
    const rowUp = ((y + mask) & mask) * size;
    const rowDn = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const i = row + x;
      const xL = (x + mask) & mask;
      const xR = (x + 1) & mask;
      const out = i * 4;

      const dx = (heightArr[row + xR] - heightArr[row + xL]) * 3.8;
      const dy = (heightArr[rowDn + x] - heightArr[rowUp + x]) * 3.8;
      const invLen = 1 / Math.hypot(-dx, -dy, 1.0);
      normalData[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      normalData[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      normalData[out + 2] = Math.round(((1.0 * invLen) * 0.5 + 0.5) * 255);
      normalData[out + 3] = 255;

      const pat = patinaArr[i];
      const br = brushArr[i];
      const gr = grainArr[i];

      const rVal = clamp(0.46 - br * 0.22 + (pat - 0.5) * 0.26 + (gr - 0.5) * 0.08, 0.2, 0.6);
      const rv = Math.round(rVal * 255);
      roughData[out] = rv;
      roughData[out + 1] = rv;
      roughData[out + 2] = rv;
      roughData[out + 3] = 255;

      const t = clamp(pat * 0.52 + br * 0.36 + gr * 0.12, 0, 1);
      let dR: number;
      let dG: number;
      let dB: number;
      if (t < 0.5) {
        const u = t * 2;
        dR = lerp(18, 34, u);
        dG = lerp(41, 70, u);
        dB = lerp(38, 65, u);
      } else {
        const u = (t - 0.5) * 2;
        dR = lerp(34, 64, u);
        dG = lerp(70, 108, u);
        dB = lerp(65, 100, u);
      }
      const warmLift = pat * br;
      darkData[out] = Math.min(255, Math.round(dR + warmLift * 8));
      darkData[out + 1] = Math.min(255, Math.round(dG + warmLift * 6));
      darkData[out + 2] = Math.min(255, Math.round(dB + warmLift * 2));
      darkData[out + 3] = 255;

      const tk = clamp(pat * 0.44 + br * 0.44 + gr * 0.12, 0, 1);
      let kR: number;
      let kG: number;
      let kB: number;
      if (tk < 0.5) {
        const u = tk * 2;
        kR = lerp(184, 220, u);
        kG = lerp(177, 213, u);
        kB = lerp(162, 197, u);
      } else {
        const u = (tk - 0.5) * 2;
        kR = lerp(220, 245, u);
        kG = lerp(213, 241, u);
        kB = lerp(197, 232, u);
      }
      kapurData[out] = Math.round(kR);
      kapurData[out + 1] = Math.round(kG);
      kapurData[out + 2] = Math.round(kB);
      kapurData[out + 3] = 255;
    }
  }

  const makeTex = (buf: Uint8Array, isSrgb: boolean) => {
    const tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.55, 0.55);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, maxAnisotropy || 1);
    if (isSrgb) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    return tex;
  };

  return {
    darkAlbedoMap: makeTex(darkData, true),
    kapurAlbedoMap: makeTex(kapurData, true),
    roughnessMap: makeTex(roughData, false),
    normalMap: makeTex(normalData, false),
  };
}

/**
 * Builds the 3D extruded BanyuWening "B" logogram geometry directly from /brand/logogram.svg:
 * - Upper solid D-arch ("B" upper loop)
 * - 6 wave-sliced lower arch bars representing flowing clear water ("Banyu Wening")
 */
function buildBanyuWeningTopShape(THREE: any, scale = 0.0145) {
  const cx = 46;
  const cy = 62;
  const toPt = (x: number, y: number) => [(x - cx) * scale, (cy - y) * scale];
  const outer = new THREE.Shape();
  const [x0, y0] = toPt(0, 0);
  outer.moveTo(x0, y0);
  const [x1, y1] = toPt(61, 0);
  outer.lineTo(x1, y1);
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    const px = 61 + Math.cos(a) * 31;
    const py = 30 + Math.sin(a) * 30;
    const [vx, vy] = toPt(px, py);
    outer.lineTo(vx, vy);
  }
  const [x2, y2] = toPt(0, 60);
  outer.lineTo(x2, y2);
  outer.closePath();

  const hole = new THREE.Path();
  const [hx0, hy0] = toPt(22, 19);
  hole.moveTo(hx0, hy0);
  const [hx1, hy1] = toPt(61, 19);
  hole.lineTo(hx1, hy1);
  for (let i = 0; i <= 18; i++) {
    const a = -Math.PI / 2 + (i / 18) * Math.PI;
    const px = 61 + Math.cos(a) * 11;
    const py = 30 + Math.sin(a) * 11;
    const [vx, vy] = toPt(px, py);
    hole.lineTo(vx, vy);
  }
  const [hx2, hy2] = toPt(22, 41);
  hole.lineTo(hx2, hy2);
  hole.closePath();
  outer.holes.push(hole);
  return outer;
}

function buildBanyuWeningWaveSlices(THREE: any, scale = 0.0145) {
  const cx = 46;
  const cy = 62;
  const bands: Array<{ y0: number; y1: number; ox: number }> = [
    { y0: 64, y1: 72.5, ox: 0.0 },
    { y0: 76.5, y1: 84.0, ox: 2.2 },
    { y0: 88.0, y1: 94.2, ox: -1.4 },
    { y0: 98.2, y1: 103.5, ox: 1.6 },
    { y0: 107.2, y1: 111.4, ox: -0.8 },
    { y0: 115.2, y1: 118.4, ox: 0.9 },
  ];
  const rect = (xL: number, xR: number, yT: number, yB: number, ox: number) => {
    const s = new THREE.Shape();
    s.moveTo((xL + ox - cx) * scale, (cy - yT) * scale);
    s.lineTo((xR + ox - cx) * scale, (cy - yT) * scale);
    s.lineTo((xR + ox - cx) * scale, (cy - yB) * scale);
    s.lineTo((xL + ox - cx) * scale, (cy - yB) * scale);
    s.closePath();
    return s;
  };
  return bands.map(({ y0, y1, ox }) => {
    const ym = (y0 + y1) * 0.5;
    const dyO = Math.min(1, Math.abs(ym - 94) / 30);
    const outerR = 61 + 31 * Math.sqrt(Math.max(0, 1 - dyO * dyO));
    if (ym > 83 && ym < 105) {
      const dyI = Math.min(1, Math.abs(ym - 94) / 11);
      const innerR = 61 + 11 * Math.sqrt(Math.max(0, 1 - dyI * dyI));
      return { shapes: [rect(0, 22, y0, y1, ox), rect(innerR, outerR, y0, y1, ox)], baseOffset: ox * scale };
    }
    return { shapes: [rect(0, outerR, y0, y1, ox)], baseOffset: ox * scale };
  });
}

/**
 * Builds a single continuous parametric 3D Catfish (Clarias gariepinus / Ikan Lele) mesh
 * with seamless dorsal/anal ribbon fins, caudal paddle tail, mottled dorsal-to-belly marbling,
 * and 8 tapered barbels so every undulating turn bends organically with zero cylinder seams.
 */
interface OrganicCatfishRig {
  root: any;
  headAnchor: any;
  bodyGeo: any;
  basePositions: Float32Array;
  uCoords: Float32Array;
  pectoralL: any;
  pectoralR: any;
  barbelRefs: Array<{ mesh: any; side: number; baseRotY: number }>;
}

function createOrganicCatfish(
  THREE: any,
  mats: { skin: any; fin: any; barbel: any; eye: any; iris: any },
  scale = 1,
  colorVariant = 0
): OrganicCatfishRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Longitudinal stations u in [0..1] mapped to z from snout (+0.44) to tail tip (-0.52)
  const L_SEGS = 28;
  const R_SEGS = 16;
  const totalLen = 0.96;
  const zSnout = 0.44;

  const verts: number[] = [];
  const colors: number[] = [];
  const uList: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= L_SEGS; i++) {
    const u = i / L_SEGS;
    const z = zSnout - u * totalLen;

    // Clarias gariepinus anatomical profile:
    // - u=0..0.24: wide, dorsoventrally flattened spatulate head
    // - u=0.24..0.60: muscular rounded-oval torso
    // - u=0.60..0.88: tapered lateral-compressed peduncle
    // - u=0.88..1.00: flared rounded caudal paddle fin
    let rx = 0.01;
    let ry = 0.01;
    let yCenter = 0.0;

    if (u < 0.06) {
      const k = Math.sqrt(u / 0.06);
      rx = 0.02 + 0.092 * k;
      ry = 0.012 + 0.042 * k;
      yCenter = -0.012 * (1 - k);
    } else if (u < 0.25) {
      const k = (u - 0.06) / 0.19;
      rx = lerp(0.112, 0.128, Math.sin(k * Math.PI * 0.5));
      ry = lerp(0.054, 0.088, k);
      yCenter = lerp(-0.004, 0.008, k);
    } else if (u < 0.86) {
      const k = (u - 0.25) / 0.61;
      rx = lerp(0.128, 0.016, Math.pow(k, 1.15));
      ry = lerp(0.088, 0.036, Math.pow(k, 0.85));
      yCenter = lerp(0.008, 0.0, k);
    } else {
      // Flared rounded caudal paddle fin (laterally thin, vertically expanded)
      const k = (u - 0.86) / 0.14;
      const lobe = Math.sin(clamp(k * 0.96, 0, 1) * Math.PI);
      rx = lerp(0.016, 0.003, k);
      ry = 0.036 + lobe * 0.072 * (1 - k * 0.22);
      yCenter = 0;
    }

    for (let j = 0; j < R_SEGS; j++) {
      const theta = (j / R_SEGS) * Math.PI * 2;
      const cosT = Math.cos(theta); // +1/-1 left/right
      const sinT = Math.sin(theta); // +1 top (dorsal), -1 bottom (ventral)

      // Flatten belly subtly & sculpt gentle dorsal ridge toward tail
      const bellyFlatten = sinT < 0 ? 0.78 : 1.04;
      let px = cosT * rx;
      let py = yCenter + sinT * ry * bellyFlatten;

      // Smooth integrated dorsal ribbon crest along spine (u = 0.28..0.88)
      if (sinT > 0.88 && u > 0.28 && u < 0.88) {
        const dEnv = Math.sin(((u - 0.28) / 0.60) * Math.PI);
        py += dEnv * 0.036 * Math.pow((sinT - 0.88) / 0.12, 1.4);
      }
      // Smooth integrated ventral anal fin ribbon (u = 0.48..0.88)
      if (sinT < -0.88 && u > 0.48 && u < 0.88) {
        const aEnv = Math.sin(((u - 0.48) / 0.40) * Math.PI);
        py -= aEnv * 0.028 * Math.pow((-sinT - 0.88) / 0.12, 1.4);
      }

      verts.push(px, py, z);
      uList.push(u);

      // Organic mottled Clarias gariepinus skin coloration calibrated in LINEAR RGB
      // so ACESFilmic + sRGBEncoding produces authentic dark olive-charcoal marbling
      const mottle1 =
        0.5 +
        0.5 *
          Math.sin(u * 23.0 + colorVariant * 2.1 + Math.cos(theta * 3.0 + u * 11.0) * 1.4);
      const mottle2 =
        0.5 +
        0.5 *
          Math.cos(u * 39.0 - colorVariant * 1.7 + Math.sin(theta * 5.0 - u * 17.0) * 1.2);
      const mottle = mottle1 * 0.65 + mottle2 * 0.35;
      const dorsalWeight = clamp((sinT + 0.48) / 1.48, 0, 1);
      const oliveShift = (colorVariant % 3) * 0.003;
      const backR = lerp(0.011 + oliveShift, 0.025 + oliveShift, mottle);
      const backG = lerp(0.020 + oliveShift, 0.041 + oliveShift, mottle);
      const backB = lerp(0.018, 0.036, mottle);
      const bellyR = 0.19;
      const bellyG = 0.21;
      const bellyB = 0.18;

      // Smooth flank-to-dorsal gradient with crisp dark spine
      const dBlend = Math.pow(dorsalWeight, 0.68);
      const rCol = lerp(bellyR, backR, dBlend);
      const gCol = lerp(bellyG, backG, dBlend);
      const bCol = lerp(bellyB, backB, dBlend);
      colors.push(rCol, gCol, bCol);
    }
  }

  for (let i = 0; i < L_SEGS; i++) {
    for (let j = 0; j < R_SEGS; j++) {
      const nextJ = (j + 1) % R_SEGS;
      const a = i * R_SEGS + j;
      const b = i * R_SEGS + nextJ;
      const c = (i + 1) * R_SEGS + j;
      const d = (i + 1) * R_SEGS + nextJ;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap snout & tail cleanly in linear RGB
  const snoutCenterIdx = verts.length / 3;
  verts.push(0, -0.008, zSnout + 0.008);
  uList.push(0);
  colors.push(0.018, 0.032, 0.029);
  for (let j = 0; j < R_SEGS; j++) {
    const nextJ = (j + 1) % R_SEGS;
    indices.push(snoutCenterIdx, j, nextJ);
  }

  const tailTipIdx = verts.length / 3;
  verts.push(0, 0, zSnout - totalLen - 0.012);
  uList.push(1);
  colors.push(0.024, 0.042, 0.038);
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

  // Head anchor group (holds eyes, pectoral fins, and 8 sinuous catfish barbels)
  const headAnchor = new THREE.Group();
  root.add(headAnchor);

  for (const side of [-1, 1]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), mats.iris);
    iris.position.set(side * 0.088, 0.032, 0.34);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 8), mats.eye);
    pupil.position.set(side * 0.094, 0.034, 0.344);
    headAnchor.add(iris, pupil);
  }

  // Swept organic pectoral fins
  const pShape = new THREE.Shape();
  pShape.moveTo(0, 0);
  pShape.bezierCurveTo(0.08, 0.025, 0.145, -0.025, 0.125, -0.095);
  pShape.bezierCurveTo(0.075, -0.105, 0.025, -0.065, 0, -0.025);
  const pGeo = new THREE.ShapeGeometry(pShape, 10);
  const pectoralL = new THREE.Mesh(pGeo, mats.fin);
  pectoralL.rotation.set(Math.PI / 2 - 0.16, 0, Math.PI - 0.22);
  pectoralL.position.set(-0.108, -0.018, 0.18);
  const pectoralR = new THREE.Mesh(pGeo, mats.fin);
  pectoralR.rotation.set(Math.PI / 2 - 0.16, 0, 0.22);
  pectoralR.position.set(0.108, -0.018, 0.18);
  headAnchor.add(pectoralL, pectoralR);

  // 8 Tapered Organic Barbels ("Kumis Lele": 2 maxillary long, 2 nasal, 4 mandibular chin)
  const barbelDefs = [
    // Long sweeping maxillary whisks
    { sx: 0.085, sy: -0.004, sz: 0.41, reach: 0.31, drop: 0.045, back: 0.18, r: 0.0055, side: 1 },
    { sx: -0.085, sy: -0.004, sz: 0.41, reach: 0.31, drop: 0.045, back: 0.18, r: 0.0055, side: -1 },
    // Nasal upper barbels
    { sx: 0.045, sy: 0.024, sz: 0.415, reach: 0.16, drop: -0.025, back: 0.07, r: 0.0038, side: 1 },
    { sx: -0.045, sy: 0.024, sz: 0.415, reach: 0.16, drop: -0.025, back: 0.07, r: 0.0038, side: -1 },
    // Outer mandibular chin barbels
    { sx: 0.056, sy: -0.026, sz: 0.39, reach: 0.17, drop: 0.065, back: 0.09, r: 0.004, side: 1 },
    { sx: -0.056, sy: -0.026, sz: 0.39, reach: 0.17, drop: 0.065, back: 0.09, r: 0.004, side: -1 },
    // Inner mandibular chin barbels
    { sx: 0.025, sy: -0.03, sz: 0.4, reach: 0.105, drop: 0.06, back: 0.04, r: 0.0032, side: 1 },
    { sx: -0.025, sy: -0.03, sz: 0.4, reach: 0.105, drop: 0.06, back: 0.04, r: 0.0032, side: -1 },
  ];
  const barbelRefs: Array<{ mesh: any; side: number; baseRotY: number }> = [];
  for (const b of barbelDefs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(b.side * b.reach * 0.45, -b.drop * 0.45, 0.04),
      new THREE.Vector3(b.side * b.reach * 0.86, -b.drop * 0.85, -b.back * 0.48),
      new THREE.Vector3(b.side * b.reach, -b.drop, -b.back),
    ]);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, b.r, 5, false), mats.barbel);
    mesh.position.set(b.sx, b.sy, b.sz);
    headAnchor.add(mesh);
    barbelRefs.push({ mesh, side: b.side, baseRotY: 0 });
  }

  return {
    root,
    headAnchor,
    bodyGeo,
    basePositions,
    uCoords: new Float32Array(uList),
    pectoralL,
    pectoralR,
    barbelRefs,
  };
}

function updateOrganicCatfishDeform(
  rig: OrganicCatfishRig,
  swimPhase: number,
  swimAmp: number,
  turnBend: number,
  cStartBend = 0
) {
  const posAttr = rig.bodyGeo.attributes.position;
  const arr = posAttr.array as Float32Array;
  const base = rig.basePositions;
  const uArr = rig.uCoords;
  const count = uArr.length;

  for (let i = 0; i < count; i++) {
    const u = uArr[i];
    const i3 = i * 3;
    // Traveling anguilliform wave increasing smoothly from head (u=0.1) to tail tip (u=1)
    const bodyEnv = 0.01 + 0.118 * u * u;
    const waveOffset = Math.sin(u * 5.8 - swimPhase) * bodyEnv * swimAmp;
    // Slight head counter-yaw at snout for authentic anguilliform propulsion
    const headCounter = -Math.sin(swimPhase) * 0.011 * (1 - clamp(u / 0.25, 0, 1)) * swimAmp;
    const turnCurve = turnBend * u * u * 0.24;
    // Teleost C-start escape reflex flex: arches mid-spine before whipping tail
    const cCurve = cStartBend * Math.sin(u * Math.PI) * 0.22;
    arr[i3] = base[i3] + waveOffset + headCounter + turnCurve + cCurve;
    arr[i3 + 1] = base[i3 + 1];
    arr[i3 + 2] = base[i3 + 2];
  }
  posAttr.needsUpdate = true;
  rig.bodyGeo.computeVertexNormals();

  // Synchronize headAnchor micro-sway with snout deformation
  rig.headAnchor.rotation.y = -Math.sin(swimPhase) * 0.045 * swimAmp + cStartBend * 0.14;
}

/**
 * Scroll-driven 3D experience adapting brief/asset referensi to BanyuWening:
 * - RoomEnvironment PMREM studio reflections
 * - 40 continuous sculpted titanium & smoked glass lamellae with champagne seam inlays
 * - 360-degree volumetric storm sky + wet tidal ground with basalt rock islands
 * - Stage 03 Bio-Pond Conservatory: 3 elliptical limestone terraces with self-drawing aqua-bronze
 *   floor inlays, 6 swept ceramic ribs, crystal acrylic bio-pond with 5 articulated cursor-reactive
 *   swimming catfish (ikan lele), PVC stilling-well & 4 sensor probes, IP65 Core Hub OLED display,
 *   rising micro-aeration bubbles, and 3D extruded BanyuWening "B" Wave Logogram inside orbital rings.
 */
export function ApricodePortal3DScene({
  scrollProgress,
  progressRef: externalProgressRef,
  paused = false,
  className = "",
  onPrewarmProgress,
  feedTrigger = 0,
  aerationBoost = false,
  onPondStatusChange,
}: ApricodePortal3DSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const localProgressRef = useRef(scrollProgress);
  const externalProgressRefHolder = useRef(externalProgressRef);
  const pausedRef = useRef(paused);
  const prewarmCallbackRef = useRef(onPrewarmProgress);
  const feedTriggerRef = useRef(feedTrigger);
  const aerationBoostRef = useRef(aerationBoost);
  const pondStatusCallbackRef = useRef(onPondStatusChange);

  localProgressRef.current = scrollProgress;
  externalProgressRefHolder.current = externalProgressRef;
  pausedRef.current = paused;
  prewarmCallbackRef.current = onPrewarmProgress;
  feedTriggerRef.current = feedTrigger;
  aerationBoostRef.current = aerationBoost;
  pondStatusCallbackRef.current = onPondStatusChange;

  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const THREE = typeof window !== "undefined" ? window.THREE : undefined;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!THREE || !host || !canvas) {
      setFallback(true);
      prewarmCallbackRef.current?.(1, true);
      return undefined;
    }

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer: any;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      prewarmCallbackRef.current?.(1, true);
      return undefined;
    }

    prewarmCallbackRef.current?.(0.18, false);

    const dprCap = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dprCap);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    const scene = new THREE.Scene();
    const darkHorizonColor = new THREE.Color(0x112423);
    const lightCourtColor = new THREE.Color(0xf2efe7);
    const workingBgColor = darkHorizonColor.clone();
    scene.background = workingBgColor;

    const studioEnvRT = createStudioEnvironment(THREE, renderer);
    scene.environment = studioEnvRT.texture;
    const cloudDataTex = createCloudDataTexture(THREE);
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const tileableNoiseTex = createTileableNoiseTexture(THREE, maxAniso);
    const brushedMaps = createBrushedMetalTextures(THREE, maxAniso);

    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const initMobile = width < 761;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 420);

    // Dual-tone warm Kapur (#F2EFE7) & mist-aqua (#8CC2BA) studio lighting calibrated to exact production look
    const hemiLight = new THREE.HemisphereLight(0xf2efe7, 0x132220, 0.44);
    scene.add(hemiLight);

    const sunKeyLight = new THREE.DirectionalLight(0xf2efe7, 1.38);
    sunKeyLight.position.set(-10, 15, 9);
    scene.add(sunKeyLight, sunKeyLight.target);

    const flankRimLight = new THREE.DirectionalLight(0x8cc2ba, 0.78);
    flankRimLight.position.set(9, 6, -12);
    scene.add(flankRimLight);

    const bounceFillLight = new THREE.DirectionalLight(0x8e9994, 0.3);
    bounceFillLight.position.set(-4, -1, 13);
    scene.add(bounceFillLight);

    const observatoryKeyLight = new THREE.DirectionalLight(0xf2efe7, 0);
    observatoryKeyLight.position.set(11, 7, -54);
    observatoryKeyLight.target.position.set(3, -1.5, -48);
    scene.add(observatoryKeyLight, observatoryKeyLight.target);

    const passageGlowLight = new THREE.PointLight(0x8cc2ba, 0, 22, 2);
    scene.add(passageGlowLight);

    const exitLight = new THREE.PointLight(0xf2efe7, 0, 55, 2);
    exitLight.position.set(0, 0, -40);
    scene.add(exitLight);

    const contactPointLight = new THREE.PointLight(0x8cc2ba, 0, 9, 2);
    scene.add(contactPointLight);

    const FLOOR_Y = -3.585;

    const glslNoiseLib = `
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm2(vec2 p) {
        float v = 0.667 * vnoise(p);
        p = mat2(0.84, -0.54, 0.54, 0.84) * p * 2.04 + vec2(13.1, 7.7);
        v += 0.333 * vnoise(p);
        return v;
      }

      float fbm3(vec2 p) {
        float v = 0.0;
        float amp = 0.54;
        mat2 rot = mat2(0.84, -0.54, 0.54, 0.84);
        for (int i = 0; i < 3; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.04 + vec2(13.1, 7.7);
          amp *= 0.5;
        }
        return v;
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.84, -0.54, 0.54, 0.84);
        for (int i = 0; i < 5; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.04 + vec2(13.1, 7.7);
          amp *= 0.5;
        }
        return v;
      }
    `;

    const glslLiquidSilkLib = `
      vec2 vortexWarp(vec2 p, float time, float charge, float openAmt, float baseWind) {
        vec2 q = p / vec2(1.92, 2.8);
        float radius = length(q);
        float winding = (baseWind + charge * 0.85 + charge * charge * 1.15) * 3.14159265 + openAmt * 0.65;
        float irregular = sin(q.y * 3.1 + time * 0.15) * sin(q.x * 2.3 - time * 0.12) * 0.15;
        float angle = winding * (0.18 + (1.0 - smoothstep(0.0, 1.38, radius))) + irregular + time * 0.10;
        float c = cos(angle);
        float s = sin(angle);
        return (mat2(c, -s, s, c) * q) * vec2(1.92, 2.8);
      }

      vec4 silkSample(vec2 vp, float time, float charge) {
        vec2 uv1 = vp * vec2(0.095, 0.072) + vec2(time * 0.008, -time * 0.010);
        vec4 s1 = texture2D(uNoiseTex, uv1);
        float broad = s1.r;
        vec2 uv2 = vp * 0.165 + vec2(-time * 0.009, time * 0.008) + vec2(broad * 0.24, -s1.b * 0.18);
        vec4 s2 = texture2D(uNoiseTex, uv2);
        float fold = s2.g * 0.65 + s2.a * 0.35;
        float micro = texture2D(uNoiseTex, vp * 0.34 + vec2(fold * 0.15, -time * 0.012)).a;

        float phase = mix(vp.x * 2.7 + vp.y * 0.95, vp.x * 4.1 + vp.y * 0.30, charge)
                    + broad * mix(4.6, 2.5, charge)
                    + fold * 1.45
                    + micro * 0.22
                    - time * 0.28;
        float h = sin(phase) * 0.50 + sin(phase * 2.0 + fold * 1.8) * 0.22 + broad * 0.28 + micro * 0.06;
        float ridge = abs(sin(phase));
        float filament = exp(-ridge * ridge * mix(190.0, 270.0, charge));
        float companion = exp(-pow(abs(sin(phase + 0.24 + fold * 0.16)), 2.0) * 520.0);
        float ribbon = exp(-ridge * ridge * 4.2);
        return vec4(h, filament * 0.85 + companion * 0.30, ribbon, broad);
      }

      vec3 shadeLiquidSilk(vec2 p, float time, float charge, float openAmt, float baseWind, float vortexMode) {
        vec2 q = p / vec2(1.92, 2.8);
        float eps = 0.075;
        vec2 vpC = vortexWarp(p, time, charge, openAmt, baseWind);
        vec2 vpX = vortexWarp(p + vec2(eps, 0.0), time, charge, openAmt, baseWind);
        vec2 vpY = vortexWarp(p + vec2(0.0, eps), time, charge, openAmt, baseWind);

        vec4 sC = silkSample(vpC, time, charge);
        vec4 sX = silkSample(vpX, time, charge);
        vec4 sY = silkSample(vpY, time, charge);

        vec3 N = normalize(vec3((sC.x - sX.x) * 3.2, (sC.x - sY.x) * 3.2, 1.0));
        vec3 V = vec3(0.0, 0.0, 1.0);
        vec3 L1 = normalize(vec3(-0.45, 0.65, 0.75));
        vec3 L2 = normalize(vec3(0.55, -0.35, 0.72));
        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);

        float spec1 = pow(max(dot(N, H1), 0.0), 26.0);
        float spec2 = pow(max(dot(N, H2), 0.0), 14.0);
        float satin = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 2.2);

        vec3 malam = vec3(0.035, 0.078, 0.075);
        vec3 ink = vec3(0.082, 0.195, 0.184);
        vec3 banyu = vec3(0.180, 0.410, 0.380);
        vec3 embun = vec3(0.549, 0.761, 0.729);
        vec3 kapur = vec3(0.960, 0.945, 0.902);

        float foldMask = clamp(0.42 + sC.x * 0.48 + sC.z * 0.25, 0.0, 1.0);
        vec3 col = mix(malam, ink, foldMask);
        col = mix(col, banyu, sC.z * (0.45 + 0.35 * sC.w));
        col += mix(banyu, embun, 0.65) * (satin * 0.48 + spec2 * 0.34);
        col += mix(embun, kapur, 0.82) * (spec1 * 0.82 + sC.y * (0.62 + 0.38 * charge));

        if (vortexMode > 0.5) {
          float eddy = exp(-length(q * vec2(1.15, 0.92)) * 3.1);
          col += mix(embun, kapur, 0.68) * eddy * (0.28 + 0.32 * sC.w);
        }

        vec2 edgeD = abs(q) - vec2(0.86, 0.88);
        float frameDist = length(max(edgeD, 0.0)) + min(max(edgeD.x, edgeD.y), 0.0);
        float innerFrameRim = exp(-abs(frameDist) * 28.0);
        col += mix(embun, kapur, 0.55) * innerFrameRim * 0.24;

        return col;
      }
    `;

    // -------------------------------------------------------------------------
    // 1. 360-DEGREE SEAMLESS VOLUMETRIC SKY DOME (KAPUR HORIZON + PINE CANOPY)
    // -------------------------------------------------------------------------
    const skyUniforms = {
      uTime: { value: 0 },
      uBeyondMix: { value: 0 },
      uCamPos: { value: new THREE.Vector3(8.8, 1.5, 17.3) },
      uNoiseTex: { value: tileableNoiseTex },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBeyondMix;
        uniform vec3 uCamPos;
        uniform sampler2D uNoiseTex;
        varying vec3 vWorldPos;
        ${glslNoiseLib}

        float sampleCloud(vec2 uv) {
          vec2 w = texture2D(uNoiseTex, uv * 0.22 + vec2(uTime * 0.003, 0.0)).rg - 0.5;
          vec4 n1 = texture2D(uNoiseTex, uv * vec2(0.36, 0.68) + w * 0.14 - vec2(uTime * 0.0055, 0.0));
          vec4 n2 = texture2D(uNoiseTex, uv * vec2(0.88, 1.55) - w * 0.08 + vec2(uTime * 0.008, 0.23));
          return n1.r * 0.62 + n1.g * 0.24 + n2.g * 0.14;
        }

        void main() {
          vec3 ray = normalize(vWorldPos - vec3(uCamPos.x, 0.0, uCamPos.z));
          float h = clamp(asin(clamp(ray.y, -0.25, 1.0)) / 1.15 + 0.06, 0.0, 1.0);
          float sx = atan(ray.x, -ray.z) * 0.62;
          float bMix = clamp(uBeyondMix, 0.0, 1.0);

          vec3 skyCol = vec3(0.0);
          if (bMix < 0.995) {
            // Stage 01 Warm Sunlit Kapur Horizon + Deep Pine-Slate Storm Canopy & God-Rays
            vec3 horizonMist = vec3(0.865, 0.845, 0.798);
            vec3 midSky = vec3(0.215, 0.258, 0.254);
            vec3 topStorm = vec3(0.072, 0.120, 0.118);

            skyCol = mix(horizonMist, midSky, smoothstep(0.0, 0.28, h));
            skyCol = mix(skyCol, topStorm, smoothstep(0.28, 0.92, h));

            vec2 cloudUv = vec2(sx * 1.75, h * 1.65);
            float cDense = sampleCloud(cloudUv);
            float cFine = texture2D(uNoiseTex, cloudUv * vec2(0.75, 1.25) + vec2(uTime * 0.006, 0.13)).a;
            float cloudVal = mix(cDense, cFine, 0.32);
            float skyMask = smoothstep(0.03, 0.26, h);

            vec2 sunCenter = vec2(-0.14, 0.52);
            float dSun = length((vec2(sx, h) - sunCenter) * vec2(0.85, 1.45));
            float sunGlow = exp(-dSun * 2.8);

            vec3 darkCloud = vec3(0.105, 0.148, 0.146);
            vec3 litCloud = vec3(0.650, 0.635, 0.595);
            vec3 kapurRim = vec3(0.955, 0.942, 0.910);

            float rimBand = smoothstep(0.34, 0.54, cloudVal) * (1.0 - smoothstep(0.56, 0.78, cloudVal));
            vec3 cloudCol = mix(darkCloud, litCloud, smoothstep(0.28, 0.72, cloudVal) * (0.45 + 0.55 * sunGlow));
            cloudCol += kapurRim * rimBand * (0.42 + 0.62 * sunGlow);
            skyCol = mix(skyCol, cloudCol, smoothstep(0.26, 0.82, cloudVal) * skyMask);

            vec2 fromSun = vec2(sx, h) - vec2(-0.26, 0.92);
            float rayCoord = dot(fromSun, vec2(0.76, 0.65));
            float raySpread = 1.0 - smoothstep(0.0, 1.05, abs(rayCoord));
            float streakNoise = texture2D(uNoiseTex, vec2(rayCoord * 0.95 + sx * 0.18, h * 0.09 - sx * 0.06)).g;
            float streakFine = sin(rayCoord * 26.0 + streakNoise * 3.2) * 0.5 + 0.5;

            float occ = 0.0;
            for (int i = 1; i <= 4; i++) {
              float fi = float(i) * 0.13;
              vec2 sp = mix(vec2(sx, h), sunCenter, fi);
              float sc = sampleCloud(vec2(sp.x * 1.75, clamp(sp.y, 0.02, 1.0) * 1.65));
              occ += 1.0 - smoothstep(0.38, 0.74, sc);
            }
            occ *= 0.25;

            float godRays = raySpread * mix(0.42, 1.0, streakNoise) * mix(0.55, 1.0, streakFine) * (0.35 + 0.65 * occ);
            godRays *= smoothstep(0.01, 0.20, h) * (1.0 - smoothstep(0.65, 1.0, h * 0.9));
            skyCol += vec3(0.95, 0.93, 0.88) * godRays * 0.42;

            float horizonBand = exp(-h * 11.5);
            skyCol = mix(skyCol, vec3(0.905, 0.888, 0.842), horizonBand * (0.62 + 0.32 * sunGlow));
          }

          vec3 daySky = vec3(0.949, 0.937, 0.906);
          if (bMix > 0.005) {
            // Stage 03 Sunlit Observatory Panorama (warm --kapur #F2EFE7 + --garis #D9D4C7)
            vec3 daySkyLow = vec3(0.949, 0.937, 0.906);
            vec3 daySkyHigh = vec3(0.875, 0.855, 0.808);
            daySky = mix(daySkyLow, daySkyHigh, smoothstep(0.08, 0.88, h));

            float daySun = exp(-length((vec2(sx, h) - vec2(-0.16, 0.62)) * vec2(0.85, 1.45)) * 2.4);
            daySky += vec3(0.045, 0.042, 0.032) * daySun;

            float hiCloud = fbm2(vec2(sx * 2.2 - uTime * 0.004, h * 3.8));
            daySky = mix(daySky, vec3(0.962, 0.950, 0.920), smoothstep(0.42, 0.76, hiCloud) * 0.62 * smoothstep(0.20, 0.56, h));

            float spire1 = (1.0 - smoothstep(0.0, 0.026, abs(sx + 0.28))) * smoothstep(0.58, 0.54, h);
            float spire2 = (1.0 - smoothstep(0.0, 0.036, abs(sx + 0.38))) * smoothstep(0.46, 0.43, h);
            float sweepButtress = (1.0 - smoothstep(0.0, 0.048, abs(sx + 0.34 - (0.38 - h) * 0.42))) * smoothstep(0.54, 0.50, h);
            float towerBlock = smoothstep(-0.16, -0.22, sx) * (1.0 - smoothstep(-0.46, -0.52, sx)) * (1.0 - smoothstep(0.28, 0.33, h));
            float leftCitadel = clamp(max(max(max(spire1, spire2), sweepButtress), towerBlock * 0.8), 0.0, 1.0);

            float bridgeDeck = smoothstep(0.22, 0.232, h) * (1.0 - smoothstep(0.252, 0.264, h));
            float bridgeSpan = smoothstep(-0.56, -0.50, sx) * (1.0 - smoothstep(0.02, 0.08, sx));
            float archPillar = smoothstep(0.64, 0.86, abs(sin((sx + 0.52) * 34.0))) * (1.0 - smoothstep(0.22, 0.24, h)) * smoothstep(0.11, 0.14, h);
            float viaduct = max(bridgeDeck, archPillar) * bridgeSpan;

            vec3 archStoneShadow = vec3(0.56, 0.545, 0.505);
            vec3 archStoneLit = vec3(0.925, 0.910, 0.870);
            vec3 archStone = mix(archStoneShadow, archStoneLit, 0.3 + 0.7 * daySun);
            daySky = mix(daySky, archStone, clamp(max(leftCitadel * 0.78, viaduct * 0.82), 0.0, 1.0) * smoothstep(0.07, 0.14, h));

            float wf1 = exp(-pow((sx + 0.33) / 0.015, 2.0)) * smoothstep(0.36, 0.32, h) * smoothstep(0.09, 0.16, h);
            float wf2 = exp(-pow((sx + 0.21) / 0.011, 2.0)) * smoothstep(0.24, 0.22, h) * smoothstep(0.08, 0.14, h);
            float wfNoise = fbm2(vec2(sx * 42.0, h * 15.0 + uTime * 0.72));
            float waterfall = clamp((wf1 + wf2 * 0.85) * (0.58 + 0.65 * wfNoise), 0.0, 1.0);
            daySky = mix(daySky, vec3(0.96, 0.948, 0.918), waterfall * 0.85);

            float seaShape = 0.09 + fbm2(vec2(sx * 2.8 + uTime * 0.005, 1.9)) * 0.11 + fbm2(vec2(sx * 7.2 - uTime * 0.009, 4.4)) * 0.04;
            float inCloudSea = 1.0 - smoothstep(seaShape - 0.04, seaShape + 0.03, h);
            float cloudPuff = fbm2(vec2(sx * 5.0, (h / max(0.04, seaShape)) * 3.0) + vec2(uTime * 0.006, 0.0));
            vec3 seaShadow = vec3(0.835, 0.816, 0.768);
            vec3 seaCrest = vec3(0.955, 0.943, 0.912);
            vec3 cloudSeaCol = mix(seaShadow, seaCrest, smoothstep(0.28, 0.72, cloudPuff) * smoothstep(0.02, 0.16, h + 0.05));
            daySky = mix(daySky, cloudSeaCol, inCloudSea * 0.95);
          }

          vec3 finalCol = mix(skyCol, daySky, bMix);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 48, 32), skyMat);
    skyDome.renderOrder = -1000;
    scene.add(skyDome);

    // -------------------------------------------------------------------------
    // 2. WET TIDAL-FLAT FLOOR (STAGE 01/02) + 3 LOW BASALT ROCK ISLANDS
    // -------------------------------------------------------------------------
    const exteriorGroup = new THREE.Group();
    exteriorGroup.name = "Exterior / mineral foreground";
    scene.add(exteriorGroup);

    const floorUniforms = {
      uTime: { value: 0 },
      uBeyondMix: { value: 0 },
      uActivation: { value: 1 },
      uCamPos: { value: new THREE.Vector3(8.8, 1.5, 17.3) },
      uPortalXZ: { value: new THREE.Vector2(4.45, 0) },
      uNoiseTex: { value: tileableNoiseTex },
    };
    const tidalFloorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      transparent: true,
      depthWrite: true,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBeyondMix;
        uniform float uActivation;
        uniform vec3 uCamPos;
        uniform vec2 uPortalXZ;
        uniform sampler2D uNoiseTex;
        varying vec3 vWorldPos;
        ${glslNoiseLib}

        float rippleHeight(vec2 xz, float mud) {
          float puddle = smoothstep(0.30, 0.65, mud);
          vec4 t1 = texture2D(uNoiseTex, xz * vec2(0.042, 0.105) + vec2(uTime * 0.008, -uTime * 0.006));
          vec4 t2 = texture2D(uNoiseTex, xz * vec2(0.125, 0.295) - vec2(uTime * 0.013, uTime * 0.009));
          vec4 t3 = texture2D(uNoiseTex, xz * vec2(0.32, 0.72) + vec2(uTime * 0.018, uTime * 0.014));
          float swell = sin(xz.y * 4.2 + t1.r * 5.5 + t2.b * 2.8 + uTime * 0.45) * 0.075;
          float mudRelief = t1.r * 0.58 + t2.g * 0.26 + t3.a * 0.16;
          float waterRipples = t1.g * 0.44 + t2.a * 0.34 + t3.g * 0.22 + swell;
          return mix(mudRelief, waterRipples, puddle);
        }

        void main() {
          float alphaFade = 1.0 - smoothstep(0.15, 0.85, uBeyondMix);
          if (alphaFade < 0.01) discard;

          vec2 xz = vWorldPos.xz;
          float dist = length(xz - vec2(0.0, 8.0));
          float eps = 0.055 + dist * 0.0022;
          float mudMask = texture2D(uNoiseTex, xz * 0.016 + vec2(0.21, -0.14)).r;
          float hC = rippleHeight(xz, mudMask);
          float hX = rippleHeight(xz + vec2(eps, 0.0), mudMask);
          float hZ = rippleHeight(xz + vec2(0.0, eps), mudMask);
          float bumpStrength = mix(0.36, 0.06, smoothstep(8.0, 58.0, dist));
          vec3 N = normalize(vec3((hC - hX) * bumpStrength / eps * 0.22, 1.0, (hC - hZ) * bumpStrength / eps * 0.22));

          vec3 V = normalize(uCamPos - vWorldPos);
          vec3 R = reflect(-V, N);
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.08 + 0.92 * pow(1.0 - ndotv, 3.2);

          float wetChannel = smoothstep(0.34, 0.68, mudMask);
          float cloudShadow = 0.95 + 0.05 * sin(xz.x * 0.075 + xz.y * 0.045 + uTime * 0.045);
          vec3 slateDark = mix(vec3(0.040, 0.064, 0.064), vec3(0.115, 0.142, 0.138), smoothstep(0.22, 0.78, hC)) * cloudShadow;

          float rHorizon = clamp(R.y * 2.2, 0.0, 1.0);
          vec3 reflSky = mix(vec3(0.865, 0.845, 0.798), vec3(0.115, 0.155, 0.152), smoothstep(0.0, 0.50, rHorizon));

          vec3 sunDir = normalize(vec3(-0.34, 0.24, -0.91));
          float sunSpec = pow(max(dot(normalize(R), sunDir), 0.0), mix(18.0, 42.0, wetChannel));
          float sunColumn = exp(-abs(xz.x + 2.6 - N.x * 5.0) * 0.16) * smoothstep(2.0, 26.0, -xz.y + 10.0);
          vec3 sunShimmer = vec3(0.955, 0.938, 0.892) * (sunSpec * 1.15 + sunColumn * 0.26 * (0.4 + 0.6 * wetChannel));

          // Portal grounding pool: warm Kapur glow framed by BanyuWening aqua water
          vec2 toPortal = (xz - uPortalXZ) / vec2(3.1, 7.6);
          float pool = exp(-dot(toPortal, toPortal) * 0.72);
          float ripple = 0.93 + 0.07 * sin(length(toPortal) * 6.5 - uTime * 0.85);
          vec3 poolTint = mix(vec3(0.26, 0.64, 0.59), vec3(0.94, 0.92, 0.86), clamp(pool * 0.95, 0.0, 1.0));
          vec3 portalPool = poolTint * pool * 0.58 * uActivation * ripple;

          // Physical water-entry ripples around left/right Hydro-Astrolabe ring immersion zones
          float dLeftRing = length(xz - (uPortalXZ + vec2(-4.45, 0.18)));
          float dRightRing = length(xz - (uPortalXZ + vec2(4.45, -0.18)));
          float dRings = min(dLeftRing, dRightRing);
          float entryRipples = exp(-dRings * 1.18) * pow(0.5 + 0.5 * sin(dRings * 11.0 - uTime * 2.6), 4.0);
          float entryFoam = exp(-dRings * dRings * 2.2) * 0.25;
          vec3 ringRippleGlow = vec3(0.549, 0.761, 0.729) * (entryRipples * 0.34 + entryFoam) * uActivation;

          vec2 contactDelta = xz - uPortalXZ;
          float shadowDist = length(vec2(contactDelta.x * 0.44, contactDelta.y * 1.15));
          float contactShadow = smoothstep(0.55, 2.55, shadowDist);

          vec3 waterCol = mix(slateDark, reflSky, fresnel * mix(0.45, 0.92, wetChannel));
          waterCol *= mix(0.38, 1.0, contactShadow);
          waterCol += sunShimmer * mix(0.55, 1.0, contactShadow) + portalPool + ringRippleGlow;

          float horizonFade = smoothstep(45.0, 125.0, dist);
          vec3 finalCol = mix(waterCol, vec3(0.865, 0.845, 0.798), horizonFade * 0.85);
          gl_FragColor = vec4(finalCol, alphaFade * (1.0 - smoothstep(75.0, 130.0, dist)));
        }
      `,
    });
    const tidalFloor = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), tidalFloorMat);
    tidalFloor.rotation.x = -Math.PI / 2;
    tidalFloor.position.set(0, FLOOR_Y, -15);
    tidalFloor.renderOrder = -5;
    exteriorGroup.add(tidalFloor);

    const dummyObj = new THREE.Object3D();

    // -------------------------------------------------------------------------
    // 3. 40 SATIN PINE-TITANIUM LAMELLAE PORTAL + --EMBUN SEAM INLAYS + VORTEX
    // -------------------------------------------------------------------------
    const portalGroup = new THREE.Group();
    portalGroup.position.set(4.45, -0.08, 0);
    portalGroup.rotation.set(0.018, -0.18, 0.015);
    scene.add(portalGroup);

    function roundedRectPts(
      w: number,
      h: number,
      r: number,
      skewX = 0,
      offX = 0,
      offY = 0,
      segs = 14
    ) {
      const pts: any[] = [];
      const corners: Array<[number, number, number]> = [
        [w / 2 - r, h / 2 - r, 0],
        [-w / 2 + r, h / 2 - r, Math.PI / 2],
        [-w / 2 + r, -h / 2 + r, Math.PI],
        [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
      ];
      for (const [cx, cy, a0] of corners) {
        for (let s = 0; s <= segs; s++) {
          const a = a0 + (s / segs) * (Math.PI / 2);
          const py = cy + Math.sin(a) * r;
          pts.push(new THREE.Vector2(cx + Math.cos(a) * r + py * skewX + offX, py + offY));
        }
      }
      return pts;
    }

    const portalSignalUniform = { value: new THREE.Vector4(0.18, 0, 0, 0.18) };
    const portalPassageUniform = { value: new THREE.Vector3(0, 0, 0) };
    const portalExitUniform = { value: new THREE.Vector2(0, 0) };

    const attachLamellaShader = (mat: any, key: string, withSatin: boolean) => {
      mat.onBeforeCompile = (shader: any) => {
        shader.uniforms.uSignal = portalSignalUniform;
        shader.uniforms.uPassage = portalPassageUniform;
        shader.uniforms.uExit = portalExitUniform;
        shader.vertexShader =
          `varying vec3 vPlatePos;\n` +
          shader.vertexShader.replace(
            `#include <begin_vertex>`,
            `#include <begin_vertex>\nvPlatePos = position;`
          );
        if (withSatin) {
          shader.fragmentShader =
            `varying vec3 vPlatePos;\n` +
            shader.fragmentShader.replace(
              `#include <color_fragment>`,
              `#include <color_fragment>
              float diagGrad = clamp(0.5 + (vPlatePos.y * 0.11 - vPlatePos.x * 0.08), 0.0, 1.0);
              float sheen = sin(vPlatePos.y * 2.2) * 0.026 + sin(vPlatePos.x * 4.5 + vPlatePos.z * 3.0) * 0.014;
              diffuseColor.rgb *= mix(0.86, 1.12, diagGrad) + sheen;`
            );
        } else {
          shader.fragmentShader = `varying vec3 vPlatePos;\n` + shader.fragmentShader;
        }
        shader.fragmentShader =
          `uniform vec4 uSignal; uniform vec3 uPassage; uniform vec2 uExit;\n` +
          shader.fragmentShader.replace(
            `#include <emissivemap_fragment>`,
            `#include <emissivemap_fragment>
            vec2 apertureQ = abs(vPlatePos.xy) - vec2(1.44, 2.36);
            float apertureDistance = length(max(apertureQ, 0.0)) + min(max(apertureQ.x, apertureQ.y), 0.0) - 0.62;
            float innerReflection = exp(-abs(apertureDistance) * 8.5);
            float slowCurrent = 0.78 + 0.22 * sin(vPlatePos.y * 0.9 - uSignal.z * 0.5);
            vec3 sigColor = mix(vec3(0.549, 0.761, 0.729), vec3(0.949, 0.937, 0.906), 0.52);
            vec3 rimLight = sigColor * mix(0.065, 0.16, uSignal.w);
            totalEmissiveRadiance += rimLight * innerReflection * (0.35 + 0.65 * uSignal.x) * slowCurrent;
            totalEmissiveRadiance += sigColor * innerReflection * (uPassage.x * 0.45 + uExit.x * 0.85);`
          );
      };
      mat.customProgramCacheKey = () => key;
    };

    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brushedMaps.darkAlbedoMap,
      normalMap: brushedMaps.normalMap,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: brushedMaps.roughnessMap,
      metalness: 0.68,
      roughness: 1.0,
      envMapIntensity: 1.15,
    });
    attachLamellaShader(darkTitaniumMat, "bw-dark-titanium-v8", true);

    const kapurTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brushedMaps.kapurAlbedoMap,
      normalMap: brushedMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: brushedMaps.roughnessMap,
      metalness: 0.66,
      roughness: 0.92,
      envMapIntensity: 1.08,
    });
    attachLamellaShader(kapurTitaniumMat, "bw-kapur-titanium-v8", false);

    const smokedGlassMat = new THREE.MeshPhysicalMaterial
      ? new THREE.MeshPhysicalMaterial({
          color: 0x1d3b38,
          metalness: 0.18,
          roughness: 0.12,
          envMapIntensity: 0.75,
          clearcoat: 0.85,
          clearcoatRoughness: 0.1,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x1d3b38,
          metalness: 0.2,
          roughness: 0.16,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
          side: THREE.DoubleSide,
        });

    interface LamellaEntry {
      index: number;
      station: number;
      family: number;
      mesh: any;
      inlayMesh: any | null;
      inlayMat: any | null;
      idlePos: any;
      openedPos: any;
      rotation: any;
    }

    const lamellae: LamellaEntry[] = [];
    const portalPlateGeos: any[] = [];
    const inlayMats: any[] = [];
    const cornerSegs = initMobile ? 12 : 18;
    const inlaySegs = Math.min(12, cornerSegs);

    for (let i = 0; i < 40; i++) {
      const n = i / 39;
      const arc = Math.sin(n * Math.PI);
      const family = Math.floor(i / 8);
      const w = 5.65 + arc * 0.73 + n * 0.28;
      const h = 6.93 + arc * 0.54 + n * 0.12;
      const offsetY = h / 2 - 3.47;
      const skewX = 0.18 - n * 0.3 + Math.sin(n * Math.PI * 2) * 0.045;
      const depth = 0.103 + arc * 0.025;
      const cornerR = 1.05 + 0.12 * Math.sin(i * 0.16);
      const holeOffX = Math.sin(i * 0.22) * 0.065;
      const holeOffY = Math.cos(i * 0.17) * 0.018;

      const outerShape = new THREE.Shape(roundedRectPts(w, h, cornerR, skewX, 0, offsetY, cornerSegs));
      outerShape.holes.push(
        new THREE.Path(roundedRectPts(4.12, 5.96, 0.62, 0, holeOffX, holeOffY, cornerSegs))
      );

      const bevel = 0.032;
      const plateGeo = new THREE.ExtrudeGeometry(outerShape, {
        depth: Math.max(0.02, depth - bevel * 2),
        steps: 1,
        bevelEnabled: true,
        bevelSegments: initMobile ? 2 : 3,
        bevelSize: bevel,
        bevelThickness: bevel,
      });
      plateGeo.translate(0, 0, -(depth - 2 * bevel) / 2);
      portalPlateGeos.push(plateGeo);

      let mat = i % 6 === 4 || i === 1 || i === 38 ? kapurTitaniumMat : darkTitaniumMat;
      if (i === 7 || i === 21 || i === 34) mat = smokedGlassMat;

      const plateMesh = new THREE.Mesh(plateGeo, mat);
      portalGroup.add(plateMesh);

      let inlayMesh: any = null;
      let inlayMat: any = null;
      if (i % 5 === 0 || i === 19 || i === 39) {
        const ringPts = roundedRectPts(4.13, 5.97, 0.625, 0, holeOffX, holeOffY, inlaySegs);
        const curve = new THREE.CatmullRomCurve3(
          ringPts.map((pt: any) => new THREE.Vector3(pt.x, pt.y, depth / 2 + 0.012)),
          true,
          "centripetal"
        );
        const tubeGeo = new THREE.TubeGeometry(curve, initMobile ? 84 : 112, 0.0085, 5, true);
        portalPlateGeos.push(tubeGeo);
        inlayMat = new THREE.MeshStandardMaterial({
          color: 0xf0ece2,
          metalness: 0.78,
          roughness: 0.22,
          emissive: 0xd9d4c7,
          emissiveIntensity: 0.28,
        });
        inlayMats.push(inlayMat);
        inlayMesh = new THREE.Mesh(tubeGeo, inlayMat);
        portalGroup.add(inlayMesh);
      }

      const idleZ = 2.62 - n * 5.24;
      lamellae.push({
        index: i,
        station: n,
        family,
        mesh: plateMesh,
        inlayMesh,
        inlayMat,
        idlePos: new THREE.Vector3((n - 0.5) * 0.18, 0, idleZ),
        openedPos: new THREE.Vector3(0, 0, 2.62 - n * 28),
        rotation: new THREE.Vector3(
          Math.sin(n * Math.PI * 2) * 0.014,
          (n - 0.5) * 0.14,
          (n - 0.5) * 0.19 + Math.sin(n * Math.PI) * 0.035
        ),
      });
    }

    // Continuous deep-malam inner shell connecting telescoped plates during Stage 02 passage
    const shellShape = new THREE.Shape(roundedRectPts(5.0, 6.85, 0.95, 0, 0, 0, inlaySegs));
    shellShape.holes.push(new THREE.Path(roundedRectPts(4.28, 6.12, 0.68, 0, 0, 0, inlaySegs)));
    const innerShellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: 1,
      steps: 1,
      bevelEnabled: false,
    });
    const innerShellMat = new THREE.MeshStandardMaterial({
      color: 0x0f2321,
      metalness: 0.68,
      roughness: 0.38,
      envMapIntensity: 0.55,
      transparent: true,
      opacity: 0,
    });
    const innerShellMesh = new THREE.Mesh(innerShellGeo, innerShellMat);
    portalGroup.add(innerShellMesh);

    // -------------------------------------------------------------------------
    // 3B. SCULPTED ARCHITECTURAL 3D HYDRO-ASTROLABE GIMBAL + WATER MENISCUS
    // -------------------------------------------------------------------------
    const hydroAstrolabeGroup = new THREE.Group();
    hydroAstrolabeGroup.name = "Hero / Hydro-Astrolabe precision gimbal";
    hydroAstrolabeGroup.position.set(0, 0.32, 0.0);
    portalGroup.add(hydroAstrolabeGroup);

    const submergeUniforms = {
      uSubmergeTime: { value: 0 },
      uWaterY: { value: FLOOR_Y },
    };
    const attachWaterSubmersionShader = (mat: any, key: string) => {
      mat.transparent = true;
      mat.depthWrite = true;
      mat.onBeforeCompile = (shader: any) => {
        Object.assign(shader.uniforms, submergeUniforms);
        shader.vertexShader =
          `varying vec3 vRingWorldPos;\n` +
          shader.vertexShader.replace(
            `#include <begin_vertex>`,
            `#include <begin_vertex>\nvRingWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );
        shader.fragmentShader =
          `varying vec3 vRingWorldPos; uniform float uSubmergeTime, uWaterY;\n` +
          shader.fragmentShader
            .replace(
              `#include <color_fragment>`,
              `#include <color_fragment>
              float hAboveWater = vRingWorldPos.y - uWaterY;
              if (hAboveWater < -0.78) discard;
              float submerged = clamp(-hAboveWater / 0.78, 0.0, 1.0);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.185, 0.178), submerged * 0.88);
              diffuseColor.a *= smoothstep(-0.78, 0.04, hAboveWater);`
            )
            .replace(
              `#include <emissivemap_fragment>`,
              `#include <emissivemap_fragment>
              float hRing = vRingWorldPos.y - uWaterY;
              float meniscus = exp(-pow(hRing * 9.5, 2.0)) * (0.65 + 0.35 * sin(vRingWorldPos.x * 5.5 + uSubmergeTime * 3.1));
              totalEmissiveRadiance += vec3(0.549, 0.761, 0.729) * meniscus * 0.85;`
            );
      };
      mat.customProgramCacheKey = () => key;
    };

    const createMachinedRingGeo = (
      innerR: number,
      outerR: number,
      depth: number,
      bevel: number,
      aStart = 0,
      aEnd = Math.PI * 2
    ) => {
      const fullCircle = Math.abs(aEnd - aStart - Math.PI * 2) < 0.001;
      const shape = new THREE.Shape();
      if (fullCircle) {
        shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
        const hole = new THREE.Path();
        hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      } else {
        shape.absarc(0, 0, outerR, aStart, aEnd, false);
        shape.absarc(0, 0, innerR, aEnd, aStart, true);
        shape.closePath();
      }
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        steps: 1,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: initMobile ? 64 : 96,
      });
      geo.translate(0, 0, -(depth * 0.5));
      return geo;
    };

    const astroTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0xd9d4c7,
      map: brushedMaps.darkAlbedoMap,
      normalMap: brushedMaps.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: brushedMaps.roughnessMap,
      metalness: 0.78,
      roughness: 0.85,
      envMapIntensity: 1.25,
    });
    attachWaterSubmersionShader(astroTitaniumMat, "bw-astro-titanium-submerge-v2");

    const brassAstrolabeMat = new THREE.MeshStandardMaterial({
      color: 0xd6c39a,
      normalMap: brushedMaps.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: brushedMaps.roughnessMap,
      metalness: 0.9,
      roughness: 0.34,
      emissive: 0x3b311e,
      emissiveIntensity: 0.14,
      envMapIntensity: 1.3,
    });
    attachWaterSubmersionShader(brassAstrolabeMat, "bw-astro-brass-submerge-v2");

    const aquaAstrolabeMat = new THREE.MeshStandardMaterial({
      color: 0x8cc2ba,
      metalness: 0.52,
      roughness: 0.24,
      emissive: 0x33706a,
      emissiveIntensity: 0.62,
      envMapIntensity: 0.95,
    });
    attachWaterSubmersionShader(aquaAstrolabeMat, "bw-astro-aqua-submerge-v2");

    const smokedAstroMat = new THREE.MeshPhysicalMaterial
      ? new THREE.MeshPhysicalMaterial({
          color: 0x1d403c,
          metalness: 0.16,
          roughness: 0.12,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
          envMapIntensity: 0.95,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x1d403c,
          metalness: 0.2,
          roughness: 0.16,
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
          side: THREE.DoubleSide,
        });

    // Outer Structural Machined Pine-Titanium Gimbal Ring (`r = 5.44..5.64`) + Twin Brass Rails + 4 Sensor Pods
    const outerGimbalGroup = new THREE.Group();
    outerGimbalGroup.rotation.set(0.14, -0.18, 0.12);
    const outerBand = new THREE.Mesh(
      createMachinedRingGeo(5.44, 5.64, 0.12, 0.018),
      astroTitaniumMat
    );
    const outerBrassRail1 = new THREE.Mesh(
      new THREE.TorusGeometry(5.65, 0.014, 12, 128),
      brassAstrolabeMat
    );
    const outerBrassRail2 = new THREE.Mesh(
      new THREE.TorusGeometry(5.43, 0.012, 12, 128),
      brassAstrolabeMat
    );
    outerGimbalGroup.add(outerBand, outerBrassRail1, outerBrassRail2);

    const podHousingGeo = new THREE.CylinderGeometry(0.11, 0.135, 0.18, 16);
    const podCollarGeo = new THREE.TorusGeometry(0.115, 0.018, 10, 24);
    const podLensGeo = new THREE.SphereGeometry(0.055, 14, 12);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const pod = new THREE.Group();
      pod.position.set(Math.cos(a) * 5.54, Math.sin(a) * 5.54, 0);
      pod.rotation.z = a - Math.PI / 2;
      const body = new THREE.Mesh(podHousingGeo, astroTitaniumMat);
      const collar = new THREE.Mesh(podCollarGeo, brassAstrolabeMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.055;
      const lens = new THREE.Mesh(podLensGeo, aquaAstrolabeMat);
      lens.position.y = 0.085;
      pod.add(body, collar, lens);
      outerGimbalGroup.add(pod);
    }

    // Middle Counter-Rotating Champagne-Brass Gimbal Ring (`r = 5.06..5.18`) + 24 Chamfered Lugs + Aqua Filament
    const middleGimbalGroup = new THREE.Group();
    middleGimbalGroup.rotation.set(-0.2, 0.24, -0.14);
    const middleBand = new THREE.Mesh(
      createMachinedRingGeo(5.06, 5.18, 0.075, 0.012),
      brassAstrolabeMat
    );
    const middleAquaRail = new THREE.Mesh(
      new THREE.TorusGeometry(5.05, 0.009, 10, 128),
      aquaAstrolabeMat
    );
    middleGimbalGroup.add(middleBand, middleAquaRail);

    const tickGeo = new THREE.BoxGeometry(0.055, 0.095, 0.055);
    const tickInst = new THREE.InstancedMesh(tickGeo, astroTitaniumMat, 24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const isCardinal = i % 6 === 0;
      dummyObj.position.set(Math.cos(a) * 5.21, Math.sin(a) * 5.21, 0);
      dummyObj.rotation.set(0, 0, a + Math.PI / 2);
      dummyObj.scale.set(isCardinal ? 1.45 : 0.85, isCardinal ? 1.55 : 0.9, isCardinal ? 1.45 : 0.9);
      dummyObj.updateMatrix();
      tickInst.setMatrixAt(i, dummyObj.matrix);
    }
    tickInst.instanceMatrix.needsUpdate = true;
    middleGimbalGroup.add(tickInst);

    // Inner Smoked-Glass Dual Optical Vernier Arcs (`r = 4.82..4.92`, zero portal intersection)
    const innerArcGroup = new THREE.Group();
    innerArcGroup.rotation.set(0.12, 0.16, 0.08);
    const arcGeo = createMachinedRingGeo(4.82, 4.92, 0.045, 0.008, -Math.PI * 0.29, Math.PI * 0.29);
    const arcEast = new THREE.Mesh(arcGeo, smokedAstroMat);
    const arcWest = new THREE.Mesh(arcGeo, smokedAstroMat);
    arcWest.rotation.z = Math.PI;
    innerArcGroup.add(arcEast, arcWest);

    hydroAstrolabeGroup.add(outerGimbalGroup, middleGimbalGroup, innerArcGroup);

    // 160 Instanced Bioluminescent Aquatic Cross-Star Motes (Depth Parallax & Glow)
    const starCount = initMobile ? 90 : 160;
    const starSeeds = Array.from({ length: starCount }, (_, idx) => {
      const h1 = ((idx * 73856093) ^ 19349663) >>> 0;
      const h2 = ((idx * 83492791) ^ 2971215073) >>> 0;
      const u1 = (h1 % 10000) / 10000;
      const u2 = (h2 % 10000) / 10000;
      const tonePick = idx % 5 === 0 ? 2 : idx % 2 === 0 ? 1 : 0; // embun / kapur / brass
      return {
        x: (u1 - 0.5) * 42,
        y: (u2 - 0.35) * 20,
        z: 10 - (idx / starCount) * 66,
        scale: 0.14 + ((idx * 29) % 100) / 100 * 0.26,
        phase: (idx * 1.6180339) % (Math.PI * 2),
        speed: 0.35 + ((idx * 19) % 100) / 100 * 0.55,
        tonePick,
      };
    });
    const starGeo = new THREE.PlaneGeometry(1, 1);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const tp = starSeeds[i].tonePick;
      if (tp === 0) {
        starColors[i * 3] = 0.549;
        starColors[i * 3 + 1] = 0.761;
        starColors[i * 3 + 2] = 0.729; // #8CC2BA Embun
      } else if (tp === 1) {
        starColors[i * 3] = 0.949;
        starColors[i * 3 + 1] = 0.937;
        starColors[i * 3 + 2] = 0.906; // #F2EFE7 Kapur
      } else {
        starColors[i * 3] = 0.839;
        starColors[i * 3 + 1] = 0.765;
        starColors[i * 3 + 2] = 0.604; // #D6C39A Champagne brass
      }
    }
    starGeo.setAttribute("aStarColor", new THREE.InstancedBufferAttribute(starColors, 3));
    const starUniforms = {
      uTime: { value: 0 },
      uFade: { value: 1 },
    };
    const starMat = new THREE.ShaderMaterial({
      uniforms: starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aStarColor;
        varying vec2 vUv;
        varying vec3 vStarColor;
        void main() {
          vUv = uv;
          vStarColor = aStarColor;
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float scaleX = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          mvPosition.xy += position.xy * scaleX;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFade;
        varying vec2 vUv;
        varying vec3 vStarColor;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float core = exp(-r * r * 14.0);
          float crossH = exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 3.8);
          float crossV = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 3.8);
          float flare = core * 0.95 + (crossH + crossV) * 0.55;
          float alpha = flare * smoothstep(1.0, 0.15, r) * uFade * 0.85;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vStarColor * (0.9 + core * 0.5), alpha);
        }
      `,
    });
    const starInst = new THREE.InstancedMesh(starGeo, starMat, starCount);
    starInst.frustumCulled = false;
    scene.add(starInst);

    // Stage 01 Portal Entry Liquid-Silk Membrane (tears open cleanly as camera enters)
    const entryPlasmaUniforms = {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uCharge: { value: 0.2 },
      uNoiseTex: { value: tileableNoiseTex },
    };
    const entryPlasmaMat = new THREE.ShaderMaterial({
      uniforms: entryPlasmaUniforms,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpen;
        uniform float uCharge;
        uniform sampler2D uNoiseTex;
        varying vec2 vLocal;
        ${glslNoiseLib}
        ${glslLiquidSilkLib}

        void main() {
          if (uOpen >= 0.999) discard;
          vec2 q = vLocal / vec2(1.92, 2.8);
          float width = mix(0.24, 1.15, smoothstep(0.0, 1.0, uOpen));
          float shape = length(vec2(q.x / width, q.y * 0.86));
          float ripple = (sin(vLocal.y * 5.8 - uTime * 0.45) + sin(vLocal.y * 10.4 + uTime * 0.31) * 0.32) * 0.035;
          float radius = mix(-0.18, 1.85, uOpen);
          float cut = shape + ripple * smoothstep(0.03, 0.15, uOpen) * (1.0 - smoothstep(0.8, 1.0, uOpen)) - radius;
          if (uOpen > 0.01 && cut < 0.0) discard;

          vec3 col = shadeLiquidSilk(vLocal, uTime, uCharge, uOpen, 0.35, 0.35);
          float gather = exp(-pow(vLocal.x * 0.95 + sin(vLocal.y * 1.5 - uTime * 0.23) * 0.14, 2.0) * 6.5);
          col += mix(vec3(0.549, 0.761, 0.729), vec3(0.949, 0.937, 0.906), 0.55) * gather * (0.14 + uCharge * 0.18);

          float tearing = smoothstep(0.005, 0.09, uOpen) * (1.0 - smoothstep(0.88, 1.0, uOpen));
          float rim = exp(-abs(cut) * 58.0) * tearing;
          col += vec3(0.95, 0.94, 0.90) * rim;

          gl_FragColor = vec4(col, 0.98);
        }
      `,
    });
    const entryPlasmaPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.12, 5.96), entryPlasmaMat);
    entryPlasmaPlane.position.set(0, 0, -0.35);
    portalGroup.add(entryPlasmaPlane);

    // Stage 02 Portal Exit Swirling Liquid-Silk Vortex Membrane (`z = -25.12`)
    const exitPlasmaUniforms = {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uOpen: { value: 0 },
      uPresence: { value: 0 },
      uNoiseTex: { value: tileableNoiseTex },
    };
    const exitPlasmaMat = new THREE.ShaderMaterial({
      uniforms: exitPlasmaUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uCharge;
        uniform float uOpen;
        uniform float uPresence;
        uniform sampler2D uNoiseTex;
        varying vec2 vLocal;
        ${glslNoiseLib}
        ${glslLiquidSilkLib}

        void main() {
          if (uOpen >= 0.999 || uPresence < 0.005) discard;
          vec2 q = vLocal / vec2(1.92, 2.8);
          float turn = uCharge * 0.24 + uOpen * 0.5;
          vec2 rq = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
          float width = mix(0.40, 1.13, smoothstep(0.0, 1.0, uOpen));
          float cut = length(vec2(rq.x / width, rq.y * 0.86)) - mix(-0.12, 1.72, pow(max(0.001, uOpen), 0.85));
          if (uOpen > 0.01 && cut < 0.0) discard;

          vec3 col = shadeLiquidSilk(vLocal, uTime, uCharge, uOpen, 0.95, 1.0);
          float tearing = smoothstep(0.005, 0.09, uOpen) * (1.0 - smoothstep(0.88, 1.0, uOpen));
          vec3 coronaCol = mix(vec3(0.549, 0.761, 0.729), vec3(0.949, 0.937, 0.906), uCharge);
          col += coronaCol * exp(-abs(cut) * 55.0) * tearing * 1.15;

          gl_FragColor = vec4(col, clamp(uPresence, 0.0, 1.0));
        }
      `,
    });
    const exitPlasmaPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.12, 5.96), exitPlasmaMat);
    exitPlasmaPlane.position.set(0, 0, -25.12);
    portalGroup.add(exitPlasmaPlane);

    // -------------------------------------------------------------------------
    // 4. STAGE 03 OBSERVATORY: 3 LIMESTONE TERRACES, SELF-DRAWING FLOOR INLAYS,
    //    6 SWEPT CERAMIC RIBS, 3 ORBITAL LEAVES + 3D BANYUWENING "B" LOGOGRAM
    // -------------------------------------------------------------------------
    const destinationGroup = new THREE.Group();
    destinationGroup.name = "Destination / observatory";
    destinationGroup.visible = false;
    scene.add(destinationGroup);

    const ceramicWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xe2dbc9,
      metalness: 0.03,
      roughness: 0.56,
      envMapIntensity: 0.20,
    });
    const pineTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x264844,
      metalness: 0.78,
      roughness: 0.28,
      envMapIntensity: 0.72,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x14302d,
      metalness: 0.56,
      roughness: 0.40,
      envMapIntensity: 0.48,
    });
    const embunGlowMat = new THREE.MeshStandardMaterial({
      color: 0x8cc2ba,
      emissive: 0x33706a,
      emissiveIntensity: 0.58,
      metalness: 0.25,
      roughness: 0.28,
    });
    const orbitalLeafGlowMat = ceramicWhiteMat.clone();
    orbitalLeafGlowMat.color.set(0xebe5d7);
    orbitalLeafGlowMat.emissive.set(0xd9d4c7);
    orbitalLeafGlowMat.emissiveIntensity = 0.18;
    const orbitalPineGlowMat = pineTitaniumMat.clone();
    orbitalPineGlowMat.color.set(0x244a45);
    orbitalPineGlowMat.emissive.set(0x33706a);

    const banyuInkMat = new THREE.MeshStandardMaterial({
      color: 0x0d2421,
      metalness: 0.54,
      roughness: 0.34,
      emissive: 0x071412,
      emissiveIntensity: 0.04,
      envMapIntensity: 0.48,
    });
    const banyuEmbunEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x265e58,
      metalness: 0.68,
      roughness: 0.26,
      emissive: 0x123834,
      emissiveIntensity: 0.06,
      envMapIntensity: 0.62,
    });

    // Self-Drawing Limestone Terrace Shader (--kapur / --garis floor + --ink / --embun inlays)
    const floorInlayUniforms = {
      uTerraceTime: { value: 0 },
      uFloorRings: { value: 0 },
      uFloorSpokes: { value: 0 },
      uRobotRing: { value: 0 },
    };
    const limestoneFloorMat = new THREE.MeshStandardMaterial({
      color: 0xd7ceb9,
      metalness: 0.02,
      roughness: 0.72,
      envMapIntensity: 0.14,
    });
    limestoneFloorMat.onBeforeCompile = (shader: any) => {
      Object.assign(shader.uniforms, floorInlayUniforms);
      shader.vertexShader =
        `varying vec3 vTerraceWorld;\n` +
        shader.vertexShader.replace(
          `#include <begin_vertex>`,
          `#include <begin_vertex>\nvTerraceWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader =
        `varying vec3 vTerraceWorld;
        uniform float uTerraceTime, uFloorRings, uFloorSpokes, uRobotRing;
        float floorStroke(float path, float prog) {
          return smoothstep(0.0, 0.015, prog) * mix(1.0 - smoothstep(prog - 0.012, prog + 0.004, path), 1.0, smoothstep(0.985, 1.0, prog));
        }
        float floorHead(float path, float prog) {
          return exp(-pow((path - prog) * 65.0, 2.0)) * smoothstep(0.0, 0.03, prog) * (1.0 - smoothstep(0.94, 1.0, prog));
        }\n` +
        shader.fragmentShader
          .replace(
            `#include <color_fragment>`,
            `#include <color_fragment>
            vec2 p = vTerraceWorld.xz - vec2(3.0, -51.0);
            float radius = length(p);
            float angle = atan(p.y, p.x);
            float around = fract((angle - 1.5707963) / 6.2831853 + 1.0);
            float radial = abs(fract(radius / 3.2) - 0.5);
            float ringLine = 1.0 - smoothstep(0.010, 0.030, radial);
            float ringProg = clamp(uFloorRings * 1.35 - floor(radius / 3.2) * 0.07, 0.0, 1.0);
            float sector = abs(sin(angle * 8.0));
            float rayLine = (1.0 - smoothstep(0.010, 0.032, sector)) * smoothstep(2.0, 5.0, radius);
            float rayPath = clamp((radius - 2.0) / 13.5, 0.0, 1.0);
            float rayProg = clamp(uFloorSpokes * 1.28 - mod(floor((angle + 3.14159265) * 2.546479 + 0.5), 4.0) * 0.07, 0.0, 1.0);
            float joint = max(ringLine * floorStroke(around, ringProg), rayLine * floorStroke(rayPath, rayProg));
            float terraceHead = max(ringLine * floorHead(around, ringProg), rayLine * floorHead(rayPath, rayProg));
            float finePore = sin(p.x * 29.0 + sin(p.y * 23.0)) * sin(p.y * 31.0 + p.x * 13.0);
            float mineral = sin(p.x * 0.73 + sin(p.y * 0.44) * 1.4) * sin(p.y * 0.57 + p.x * 0.19);
            float travertine = sin(p.x * 3.1 + mineral * 2.2) * cos(p.y * 2.7 - mineral * 1.8);
            float cloudShade = 0.97 + 0.03 * sin(p.x * 0.15 + p.y * 0.12 + uTerraceTime * 0.055);
            vec3 kapurVein = mix(vec3(0.950, 0.932, 0.885), vec3(1.032, 1.015, 0.962), 0.5 + 0.5 * (mineral * 0.65 + travertine * 0.35));
            diffuseColor.rgb *= cloudShade * kapurVein * (1.0 - joint * 0.46 + finePore * 0.015);

            // Bio-Pond grounding pad ring centered at (3, -3.58, -48) -> local p = (0, 3)
            vec2 landing = p - vec2(0.0, 3.0);
            float landingRadius = length(landing);
            float landingAngle = atan(landing.y, landing.x);
            float landingPath = fract((landingAngle - 1.5707963) / 6.2831853 + 1.0);
            float landingInk = (1.0 - smoothstep(0.018, 0.044, abs(landingRadius - 2.15))) * smoothstep(0.12, 0.2, abs(sin(landingAngle)));
            float engraving = landingInk * floorStroke(landingPath, uRobotRing);
            terraceHead = max(terraceHead, landingInk * floorHead(landingPath, uRobotRing));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.078, 0.188, 0.176), engraving * 0.72);`
          )
          .replace(
            `#include <emissivemap_fragment>`,
            `#include <emissivemap_fragment>
            totalEmissiveRadiance += vec3(0.45, 0.84, 0.78) * terraceHead * 1.2;`
          );
    };
    limestoneFloorMat.customProgramCacheKey = () => "bw-limestone-drawn-v6";

    const addEllipseTerrace = (
      x: number,
      y: number,
      z: number,
      rx: number,
      rz: number,
      depth: number,
      topMat: any
    ) => {
      const grp = new THREE.Group();
      grp.position.set(x, y - depth - 0.06, z);
      destinationGroup.add(grp);
      const shape = new THREE.Shape();
      shape.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 3,
        curveSegments: 48,
      });
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, [topMat, pineTitaniumMat]);
      grp.add(mesh);
      return grp;
    };

    const addArcTube = (
      rx: number,
      rz: number,
      y: number,
      a0: number,
      a1: number,
      radius: number,
      mat: any,
      parent: any
    ) => {
      const pts: any[] = [];
      const steps = 96;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
      }
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, radius, 6, false),
        mat
      );
      parent.add(mesh);
      return mesh;
    };

    // Main Arrival Terrace (3, -3.58, -51) + Left Secondary Terrace + Right Distant Terrace
    const mainTerrace = addEllipseTerrace(3, -3.58, -51, 15.5, 12.5, 0.7, limestoneFloorMat);
    addArcTube(15.28, 12.28, 0.775, 0, Math.PI * 2, 0.02, pineTitaniumMat, mainTerrace);
    addArcTube(14.8, 11.8, 0.775, 0, Math.PI * 2, 0.012, embunGlowMat, mainTerrace);
    addArcTube(15.5, 12.5, 0.08, 0, Math.PI * 2, 0.035, pineTitaniumMat, mainTerrace);

    const leftTerrace = addEllipseTerrace(-19, -7.6, -72, 22, 15, 1.15, ceramicWhiteMat);
    addArcTube(21.4, 14.4, 1.22, 0.06, Math.PI * 1.85, 0.055, pineTitaniumMat, leftTerrace);

    const rightTerrace = addEllipseTerrace(24, -12, -105, 31, 20, 2.0, ceramicWhiteMat);
    addArcTube(30.7, 19.7, 2.07, 0, Math.PI * 2, 0.07, pineTitaniumMat, rightTerrace);

    addEllipseTerrace(3, -4.62, -51, 13.6, 10.9, 0.32, darkTrimMat);

    // 18 Perimeter Colonnade Pillars on Left Secondary Terrace
    const pillarGeo = new THREE.CylinderGeometry(0.22, 0.38, 8, 10);
    const colonnadeInst = new THREE.InstancedMesh(pillarGeo, ceramicWhiteMat, 18);
    for (let i = 0; i < 18; i++) {
      const a = 0.1 + (i / 17) * Math.PI * 1.15;
      dummyObj.position.set(-19 + Math.cos(a) * 20, -11.7, -72 + Math.sin(a) * 13);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.setScalar(1);
      dummyObj.updateMatrix();
      colonnadeInst.setMatrixAt(i, dummyObj.matrix);
    }
    destinationGroup.add(colonnadeInst);

    // Circular ambient grounding shadow under the BanyuWening Bio-Pond basin at (3, -3.558, -48.2)
    const basinShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uOpacity: { value: 0.55 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uOpacity;
        void main() {
          vec2 q = (vUv - 0.5) * 2.0;
          float d = length(q);
          float alpha = exp(-d * d * 2.4) * (1.0 - smoothstep(0.65, 1.0, d)) * uOpacity;
          gl_FragColor = vec4(0.059, 0.137, 0.129, alpha);
        }
      `,
    });
    const basinShadow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), basinShadowMat);
    basinShadow.rotation.x = -Math.PI / 2;
    basinShadow.position.set(3, -3.558, -48.2);
    destinationGroup.add(basinShadow);

    // 4A. Six Swept Ceramic Ribs + 8 Cross-Brace Pine-Titanium Tubes
    const createSweptArchShape = (rx: number, ry: number, thickness: number, a0: number, a1: number) => {
      const s = new THREE.Shape();
      const segs = 64;
      for (let i = 0; i <= segs; i++) {
        const a = a0 + ((a1 - a0) * i) / segs;
        const px = Math.cos(a) * rx;
        const py = Math.sin(a) * ry;
        if (i === 0) s.moveTo(px, py);
        else s.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const a = a0 + ((a1 - a0) * i) / segs;
        s.lineTo(Math.cos(a) * (rx - thickness), Math.sin(a) * (ry - thickness));
      }
      s.closePath();
      return s;
    };

    const sixRibsGroup = new THREE.Group();
    sixRibsGroup.name = "Observatory / six swept ceramic ribs";
    sixRibsGroup.position.set(5, -12, -83);
    sixRibsGroup.rotation.y = -0.24;
    destinationGroup.add(sixRibsGroup);

    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(
        new THREE.ExtrudeGeometry(
          createSweptArchShape(25 + i * 0.5, 20 + i * 0.45, 0.82, 0.025, Math.PI - 0.025),
          { depth: 1.15, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.16, bevelThickness: 0.16 }
        ),
        [ceramicWhiteMat, pineTitaniumMat]
      );
      rib.position.z = -i * 3.2;
      sixRibsGroup.add(rib);
    }
    for (const ang of [0.25, 0.65, 1.05, 1.45, 1.85, 2.25, 2.65, 2.95]) {
      const strutPts = Array.from(
        { length: 6 },
        (_, i) => new THREE.Vector3(Math.cos(ang) * (25 + i * 0.5), Math.sin(ang) * (20 + i * 0.45), -i * 3.2)
      );
      sixRibsGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strutPts), 16, 0.09, 6, false), pineTitaniumMat)
      );
    }

    // 4B. Three Balanced Orbital Signal Leaves + Sculptural 3D BanyuWening "B" Wave Logogram
    const signalGroup = new THREE.Group();
    signalGroup.name = "Signal / three balanced orbital leaves";
    signalGroup.position.set(1.9, -0.9, -57.5);
    signalGroup.rotation.set(0.12, -0.32, -0.18);
    signalGroup.scale.setScalar(0.61);
    destinationGroup.add(signalGroup);

    const orbitalLeafGeo = new THREE.ExtrudeGeometry(
      createSweptArchShape(2.35, 2.9, 0.09, 0.16, Math.PI * 1.93),
      { depth: 0.13, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.027, bevelThickness: 0.027 }
    );
    const traceCurvePts = Array.from({ length: 85 }, (_, i) => {
      const a = 0.16 + ((Math.PI * 1.93 - 0.16) * i) / 84;
      return new THREE.Vector3(Math.cos(a) * 2.305, Math.sin(a) * 2.855, 0.162);
    });
    const traceTubeGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(traceCurvePts),
      84,
      0.016,
      5,
      false
    );

    const traceTimeUniform = { value: 0 };
    const traceChargeUniform = { value: 0 };
    const orbitalLeaves: any[] = [];
    const orbitalTraceMats: any[] = [];

    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(orbitalLeafGeo, i === 1 ? orbitalLeafGlowMat : orbitalPineGlowMat);
      leaf.scale.setScalar(1 - i * 0.12);
      leaf.rotation.y = (i - 1) * 0.38;
      signalGroup.add(leaf);
      orbitalLeaves.push(leaf);

      const tMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTraceTime: traceTimeUniform,
          uTraceCharge: traceChargeUniform,
          uTraceOffset: { value: i * 0.31 },
          uTraceDirection: { value: i === 1 ? -1 : 1 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uTraceTime, uTraceCharge, uTraceOffset, uTraceDirection;
          void main() {
            float d = fract(vUv.x - uTraceTime * 0.28 * uTraceDirection - uTraceOffset);
            float head = exp(-pow(min(d, 1.0 - d) * 70.0, 2.0));
            float tail = pow(1.0 - d, 9.0);
            float echo = exp(-pow((d - 0.5) * 22.0, 2.0)) * 0.28;
            vec3 color = mix(vec3(0.200, 0.439, 0.416), vec3(0.90, 0.98, 0.96), head);
            gl_FragColor = vec4(color, uTraceCharge * (0.06 + tail * 0.68 + head * 0.85 + echo));
          }
        `,
      });
      orbitalTraceMats.push(tMat);
      const tMesh = new THREE.Mesh(traceTubeGeo, tMat);
      leaf.add(tMesh);
    }

    const brandMarkGroup = new THREE.Group();
    brandMarkGroup.name = "Brand / BanyuWening 3D wave logogram";
    brandMarkGroup.scale.setScalar(1.48);
    signalGroup.add(brandMarkGroup);

    const banyuAquaMat = new THREE.MeshStandardMaterial({
      color: 0x1e5751,
      metalness: 0.44,
      roughness: 0.32,
      emissive: 0x0f3632,
      emissiveIntensity: 0.08,
      envMapIntensity: 0.52,
    });
    const topArchMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(buildBanyuWeningTopShape(THREE, 0.015), {
        depth: 0.24,
        bevelEnabled: true,
        bevelSize: 0.026,
        bevelThickness: 0.024,
        bevelSegments: 3,
      }),
      [banyuInkMat, banyuEmbunEdgeMat]
    );
    topArchMesh.position.z = -0.12;
    brandMarkGroup.add(topArchMesh);

    const waveSliceMeshes: Array<{ mesh: any; idx: number }> = [];
    buildBanyuWeningWaveSlices(THREE, 0.015).forEach(({ shapes }, idx) => {
      const sliceGroup = new THREE.Group();
      for (const s of shapes) {
        const m = new THREE.Mesh(
          new THREE.ExtrudeGeometry(s, {
            depth: 0.2,
            bevelEnabled: true,
            bevelSize: 0.018,
            bevelThickness: 0.018,
            bevelSegments: 2,
          }),
          [banyuAquaMat, banyuEmbunEdgeMat]
        );
        m.position.z = -0.1;
        sliceGroup.add(m);
      }
      brandMarkGroup.add(sliceGroup);
      waveSliceMeshes.push({ mesh: sliceGroup, idx });
    });

    // Signal Pedestal Rings on Floor + Connecting Luminous Guide Curve
    const signalPadGroup = new THREE.Group();
    signalPadGroup.position.set(1.9, 0, -57.5);
    destinationGroup.add(signalPadGroup);
    addArcTube(2.15, 2.15, -3.56, 0.18, Math.PI * 1.94, 0.014, pineTitaniumMat, signalPadGroup);
    addArcTube(2.02, 2.02, -3.558, 0.08, Math.PI * 1.2, 0.009, embunGlowMat, signalPadGroup);

    const floorGuideCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3, -3.55, -48),
      new THREE.Vector3(3.6, -3.55, -50.2),
      new THREE.Vector3(3.9, -3.55, -53.8),
      new THREE.Vector3(1.9, -3.55, -57.5),
    ]);
    const floorGuideUniform = { value: 0 };
    const floorGuideMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uDraw: floorGuideUniform },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uDraw;
        void main() {
          if (uDraw < 0.001 || vUv.x > uDraw) discard;
          float pulse = exp(-pow((vUv.x - uDraw) * 45.0, 2.0)) * (1.0 - smoothstep(0.95, 1.0, uDraw));
          gl_FragColor = vec4(0.32 + 0.52 * pulse, 0.74 + 0.22 * pulse, 0.69 + 0.24 * pulse, 0.34 + 0.62 * pulse);
        }
      `,
    });
    destinationGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(floorGuideCurve, 64, 0.022, 5, false), floorGuideMat)
    );

    // Inset-Lit Approach Bridge connecting Stage 02 Portal Exit to Stage 03 Main Terrace
    const approachGroup = new THREE.Group();
    destinationGroup.add(approachGroup);
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.24, 1), limestoneFloorMat);
    approachGroup.add(bridgeDeck);
    for (const rx of [-2.03, 2.03]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 1), embunGlowMat);
      rail.position.set(rx, 0.128, 0);
      approachGroup.add(rail);
    }

    // Drifting Cloud Volumes
    const cloudPlanes: Array<{ mesh: any; x: number; y: number; phase: number; speed: number }> = [];
    const cloudSpecs = [
      { x: -20, y: -5.7, z: -76, w: 37, h: 18, op: 0.42, phase: 0.4, speed: 0.065 },
      { x: 22, y: -13, z: -102, w: 52, h: 20, op: 0.65, phase: 2.4, speed: 0.047 },
      { x: 0, y: -14, z: -120, w: 155, h: 45, op: 0.72, phase: 0.7, speed: 0.032 },
      { x: -16, y: -10.5, z: -70, w: 68, h: 24, op: 0.62, phase: 3.1, speed: 0.052 },
      { x: 18, y: -9.3, z: -55, w: 64, h: 17, op: 0.58, phase: 4.7, speed: 0.075 },
    ];
    const cloudPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const cloudTimeUniform = { value: 0 };
    for (const cs of cloudSpecs) {
      const cMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uCloud: { value: cloudDataTex },
          uTime: cloudTimeUniform,
          uOpacity: { value: cs.op },
          uPhase: { value: cs.phase },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform sampler2D uCloud;
          uniform float uTime, uOpacity, uPhase;
          void main() {
            vec2 uv = vUv;
            uv.x += sin(vUv.y * 7.0 + uTime * 0.09 + uPhase) * 0.014;
            uv.y += sin(vUv.x * 9.0 - uTime * 0.065 + uPhase) * 0.009;
            vec4 c = texture2D(uCloud, uv);
            float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x) *
                         smoothstep(0.0, 0.10, vUv.y) * smoothstep(0.0, 0.10, 1.0 - vUv.y);
            gl_FragColor = vec4(c.rgb, c.a * uOpacity * edge);
          }
        `,
      });
      const cMesh = new THREE.Mesh(cloudPlaneGeo, cMat);
      cMesh.position.set(cs.x, cs.y, cs.z);
      cMesh.scale.set(cs.w, cs.h, 1);
      destinationGroup.add(cMesh);
      cloudPlanes.push({ mesh: cMesh, x: cs.x, y: cs.y, phase: cs.phase, speed: cs.speed });
    }

    // -------------------------------------------------------------------------
    // 4C. BANYUWENING CRYSTAL BIO-POND BASIN, 5 SWIMMING CATFISH ("IKAN LELE"),
    //     PVC STILLING-WELL, 4 SUBMERGED SENSORS, AERATION BUBBLES & CORE HUB
    // -------------------------------------------------------------------------
    const bioPondGroup = new THREE.Group();
    bioPondGroup.name = "BanyuWening / Bio-Pond & Multi-Sensor Core Hub";
    bioPondGroup.position.set(3, -3.58, -48.2);
    destinationGroup.add(bioPondGroup);

    const pondRadius = 1.98;
    const waterHeight = 1.12;

    const pondBaseMat = new THREE.MeshStandardMaterial({
      color: 0x0f2321,
      metalness: 0.72,
      roughness: 0.34,
      envMapIntensity: 0.58,
    });
    const pondAquaMat = new THREE.MeshStandardMaterial({
      color: 0x33706a,
      metalness: 0.3,
      roughness: 0.32,
      emissive: 0x14302d,
      emissiveIntensity: 0.28,
      envMapIntensity: 0.58,
    });
    const pondProbeGlowMat = new THREE.MeshStandardMaterial({
      color: 0x8cc2ba,
      emissive: 0x4db5a7,
      emissiveIntensity: 1.05,
      roughness: 0.18,
    });
    const satinTitaniumEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x76908c,
      metalness: 0.82,
      roughness: 0.26,
      envMapIntensity: 0.68,
    });

    // Architectural stepped plinth & outer pine-titanium collar resting on floor pad
    const plinthLower = new THREE.Mesh(
      new THREE.CylinderGeometry(pondRadius + 0.14, pondRadius + 0.22, 0.16, 64),
      pondBaseMat
    );
    plinthLower.position.y = 0.08;
    const plinthRimTrim = new THREE.Mesh(
      new THREE.TorusGeometry(pondRadius + 0.08, 0.032, 12, 72),
      pineTitaniumMat
    );
    plinthRimTrim.rotation.x = Math.PI / 2;
    plinthRimTrim.position.y = 0.17;
    bioPondGroup.add(plinthLower, plinthRimTrim);

    // Underwater Caustic Stone Basin Floor inside tank (`y = 0.165`)
    const basinCausticUniforms = { uTime: { value: 0 } };
    const basinFloorMat = new THREE.ShaderMaterial({
      uniforms: basinCausticUniforms,
      vertexShader: `
        varying vec2 vLocalXZ;
        void main() {
          vLocalXZ = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vLocalXZ;
        ${glslNoiseLib}
        void main() {
          float r = length(vLocalXZ);
          vec2 uv = vLocalXZ * 1.45;
          float n1 = fbm(uv + vec2(uTime * 0.12, -uTime * 0.09));
          float n2 = fbm(uv * 1.8 - vec2(uTime * 0.14, uTime * 0.08));
          float caustic = exp(-abs(n1 - n2) * 18.0);
          vec3 gravel = mix(vec3(0.059, 0.137, 0.129), vec3(0.160, 0.360, 0.340), n1);
          vec3 col = gravel + vec3(0.549, 0.761, 0.729) * caustic * 0.45;
          col *= mix(1.0, 0.65, smoothstep(1.3, 2.0, r));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const basinFloorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(pondRadius - 0.03, pondRadius - 0.03, 0.03, 64),
      basinFloorMat
    );
    basinFloorDisc.position.y = 0.165;
    bioPondGroup.add(basinFloorDisc);

    // Translucent Acrylic Cylinder Observation Wall + 4 Brushed Pine-Titanium Ribs & Top Collar
    const acrylicWallMat = new THREE.MeshStandardMaterial({
      color: 0xdcf4ef,
      metalness: 0.12,
      roughness: 0.1,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 0.75,
    });
    const acrylicWall = new THREE.Mesh(
      new THREE.CylinderGeometry(pondRadius, pondRadius, waterHeight, 64, 1, true),
      acrylicWallMat
    );
    acrylicWall.position.y = 0.16 + waterHeight * 0.5;
    acrylicWall.renderOrder = 3;
    const upperBasinRim = new THREE.Mesh(
      new THREE.TorusGeometry(pondRadius, 0.042, 14, 72),
      satinTitaniumEdgeMat
    );
    upperBasinRim.rotation.x = Math.PI / 2;
    upperBasinRim.position.y = 0.16 + waterHeight;
    bioPondGroup.add(acrylicWall, upperBasinRim);

    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.25 + (i * Math.PI) / 2;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.038, waterHeight + 0.06, 12),
        pineTitaniumMat
      );
      post.position.set(Math.cos(a) * pondRadius, 0.16 + waterHeight * 0.5, Math.sin(a) * pondRadius);
      bioPondGroup.add(post);
    }

    // Crystal-Clear Animated Water Surface (`y = 1.15`) + Interactive Click/Feed Splash Ripples
    const waterSurfaceUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.36 },
      uSplashPos: { value: new THREE.Vector2(0, 0) },
      uSplashTime: { value: -10 },
      uAerationBoost: { value: 0 },
    };
    const waterSurfaceMat = new THREE.ShaderMaterial({
      uniforms: waterSurfaceUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vLocalXZ;
        void main() {
          vLocalXZ = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec2 uSplashPos;
        uniform float uSplashTime;
        uniform float uAerationBoost;
        varying vec2 vLocalXZ;
        ${glslNoiseLib}
        void main() {
          float r = length(vLocalXZ);
          float aeroSpeed = mix(3.2, 5.6, uAerationBoost);
          float aeroFreq = mix(18.0, 26.0, uAerationBoost);
          float aerationRipple = sin(r * aeroFreq - uTime * aeroSpeed) * exp(-r * mix(1.1, 0.75, uAerationBoost)) * 0.5 + 0.5;

          // Expanding concentric interactive ripple from click / food / labyrinth breach
          float splashAge = uTime - uSplashTime;
          float splashRipple = 0.0;
          if (splashAge >= 0.0 && splashAge < 2.2) {
            float dSplash = length(vLocalXZ - uSplashPos);
            float front = abs(dSplash - splashAge * 1.15);
            float decay = (1.0 - smoothstep(0.0, 2.2, splashAge)) * exp(-dSplash * 1.4);
            splashRipple = pow(max(0.0, sin((dSplash - splashAge * 1.15) * 18.0)), 2.0) * exp(-front * 5.2) * decay;
          }

          float f = fbm(vLocalXZ * 2.2 + vec2(uTime * 0.15, -uTime * 0.12));
          vec3 aqua = mix(vec3(0.200, 0.439, 0.416), vec3(0.549, 0.761, 0.729), f * 0.65 + aerationRipple * 0.35);
          float rimSpec = smoothstep(1.35, 1.98, r) * 0.28 + pow(aerationRipple, 6.0) * (0.24 + uAerationBoost * 0.18) + splashRipple * 0.85;
          vec3 col = aqua + vec3(0.92, 0.97, 0.96) * rimSpec;
          gl_FragColor = vec4(col, uOpacity + rimSpec * 0.3);
        }
      `,
    });
    const waterSurfaceDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(pondRadius - 0.025, pondRadius - 0.025, 0.015, 64),
      waterSurfaceMat
    );
    waterSurfaceDisc.position.y = 0.16 + waterHeight - 0.08;
    waterSurfaceDisc.renderOrder = 2;
    bioPondGroup.add(waterSurfaceDisc);

    // Central Aeration Diffuser Ring + Stilling-Well PVC + 4 Submerged Sensor Probes + Core Hub Mast
    const diffuserRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.028, 10, 40),
      pondAquaMat
    );
    diffuserRing.rotation.x = Math.PI / 2;
    diffuserRing.position.y = 0.21;
    bioPondGroup.add(diffuserRing);

    const centralMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 1.65, 24),
      satinTitaniumEdgeMat
    );
    centralMast.position.y = 0.98;
    bioPondGroup.add(centralMast);

    // Perforated PVC Stilling-Well Column beside mast (turbidity anti-silt chamber)
    const stillingWell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 1.05, 18),
      ceramicWhiteMat
    );
    stillingWell.position.set(-0.24, 0.74, 0.16);
    bioPondGroup.add(stillingWell);

    // 4 Submerged IoT Sensor Probes radiating from mast manifold
    const probeConfigs = [
      { angle: 0.2, r: 0.22, len: 0.72, glow: true },
      { angle: 1.75, r: 0.22, len: 0.65, glow: false },
      { angle: 3.3, r: 0.24, len: 0.58, glow: true },
      { angle: 4.9, r: 0.24, len: 0.76, glow: false },
    ];
    for (const p of probeConfigs) {
      const px = Math.cos(p.angle) * p.r;
      const pz = Math.sin(p.angle) * p.r;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.022, p.len, 12),
        pondBaseMat
      );
      body.position.set(px, 1.05 - p.len * 0.5, pz);
      bioPondGroup.add(body);
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 12, 10),
        p.glow ? pondProbeGlowMat : satinTitaniumEdgeMat
      );
      tip.position.set(px, 1.05 - p.len, pz);
      bioPondGroup.add(tip);
    }

    // Rising Dissolved-Oxygen (DO) Micro-Bubbles inside water column (`44` particles)
    const bubbleCount = 44;
    const bubblePositions = new Float32Array(bubbleCount * 3);
    const bubbleSeeds = Array.from({ length: bubbleCount }, (_, idx) => ({
      angle: (idx * 2.39996) % (Math.PI * 2),
      radius: 0.25 + ((idx * 17) % 100) / 100 * 0.55,
      speed: 0.28 + ((idx * 31) % 100) / 100 * 0.34,
      phase: ((idx * 47) % 100) / 100,
    }));
    const bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute("position", new THREE.BufferAttribute(bubblePositions, 3));
    const bubbleMat = new THREE.PointsMaterial({
      color: 0xc2fff4,
      size: 0.065,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const bubblePoints = new THREE.Points(bubbleGeo, bubbleMat);
    bubblePoints.renderOrder = 3;
    bioPondGroup.add(bubblePoints);

    // Top IP65 Core Hub Weatherproof Enclosure & Illuminated Aqua OLED Screen
    const coreHubHead = new THREE.Group();
    coreHubHead.position.set(0, 1.92, 0);
    coreHubHead.rotation.y = -0.24;
    bioPondGroup.add(coreHubHead);

    const hubShape = new THREE.Shape();
    hubShape.moveTo(-0.34, -0.24);
    hubShape.lineTo(0.34, -0.24);
    hubShape.quadraticCurveTo(0.42, -0.24, 0.42, -0.16);
    hubShape.lineTo(0.42, 0.16);
    hubShape.quadraticCurveTo(0.42, 0.24, 0.34, 0.24);
    hubShape.lineTo(-0.34, 0.24);
    hubShape.quadraticCurveTo(-0.42, 0.24, -0.42, 0.16);
    hubShape.lineTo(-0.42, -0.16);
    hubShape.quadraticCurveTo(-0.42, -0.24, -0.34, -0.24);
    const hubGeo = new THREE.ExtrudeGeometry(hubShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    });
    hubGeo.center();
    coreHubHead.add(new THREE.Mesh(hubGeo, pondBaseMat));

    const hubCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.025, 10, 28),
      pineTitaniumMat
    );
    hubCollar.rotation.x = Math.PI / 2;
    hubCollar.position.y = -0.26;
    coreHubHead.add(hubCollar);

    // Backlit Aqua OLED Water-Telemetry Faceplate (`pH 7.2 · DO OK · 4 KOLAM`)
    const oledUniforms = { uTime: { value: 0 } };
    const oledFaceMat = new THREE.ShaderMaterial({
      uniforms: oledUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec3 bg = vec3(0.035, 0.085, 0.082);
          float border = smoothstep(0.04, 0.07, vUv.x) * smoothstep(0.04, 0.07, 1.0 - vUv.x) *
                         smoothstep(0.06, 0.10, vUv.y) * smoothstep(0.06, 0.10, 1.0 - vUv.y);
          // Simulated Edge Fuzzy telemetry waveform across center band
          float waveY = 0.56 + 0.11 * sin(vUv.x * 16.0 - uTime * 2.8) * sin(vUv.x * 3.14159);
          float trace = exp(-abs(vUv.y - waveY) * 52.0);
          // 4 illuminated AMAN channel dots near bottom edge (Kolam 1..4)
          float dots = 0.0;
          for (int i = 0; i < 4; i++) {
            float dx = vUv.x - (0.20 + float(i) * 0.20);
            float dy = (vUv.y - 0.24) * 1.45;
            float pulse = 0.72 + 0.28 * sin(uTime * 2.2 - float(i) * 0.7);
            dots += exp(-(dx * dx + dy * dy) * 380.0) * pulse;
          }
          vec3 aqua = vec3(0.549, 0.761, 0.729);
          vec3 chalk = vec3(0.949, 0.937, 0.906);
          vec3 col = mix(vec3(0.059, 0.137, 0.129), bg + aqua * trace * 1.15 + mix(aqua, chalk, 0.35) * dots, border);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const oledScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.34), oledFaceMat);
    oledScreen.position.set(0, 0.01, 0.155);
    coreHubHead.add(oledScreen);

    // 4 GX16 Shielded Connector Glands beneath Core Hub (`Kolam 1..4`)
    for (let i = 0; i < 4; i++) {
      const gx = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.09, 10),
        satinTitaniumEdgeMat
      );
      gx.position.set(-0.22 + i * 0.145, -0.28, 0.06);
      coreHubHead.add(gx);
    }

    // 6 Organic Sculpted Swimming Catfish ("Ikan Lele" Clarias gariepinus) with Autonomous AI Brains
    const catfishSkinMat = new THREE.MeshPhysicalMaterial
      ? new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          metalness: 0.05,
          roughness: 0.24,
          clearcoat: 0.48,
          clearcoatRoughness: 0.2,
          envMapIntensity: 0.48,
        })
      : new THREE.MeshStandardMaterial({
          vertexColors: true,
          metalness: 0.08,
          roughness: 0.28,
          envMapIntensity: 0.44,
        });
    const catfishFinMat = new THREE.MeshStandardMaterial({
      color: 0x263835,
      metalness: 0.06,
      roughness: 0.36,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const catfishBarbelMat = new THREE.MeshStandardMaterial({
      color: 0x1d2c2a,
      metalness: 0.08,
      roughness: 0.34,
    });
    const catfishEyeMat = new THREE.MeshStandardMaterial({
      color: 0x0b1212,
      roughness: 0.08,
      metalness: 0.2,
    });
    const catfishIrisMat = new THREE.MeshStandardMaterial({
      color: 0x8cc2ba,
      emissive: 0x33706a,
      emissiveIntensity: 0.28,
      roughness: 0.18,
    });

    // Interactive 3D Aquaculture Feed Pellet Pool (`24` Floating/Sinking Bio-Pellets)
    interface FeedPellet {
      active: boolean;
      x: number;
      y: number;
      z: number;
      vy: number;
      age: number;
    }
    const pelletCount = 24;
    const pelletGeo = new THREE.SphereGeometry(0.032, 8, 6);
    const pelletMat = new THREE.MeshStandardMaterial({
      color: 0xc89a5b,
      emissive: 0x4b3416,
      emissiveIntensity: 0.25,
      roughness: 0.55,
      metalness: 0.08,
    });
    const pelletInst = new THREE.InstancedMesh(pelletGeo, pelletMat, pelletCount);
    pelletInst.frustumCulled = false;
    bioPondGroup.add(pelletInst);
    const pellets: FeedPellet[] = Array.from({ length: pelletCount }, () => ({
      active: false,
      x: 0,
      y: -10,
      z: 0,
      vy: 0,
      age: 0,
    }));
    let pelletCursor = 0;
    let fedCount = 0;
    let handledFeedTrigger = feedTriggerRef.current;
    let lastStatusEmit = -1;
    let smoothAerationBoost = aerationBoostRef.current ? 1 : 0;
    const pondRaycaster = new THREE.Raycaster();
    const pointerNdcTmp = new THREE.Vector2();
    const localHitTmp = new THREE.Vector3();

    const triggerWaterSplash = (lx: number, lz: number) => {
      waterSurfaceUniforms.uSplashPos.value.set(lx, lz);
      waterSurfaceUniforms.uSplashTime.value = elapsed;
    };

    const spawnFeedPellets = (cx: number, cz: number, count: number) => {
      // Keep pellets cleanly inside circular safe zone away from central mast and outer wall
      const maxPelletR = pondRadius - 0.74;
      const cr = Math.hypot(cx, cz);
      let safeCx = cx;
      let safeCz = cz;
      if (cr < 0.56) {
        const ang = Math.atan2(cz, cx) || 0.7;
        safeCx = Math.cos(ang) * 0.78;
        safeCz = Math.sin(ang) * 0.78;
      } else if (cr > maxPelletR) {
        const scaleBack = maxPelletR / cr;
        safeCx *= scaleBack;
        safeCz *= scaleBack;
      }

      for (let i = 0; i < count; i++) {
        const p = pellets[pelletCursor];
        pelletCursor = (pelletCursor + 1) % pelletCount;
        const a = Math.random() * Math.PI * 2;
        const scatter = Math.random() * 0.28;
        let px = safeCx + Math.cos(a) * scatter;
        let pz = safeCz + Math.sin(a) * scatter;
        const pr = Math.hypot(px, pz);
        if (pr > maxPelletR && pr > 0.001) {
          px = (px / pr) * maxPelletR;
          pz = (pz / pr) * maxPelletR;
        } else if (pr < 0.50 && pr > 0.001) {
          px = (px / pr) * 0.50;
          pz = (pz / pr) * 0.50;
        }
        p.active = true;
        p.x = px;
        p.z = pz;
        p.y = waterHeight + 0.01;
        p.vy = -0.025;
        p.age = 0;
      }
      triggerWaterSplash(safeCx, safeCz);
    };

    type CatfishBehaviorState =
      | "CRUISE_WANDER"
      | "BOTTOM_SNIFF"
      | "REST_SETTLE"
      | "SOCIAL_PAIR"
      | "INVESTIGATE_OBJECT"
      | "SEEK_FOOD";

    interface CatfishBrain {
      rig: OrganicCatfishRig;
      scale: number;
      pos: any;
      targetPos: any;
      yaw: number;
      yawVel: number;
      pitch: number;
      turnRate: number;
      speed: number;
      targetSpeed: number;
      smoothSteerX: number;
      smoothSteerY: number;
      smoothSteerZ: number;
      swimPhase: number;
      swimAmpSmooth: number;
      state: CatfishBehaviorState;
      stateTimer: number;
      baseCruiseSpeed: number;
      preferredDepth: number;
      curiosity: number;
      boldness: number;
      energy: number;
      hunger: number;
      socialMood: number;
      glideFreq: number;
      reactionDelay: number;
      socialPartnerIdx: number;
      investigateTarget: [number, number, number];
      wanderPhase1: number;
      wanderPhase2: number;
      wanderPhase3: number;
      seed: number;
    }

    const pickPondTarget = (
      minR: number,
      maxR: number,
      minY: number,
      maxY: number,
      out: any
    ) => {
      const clampedMaxR = Math.min(maxR, pondRadius - 0.78);
      const clampedMinR = Math.max(minR, 0.60);
      for (let attempt = 0; attempt < 10; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const r = lerp(clampedMinR, clampedMaxR, Math.sqrt(Math.random()));
        const tx = Math.cos(a) * r;
        const tz = Math.sin(a) * r;
        // Keep away from Stilling Well column (-0.24, 0.16) & central mast (0, 0)
        if (Math.hypot(tx + 0.24, tz - 0.16) > 0.44 && Math.hypot(tx, tz) > 0.56) {
          out.set(tx, lerp(minY, maxY, Math.random()), tz);
          return;
        }
      }
      out.set(clampedMinR, lerp(minY, maxY, 0.5), 0);
    };

    const catfishConfigs = [
      { r: 0.96, angle: 0.3, y: 0.74, scale: 0.82, speed: 0.32, depth: 0.65, curiosity: 0.82, boldness: 0.86 },
      { r: 0.82, angle: 1.5, y: 0.46, scale: 0.72, speed: 0.28, depth: 0.36, curiosity: 0.38, boldness: 0.32 },
      { r: 1.08, angle: 2.7, y: 0.62, scale: 0.86, speed: 0.34, depth: 0.54, curiosity: 0.88, boldness: 0.91 },
      { r: 0.74, angle: 3.9, y: 0.40, scale: 0.68, speed: 0.26, depth: 0.34, curiosity: 0.26, boldness: 0.24 },
      { r: 1.02, angle: 4.9, y: 0.80, scale: 0.78, speed: 0.31, depth: 0.70, curiosity: 0.66, boldness: 0.68 },
      { r: 0.88, angle: 5.7, y: 0.54, scale: 0.74, speed: 0.29, depth: 0.48, curiosity: 0.52, boldness: 0.55 },
    ];

    const catfishBrains: CatfishBrain[] = catfishConfigs.map((cfg, idx) => {
      const rig = createOrganicCatfish(
        THREE,
        {
          skin: catfishSkinMat,
          fin: catfishFinMat,
          barbel: catfishBarbelMat,
          eye: catfishEyeMat,
          iris: catfishIrisMat,
        },
        cfg.scale,
        idx
      );
      const startPos = new THREE.Vector3(
        Math.cos(cfg.angle) * cfg.r,
        cfg.y,
        Math.sin(cfg.angle) * cfg.r
      );
      const targetPos = new THREE.Vector3();
      pickPondTarget(0.62, pondRadius - 0.78, 0.34, waterHeight - 0.14, targetPos);
      rig.root.position.copy(startPos);
      const yaw0 = cfg.angle + Math.PI * 0.5;
      rig.root.rotation.y = yaw0;
      bioPondGroup.add(rig.root);

      return {
        rig,
        scale: cfg.scale,
        pos: startPos,
        targetPos,
        yaw: yaw0,
        yawVel: 0,
        pitch: 0,
        turnRate: 0,
        speed: cfg.speed,
        targetSpeed: cfg.speed,
        smoothSteerX: Math.sin(yaw0),
        smoothSteerY: 0,
        smoothSteerZ: Math.cos(yaw0),
        swimPhase: idx * 1.4,
        swimAmpSmooth: 0.52,
        state: idx % 3 === 1 ? "BOTTOM_SNIFF" : "CRUISE_WANDER",
        stateTimer: 1.8 + idx * 0.65,
        baseCruiseSpeed: cfg.speed,
        preferredDepth: cfg.depth,
        curiosity: cfg.curiosity,
        boldness: cfg.boldness,
        energy: 0.55 + (idx % 3) * 0.12,
        hunger: 0.4 + (idx % 4) * 0.12,
        socialMood: 0.3 + (idx % 3) * 0.25,
        glideFreq: 1.05 + (idx % 4) * 0.22,
        reactionDelay: 0,
        socialPartnerIdx: (idx + 1) % 6,
        investigateTarget: [-0.24, 0.58, 0.16],
        wanderPhase1: idx * 2.13,
        wanderPhase2: idx * 4.71,
        wanderPhase3: idx * 7.39,
        seed: idx * 3.17,
      };
    });

    // -------------------------------------------------------------------------
    // 5. RESPONSIVE VIEWPORT STATE & INTERACTION
    // -------------------------------------------------------------------------
    let isMobile = width < 761;
    let isNarrow = width < height;

    // -------------------------------------------------------------------------
    // 5A. HERO STAGE 01 TRANSPARENT FLUID CURSOR WAKE + QUADTREE OVERLAY
    //     Preserves direct native ACESFilmic rendering (zero gamma darkening)
    //     while keeping Fojcik-style magnetic wake ripples & telemetry grid alive!
    // -------------------------------------------------------------------------
    const TRAIL_LEN = 12;
    const trailVecs = Array.from({ length: TRAIL_LEN }, () => new THREE.Vector4(0.5, 0.5, 0.0, 1.0));
    let trailHead = 0;

    const overlayUniforms = {
      uTime: { value: 0 },
      uAspect: { value: width / Math.max(1, height) },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uMouseVel: { value: new THREE.Vector2(0, 0) },
      uProgress: { value: 0 },
      uBeyondMix: { value: 0 },
      uIsMobile: { value: initMobile ? 1 : 0 },
      uTrailPoints: { value: trailVecs },
    };

    const overlayMat = new THREE.ShaderMaterial({
      uniforms: overlayUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAspect;
        uniform vec2 uMouse;
        uniform vec2 uMouseVel;
        uniform float uProgress;
        uniform float uBeyondMix;
        uniform float uIsMobile;
        uniform vec4 uTrailPoints[${TRAIL_LEN}];
        varying vec2 vUv;

        float quadGridLevel(vec2 uv, float cols, float aspect, float widthPx) {
          vec2 g = vec2(uv.x * cols * aspect, uv.y * cols);
          vec2 cell = abs(fract(g) - 0.5);
          vec2 edge = smoothstep(widthPx, 0.0, 0.5 - cell);
          return max(edge.x, edge.y);
        }

        void main() {
          vec2 uv = vUv;
          float heroOnlyMask = (1.0 - smoothstep(0.06, 0.24, uProgress)) * (1.0 - smoothstep(0.05, 0.30, uBeyondMix));
          if (heroOnlyMask < 0.005) discard;

          float wakeEnergy = 0.0;
          float rippleRings = 0.0;
          for (int i = 0; i < ${TRAIL_LEN}; i++) {
            vec4 tp = uTrailPoints[i];
            float life = tp.z * (1.0 - smoothstep(0.0, 1.0, tp.w));
            if (life > 0.005) {
              vec2 d = (uv - tp.xy) * vec2(uAspect, 1.0);
              float dist = length(d);
              float falloff = exp(-dist * dist * 20.0) * life;
              float ring = pow(max(0.0, sin(dist * 34.0 - uTime * 5.2)), 2.5);
              wakeEnergy += falloff;
              rippleRings += falloff * ring;
            }
          }

          vec2 cursorDelta = (uv - uMouse) * vec2(uAspect, 1.0);
          float cursorDist = length(cursorDelta);
          float speedMag = clamp(length(uMouseVel) * 2.8, 0.0, 1.0);
          float pointerHalo = exp(-cursorDist * cursorDist * 38.0) * (0.14 + 0.22 * speedMag) * (1.0 - uIsMobile);
          wakeEnergy = clamp(wakeEnergy * 0.32 + speedMag * 0.28 + pointerHalo, 0.0, 0.9) * heroOnlyMask;

          float gridAlpha = 0.0;
          if (uIsMobile < 0.5) {
            vec2 focusDelta = (uv - mix(vec2(0.56, 0.5), uMouse, 0.72)) * vec2(uAspect, 1.0);
            float focusDist = length(focusDelta);
            float fineMask = smoothstep(0.45, 0.09, focusDist);
            float microMask = smoothstep(0.20, 0.035, focusDist) * (0.35 + 0.65 * wakeEnergy);

            float g0 = quadGridLevel(uv, 9.0, uAspect, 0.013);
            float g1 = quadGridLevel(uv, 18.0, uAspect, 0.017) * fineMask;
            float g2 = quadGridLevel(uv, 36.0, uAspect, 0.022) * microMask;
            gridAlpha = clamp(g0 * 0.042 + g1 * 0.075 + g2 * 0.13, 0.0, 0.17) * heroOnlyMask;
          }

          float ringAlpha = clamp(rippleRings * 0.22 + pointerHalo * 0.24, 0.0, 0.28) * heroOnlyMask;
          float outAlpha = clamp(gridAlpha + ringAlpha, 0.0, 0.38) * heroOnlyMask;
          if (outAlpha < 0.002) discard;

          vec3 embun = vec3(0.549, 0.761, 0.729);
          vec3 kapur = vec3(0.949, 0.937, 0.906);
          vec3 col = mix(embun, kapur, clamp(rippleRings * 0.45 + pointerHalo * 0.55, 0.0, 0.75));
          gl_FragColor = vec4(col, outAlpha);
        }
      `,
    });

    const overlayScene = new THREE.Scene();
    const overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const overlayQuadGeo = new THREE.PlaneGeometry(2, 2);
    const overlayQuad = new THREE.Mesh(overlayQuadGeo, overlayMat);
    overlayScene.add(overlayQuad);

    const handleResize = () => {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      isMobile = w < 761;
      isNarrow = w < h;
      const pixelBudget = isMobile ? 1200000 : 3600000;
      const maxDpr = isMobile ? 1.5 : 2.0;
      const minDpr = isMobile ? 0.9 : 1.0;
      const targetDpr = Math.max(
        minDpr,
        Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(pixelBudget / Math.max(1, w * h)))
      );
      renderer.setPixelRatio(targetDpr);
      renderer.setSize(w, h, false);
      overlayUniforms.uAspect.value = w / h;
      overlayUniforms.uIsMobile.value = isMobile ? 1 : 0;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };

    let targetPX = 0;
    let targetPY = 0;
    let smoothPX = 0;
    let smoothPY = 0;
    let normMX = 0.5;
    let normMY = 0.5;
    let prevNormMX = 0.5;
    let prevNormMY = 0.5;
    let smoothVelX = 0;
    let smoothVelY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (reduceMotion) return;
      const rect = canvas.getBoundingClientRect();
      const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const ny = clamp(1 - (e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      const dx = nx - prevNormMX;
      const dy = ny - prevNormMY;
      prevNormMX = nx;
      prevNormMY = ny;
      normMX = nx;
      normMY = ny;
      targetPX = clamp(nx * 2 - 1, -1, 1);
      targetPY = clamp(ny * 2 - 1, -1, 1);

      const distStep = Math.hypot(dx, dy);
      if (distStep > 0.004) {
        trailVecs[trailHead].set(nx, ny, clamp(distStep * 14, 0.18, 1.0), 0.0);
        trailHead = (trailHead + 1) % TRAIL_LEN;
      }
      smoothVelX = lerp(smoothVelX, clamp(dx * 6, -0.35, 0.35), 0.45);
      smoothVelY = lerp(smoothVelY, clamp(dy * 6, -0.35, 0.35), 0.45);
    };

    const onCanvasPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (smoothProg < 0.72) return;
      const rect = canvas.getBoundingClientRect();
      pointerNdcTmp.set(
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)
      );
      pondRaycaster.setFromCamera(pointerNdcTmp, camera);
      const hits = pondRaycaster.intersectObject(waterSurfaceDisc, false);
      if (hits.length > 0) {
        localHitTmp.copy(hits[0].point);
        bioPondGroup.worldToLocal(localHitTmp);
        spawnFeedPellets(localHitTmp.x, localHitTmp.z, 7);
      }
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(host);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onCanvasPointerDown);
    handleResize();

    const getProgress = () =>
      clamp(
        externalProgressRefHolder.current
          ? externalProgressRefHolder.current.current
          : localProgressRef.current,
        0,
        1
      );

    let rafId = 0;
    let prewarmRafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;
    let prewarmDone = false;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(prewarmRafId);
      setFallback(true);
      prewarmCallbackRef.current?.(1, true);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    // Pre-allocated spline tables & scratch math objects (zero allocations per frame)
    const ROUTE_KEYS: [number, number][] = [
      [0, 0],
      [0.025, 0.07],
      [0.12, 0.26],
      [0.24, 0.49],
      [0.285, 0.56],
      [0.44, 0.66],
      [0.6, 0.755],
      [0.67, 0.797],
      [0.73, 0.86],
      [0.91, 0.96],
      [1, 1],
    ];
    const CAM_X_KEYS: [number, number][] = [
      [0, 0],
      [0.07, 0],
      [0.24, 1.15],
      [0.4, 0],
      [0.86, 0],
      [1, 0.8],
    ];
    const CAM_Y_KEYS: [number, number][] = [
      [0, 0],
      [0.07, 0],
      [0.26, 0.1],
      [0.4, -0.35],
      [0.86, -0.35],
      [1, -0.12],
    ];
    const CAM_Z_KEYS: [number, number][] = [
      [0, 0],
      [0.07, 0],
      [0.24, 13],
      [0.4, 7],
      [0.53, 2.4],
      [0.7, -12],
      [0.86, -28],
      [1, -38.5],
    ];
    const ARRIVE_X_KEYS: [number, number][] = [
      [0.73, 4.45],
      [0.785, 6.45],
      [0.825, 6.6],
      [0.91, 4.5],
      [1, 4.5],
    ];
    const ARRIVE_Y_KEYS: [number, number][] = [
      [0.73, -0.43],
      [0.785, -0.04],
      [0.835, -0.08],
      [0.91, -0.25],
      [1, -0.25],
    ];
    const ARRIVE_Z_KEYS: [number, number][] = [
      [0.73, -28],
      [0.785, -35.2],
      [0.835, -39],
      [0.875, -40.7],
      [0.91, -41.15],
      [1, -41.15],
    ];
    const ARRIVE_LOOK_X_KEYS: [number, number][] = [
      [0.73, 3],
      [0.8, 3],
      [0.91, 0.9],
      [1, 0.9],
    ];
    const ARRIVE_LOOK_Y_KEYS: [number, number][] = [
      [0.73, -1.2],
      [0.8, -1.45],
      [0.91, -1.95],
      [1, -1.95],
    ];

    const invEulerTmp = new THREE.Euler(-0.018, 0.18, -0.015, "ZYX");
    const startLocalTmp = new THREE.Vector3();
    const startLookDirTmp = new THREE.Vector3();
    const forwardVecTmp = new THREE.Vector3(0, 0, -1);
    const curLookDirTmp = new THREE.Vector3();
    const destLookTmp = new THREE.Vector3();
    const arriveCamTmp = new THREE.Vector3();
    const arriveLookTmp = new THREE.Vector3();
    const eulerTmp = new THREE.Euler(0, 0, 0, "XYZ");
    const camLocalTmp = new THREE.Vector3();
    const camPosTmp = new THREE.Vector3();
    const lookTargetTmp = new THREE.Vector3();
    const signalWorldPos = new THREE.Vector3();
    const hemiSkyDark = new THREE.Color(0xf2efe7);
    const hemiSkyKapur = new THREE.Color(0xf2efe7);
    const hemiGroundDark = new THREE.Color(0x132220);
    const hemiGroundKapur = new THREE.Color(0xd9d4c7);
    const flankDark = new THREE.Color(0x8cc2ba);
    const flankKapur = new THREE.Color(0xe8e2d3);

    let smoothProg = getProgress();
    let isVisible = true;

    const applySceneState = (prog: number, t: number, dtSec: number) => {
      const routeP = sampleMonotoneSpline(ROUTE_KEYS, prog);

      const artPosX = isNarrow ? 0.6 : 4.45;
      const artPosY = -0.08;
      const align = smootherstep(0.16, 0.44, routeP);
      const artRotX = 0.018 * (1 - smootherstep(0.1, 0.34, routeP));
      const artRotY = -0.18 * (1 - smootherstep(0.1, 0.34, routeP));
      const artRotZ = 0.015 * (1 - smootherstep(0.1, 0.34, routeP));

      portalGroup.position.set(artPosX, artPosY, 0);
      portalGroup.rotation.set(artRotX, artRotY, artRotZ);

      const sCamX = isNarrow ? 3.6 : 8.8;
      const sCamY = isNarrow ? 2.0 : 1.5;
      const sCamZ = isNarrow ? 22.8 : 17.3;
      const sLookX = isNarrow ? 0.25 : -0.85;
      const sLookY = isNarrow ? -1.15 : 0.45;

      startLocalTmp.set(sCamX - artPosX, sCamY - artPosY, sCamZ).applyEuler(invEulerTmp);
      startLookDirTmp
        .set(sLookX - sCamX, sLookY - sCamY, -sCamZ)
        .normalize()
        .applyEuler(invEulerTmp);

      CAM_X_KEYS[0][1] = startLocalTmp.x;
      CAM_X_KEYS[1][1] = startLocalTmp.x;
      CAM_Y_KEYS[0][1] = startLocalTmp.y;
      CAM_Y_KEYS[1][1] = startLocalTmp.y;
      CAM_Z_KEYS[0][1] = startLocalTmp.z;
      CAM_Z_KEYS[1][1] = startLocalTmp.z;

      camLocalTmp.set(
        sampleMonotoneSpline(CAM_X_KEYS, routeP),
        sampleMonotoneSpline(CAM_Y_KEYS, routeP),
        sampleMonotoneSpline(CAM_Z_KEYS, routeP)
      );

      eulerTmp.set(artRotX, artRotY, artRotZ, "XYZ");
      camPosTmp.copy(camLocalTmp).applyEuler(eulerTmp).add(portalGroup.position);

      curLookDirTmp
        .copy(startLookDirTmp)
        .lerp(forwardVecTmp, smootherstep(0.07, 0.36, routeP))
        .normalize()
        .applyEuler(eulerTmp);

      destLookTmp.set(isNarrow ? 3 : 0, isNarrow ? -2.45 : -1.15, -48);
      lookTargetTmp
        .copy(camPosTmp)
        .addScaledVector(curLookDirTmp, 10)
        .lerp(destLookTmp, smootherstep(0.86, 1, routeP));

      const arriveBlend = smootherstep(0.73, 0.79, prog);
      ARRIVE_X_KEYS[0][1] = isNarrow ? 3.1 : 4.45;
      ARRIVE_X_KEYS[1][1] = isNarrow ? 4.55 : 6.45;
      ARRIVE_X_KEYS[2][1] = isNarrow ? 4.4 : 6.6;
      ARRIVE_X_KEYS[3][1] = isNarrow ? 3.2 : 4.5;
      ARRIVE_X_KEYS[4][1] = isNarrow ? 3.2 : 4.5;

      ARRIVE_Z_KEYS[2][1] = isNarrow ? -35.8 : -39;
      ARRIVE_Z_KEYS[3][1] = isNarrow ? -36.1 : -40.7;
      ARRIVE_Z_KEYS[4][1] = isNarrow ? -36.2 : -41.15;
      ARRIVE_Z_KEYS[5][1] = isNarrow ? -36.2 : -41.15;

      ARRIVE_LOOK_X_KEYS[2][1] = isNarrow ? 3 : 0.9;
      ARRIVE_LOOK_X_KEYS[3][1] = isNarrow ? 3 : 0.9;
      ARRIVE_LOOK_Y_KEYS[2][1] = isNarrow ? -4.95 : -1.95;
      ARRIVE_LOOK_Y_KEYS[3][1] = isNarrow ? -4.95 : -1.95;

      arriveCamTmp.set(
        sampleMonotoneSpline(ARRIVE_X_KEYS, prog),
        sampleMonotoneSpline(ARRIVE_Y_KEYS, prog),
        sampleMonotoneSpline(ARRIVE_Z_KEYS, prog)
      );
      arriveLookTmp.set(
        sampleMonotoneSpline(ARRIVE_LOOK_X_KEYS, prog),
        sampleMonotoneSpline(ARRIVE_LOOK_Y_KEYS, prog),
        -48
      );

      camPosTmp.lerp(arriveCamTmp, arriveBlend);
      lookTargetTmp.lerp(arriveLookTmp, arriveBlend);
      if (isNarrow) {
        // Geser framing model 3D sedikit ke atas layar mobile agar tidak tertutup kartu copy di bawah
        lookTargetTmp.y -= 0.55 * smootherstep(0.18, 0.72, prog) * (1 - arriveBlend);
      }

      const fovBase =
        lerp(isMobile ? 44 : 42, 40, smootherstep(0.1, 0.32, routeP)) +
        5 * smootherstep(0.44, 0.65, routeP) -
        3 * smootherstep(0.85, 1, routeP);
      const nextFov = lerp(fovBase, isNarrow ? 41.5 : 36, smootherstep(0.79, 0.91, prog));
      if (Math.abs(camera.fov - nextFov) > 0.05) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }

      const mouseStr = (1 - smootherstep(0.06, 0.28, routeP)) * (isMobile ? 0.04 : 0.22);
      camPosTmp.x += smoothPX * mouseStr;
      camPosTmp.y -= smoothPY * mouseStr * 0.44;

      camera.position.copy(camPosTmp);
      camera.lookAt(lookTargetTmp);
      if (!reduceMotion && !isMobile) {
        camera.rotateZ(smoothPX * -0.014 * (1 - smootherstep(0.06, 0.28, routeP)));
      }
      camera.updateMatrixWorld();

      // Update 40 Lamellae Telescoping + --embun Seam Inlays
      const passageMotion =
        smootherstep(0.285, 0.325, prog) * (1 - smootherstep(0.66, 0.715, prog));
      const passageTravel = smootherstep(0.3, 0.69, prog);
      const signalCharge = clamp(
        smoothstep(0.05, 0.95, align) * 0.68 + smoothstep(0, 0.35, passageTravel) * 0.32,
        0,
        1
      );
      const exitOpen = smootherstep(0.615, 0.69, prog);
      const exitCharge = smootherstep(0.285, 0.615, prog);
      const exitBurst =
        smootherstep(0.646, 0.673, prog) * (1 - smootherstep(0.697, 0.745, prog));

      portalSignalUniform.value.set(0.18 + 0.82 * align, passageTravel, t, signalCharge);
      portalPassageUniform.value.set(passageMotion, passageTravel, exitBurst);
      portalExitUniform.value.set(exitBurst, exitOpen);

      const portalHidden = prog >= 0.76;
      portalGroup.visible = !portalHidden;
      if (!portalHidden) {
        // Update Hero Hydro-Astrolabe Precision Gimbal Rings + Water Submersion Glint
        submergeUniforms.uSubmergeTime.value = t;
        const ringRetract = 1 - smoothstep(0.05, 0.3, prog);
        hydroAstrolabeGroup.visible = ringRetract > 0.01;
        if (hydroAstrolabeGroup.visible) {
          hydroAstrolabeGroup.scale.setScalar(0.9 + 0.1 * ringRetract);
          hydroAstrolabeGroup.rotation.set(
            smoothPY * 0.06 * ringRetract,
            smoothPX * 0.08 * ringRetract,
            0
          );
          // Smooth counter-rotation with zero portal body collisions
          outerGimbalGroup.rotation.z = 0.12 + t * 0.055;
          outerGimbalGroup.rotation.y = -0.18 + Math.sin(t * 0.22) * 0.04;
          middleGimbalGroup.rotation.z = -0.14 - t * 0.085;
          middleGimbalGroup.rotation.y = 0.24 + Math.cos(t * 0.26) * 0.045;
          innerArcGroup.rotation.z = 0.08 + t * 0.12;
        }

        const alignS = align * align * (3 - 2 * align);
        for (let idx = 0; idx < lamellae.length; idx++) {
          const l = lamellae[idx];
          const pieceProgress = smoothstep(
            (1 - l.index / 39) * 0.18,
            (1 - l.index / 39) * 0.18 + 0.82,
            alignS
          );
          const unaligned = 1 - pieceProgress;
          l.mesh.position.copy(l.idlePos).lerp(l.openedPos, pieceProgress);
          l.mesh.position.y += Math.sin(t * 0.27 + l.station * 0.41) * 0.004 * unaligned;
          l.mesh.rotation.set(
            l.rotation.x * unaligned,
            l.rotation.y * unaligned,
            l.rotation.z * unaligned
          );
          const wave = Math.exp(-Math.pow((l.station - passageTravel) * 5, 2));
          l.mesh.scale.setScalar(1 + wave * passageMotion * 0.018);

          if (l.inlayMesh && l.inlayMat) {
            l.inlayMesh.position.copy(l.mesh.position);
            l.inlayMesh.rotation.copy(l.mesh.rotation);
            l.inlayMesh.scale.copy(l.mesh.scale);
            l.inlayMat.emissiveIntensity =
              0.14 +
              alignS * (0.3 + signalCharge * 0.35) +
              wave * passageMotion * 0.9;
          }
        }

        const shellLen = 5.24 + 22.76 * align;
        innerShellMesh.visible = align > 0.005;
        innerShellMat.opacity = smoothstep(0.02, 0.4, align);
        innerShellMesh.scale.z = shellLen + 0.14;
        innerShellMesh.position.z = 2.69 - shellLen;

        entryPlasmaUniforms.uTime.value = t;
        entryPlasmaUniforms.uOpen.value = smoothstep(0.24, 0.56, prog);
        entryPlasmaUniforms.uCharge.value = align;
        entryPlasmaPlane.visible = entryPlasmaUniforms.uOpen.value < 0.995;

        exitPlasmaUniforms.uTime.value = t;
        exitPlasmaUniforms.uCharge.value = exitCharge;
        exitPlasmaUniforms.uOpen.value = exitOpen;
        exitPlasmaUniforms.uPresence.value =
          smootherstep(0.285, 0.34, prog) * (1 - smootherstep(0.69, 0.745, prog));
        exitPlasmaPlane.visible = routeP > 0.34 && exitOpen < 0.995;
      }

      // Transition Atmosphere, Floor & Observatory Visibility
      const beyondMix = smootherstep(0.58, 0.84, routeP);
      skyDome.position.set(camera.position.x, 0, camera.position.z);
      skyUniforms.uTime.value = t;
      skyUniforms.uBeyondMix.value = beyondMix;
      skyUniforms.uCamPos.value.copy(camera.position);

      floorUniforms.uTime.value = t;
      floorUniforms.uBeyondMix.value = beyondMix;
      floorUniforms.uActivation.value = 1;
      floorUniforms.uCamPos.value.copy(camera.position);
      floorUniforms.uPortalXZ.value.set(artPosX, 0);

      // Update 160 Instanced Bioluminescent Cross-Star Motes
      starUniforms.uTime.value = t;
      starUniforms.uFade.value = 1 - smoothstep(0.62, 0.9, beyondMix) * 0.78;
      starInst.visible = starUniforms.uFade.value > 0.02;
      if (starInst.visible) {
        for (let i = 0; i < starCount; i++) {
          const s = starSeeds[i];
          const twinkle = 0.68 + 0.32 * Math.sin(t * s.speed * 1.6 + s.phase);
          dummyObj.position.set(
            s.x + Math.sin(t * s.speed + s.phase) * 0.42 + smoothPX * (1 - Math.abs(s.z) / 70) * 0.45,
            s.y + Math.cos(t * s.speed * 0.8 + s.phase) * 0.3 + smoothPY * 0.25,
            s.z
          );
          dummyObj.rotation.set(0, 0, 0);
          dummyObj.scale.setScalar(s.scale * twinkle);
          dummyObj.updateMatrix();
          starInst.setMatrixAt(i, dummyObj.matrix);
        }
        starInst.instanceMatrix.needsUpdate = true;
      }

      // Sync Stage 01 Transparent Overlay uniforms
      overlayUniforms.uTime.value = t;
      overlayUniforms.uMouse.value.set(normMX, normMY);
      overlayUniforms.uMouseVel.value.set(smoothVelX, smoothVelY);
      overlayUniforms.uProgress.value = prog;
      overlayUniforms.uBeyondMix.value = beyondMix;

      exteriorGroup.visible = beyondMix < 0.97;

      workingBgColor.copy(darkHorizonColor).lerp(lightCourtColor, beyondMix);
      scene.background = workingBgColor;

      // Dynamic light progression calibrated to exact production look (HEAD)
      hemiLight.color.copy(hemiSkyDark).lerp(hemiSkyKapur, beyondMix);
      hemiLight.groundColor.copy(hemiGroundDark).lerp(hemiGroundKapur, beyondMix);
      flankRimLight.color.copy(flankDark).lerp(flankKapur, beyondMix);

      const arriveLight = smootherstep(0.43, 0.59, routeP);
      const dayLight = lerp(lerp(0.58, 0.16, arriveLight), 0.96, smootherstep(0.79, 0.92, routeP));
      hemiLight.intensity = 0.24 + dayLight * lerp(0.28, 0.22, beyondMix);
      sunKeyLight.intensity = 0.52 + dayLight * lerp(0.96, 0.58, beyondMix);
      flankRimLight.intensity = 0.24 + dayLight * lerp(0.58, 0.36, beyondMix);
      bounceFillLight.intensity = 0.12 + dayLight * lerp(0.2, 0.12, beyondMix);
      observatoryKeyLight.intensity = 0.46 * smootherstep(0.68, 0.82, prog);
      passageGlowLight.intensity =
        smootherstep(0.48, 0.57, routeP) * (1 - smootherstep(0.79, 0.89, routeP)) * 1.65;
      passageGlowLight.position.set(camera.position.x, camera.position.y + 1.2, camera.position.z - 3);
      exitLight.intensity = smootherstep(0.58, 0.8, routeP) * 0.66;

      // Stage 03 Observatory Update
      const showDestination = beyondMix > 0.02 && exitOpen > 0;
      destinationGroup.visible = showDestination;
      if (showDestination) {
        floorInlayUniforms.uTerraceTime.value = t;
        floorInlayUniforms.uFloorRings.value = smootherstep(0.7, 0.9, prog);
        floorInlayUniforms.uFloorSpokes.value = smootherstep(0.68, 0.86, prog);
        floorInlayUniforms.uRobotRing.value = smootherstep(0.67, 0.83, prog);
        floorGuideUniform.value = smootherstep(0.75, 0.91, prog);

        const approachDraw = smootherstep(0.64, 0.745, prog);
        const bridgeLen = Math.hypot(3 - artPosX, -16.2);
        approachGroup.position.set((artPosX + 3) / 2, -3.475, -33.7);
        approachGroup.rotation.set(
          -Math.atan2(0.45, bridgeLen),
          Math.atan2(artPosX - 3, 16.2),
          0
        );
        approachGroup.scale.z = Math.max(0.01, bridgeLen * approachDraw);

        const finaleProg = clamp((prog - 0.94) / 0.06, 0, 1);
        const deploy = smootherstep(0.735, 0.865, prog);
        const tracePhase =
          t * 0.6 +
          Math.PI * 1.7 * smootherstep(0.735, 0.94, prog) +
          22.4 * Math.pow(finaleProg, 3);
        const currentStr =
          0.42 * smootherstep(0.75, 0.88, prog) +
          0.58 * smootherstep(0.06, 0.76, finaleProg);
        const charge = smootherstep(0.06, 0.76, finaleProg);

        traceTimeUniform.value = tracePhase;
        traceChargeUniform.value = currentStr;

        const sigX = isNarrow ? 3.35 : 1.9;
        const sigY = isNarrow ? -1.42 : -0.75;
        signalGroup.position.set(
          sigX,
          sigY + Math.sin(t * 0.32) * 0.055 * (1 - charge),
          -57.5
        );
        signalGroup.scale.setScalar(isNarrow ? 0.36 : 0.64);
        signalGroup.rotation.y = -0.28 + Math.sin(t * 0.14) * 0.055 * (1 - charge);
        brandMarkGroup.rotation.set(
          -0.04,
          0.26 + Math.sin(t * 0.22) * 0.08 * (1 - charge) + Math.PI * 2 * smootherstep(0.48, 0.96, finaleProg),
          0.04
        );
        banyuInkMat.emissiveIntensity = 0.04 + charge * charge * 0.1;
        banyuEmbunEdgeMat.emissiveIntensity = 0.06 + charge * charge * 0.16;
        banyuAquaMat.emissiveIntensity = 0.08 + currentStr * 0.1 + charge * 0.14;
        orbitalLeafGlowMat.emissiveIntensity = charge * charge * 0.45;
        orbitalPineGlowMat.emissiveIntensity = charge * charge * 0.35;

        for (let wsIdx = 0; wsIdx < waveSliceMeshes.length; wsIdx++) {
          const ws = waveSliceMeshes[wsIdx];
          ws.mesh.position.x = reduceMotion ? 0 : Math.sin(t * 1.4 - ws.idx * 0.55) * 0.032;
        }

        orbitalLeaves[0].rotation.set(
          (-0.32 + Math.sin(tracePhase * 0.42) * 0.18) * deploy,
          tracePhase * 0.72 - 0.62,
          deploy * 0.14 + tracePhase * 0.12
        );
        orbitalLeaves[1].rotation.set(
          deploy * 0.62 + tracePhase * 0.38,
          -tracePhase * 0.94 + 0.82,
          -deploy * 0.28
        );
        orbitalLeaves[2].rotation.set(
          -deploy * 0.84,
          tracePhase * 1.18 + 1.55,
          deploy * (0.18 + Math.sin(tracePhase * 0.55) * 0.24)
        );
        for (let idx = 0; idx < orbitalLeaves.length; idx++) {
          orbitalLeaves[idx].scale.setScalar((1 - idx * 0.12) * (1 + deploy * 0.045 + charge * 0.045));
        }

        cloudTimeUniform.value = t;
        for (let cpIdx = 0; cpIdx < cloudPlanes.length; cpIdx++) {
          const cp = cloudPlanes[cpIdx];
          cp.mesh.position.x = cp.x + Math.sin(t * cp.speed + cp.phase) * 3.8;
          cp.mesh.position.y = cp.y + Math.sin(t * 0.1 + cp.phase) * 0.32;
        }

        const pondReveal = smootherstep(0.68, 0.82, prog);
        bioPondGroup.scale.setScalar((isMobile ? 0.86 : 1.0) * (0.9 + 0.1 * pondReveal));
        basinCausticUniforms.uTime.value = t;
        waterSurfaceUniforms.uTime.value = t;
        smoothAerationBoost = lerp(
          smoothAerationBoost,
          aerationBoostRef.current ? 1 : 0,
          1 - Math.exp(-4.5 * Math.max(0.008, dtSec))
        );
        waterSurfaceUniforms.uAerationBoost.value = smoothAerationBoost;
        oledUniforms.uTime.value = t;

        // Handle external feed trigger from Stage 03 UI button
        if (feedTriggerRef.current !== handledFeedTrigger) {
          handledFeedTrigger = feedTriggerRef.current;
          const randAng = Math.random() * Math.PI * 2;
          const randR = lerp(0.75, 1.35, Math.random());
          spawnFeedPellets(Math.cos(randAng) * randR, Math.sin(randAng) * randR, 8);
        }

        // Update 24 Interactive 3D Aquaculture Feed Pellets (bob at surface then sink)
        for (let pi = 0; pi < pelletCount; pi++) {
          const p = pellets[pi];
          if (p.active) {
            if (!reduceMotion && dtSec > 0) {
              p.age += dtSec;
              const targetVy = p.age < 0.65 ? -0.015 : -0.11;
              p.vy = lerp(p.vy, targetVy, 1 - Math.exp(-3 * dtSec));
              p.y += p.vy * dtSec;
              if (p.y <= 0.21 || p.age > 16) {
                p.active = false;
              }
            }
          }
          if (p.active) {
            dummyObj.position.set(p.x, p.y, p.z);
            dummyObj.rotation.set(p.age * 1.5, p.age * 2.1, 0);
            dummyObj.scale.setScalar(1);
          } else {
            dummyObj.position.set(0, -10, 0);
            dummyObj.scale.setScalar(0.0001);
          }
          dummyObj.updateMatrix();
          pelletInst.setMatrixAt(pi, dummyObj.matrix);
        }
        pelletInst.instanceMatrix.needsUpdate = true;

        coreHubHead.rotation.y = -0.24 + smoothPX * 0.045;
        coreHubHead.rotation.x = smoothPY * 0.025;

        const aeroSpeedMult = 1 + smoothAerationBoost * 0.95;
        bubbleMat.opacity = 0.72 + smoothAerationBoost * 0.25;
        bubbleMat.size = 0.062 + smoothAerationBoost * 0.025;
        for (let b = 0; b < bubbleCount; b++) {
          const s = bubbleSeeds[b];
          const riseT = (t * s.speed * aeroSpeedMult + s.phase) % 1;
          const a = s.angle + t * (0.25 + smoothAerationBoost * 0.35);
          const wobble = Math.sin(t * 3.2 + b) * (0.05 + smoothAerationBoost * 0.04);
          const radiusSpread = s.radius * (1 + smoothAerationBoost * 0.32);
          bubblePositions[b * 3] = Math.cos(a) * radiusSpread + wobble;
          bubblePositions[b * 3 + 1] = 0.22 + riseT * (waterHeight - 0.14);
          bubblePositions[b * 3 + 2] = Math.sin(a) * radiusSpread - wobble;
        }
        bubbleGeo.attributes.position.needsUpdate = true;

        // Silky-Smooth C2-Continuous Living Catfish AI (6 natural behaviors, filtered steering, critically-damped yawVel)
        const stepDt = reduceMotion ? 0 : Math.min(dtSec, 0.045);
        const pointerSpeed = Math.hypot(smoothVelX, smoothVelY);
        const pointerWorldX = smoothPX * 1.15;
        const pointerWorldZ = -smoothPY * 0.95;

        const pickInvestigateSite = (fish: CatfishBrain) => {
          const r = Math.random();
          if (r < 0.38) {
            const a = Math.random() * Math.PI * 2;
            fish.investigateTarget = [-0.24 + Math.cos(a) * 0.5, lerp(0.42, 0.84, Math.random()), 0.16 + Math.sin(a) * 0.5];
          } else if (r < 0.72) {
            const probe = probeConfigs[Math.floor(Math.random() * probeConfigs.length)];
            fish.investigateTarget = [
              Math.cos(probe.angle) * (probe.r + 0.4),
              clamp(1.0 - probe.len + (Math.random() - 0.5) * 0.12, 0.3, 0.88),
              Math.sin(probe.angle) * (probe.r + 0.4),
            ];
          } else {
            const a = Math.random() * Math.PI * 2;
            fish.investigateTarget = [Math.cos(a) * 0.72, lerp(0.30, 0.52, Math.random()), Math.sin(a) * 0.72];
          }
        };

        for (let f = 0; f < catfishBrains.length; f++) {
          const fish = catfishBrains[f];
          if (!reduceMotion && stepDt > 0) {
            fish.stateTimer -= stepDt;

            // Gentle continuous physiological drives (no sudden state spasms)
            const restingRecovery = fish.state === "REST_SETTLE" ? 0.16 : 0.045;
            const swimmingDrain = fish.state === "SEEK_FOOD" ? 0.12 : 0.05;
            fish.energy = clamp(fish.energy + (restingRecovery - swimmingDrain) * stepDt, 0.15, 1.0);
            fish.hunger = clamp(fish.hunger + stepDt * 0.015, 0.15, 1.0);

            // Scan for nearest uneaten feed pellet
            let nearestPellet: FeedPellet | null = null;
            let nearestDist = 99;
            for (let pi = 0; pi < pelletCount; pi++) {
              const p = pellets[pi];
              if (!p.active) continue;
              const d = Math.hypot(p.x - fish.pos.x, p.y - fish.pos.y, p.z - fish.pos.z);
              if (d < nearestDist) {
                nearestDist = d;
                nearestPellet = p;
              }
            }

            if (nearestPellet) {
              if (fish.state !== "SEEK_FOOD") {
                fish.reactionDelay = clamp((1 - fish.boldness) * 0.28 + (1 - fish.hunger) * 0.12, 0.05, 0.34);
                fish.state = "SEEK_FOOD";
                fish.stateTimer = 2.0;
              }
              if (fish.reactionDelay > 0) {
                fish.reactionDelay -= stepDt;
                fish.targetSpeed = fish.baseCruiseSpeed * 0.85;
              } else {
                fish.targetSpeed = fish.baseCruiseSpeed * lerp(1.55, 1.95, fish.boldness);
                fish.targetPos.set(nearestPellet.x, nearestPellet.y, nearestPellet.z);
                if (nearestDist < 0.19) {
                  nearestPellet.active = false;
                  fedCount += 1;
                  fish.hunger = Math.max(0.1, fish.hunger - 0.3);
                  if (fish.pos.y > waterHeight - 0.24) {
                    triggerWaterSplash(fish.pos.x, fish.pos.z);
                  }
                }
              }
            } else {
              const distToTarget = fish.pos.distanceTo(fish.targetPos);
              const arrived =
                fish.stateTimer <= 0 ||
                (fish.state !== "REST_SETTLE" && fish.state !== "INVESTIGATE_OBJECT" && distToTarget < 0.28) ||
                fish.state === "SEEK_FOOD";

              if (arrived) {
                const lowEnergy = fish.energy < 0.26;
                const roll = Math.random();

                if (lowEnergy || roll < 0.18) {
                  fish.state = "REST_SETTLE";
                  fish.stateTimer = 3.2 + Math.random() * 2.8;
                  fish.targetSpeed = 0.028;
                  pickPondTarget(0.56, pondRadius - 0.48, 0.26, 0.33, fish.targetPos);
                } else if (roll < 0.44) {
                  fish.state = "BOTTOM_SNIFF";
                  fish.stateTimer = 3.4 + Math.random() * 3.8;
                  fish.targetSpeed = fish.baseCruiseSpeed * lerp(0.56, 0.76, Math.random());
                  pickPondTarget(0.54, pondRadius - 0.44, 0.26, 0.36, fish.targetPos);
                } else if (roll < 0.57 && fish.curiosity > 0.42) {
                  fish.state = "INVESTIGATE_OBJECT";
                  fish.stateTimer = 3.0 + Math.random() * 2.4;
                  pickInvestigateSite(fish);
                  fish.targetPos.set(
                    fish.investigateTarget[0],
                    fish.investigateTarget[1],
                    fish.investigateTarget[2]
                  );
                  fish.targetSpeed = fish.baseCruiseSpeed * 0.78;
                } else if (roll < 0.7 && fish.socialMood > 0.35) {
                  fish.state = "SOCIAL_PAIR";
                  fish.stateTimer = 3.2 + Math.random() * 2.8;
                  fish.socialPartnerIdx = (f + 1 + Math.floor(Math.random() * (catfishBrains.length - 1))) % catfishBrains.length;
                  fish.targetSpeed = fish.baseCruiseSpeed * 1.04;
                } else {
                  fish.state = "CRUISE_WANDER";
                  fish.stateTimer = 3.6 + Math.random() * 4.4;
                  fish.targetSpeed =
                    fish.baseCruiseSpeed *
                    lerp(0.86, 1.18, Math.random()) *
                    (1 + smoothAerationBoost * 0.22);
                  pickPondTarget(
                    0.58,
                    pondRadius - 0.42,
                    lerp(0.32, 0.54, fish.preferredDepth),
                    waterHeight - 0.16,
                    fish.targetPos
                  );
                }
              }
            }

            if (fish.state === "SOCIAL_PAIR") {
              const partner = catfishBrains[fish.socialPartnerIdx];
              const flankSign = f % 2 === 0 ? 1 : -1;
              const sideYaw = partner.yaw + flankSign * 0.85;
              let sx = partner.pos.x - Math.sin(partner.yaw) * 0.34 + Math.cos(sideYaw) * 0.28;
              let sz = partner.pos.z - Math.cos(partner.yaw) * 0.34 + Math.sin(sideYaw) * 0.28;
              const sr = Math.hypot(sx, sz);
              const maxSocialR = pondRadius - 0.78;
              if (sr > maxSocialR && sr > 0.001) {
                sx = (sx / sr) * maxSocialR;
                sz = (sz / sr) * maxSocialR;
              }
              fish.targetPos.set(
                sx,
                clamp(partner.pos.y + Math.sin(t * 0.9 + f) * 0.06, 0.34, waterHeight - 0.16),
                sz
              );
            }

            // Smooth continuous sinusoidal kick-glide propulsion cadence (zero abrupt step changes)
            const glideWave = 0.82 + 0.22 * Math.sin(t * fish.glideFreq + fish.seed);
            let desiredStateSpeed = fish.targetSpeed;
            if (fish.state === "REST_SETTLE" && fish.pos.distanceTo(fish.targetPos) < 0.32) {
              desiredStateSpeed = 0.025;
            } else if (fish.state === "INVESTIGATE_OBJECT" && fish.pos.distanceTo(fish.targetPos) < 0.32) {
              desiredStateSpeed = 0.11;
            } else if (fish.state !== "SEEK_FOOD") {
              desiredStateSpeed *= glideWave;
            }

            // Compute raw desired steering vector
            let rawSX = fish.targetPos.x - fish.pos.x;
            let rawSY = fish.targetPos.y - fish.pos.y;
            let rawSZ = fish.targetPos.z - fish.pos.z;
            const dLen = Math.hypot(rawSX, rawSY, rawSZ) || 1;
            rawSX /= dLen;
            rawSY /= dLen;
            rawSZ /= dLen;

            // Gentle slow multi-harmonic wandering drift (completely smooth & unscripted)
            const wSig =
              Math.sin(t * 0.38 + fish.wanderPhase1) * 0.52 +
              Math.sin(t * 0.618 + fish.wanderPhase2) * 0.32 +
              Math.cos(t * 0.95 + fish.wanderPhase3) * 0.16;
            const meanderScale =
              fish.state === "BOTTOM_SNIFF"
                ? 0.24
                : fish.state === "CRUISE_WANDER"
                  ? 0.22
                  : fish.state === "REST_SETTLE"
                    ? 0.03
                    : 0.1;
            rawSX += Math.cos(fish.yaw + Math.PI * 0.5) * wSig * meanderScale;
            rawSZ += Math.sin(fish.yaw + Math.PI * 0.5) * wSig * meanderScale;
            if (fish.state === "BOTTOM_SNIFF") {
              rawSY -= 0.12;
            }

            // Smooth early tangential + inward acrylic wall containment so fish glide along the curve
            const radial = Math.hypot(fish.pos.x, fish.pos.z);
            const wallStartR = pondRadius - 0.88;
            if (radial > wallStartR && radial > 0.001) {
              const nx = fish.pos.x / radial;
              const nz = fish.pos.z / radial;
              const wallRatio = clamp((radial - wallStartR) / 0.36, 0, 1);
              const push = wallRatio * 2.8;
              rawSX -= nx * push;
              rawSZ -= nz * push;
              // Add gentle tangential glide along the circular wall matching current swim direction
              const tanX = -nz;
              const tanZ = nx;
              const dotTan = Math.sin(fish.yaw) * tanX + Math.cos(fish.yaw) * tanZ;
              const tanSign = dotTan >= 0 ? 1 : -1;
              rawSX += tanX * tanSign * wallRatio * 1.15;
              rawSZ += tanZ * tanSign * wallRatio * 1.15;
            }

            // Soft repulsion from Central Mast (0, 0)
            if (radial < 0.58 && radial > 0.001) {
              const pushIn = clamp((0.58 - radial) / 0.24, 0, 1) * 2.4;
              rawSX += (fish.pos.x / radial) * pushIn;
              rawSZ += (fish.pos.z / radial) * pushIn;
            }

            // Soft repulsion from PVC Stilling Well (-0.24, 0.16)
            const swDx = fish.pos.x + 0.24;
            const swDz = fish.pos.z - 0.16;
            const swDist = Math.hypot(swDx, swDz);
            if (swDist < 0.44 && swDist > 0.001) {
              const swPush = clamp((0.44 - swDist) / 0.22, 0, 1) * 2.2;
              rawSX += (swDx / swDist) * swPush;
              rawSZ += (swDz / swDist) * swPush;
            }

            // Deterministic Boids social separation + subtle alignment (zero per-frame Math.random!)
            for (let otherIdx = 0; otherIdx < catfishBrains.length; otherIdx++) {
              if (otherIdx === f) continue;
              const other = catfishBrains[otherIdx];
              const dx = fish.pos.x - other.pos.x;
              const dy = fish.pos.y - other.pos.y;
              const dz = fish.pos.z - other.pos.z;
              const d = Math.hypot(dx, dy, dz);
              if (d < 0.56 && d > 0.001) {
                const rep = ((0.56 - d) / 0.56) * 1.85;
                rawSX += (dx / d) * rep;
                rawSY += (dy / d) * rep * 0.6;
                rawSZ += (dz / d) * rep;
              } else if (fish.state === "CRUISE_WANDER" && d < 1.15) {
                rawSX += Math.sin(other.yaw) * 0.05;
                rawSZ += Math.cos(other.yaw) * 0.05;
              }
            }

            // Graceful pointer reaction (curious approach or smooth shy banking)
            const distToCursor = Math.hypot(pointerWorldX - fish.pos.x, pointerWorldZ - fish.pos.z);
            if (prog > 0.85 && distToCursor < 1.25 && distToCursor > 0.18) {
              const reactSign =
                pointerSpeed > 0.24 && fish.boldness < 0.55
                  ? -0.65
                  : fish.curiosity > 0.5
                    ? 0.34
                    : -0.28;
              rawSX += ((pointerWorldX - fish.pos.x) / distToCursor) * reactSign * 0.32;
              rawSZ += ((pointerWorldZ - fish.pos.z) / distToCursor) * reactSign * 0.32;
            }

            // Filter steering vector BEFORE computing yaw/pitch so fish never twitch or jitter!
            const steerFilter = 1 - Math.exp(-3.4 * stepDt);
            fish.smoothSteerX = lerp(fish.smoothSteerX, rawSX, steerFilter);
            fish.smoothSteerY = lerp(fish.smoothSteerY, rawSY, steerFilter);
            fish.smoothSteerZ = lerp(fish.smoothSteerZ, rawSZ, steerFilter);

            const desiredYaw = Math.atan2(fish.smoothSteerX, fish.smoothSteerZ);
            let yawDiff = desiredYaw - fish.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

            // Critically-damped angular velocity (silky C2-smooth arcs, zero staccato snapping)
            const maxTurn =
              fish.state === "SEEK_FOOD"
                ? 2.35
                : fish.state === "REST_SETTLE"
                  ? 0.65
                  : 1.48;
            const targetYawVel = clamp(yawDiff * 2.15, -maxTurn, maxTurn);
            fish.yawVel = lerp(fish.yawVel, targetYawVel, 1 - Math.exp(-5.0 * stepDt));
            fish.yaw += fish.yawVel * stepDt;
            fish.turnRate = lerp(fish.turnRate, clamp(fish.yawVel, -2.0, 2.0), 1 - Math.exp(-6.0 * stepDt));

            const horizSteer = Math.max(0.08, Math.hypot(fish.smoothSteerX, fish.smoothSteerZ));
            let desiredPitch = clamp(Math.atan2(fish.smoothSteerY, horizSteer), -0.36, 0.38);
            if (fish.state === "BOTTOM_SNIFF") {
              desiredPitch = clamp(desiredPitch - 0.11, -0.26, 0.08);
            } else if (fish.state === "REST_SETTLE") {
              desiredPitch = 0.018 * Math.sin(t * 0.8 + f);
            }
            fish.pitch = lerp(fish.pitch, desiredPitch, 1 - Math.exp(-3.2 * stepDt));

            fish.speed = lerp(fish.speed, desiredStateSpeed, 1 - Math.exp(-2.8 * stepDt));

            const fwdX = Math.sin(fish.yaw) * Math.cos(fish.pitch);
            const fwdY = Math.sin(fish.pitch);
            const fwdZ = Math.cos(fish.yaw) * Math.cos(fish.pitch);

            fish.pos.x += fwdX * fish.speed * stepDt;
            fish.pos.y += fwdY * fish.speed * stepDt;
            fish.pos.z += fwdZ * fish.speed * stepDt;

            fish.swimPhase += stepDt * (2.6 + fish.speed * 11.5);
          }

          const targetSwimAmp =
            fish.state === "REST_SETTLE"
              ? 0.18
              : clamp(0.30 + (fish.speed / 0.42) * 0.62, 0.24, 1.05);
          fish.swimAmpSmooth = lerp(fish.swimAmpSmooth, targetSwimAmp, 1 - Math.exp(-4.5 * Math.max(0.008, stepDt)));

          // Damp outward tail whip when swimming close to the circular acrylic wall
          const centerR = Math.hypot(fish.pos.x, fish.pos.z);
          const wallProximity = clamp((centerR - (pondRadius - 0.84)) / 0.38, 0, 1);
          const effectiveSwimAmp = (reduceMotion ? 0.2 : fish.swimAmpSmooth) * (1 - wallProximity * 0.32);
          const turnBend = reduceMotion ? 0 : clamp(fish.turnRate * -0.24, -0.44, 0.44) * (1 - wallProximity * 0.45);

          // Exact Multi-Point 3D Body & Deformed-Tail Containment Solver:
          // Guarantees snout, barbels, fins, torso, and undulating tail tip NEVER clip through the acrylic wall, floor, or water surface!
          const s = fish.scale;
          const tailLat = (Math.sin(5.8 - fish.swimPhase) * 0.128 * effectiveSwimAmp + turnBend * 0.24) * s;
          const pedLat = (Math.sin(0.78 * 5.8 - fish.swimPhase) * (0.01 + 0.118 * 0.78 * 0.78) * effectiveSwimAmp + turnBend * 0.78 * 0.78 * 0.24) * s;
          const bodySamples: Array<[number, number, number]> = [
            [0, 0, 0.46 * s],                  // Snout tip
            [0.40 * s, -0.02 * s, 0.26 * s],   // Right maxillary barbel / pectoral
            [-0.40 * s, -0.02 * s, 0.26 * s],  // Left maxillary barbel / pectoral
            [0, 0.12 * s, 0],                  // Dorsal ridge
            [0, -0.09 * s, 0],                 // Belly
            [pedLat, 0, -0.31 * s],            // Peduncle
            [tailLat, 0.11 * s, -0.54 * s],    // Upper caudal paddle tail tip
            [tailLat, -0.11 * s, -0.54 * s],   // Lower caudal paddle tail tip
          ];
          const rx = -fish.pitch;
          const ry = fish.yaw;
          const rz = -fish.turnRate * 0.11;
          const cx = Math.cos(rx), sx = Math.sin(rx);
          const cy = Math.cos(ry), sy = Math.sin(ry);
          const cz = Math.cos(rz), sz = Math.sin(rz);
          // YXZ Euler rotation matrix matching fish.rig.root.rotation.set(rx, ry, rz, "YXZ")
          const m00 = cy * cz + sy * sx * sz;
          const m01 = -cy * sz + sy * sx * cz;
          const m02 = sy * cx;
          const m10 = cx * sz;
          const m11 = cx * cz;
          const m12 = -sx;
          const m20 = -sy * cz + cy * sx * sz;
          const m21 = sy * sz + cy * sx * cz;
          const m22 = cy * cx;

          const innerWallLimit = pondRadius - 0.14; // 1.84 (well inside 1.955 water disc & 1.98 acrylic wall)
          const minSafeY = 0.24;                    // Above 0.18 gravel floor
          const maxSafeY = 0.16 + waterHeight - 0.17; // 1.11 (below 1.20 water surface)

          for (let pass = 0; pass < 2; pass++) {
            let maxWallOver = 0;
            let wallShiftX = 0;
            let wallShiftZ = 0;
            let minPy = Infinity;
            let maxPy = -Infinity;

            for (let si = 0; si < bodySamples.length; si++) {
              const [lx, ly, lz] = bodySamples[si];
              const wx = fish.pos.x + (m00 * lx + m01 * ly + m02 * lz);
              const wy = fish.pos.y + (m10 * lx + m11 * ly + m12 * lz);
              const wz = fish.pos.z + (m20 * lx + m21 * ly + m22 * lz);

              if (wy < minPy) minPy = wy;
              if (wy > maxPy) maxPy = wy;

              const wr = Math.hypot(wx, wz);
              if (wr > innerWallLimit && wr > 0.001) {
                const over = wr - innerWallLimit;
                if (over > maxWallOver) {
                  maxWallOver = over;
                  wallShiftX = -(wx / wr) * over;
                  wallShiftZ = -(wz / wr) * over;
                }
              } else if (wr < 0.20 && wr > 0.001) {
                const under = 0.20 - wr;
                fish.pos.x += (wx / wr) * under * 0.5;
                fish.pos.z += (wz / wr) * under * 0.5;
              }

              // Keep clear of Stilling Well PVC pipe at (-0.24, 0.16)
              const pDx = wx + 0.24;
              const pDz = wz - 0.16;
              const pDist = Math.hypot(pDx, pDz);
              if (pDist < 0.15 && pDist > 0.001) {
                const pUnder = 0.15 - pDist;
                fish.pos.x += (pDx / pDist) * pUnder * 0.5;
                fish.pos.z += (pDz / pDist) * pUnder * 0.5;
              }
            }

            if (maxWallOver > 0) {
              fish.pos.x += wallShiftX;
              fish.pos.z += wallShiftZ;
            }
            if (minPy < minSafeY) {
              fish.pos.y += minSafeY - minPy;
            }
            if (maxPy > maxSafeY) {
              fish.pos.y -= maxPy - maxSafeY;
            }
            if (maxWallOver === 0 && minPy >= minSafeY && maxPy <= maxSafeY) {
              break;
            }
          }

          fish.rig.root.position.copy(fish.pos);
          fish.rig.root.rotation.set(rx, ry, rz, "YXZ");

          updateOrganicCatfishDeform(
            fish.rig,
            fish.swimPhase,
            effectiveSwimAmp,
            turnBend,
            0
          );

          // Pectoral fins scull smoothly
          const finSpeed = fish.state === "REST_SETTLE" ? 1.8 : 0.95;
          const finAmp = fish.state === "REST_SETTLE" ? 0.14 : 0.2;
          const scull = Math.sin(fish.swimPhase * 0.55 * finSpeed) * finAmp;
          fish.rig.pectoralL.rotation.x = Math.PI / 2 - 0.16 + scull;
          fish.rig.pectoralR.rotation.x = Math.PI / 2 - 0.16 - scull;

          // Subtle natural barbel motion
          const barbelMult =
            fish.state === "BOTTOM_SNIFF" || fish.state === "INVESTIGATE_OBJECT" || fish.state === "SEEK_FOOD"
              ? 1.35
              : 0.8;
          for (let bi = 0; bi < fish.rig.barbelRefs.length; bi++) {
            const br = fish.rig.barbelRefs[bi];
            br.mesh.rotation.y = Math.sin(fish.swimPhase * 0.65 * barbelMult + bi * 1.1) * 0.08 * br.side;
            br.mesh.rotation.x = Math.cos(fish.swimPhase * 0.5 * barbelMult + bi) * 0.06;
          }
        }

        // Throttled live behavioral telemetry update to Stage 03 HUD (~450ms)
        if (pondStatusCallbackRef.current && (t - lastStatusEmit > 0.45 || lastStatusEmit < 0)) {
          lastStatusEmit = t;
          const seeking = catfishBrains.filter((c) => c.state === "SEEK_FOOD").length;
          const sniffing = catfishBrains.filter((c) => c.state === "BOTTOM_SNIFF").length;
          const resting = catfishBrains.filter((c) => c.state === "REST_SETTLE").length;
          const pairing = catfishBrains.filter((c) => c.state === "SOCIAL_PAIR").length;
          const inspecting = catfishBrains.filter((c) => c.state === "INVESTIGATE_OBJECT").length;

          const label =
            seeking > 0
              ? `${seeking} Lele Menyambar Pakan`
              : pairing > 0
                ? `${pairing} Berinteraksi · ${sniffing} Mengendus Dasar`
                : inspecting > 0
                  ? `${inspecting} Inspeksi Sensor · ${resting} Istirahat`
                  : `${sniffing} Mengendus Dasar · ${resting} Istirahat · ${catfishBrains.length - sniffing - resting} Jelajah`;
          pondStatusCallbackRef.current({
            fedCount,
            aerationBoost: aerationBoostRef.current,
            activeBehaviors: label,
          });
        }

        contactPointLight.intensity = pondReveal * 1.15;
        bioPondGroup.getWorldPosition(signalWorldPos);
        contactPointLight.position.set(signalWorldPos.x, signalWorldPos.y + 1.4, signalWorldPos.z + 0.5);
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !isVisible || !prewarmDone) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!pausedRef.current && !reduceMotion) {
        elapsed += dt;
      }

      const rawProg = getProgress();
      if (reduceMotion || Math.abs(rawProg - smoothProg) < 0.0001) {
        smoothProg = rawProg;
      } else {
        smoothProg = lerp(smoothProg, rawProg, 1 - Math.exp(-dt / 0.075));
      }

      smoothPX = lerp(smoothPX, targetPX, 1 - Math.exp(-4.5 * dt));
      smoothPY = lerp(smoothPY, targetPY, 1 - Math.exp(-4.5 * dt));
      smoothVelX *= Math.exp(-6.5 * dt);
      smoothVelY *= Math.exp(-6.5 * dt);
      for (let i = 0; i < TRAIL_LEN; i++) {
        if (trailVecs[i].w < 1.0) {
          trailVecs[i].w = clamp(trailVecs[i].w + dt * 1.45, 0, 1);
        }
      }

      applySceneState(smoothProg, elapsed, dt);

      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      if (!reduceMotion && smoothProg < 0.28) {
        renderer.autoClear = false;
        renderer.render(overlayScene, overlayCam);
        renderer.autoClear = true;
      }
      rafId = requestAnimationFrame(tick);
    };

    // Staged async GPU pre-warming across separate rAF frames so scrolling never stutters on first pass
    let prewarmStep = 0;
    const runPrewarm = () => {
      if (disposed) return;
      if (prewarmStep === 0) {
        portalGroup.visible = true;
        exteriorGroup.visible = true;
        destinationGroup.visible = true;
        entryPlasmaPlane.visible = true;
        exitPlasmaPlane.visible = true;
        innerShellMesh.visible = true;
        renderer.compile(scene, camera);
        renderer.compile(overlayScene, overlayCam);
        prewarmCallbackRef.current?.(0.55, false);
      } else if (prewarmStep === 1) {
        renderer.setSize(256, 256, false);
        camera.aspect = 1;
        camera.updateProjectionMatrix();
        applySceneState(0.02, 0.25, 0.016);
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        if (!reduceMotion) {
          renderer.autoClear = false;
          renderer.render(overlayScene, overlayCam);
          renderer.autoClear = true;
        }
        prewarmCallbackRef.current?.(0.72, false);
      } else if (prewarmStep === 2) {
        applySceneState(0.5, 0.45, 0.016);
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        prewarmCallbackRef.current?.(0.86, false);
      } else if (prewarmStep === 3) {
        applySceneState(0.9, 0.65, 0.016);
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        prewarmCallbackRef.current?.(0.96, false);
      } else {
        handleResize();
        smoothProg = getProgress();
        applySceneState(smoothProg, 0, 0);
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        if (!reduceMotion && smoothProg < 0.28) {
          renderer.autoClear = false;
          renderer.render(overlayScene, overlayCam);
          renderer.autoClear = true;
        }
        prewarmDone = true;
        lastTime = performance.now();
        prewarmCallbackRef.current?.(1, true);
        if (isVisible) {
          rafId = requestAnimationFrame(tick);
        }
        return;
      }
      prewarmStep += 1;
      prewarmRafId = requestAnimationFrame(runPrewarm);
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        isVisible = visible;
        if (!visible && rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        } else if (visible && prewarmDone && !disposed && !rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.01 }
    );
    io.observe(host);

    prewarmRafId = requestAnimationFrame(runPrewarm);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(prewarmRafId);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onCanvasPointerDown);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      scene.traverse((obj: any) => {
        if (obj.geometry && typeof obj.geometry.dispose === "function") {
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material)
          ? obj.material
          : obj.material
            ? [obj.material]
            : [];
        mats.forEach((m: any) => {
          if (typeof m.dispose === "function") m.dispose();
        });
      });
      portalPlateGeos.forEach((g) => g.dispose());
      inlayMats.forEach((m) => m.dispose());
      orbitalTraceMats.forEach((m) => m.dispose());
      tileableNoiseTex.dispose();
      brushedMaps.darkAlbedoMap.dispose();
      brushedMaps.kapurAlbedoMap.dispose();
      brushedMaps.roughnessMap.dispose();
      brushedMaps.normalMap.dispose();
      cloudDataTex.dispose();
      studioEnvRT.dispose();
      overlayQuadGeo.dispose();
      overlayMat.dispose();
      tickGeo.dispose();
      starGeo.dispose();
      starMat.dispose();
      pelletGeo.dispose();
      pelletMat.dispose();
      renderer.dispose();
    };
  }, []);

  if (fallback) {
    return (
      <div ref={hostRef} className={`relative h-full w-full ${className}`.trim()}>
        <ThreeUITopoBathymetryCanvas
          scrollProgress={scrollProgress}
          interactive={true}
          intensity={1}
          className="h-full w-full"
        />
      </div>
    );
  }

  return (
    <div ref={hostRef} className={`relative h-full w-full overflow-hidden ${className}`.trim()}>
      <canvas
        ref={canvasRef}
        aria-label="Visualisasi 3D Portal Multi-Kolam BanyuWening"
        className="block h-full w-full"
      />
    </div>
  );
}
