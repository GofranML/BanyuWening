/**
 * AAA Procedural PBR Texture, Sobel Normal Map & Roughness Map Generator
 * Compatible with Three.js r147-r150 UMD (`THREE.sRGBEncoding` for albedo only; linear for normal/bump/roughness).
 */

export interface PbrTexturePack {
  map: any;
  normalMap?: any;
  bumpMap?: any;
  roughnessMap?: any;
}

export function disposePbrPack(pack: PbrTexturePack | null | undefined) {
  if (!pack) return;
  pack.map?.dispose?.();
  pack.normalMap?.dispose?.();
  pack.bumpMap?.dispose?.();
  pack.roughnessMap?.dispose?.();
}

function configureTexture(
  THREE: any,
  tex: any,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor: boolean
) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  if (isColor) {
    tex.encoding = THREE.sRGBEncoding;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a crisp tangent-space Normal Map via 3x3 Sobel filter.
 */
export function createNormalFromHeight(
  THREE: any,
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number
) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext("2d")!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  return configureTexture(THREE, tex, repeatX, repeatY, maxAniso, false);
}

/**
 * 1. AAA Tropical Meadow Grass & Damp Soil PBR Pack
 */
export function createPbrMeadowGrass(THREE: any, maxAniso: number): PbrTexturePack {
  const size = 512;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const height = document.createElement("canvas");
  height.width = size;
  height.height = size;
  const hctx = height.getContext("2d")!;

  const rough = document.createElement("canvas");
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext("2d")!;

  ctx.fillStyle = "#3c5e34";
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#686868";
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#dcdcdc";
  rctx.fillRect(0, 0, size, size);

  // Organic soil & lush grass patches
  for (let i = 0; i < 420; i++) {
    const x = ((i * 73.1) % 1) * size;
    const y = ((i * 191.7) % 1) * size;
    const r = 10 + (i % 28);
    ctx.fillStyle = i % 5 === 0 ? "rgba(56,48,32,0.16)" : i % 2 === 0 ? "rgba(86,128,62,0.18)" : "rgba(44,78,38,0.18)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    hctx.fillStyle = i % 2 === 0 ? "rgba(180,180,180,0.16)" : "rgba(65,65,65,0.16)";
    hctx.beginPath();
    hctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    hctx.fill();
  }

  // Crisp grass blades
  for (let i = 0; i < 3200; i++) {
    const x = ((i * 17.37) % 1) * size;
    const y = ((i * 43.91) % 1) * size;
    const len = 6 + (i % 10);
    const tilt = ((i % 7) - 3) * 1.1;
    ctx.strokeStyle = i % 3 === 0 ? "#5a8642" : i % 2 === 0 ? "#476e38" : "#2f4e27";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tilt, y - len);
    ctx.stroke();

    hctx.strokeStyle = i % 2 === 0 ? "#d0d0d0" : "#969696";
    hctx.lineWidth = 1.2;
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x + tilt, y - len);
    hctx.stroke();
  }

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 18, 18, maxAniso, true),
    normalMap: createNormalFromHeight(THREE, height, 2.2, 18, 18, maxAniso),
    roughnessMap: configureTexture(THREE, new THREE.CanvasTexture(rough), 18, 18, maxAniso, false),
  };
}

/**
 * 2. AAA Honey-Teak Boardwalk Wood PBR Pack (Planks, Grain, Knots, Bolts & Damp Sheen)
 */
export function createPbrBoardwalkWood(THREE: any, maxAniso: number): PbrTexturePack {
  const size = 512;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const height = document.createElement("canvas");
  height.width = size;
  height.height = size;
  const hctx = height.getContext("2d")!;

  const rough = document.createElement("canvas");
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext("2d")!;

  ctx.fillStyle = "#7a5837";
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#b0b0b0";
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#b8b8b8";
  rctx.fillRect(0, 0, size, size);

  const plankH = 64;
  const shades = ["#87623d", "#7c5835", "#906b45", "#725030", "#845f3b", "#785533", "#8d6741", "#6f4e2e"];

  for (let row = 0; row < size / plankH; row++) {
    const y0 = row * plankH;
    ctx.fillStyle = shades[row % shades.length];
    ctx.fillRect(0, y0 + 2, size, plankH - 4);

    // Subtle dampness variation per plank in roughness
    rctx.fillStyle = row % 3 === 0 ? "#9c9c9c" : "#c6c6c6";
    rctx.fillRect(0, y0 + 2, size, plankH - 4);

    // Fine wood grain lines
    for (let g = 0; g < 18; g++) {
      const gy = y0 + 4 + (g / 18) * (plankH - 8);
      ctx.strokeStyle = g % 2 === 0 ? "rgba(42,26,12,0.16)" : "rgba(210,168,118,0.10)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + ((row + g) % 3 - 1) * 3, size * 0.66, gy - ((row + g) % 3 - 1) * 3, size, gy);
      ctx.stroke();

      hctx.strokeStyle = g % 2 === 0 ? "rgba(120,120,120,0.35)" : "rgba(215,215,215,0.28)";
      hctx.beginPath();
      hctx.moveTo(0, gy);
      hctx.lineTo(size, gy);
      hctx.stroke();
    }

    // Deep plank seam groove
    ctx.fillStyle = "#2b1c10";
    ctx.fillRect(0, y0, size, 3);
    hctx.fillStyle = "#181818";
    hctx.fillRect(0, y0, size, 4);
    rctx.fillStyle = "#f2f2f2";
    rctx.fillRect(0, y0, size, 4);

    // Staggered vertical plank joint + galvanized nail heads
    const jointX = ((row * 173 + 96) % (size - 80)) + 40;
    ctx.fillStyle = "#2b1c10";
    ctx.fillRect(jointX, y0, 3, plankH);
    hctx.fillStyle = "#1a1a1a";
    hctx.fillRect(jointX, y0, 4, plankH);

    for (const nx of [jointX - 14, jointX + 16]) {
      for (const ny of [y0 + 16, y0 + plankH - 16]) {
        ctx.fillStyle = "#363b3d";
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        ctx.fill();
        hctx.fillStyle = "#484848";
        hctx.beginPath();
        hctx.arc(nx, ny, 3.5, 0, Math.PI * 2);
        hctx.fill();
      }
    }
  }

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 3.6, 2.4, maxAniso, true),
    normalMap: createNormalFromHeight(THREE, height, 2.8, 3.6, 2.4, maxAniso),
    roughnessMap: configureTexture(THREE, new THREE.CanvasTexture(rough), 3.6, 2.4, maxAniso, false),
  };
}

/**
 * 3. AAA Cast Concrete Plinth & Trench PBR Pack
 */
export function createPbrConcrete(THREE: any, maxAniso: number): PbrTexturePack {
  const size = 256;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const height = document.createElement("canvas");
  height.width = size;
  height.height = size;
  const hctx = height.getContext("2d")!;

  ctx.fillStyle = "#8f9692";
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#808080";
  hctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = ((i * 29.3) % 1) * size;
    const y = ((i * 61.7) % 1) * size;
    const r = 1 + (i % 4);
    ctx.fillStyle = i % 3 === 0 ? "rgba(55,62,59,0.18)" : "rgba(220,224,220,0.14)";
    ctx.fillRect(x, y, r, r);
    hctx.fillStyle = i % 2 === 0 ? "rgba(180,180,180,0.22)" : "rgba(70,70,70,0.22)";
    hctx.fillRect(x, y, r, r);
  }

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 3, 3, maxAniso, true),
    normalMap: createNormalFromHeight(THREE, height, 1.8, 3, 3, maxAniso),
  };
}

/**
 * 4. AAA Heavy-Duty Woven HDPE Blue-Teal Tarpaulin PBR Pack (Round Ponds)
 */
export function createPbrTarpaulin(THREE: any, maxAniso: number): PbrTexturePack {
  const size = 256;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const height = document.createElement("canvas");
  height.width = size;
  height.height = size;
  const hctx = height.getContext("2d")!;

  ctx.fillStyle = "#125c8a";
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#808080";
  hctx.fillRect(0, 0, size, size);

  // Fine woven HDPE cross-hatch
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,18,36,0.08)";
    ctx.fillRect(i, 0, 2, size);
    ctx.fillRect(0, i, size, 2);

    hctx.fillStyle = i % 8 === 0 ? "#a4a4a4" : "#646464";
    hctx.fillRect(i, 0, 2, size);
    hctx.fillRect(0, i, size, 2);
  }

  // Subtle vertical tension creases
  for (let c = 0; c < 6; c++) {
    const cx = c * 42 + 12;
    const grad = ctx.createLinearGradient(cx - 10, 0, cx + 10, 0);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.07)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 10, 0, 20, size);
  }

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 5, 2, maxAniso, true),
    normalMap: createNormalFromHeight(THREE, height, 1.4, 5, 2, maxAniso),
  };
}

/**
 * 5. AAA Corrugated Galvanized Zinc Roof PBR Pack
 */
export function createPbrCorrugatedRoof(THREE: any, maxAniso: number): PbrTexturePack {
  const size = 256;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const height = document.createElement("canvas");
  height.width = size;
  height.height = size;
  const hctx = height.getContext("2d")!;

  for (let x = 0; x < size; x++) {
    const wave = Math.sin((x / size) * Math.PI * 16) * 0.5 + 0.5;
    const v = Math.round(135 + wave * 62);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 8})`;
    ctx.fillRect(x, 0, 1, size);

    const hv = Math.round(40 + wave * 195);
    hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hctx.fillRect(x, 0, 1, size);
  }

  // Subtle galvanized spangle flecks
  for (let i = 0; i < 350; i++) {
    const x = ((i * 53.7) % 1) * size;
    const y = ((i * 97.3) % 1) * size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.09)" : "rgba(45,58,64,0.08)";
    ctx.fillRect(x, y, 4, 4);
  }

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 2.5, 2, maxAniso, true),
    normalMap: createNormalFromHeight(THREE, height, 2.4, 2.5, 2, maxAniso),
  };
}

/**
 * 6. AAA Woven Feed Sack ("PAKAN LELE 781-2 · BANYUWENING") PBR Pack
 */
export function createPbrFeedSack(THREE: any, maxAniso: number): PbrTexturePack {
  const size = 256;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const height = document.createElement("canvas");
  height.width = size;
  height.height = size;
  const hctx = height.getContext("2d")!;

  ctx.fillStyle = "#e8dec8";
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = "#888888";
  hctx.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = "rgba(110,92,68,0.08)";
    ctx.fillRect(i, 0, 1, size);
    ctx.fillRect(0, i, size, 1);
    hctx.fillStyle = i % 8 === 0 ? "#a8a8a8" : "#6c6c6c";
    hctx.fillRect(i, 0, 2, size);
    hctx.fillRect(0, i, size, 2);
  }

  ctx.fillStyle = "#136f63";
  ctx.fillRect(16, 48, size - 32, 42);
  ctx.fillStyle = "#f4efe4";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("PAKAN LELE", size / 2, 77);

  ctx.fillStyle = "#b85c1b";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("781-2", size / 2, 134);

  ctx.fillStyle = "#3a4d49";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("PROTEIN 32% · 30 KG", size / 2, 168);

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 1, 1, maxAniso, true),
    normalMap: createNormalFromHeight(THREE, height, 1.6, 1, 1, maxAniso),
  };
}

/**
 * 7. HD 1024x768 2-PCB CoreHub Texture + Copper Trace Bump Map (NO X-Y Feeder!)
 */
export function createPbrCoreHubPcb(THREE: any, maxAniso: number): PbrTexturePack {
  const w = 1024;
  const h = 768;
  const albedo = document.createElement("canvas");
  albedo.width = w;
  albedo.height = h;
  const ctx = albedo.getContext("2d")!;

  const bump = document.createElement("canvas");
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext("2d")!;

  // Rich emerald solder mask
  ctx.fillStyle = "#0b4d37";
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = "#505050";
  bctx.fillRect(0, 0, w, h);

  // Outer silkscreen border & mounting holes
  ctx.strokeStyle = "#d9efe4";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // 45-degree copper routing traces (both albedo & bump)
  ctx.strokeStyle = "#177d5a";
  ctx.lineWidth = 5;
  bctx.strokeStyle = "#c8c8c8";
  bctx.lineWidth = 5;
  for (let i = 0; i < 16; i++) {
    const y = 120 + i * 36;
    ctx.beginPath();
    ctx.moveTo(70, y);
    ctx.lineTo(320, y);
    ctx.lineTo(360, y + 24);
    ctx.lineTo(860, y + 24);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(70, y);
    bctx.lineTo(320, y);
    bctx.lineTo(360, y + 24);
    bctx.lineTo(860, y + 24);
    bctx.stroke();
  }

  // ENIG gold pads rows
  const drawPadRow = (x0: number, y0: number, count: number, step: number) => {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = "#e6be53";
      ctx.beginPath();
      ctx.arc(x0 + i * step, y0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#10211c";
      ctx.beginPath();
      ctx.arc(x0 + i * step, y0, 3, 0, Math.PI * 2);
      ctx.fill();

      bctx.fillStyle = "#ffffff";
      bctx.beginPath();
      bctx.arc(x0 + i * step, y0, 7, 0, Math.PI * 2);
      bctx.fill();
    }
  };
  drawPadRow(120, 680, 16, 48);
  drawPadRow(140, 100, 12, 56);

  // Crisp silkscreen labels matching real CoreHub 2-PCB
  ctx.fillStyle = "#f2faf6";
  ctx.font = "bold 28px monospace";
  ctx.fillText("BANYUWENING CORE HUB (2-PCB MASTER)", 42, 62);
  ctx.font = "bold 19px monospace";
  ctx.fillStyle = "#9be8c8";
  ctx.fillText("U1 ESP32-WROOM", 330, 290);
  ctx.fillText("U2-U4 ADS1115 (12-CH 16-BIT)", 250, 560);
  ctx.fillText("U5/U10 2x SN74HC595N -> 8 RELAY", 570, 220);
  ctx.fillText("U6 RTC DS3231 + LITTLEFS", 310, 440);
  ctx.fillText("UPS 2S TP5100 + D1/D2 1N5822", 62, 220);
  ctx.fillText("P1..P4 GX16-8 TRUNK PORTS", 120, 725);
  ctx.fillText("SW1 RST  BZ1  ALM  STS", 640, 120);

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 1, 1, maxAniso, true),
    bumpMap: configureTexture(THREE, new THREE.CanvasTexture(bump), 1, 1, maxAniso, false),
  };
}

/**
 * 8. HD 768x576 PCB PondSensor Texture + Copper Bump Map
 */
export function createPbrPondSensorPcb(THREE: any, maxAniso: number): PbrTexturePack {
  const w = 768;
  const h = 576;
  const albedo = document.createElement("canvas");
  albedo.width = w;
  albedo.height = h;
  const ctx = albedo.getContext("2d")!;

  const bump = document.createElement("canvas");
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext("2d")!;

  ctx.fillStyle = "#0d5940";
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = "#505050";
  bctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#daf2e7";
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // 5-color coded sensor filter lanes
  const lanes: Array<[string, string, number]> = [
    ["J2 PH-4502C -> FL1 RC", "#c084fc", 130],
    ["J3 TDS V1.0 -> FL2 + Q_TDS", "#38bdf8", 215],
    ["J4 TURBIDITY -> FL3 RC", "#facc15", 300],
    ["J5 DS18B20 1-WIRE", "#fb923c", 385],
    ["J6 FLOAT -> FL4 DEBOUNCE", "#60a5fa", 470],
  ];
  for (const [label, col, ly] of lanes) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(54, ly);
    ctx.lineTo(540, ly);
    ctx.stroke();

    bctx.strokeStyle = "#d8d8d8";
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.moveTo(54, ly);
    bctx.lineTo(540, ly);
    bctx.stroke();

    ctx.fillStyle = "#f2faf6";
    ctx.font = "bold 21px monospace";
    ctx.fillText(label, 64, ly - 14);
  }

  ctx.fillStyle = "#ffe58f";
  ctx.font = "bold 24px monospace";
  ctx.fillText("POND SENSOR v3 (IP67)", 42, 62);
  ctx.fillText("J1 GX16-8", 570, 305);

  return {
    map: configureTexture(THREE, new THREE.CanvasTexture(albedo), 1, 1, maxAniso, true),
    bumpMap: configureTexture(THREE, new THREE.CanvasTexture(bump), 1, 1, maxAniso, false),
  };
}

/**
 * 9. Soft Radial Contact Shadow AO Decal Texture (grounds every object like a AAA game)
 */
export function createContactShadowTexture(THREE: any) {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(8, 16, 14, 0.56)");
  grad.addColorStop(0.55, "rgba(8, 16, 14, 0.24)");
  grad.addColorStop(1, "rgba(8, 16, 14, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
