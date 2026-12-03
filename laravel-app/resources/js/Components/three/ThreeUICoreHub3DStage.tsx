import { useCallback, useEffect, useRef, useState } from "react";

export type CoreHubPhase = 0 | 1 | 2 | 3;

export interface ThreeUICoreHub3DStageProps {
  activePhase: CoreHubPhase;
  progress: number;
  className?: string;
}

declare global {
  interface Window {
    THREE?: any;
  }
}

interface PhaseMeta {
  title: string;
  subtitle: string;
  statusLabel: string;
  statusTone: "aman" | "waspada" | "bahaya" | "brand";
}

const PHASE_METADATA: Record<CoreHubPhase, PhaseMeta> = {
  0: {
    title: "Topologi 1 Core Hub IP65 ke 4 Kolam",
    subtitle: "4 port GX16 dan kabel shielded 3-5 m menuju modul Stilling Well PVC",
    statusLabel: "4 Pond Aktif · GX16",
    statusTone: "aman",
  },
  1: {
    title: "Arsitektur 5 Lapisan PCB Core Hub",
    subtitle: "ESP32-WROOM, ADS1115, MOSFET TDS, LittleFS + RTC DS3231, dan Relay Optocoupler",
    statusLabel: "Exploded Stack · IP65",
    statusTone: "brand",
  },
  2: {
    title: "Batimetri Lumpur & Sensor Health Watchdog",
    subtitle: "Isolasi turbidity jenuh lumut (SATURATED/FAULT) dan verifikasi DO/Amonia",
    statusLabel: "SATURATED/FAULT Terisolasi",
    statusTone: "bahaya",
  },
  3: {
    title: "Aliran Telemetri Hybrid Edge-Cloud Always-On",
    subtitle: "EMQX TLS, FastAPI, Supabase Pro, Random Forest 1-3 jam, HITL Gate, WeningBot",
    statusLabel: "Hybrid Edge-Cloud · HITL",
    statusTone: "waspada",
  },
};

const DEFAULT_YAW = 0.58;
const DEFAULT_PITCH = 0.44;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createCoreHubEnv(THREE: any, renderer: any): any {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const roomMat = new THREE.MeshBasicMaterial({ color: 0x111918, side: THREE.BackSide });
  const room = new THREE.Mesh(boxGeo, roomMat);
  room.scale.set(24, 18, 24);
  envScene.add(room);

  const panels: Array<[number, number, number, number, number, number, number, number]> = [
    [-8, 6.5, 7.5, 6.5, 4.2, 0.2, 1.35, 0xf2efe7],
    [9, 5.2, -5.5, 5.5, 4.2, 0.2, 1.15, 0x8cc2ba],
    [0, 9.0, 0.5, 6.0, 0.2, 6.0, 1.25, 0xd6c39a],
    [-4.5, 2.5, -8.5, 4.5, 2.4, 0.2, 0.85, 0x33706a],
    [5.5, 3.0, 8.0, 4.0, 2.2, 0.2, 0.9, 0xf2efe7],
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

function createAnodizedTitaniumMaps(THREE: any, maxAniso: number) {
  const size = 512;
  const mask = size - 1;
  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  const hash = (ix: number, iy: number) => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  for (let y = 0; y < size; y++) {
    const streak =
      0.5 +
      0.28 * Math.sin(y * 0.37) +
      0.14 * Math.cos(y * 0.93 + 1.4) +
      0.08 * hash(y, 17);
    for (let x = 0; x < size; x++) {
      const fine =
        0.5 +
        0.3 * Math.sin(x * 0.032 + y * 0.08) +
        0.2 * Math.cos(x * 0.085 - y * 0.045);
      const hVal = clamp(streak * 0.68 + fine * 0.32, 0, 1);
      const idx = y * size + x;
      height[idx] = hVal;

      const t = hVal;
      const out = idx * 4;
      albedo[out] = Math.round(lerp(18, 36, t));
      albedo[out + 1] = Math.round(lerp(38, 72, t));
      albedo[out + 2] = Math.round(lerp(35, 66, t));
      albedo[out + 3] = 255;

      const r = Math.round(clamp(0.24 + (1 - streak) * 0.16, 0.2, 0.44) * 255);
      rough[out] = r;
      rough[out + 1] = r;
      rough[out + 2] = r;
      rough[out + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    const row = y * size;
    const rowUp = ((y + mask) & mask) * size;
    const rowDn = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const xL = (x + mask) & mask;
      const xR = (x + 1) & mask;
      const dx = (height[row + xR] - height[row + xL]) * 1.4;
      const dy = (height[rowDn + x] - height[rowUp + x]) * 1.8;
      const invLen = 1 / Math.hypot(-dx, -dy, 1.0);
      const out = (row + x) * 4;
      normal[out] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      normal[out + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      normal[out + 2] = Math.round(((1.0 * invLen) * 0.5 + 0.5) * 255);
      normal[out + 3] = 255;
    }
  }

  const makeTex = (buf: Uint8Array, isColor: boolean) => {
    const tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, maxAniso || 1);
    if (isColor) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    albedoMap: makeTex(albedo, true),
    normalMap: makeTex(normal, false),
    roughnessMap: makeTex(rough, false),
  };
}

function createGoldEnigPcbMaps(THREE: any, maxAniso: number) {
  const size = 512;
  const albCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  albCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  albCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const aCtx = albCanvas.getContext("2d")!;
  const bCtx = bumpCanvas.getContext("2d")!;
  const rCtx = roughCanvas.getContext("2d")!;

  // Matte deep emerald-obsidian soldermask base
  aCtx.fillStyle = "#0D2B27";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#505050";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#B8B8B8";
  rCtx.fillRect(0, 0, size, size);

  // Fine copper ground-plane hatch beneath soldermask
  aCtx.strokeStyle = "rgba(35, 92, 82, 0.38)";
  bCtx.strokeStyle = "#626262";
  aCtx.lineWidth = 1;
  bCtx.lineWidth = 1;
  for (let g = 0; g < size; g += 16) {
    aCtx.beginPath();
    aCtx.moveTo(g, 0);
    aCtx.lineTo(g, size);
    aCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(g, 0);
    bCtx.lineTo(g, size);
    bCtx.stroke();
  }

  // Gold ENIG differential trace buses
  aCtx.strokeStyle = "#D6C39A";
  bCtx.strokeStyle = "#D8D8D8";
  rCtx.strokeStyle = "#3E3E3E";
  aCtx.lineWidth = 3;
  bCtx.lineWidth = 3;
  rCtx.lineWidth = 3;
  for (let t = 0; t < 18; t++) {
    const y0 = 42 + t * 24;
    aCtx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    aCtx.moveTo(28, y0);
    bCtx.moveTo(28, y0);
    rCtx.moveTo(28, y0);
    const knee = 130 + ((t * 37) % 180);
    aCtx.lineTo(knee, y0);
    bCtx.lineTo(knee, y0);
    rCtx.lineTo(knee, y0);
    aCtx.lineTo(knee + 28, y0 + (t % 2 === 0 ? 18 : -18));
    bCtx.lineTo(knee + 28, y0 + (t % 2 === 0 ? 18 : -18));
    rCtx.lineTo(knee + 28, y0 + (t % 2 === 0 ? 18 : -18));
    aCtx.lineTo(484, y0 + (t % 2 === 0 ? 18 : -18));
    bCtx.lineTo(484, y0 + (t % 2 === 0 ? 18 : -18));
    rCtx.lineTo(484, y0 + (t % 2 === 0 ? 18 : -18));
    aCtx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // ENIG Via Arrays & SMD Pads
  for (let i = 0; i < 42; i++) {
    const vx = 44 + ((i * 89) % 424);
    const vy = 44 + ((i * 53) % 424);
    aCtx.fillStyle = "#E5D3A8";
    aCtx.beginPath();
    aCtx.arc(vx, vy, 5, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.fillStyle = "#081413";
    aCtx.beginPath();
    aCtx.arc(vx, vy, 2.2, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = "#ECECEC";
    bCtx.beginPath();
    bCtx.arc(vx, vy, 5, 0, Math.PI * 2);
    bCtx.fill();
    rCtx.fillStyle = "#333333";
    rCtx.beginPath();
    rCtx.arc(vx, vy, 5, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Silkscreen markings
  aCtx.fillStyle = "rgba(242, 239, 231, 0.85)";
  aCtx.font = "bold 16px monospace";
  aCtx.fillText("BANYUWENING CORE HUB v2.4 · IP65", 32, 30);
  aCtx.font = "600 13px monospace";
  aCtx.fillText("ESP32-WROOM   ADS1115 16-BIT   DS3231", 32, 488);

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = Math.min(8, maxAniso || 1);
    if (isColor) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    albedoMap: wrap(albCanvas, true),
    bumpMap: wrap(bumpCanvas, false),
    roughnessMap: wrap(roughCanvas, false),
  };
}

function createKnurledMetalMaps(THREE: any, maxAniso: number) {
  const size = 256;
  const bump = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k1 = Math.sin((x + y) * 0.45);
      const k2 = Math.sin((x - y) * 0.45);
      const v = clamp(0.5 + k1 * k2 * 0.48, 0, 1);
      const out = (y * size + x) * 4;
      const bv = Math.round(v * 255);
      const rv = Math.round(lerp(0.18, 0.42, 1 - v) * 255);
      bump[out] = bump[out + 1] = bump[out + 2] = bv;
      bump[out + 3] = 255;
      rough[out] = rough[out + 1] = rough[out + 2] = rv;
      rough[out + 3] = 255;
    }
  }
  const wrap = (buf: Uint8Array) => {
    const tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.repeat.set(3, 2);
    tex.anisotropy = Math.min(8, maxAniso || 1);
    tex.needsUpdate = true;
    return tex;
  };
  return { bumpMap: wrap(bump), roughnessMap: wrap(rough) };
}

function createRoundedBoxGeo(THREE: any, w: number, h: number, d: number, r: number, bevel: number) {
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
    bevelSegments: 4,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Interactive Real-Time Three.js PBR & Shader 3D Hardware Stage for BanyuWening Architecture:
 * - Explodable IP65 Core Hub enclosure revealing ESP32-WROOM, ADS1115 16-bit, MOSFET TDS & Relay 8-Ch
 * - Live CanvasTexture OLED telemetry panel + 4 GX16 shielded conduits to 4 3D Stilling Well Bio-Ponds
 * - 48 Instanced telemetry light-packets + Edge Fuzzy Fresnel pulse rings + Random Forest 3D Cloud Mesh
 */
export function ThreeUICoreHub3DStage({
  activePhase,
  progress,
  className = "",
}: ThreeUICoreHub3DStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);

  const phaseRef = useRef<CoreHubPhase>(activePhase);
  const progressRef = useRef<number>(progress);
  phaseRef.current = activePhase;
  progressRef.current = progress;

  const orbitRef = useRef({
    targetYaw: DEFAULT_YAW,
    targetPitch: DEFAULT_PITCH,
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
  });

  const dragStateRef = useRef({
    dragging: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
  });

  const renderOnceRef = useRef<(() => void) | null>(null);

  const handleResetAngle = useCallback(() => {
    orbitRef.current.targetYaw = DEFAULT_YAW;
    orbitRef.current.targetPitch = DEFAULT_PITCH;
    renderOnceRef.current?.();
  }, []);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    dragStateRef.current.dragging = true;
    dragStateRef.current.pointerId = event.pointerId;
    dragStateRef.current.lastX = event.clientX;
    dragStateRef.current.lastY = event.clientY;
    setIsDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = event.clientX - dragStateRef.current.lastX;
    const dy = event.clientY - dragStateRef.current.lastY;
    dragStateRef.current.lastX = event.clientX;
    dragStateRef.current.lastY = event.clientY;

    orbitRef.current.targetYaw -= dx * 0.0085;
    orbitRef.current.targetPitch = clamp(
      orbitRef.current.targetPitch + dy * 0.006,
      0.1,
      1.18
    );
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
      // Ignore if already released
    }
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const step = 0.16;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        orbitRef.current.targetYaw -= step;
        renderOnceRef.current?.();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        orbitRef.current.targetYaw += step;
        renderOnceRef.current?.();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch + step * 0.6, 0.1, 1.18);
        renderOnceRef.current?.();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        orbitRef.current.targetPitch = clamp(orbitRef.current.targetPitch - step * 0.6, 0.1, 1.18);
        renderOnceRef.current?.();
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        handleResetAngle();
      }
    },
    [handleResetAngle]
  );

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111918);
    scene.fog = new THREE.FogExp2(0x111918, 0.032);

    const envRT = createCoreHubEnv(THREE, renderer);
    scene.environment = envRT.texture;
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const tiMaps = createAnodizedTitaniumMaps(THREE, maxAniso);
    const pcbMaps = createGoldEnigPcbMaps(THREE, maxAniso);
    const knurlMaps = createKnurledMetalMaps(THREE, maxAniso);

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 100);

    // Studio Softbox Lighting calibrated to production #111918 obsidian architectural stage
    const hemiLight = new THREE.HemisphereLight(0xf2efe7, 0x132220, 0.62);
    const keyLight = new THREE.DirectionalLight(0xf2efe7, 1.85);
    keyLight.position.set(6, 9, 7);
    const rimLight = new THREE.DirectionalLight(0x8cc2ba, 1.15);
    rimLight.position.set(-7, 5, -6);
    const hubPointLight = new THREE.PointLight(0x8cc2ba, 1.25, 9, 2);
    hubPointLight.position.set(0, 1.4, 0.6);
    scene.add(hemiLight, keyLight, rimLight, hubPointLight);

    // Shared High-Craft PBR Materials with baked normal/bump/roughness maps
    const pineChassisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tiMaps.albedoMap,
      normalMap: tiMaps.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: tiMaps.roughnessMap,
      metalness: 0.78,
      roughness: 0.88,
      envMapIntensity: 1.32,
    });
    const pcbBoardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pcbMaps.albedoMap,
      bumpMap: pcbMaps.bumpMap,
      bumpScale: 0.015,
      roughnessMap: pcbMaps.roughnessMap,
      metalness: 0.35,
      roughness: 0.85,
      envMapIntensity: 0.95,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0xd0dcd9,
      bumpMap: knurlMaps.bumpMap,
      bumpScale: 0.004,
      roughnessMap: knurlMaps.roughnessMap,
      metalness: 0.9,
      roughness: 0.62,
      envMapIntensity: 1.35,
    });
    const brassGoldMat = new THREE.MeshStandardMaterial({
      color: 0xd6c39a,
      normalMap: tiMaps.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: tiMaps.roughnessMap,
      metalness: 0.92,
      roughness: 0.55,
      envMapIntensity: 1.38,
    });
    const copperCoilMat = new THREE.MeshStandardMaterial({
      color: 0xc47b49,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.3,
    });
    const siliconDarkMat = new THREE.MeshStandardMaterial({
      color: 0x101716,
      metalness: 0.28,
      roughness: 0.34,
      envMapIntensity: 0.75,
    });
    const smokedCoverMat = new THREE.MeshPhysicalMaterial
      ? new THREE.MeshPhysicalMaterial({
          color: 0xa2dcd3,
          metalness: 0.06,
          roughness: 0.08,
          transparent: true,
          opacity: 0.26,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          depthWrite: false,
          side: THREE.DoubleSide,
          envMapIntensity: 1.25,
        })
      : new THREE.MeshStandardMaterial({
          color: 0xa2dcd3,
          metalness: 0.12,
          roughness: 0.12,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          side: THREE.DoubleSide,
        });

    // -------------------------------------------------------------------------
    // 1. ETCHED STUDIO RADIAL TELEMETRY FLOOR
    // -------------------------------------------------------------------------
    const floorUniforms = { uTime: { value: 0 }, uPhase: { value: 0 } };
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
        uniform float uPhase;
        varying vec2 vXZ;
        void main() {
          float r = length(vXZ);
          float angle = atan(vXZ.y, vXZ.x);
          float rings = 1.0 - smoothstep(0.014, 0.036, abs(fract(r * 0.42) - 0.5));
          float spokes = 1.0 - smoothstep(0.008, 0.024, abs(sin(angle * 4.0)));
          float pulse = exp(-pow(fract(r * 0.18 - uTime * 0.25) - 0.5, 2.0) * 90.0) * 0.45;
          float fade = exp(-r * 0.14);
          vec3 col = mix(vec3(0.200, 0.439, 0.416), vec3(0.549, 0.761, 0.729), pulse + smoothstep(1.5, 4.5, r) * 0.3);
          float alpha = (rings * 0.42 + spokes * 0.18 + pulse * 0.28) * fade;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
        }
      `,
    });
    const studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.85;
    scene.add(studioFloor);

    // -------------------------------------------------------------------------
    // 2. EXPLODABLE IP65 CORE HUB CHASSIS + 5 PCB STRATA + LIVE OLED DISPLAY
    // -------------------------------------------------------------------------
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const hubGroup = new THREE.Group();
    rootGroup.add(hubGroup);

    // Soft grounded ambient occlusion shadow shader shared under Core Hub & Bio-Ponds
    const groundShadowMat = new THREE.ShaderMaterial({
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
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float a = exp(-d * d * 2.8) * (1.0 - smoothstep(0.65, 1.0, d)) * 0.58;
          gl_FragColor = vec4(0.02, 0.05, 0.045, a);
        }
      `,
    });

    // Layer 0: Beveled CNC IP65 Enclosure Tray + Side Heatsink Fins + Brass Seal + Corner Hex Bolts
    const baseTray = new THREE.Group();
    const chassisBody = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.4, 0.36, 1.8, 0.16, 0.042), pineChassisMat);
    const flange = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.66, 0.07, 2.04, 0.18, 0.015), pineChassisMat);
    flange.position.y = -0.15;
    baseTray.add(chassisBody, flange);

    // 6 CNC extruded side heatsink cooling fins on Left & Right flanks
    const finGeo = new THREE.BoxGeometry(0.11, 0.24, 0.055);
    for (let f = 0; f < 6; f++) {
      const fz = -0.58 + f * 0.23;
      const finL = new THREE.Mesh(finGeo, aluminumMat);
      finL.position.set(-1.24, 0.0, fz);
      const finR = new THREE.Mesh(finGeo, aluminumMat);
      finR.position.set(1.24, 0.0, fz);
      baseTray.add(finL, finR);
    }

    // Recessed champagne-brass IP65 silicone seal collar around top lip of tray
    const oRingMat = new THREE.MeshStandardMaterial({
      color: 0xd6c39a,
      emissive: 0x3b3019,
      emissiveIntensity: 0.25,
      metalness: 0.6,
      roughness: 0.3,
    });
    const oRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.014, 8, 4), oRingMat);
    oRing.rotation.x = Math.PI / 2;
    oRing.rotation.z = Math.PI / 4;
    oRing.scale.set(1.48, 1.12, 1);
    oRing.position.y = 0.178;
    baseTray.add(oRing);

    const boltGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.09, 6);
    for (const bx of [-1.18, 1.18]) {
      for (const bz of [-0.88, 0.88]) {
        const bolt = new THREE.Mesh(boltGeo, aluminumMat);
        bolt.position.set(bx, -0.09, bz);
        baseTray.add(bolt);
      }
    }

    // Dual Rear Articulated RP-SMA WiFi / LoRa Antennas
    for (const ax of [-0.62, 0.62]) {
      const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.08, 12), brassGoldMat);
      antBase.rotation.x = Math.PI / 2;
      antBase.position.set(ax, 0.02, -0.94);
      const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.72, 12), siliconDarkMat);
      antMast.position.set(ax, 0.36, -0.99);
      antMast.rotation.x = -0.14;
      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), brassGoldMat);
      antTip.position.set(ax, 0.71, -1.04);
      baseTray.add(antBase, antMast, antTip);
    }

    const hubShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.2), groundShadowMat);
    hubShadow.rotation.x = -Math.PI / 2;
    hubShadow.position.y = -0.835;
    hubGroup.add(baseTray, hubShadow);

    // 4 Precision Knurled GX16 Aviation Shielded Ports with Locking Collars
    const gxPortPositions: any[] = [];
    for (let i = 0; i < 4; i++) {
      const px = -0.72 + i * 0.48;
      const pz = 0.93;
      const gxFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 16), aluminumMat);
      gxFlange.rotation.x = Math.PI / 2;
      gxFlange.position.set(px, -0.02, pz - 0.03);
      const gxBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.24, 16), aluminumMat);
      gxBarrel.rotation.x = Math.PI / 2;
      gxBarrel.position.set(px, -0.02, pz + 0.04);
      const gxRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.017, 10, 24), brassGoldMat);
      gxRing.position.set(px, -0.02, pz + 0.12);
      baseTray.add(gxFlange, gxBarrel, gxRing);
      gxPortPositions.push(new THREE.Vector3(px, -0.02, pz + 0.16));
    }

    // Layer 1: Gold-ENIG Power & Optocoupler Relay 8-Ch Deck
    const relayLayer = new THREE.Group();
    hubGroup.add(relayLayer);
    const relayBoard = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.065, 1.48), pcbBoardMat);
    relayLayer.add(relayBoard);
    const relayMat = new THREE.MeshStandardMaterial({ color: 0x1b5f7d, roughness: 0.28, metalness: 0.25 });
    for (let i = 0; i < 4; i++) {
      const cube = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.34, 0.21, 0.46, 0.04, 0.015), relayMat);
      cube.position.set(-0.62 + i * 0.41, 0.13, -0.34);
      const capBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.14), copperCoilMat);
      capBand.position.set(-0.62 + i * 0.41, 0.24, -0.34);
      relayLayer.add(cube, capBand);
    }
    const termBlock = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.18), new THREE.MeshStandardMaterial({ color: 0x265a4e, roughness: 0.4 }));
    termBlock.position.set(0, 0.1, 0.52);
    relayLayer.add(termBlock);

    // Layer 2: Gold-ENIG ESP32-WROOM + 2x ADS1115 + Toroidal EMI Choke + RTC DS3231 PCB
    const mainPcbLayer = new THREE.Group();
    hubGroup.add(mainPcbLayer);
    const mainBoard = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.065, 1.45), pcbBoardMat);
    mainPcbLayer.add(mainBoard);

    const espShield = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.68, 0.14, 0.56, 0.05, 0.012), aluminumMat);
    espShield.position.set(-0.48, 0.1, -0.15);
    const espAntenna = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.54), siliconDarkMat);
    espAntenna.position.set(-0.92, 0.05, -0.15);
    const espTrace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.008, 0.42), brassGoldMat);
    espTrace.position.set(-0.92, 0.075, -0.15);
    mainPcbLayer.add(espShield, espAntenna, espTrace);

    for (const ax of [0.22, 0.62]) {
      const adsChip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.24), siliconDarkMat);
      adsChip.position.set(ax, 0.075, -0.25);
      const adsPins = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.18), brassGoldMat);
      adsPins.position.set(ax, 0.055, -0.25);
      mainPcbLayer.add(adsChip, adsPins);
    }
    const chokeTorus = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 10, 24), copperCoilMat);
    chokeTorus.rotation.x = Math.PI / 2;
    chokeTorus.position.set(0.08, 0.08, 0.34);
    const rtcBattery = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.055, 22), aluminumMat);
    rtcBattery.position.set(0.56, 0.07, 0.34);
    const rtcClip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.015, 0.07), brassGoldMat);
    rtcClip.position.set(0.56, 0.1, 0.34);
    mainPcbLayer.add(chokeTorus, rtcBattery, rtcClip);

    // Layer 3: Interactive Live OLED Display + Chamfered Aluminum Bezel
    const oledLayer = new THREE.Group();
    hubGroup.add(oledLayer);

    const oledCanvas = document.createElement("canvas");
    oledCanvas.width = 512;
    oledCanvas.height = 256;
    const oledCtx = oledCanvas.getContext("2d");
    const oledTex = new THREE.CanvasTexture(oledCanvas);
    oledTex.encoding = THREE.sRGBEncoding;

    const oledFrame = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.54, 0.065, 0.9, 0.08, 0.012), siliconDarkMat);
    const oledTrim = new THREE.Mesh(createRoundedBoxGeo(THREE, 1.44, 0.02, 0.8, 0.05, 0.008), aluminumMat);
    oledTrim.position.y = 0.032;
    const oledPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.68),
      new THREE.MeshBasicMaterial({ map: oledTex })
    );
    oledPlane.rotation.x = -Math.PI / 2;
    oledPlane.position.y = 0.044;
    oledLayer.add(oledFrame, oledTrim, oledPlane);

    // Layer 4: Smoked Optical Polycarbonate Lid + Champagne Frame + 4 Corner Clamps
    const lidLayer = new THREE.Group();
    hubGroup.add(lidLayer);
    const lidGlass = new THREE.Mesh(createRoundedBoxGeo(THREE, 2.38, 0.075, 1.78, 0.14, 0.018), smokedCoverMat);
    const lidRimMat = new THREE.MeshStandardMaterial({
      color: 0x8cc2ba,
      emissive: 0x33706a,
      emissiveIntensity: 0.72,
      metalness: 0.65,
      roughness: 0.22,
    });
    const lidBorder = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.018, 10, 4), lidRimMat);
    lidBorder.rotation.x = Math.PI / 2;
    lidBorder.rotation.z = Math.PI / 4;
    lidBorder.scale.set(1.36, 1.01, 1);
    for (const [lx, lz] of [[-1.08, -0.78], [1.08, -0.78], [-1.08, 0.78], [1.08, 0.78]]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.14), aluminumMat);
      latch.position.set(lx, 0, lz);
      lidLayer.add(latch);
    }
    lidLayer.add(lidGlass, lidBorder);

    // Precision Gyroscopic Astrolabe Brass Ring around Hub
    const gyroRing = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.016, 12, 96), brassGoldMat);
    gyroRing.rotation.set(0.32, 0.2, 0.1);
    hubGroup.add(gyroRing);

    // -------------------------------------------------------------------------
    // 3. 4 SHIELDED GX16 CONDUITS + 4 LUXURY CUTAWAY BIO-PONDS + PACKETS
    // -------------------------------------------------------------------------
    const pondGroup = new THREE.Group();
    rootGroup.add(pondGroup);

    const pondPositions = [
      new THREE.Vector3(-3.3, -0.52, 2.3),
      new THREE.Vector3(-1.15, -0.52, 3.1),
      new THREE.Vector3(1.15, -0.52, 3.1),
      new THREE.Vector3(3.3, -0.52, 2.3),
    ];

    const cableMat = new THREE.MeshStandardMaterial({
      color: 0x1c3a37,
      normalMap: tiMaps.normalMap,
      roughnessMap: knurlMaps.roughnessMap,
      metalness: 0.62,
      roughness: 0.45,
      envMapIntensity: 0.9,
    });
    const pondRimMat = pineChassisMat;
    const stillingWellMat = new THREE.MeshStandardMaterial({
      color: 0xf2efe7,
      metalness: 0.05,
      roughness: 0.42,
      envMapIntensity: 0.45,
    });

    const pondCurves: any[] = [];
    const pondActors: Array<{
      group: any;
      waterMat: any;
      probeMat: any;
      diffuserRing: any;
      idx: number;
    }> = [];

    for (let i = 0; i < 4; i++) {
      const start = gxPortPositions[i];
      const end = pondPositions[i];
      const mid1 = new THREE.Vector3(
        lerp(start.x, end.x, 0.35),
        -0.38,
        lerp(start.z, end.z, 0.38)
      );
      const mid2 = new THREE.Vector3(
        lerp(start.x, end.x, 0.72),
        -0.46,
        lerp(start.z, end.z, 0.76)
      );
      const curve = new THREE.CatmullRomCurve3([
        start,
        mid1,
        mid2,
        new THREE.Vector3(end.x, end.y + 0.35, end.z - 0.15),
      ]);
      pondCurves.push(curve);
      const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.026, 8, false), cableMat);
      pondGroup.add(cableMesh);

      const basinGrp = new THREE.Group();
      basinGrp.position.copy(end);
      pondGroup.add(basinGrp);

      // Grounding shadow under each bio-pond
      const pondShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), groundShadowMat);
      pondShadow.rotation.x = -Math.PI / 2;
      pondShadow.position.y = -0.32;
      basinGrp.add(pondShadow);

      // Stepped CNC anodized dark-titanium plinth + translucent cutaway glass wall + brushed stainless rim
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.78, 0.14, 36), pondRimMat);
      baseRing.position.y = -0.22;
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.7, 0.36, 36, 1, true),
        smokedCoverMat
      );
      wall.position.y = 0.02;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.026, 12, 48), aluminumMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.2;
      const plinthTrim = new THREE.Mesh(new THREE.TorusGeometry(0.735, 0.014, 8, 48), brassGoldMat);
      plinthTrim.rotation.x = Math.PI / 2;
      plinthTrim.position.y = -0.15;
      basinGrp.add(baseRing, wall, topRim, plinthTrim);

      // Dark stone basin floor inside pond (`y = -0.14`)
      const floorPlate = new THREE.Mesh(
        new THREE.CircleGeometry(0.67, 32),
        new THREE.MeshStandardMaterial({ color: 0x0f2523, roughness: 0.78, metalness: 0.1 })
      );
      floorPlate.rotation.x = -Math.PI / 2;
      floorPlate.position.y = -0.14;
      basinGrp.add(floorPlate);

      // Animated caustic water shader with subtle swimming fish silhouettes underneath
      const waterUniforms = {
        uTime: { value: 0 },
        uFault: { value: 0 },
        uSeed: { value: i * 1.7 },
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
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float wave = sin(r * 18.0 - uTime * 3.4) * 0.5 + 0.5;
            float caustic1 = sin(p.x * 11.0 + uTime * 1.3 + sin(p.y * 9.0 - uTime)) * 0.5 + 0.5;
            float caustic2 = cos(p.y * 12.0 - uTime * 1.1 + cos(p.x * 8.0)) * 0.5 + 0.5;
            float causticNet = pow(caustic1 * caustic2, 3.0);

            // Subtle dark organic swimming fish silhouette beneath the water
            float a = uTime * 0.65 + uSeed;
            vec2 fPos = vec2(cos(a) * 0.44, sin(a * 0.9) * 0.36);
            float fishMask = exp(-length((p - fPos) * vec2(3.2, 7.5)) * 4.2);

            vec3 amanCol = mix(vec3(0.08, 0.25, 0.23), vec3(0.32, 0.64, 0.59), wave * 0.45 + causticNet * 0.55);
            vec3 faultCol = mix(vec3(0.36, 0.12, 0.11), vec3(0.95, 0.54, 0.50), wave * 0.6 + causticNet * 0.4);
            vec3 col = mix(amanCol, faultCol, uFault);
            col = mix(col, vec3(0.03, 0.08, 0.08), fishMask * 0.55);
            float rim = smoothstep(0.6, 0.98, r) * 0.28;
            gl_FragColor = vec4(col + rim * 0.42, (1.0 - smoothstep(0.95, 1.0, r)) * 0.72);
          }
        `,
      });
      const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(0.66, 36), waterMat);
      waterDisc.rotation.x = -Math.PI / 2;
      waterDisc.position.y = 0.12;
      basinGrp.add(waterDisc);

      // Slotted Perforated Stilling-Well PVC Pipe with top cap + glowing optical sensor probe + brass gland
      const pvcPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.54, 18), stillingWellMat);
      pvcPipe.position.set(0, 0.14, -0.2);
      const pvcCap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.04, 18), aluminumMat);
      pvcCap.position.set(0, 0.41, -0.2);
      const probeMat = new THREE.MeshStandardMaterial({
        color: 0x7fd3a0,
        emissive: 0x7fd3a0,
        emissiveIntensity: 0.95,
        roughness: 0.18,
      });
      const probeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10), aluminumMat);
      probeBody.position.set(0.18, 0.04, -0.14);
      const probeTip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), probeMat);
      probeTip.position.set(0.18, -0.11, -0.14);

      // Sleek Glowing Diffuser Ring inside pond (replacing crude flat yellow `+` sticks)
      const diffuserRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.018, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0x8cc2ba,
          emissive: 0x33706a,
          emissiveIntensity: 0.85,
          roughness: 0.25,
          metalness: 0.5,
        })
      );
      diffuserRing.rotation.x = Math.PI / 2;
      diffuserRing.position.set(-0.04, -0.1, 0.16);

      basinGrp.add(pvcPipe, pvcCap, probeBody, probeTip, diffuserRing);
      pondActors.push({ group: basinGrp, waterMat, probeMat, diffuserRing, idx: i });
    }

    // 48 Instanced Telemetry Data Packets traveling along the 4 GX16 cables
    const packetCount = 48;
    const packetGeo = new THREE.SphereGeometry(0.036, 10, 8);
    const packetMat = new THREE.MeshBasicMaterial({
      color: 0xa9f2e8,
      transparent: true,
      opacity: 0.92,
    });
    const packetInst = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
    const dummyObj = new THREE.Object3D();
    const tmpVec = new THREE.Vector3();
    pondGroup.add(packetInst);

    // -------------------------------------------------------------------------
    // 4. PHASE 02: FRESNEL EDGE FUZZY ACTUATION PULSE RINGS
    // -------------------------------------------------------------------------
    const pulseGroup = new THREE.Group();
    rootGroup.add(pulseGroup);
    const pulseRings: Array<{ mesh: any; mat: any; phase: number }> = [];
    for (let i = 0; i < 3; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x7fd3a0,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 0.97, 64), pMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.35;
      pulseGroup.add(ring);
      pulseRings.push({ mesh: ring, mat: pMat, phase: i / 3 });
    }

    // -------------------------------------------------------------------------
    // 5. PHASE 03: LUXURY HYBRID CLOUD OPTICAL CRYSTAL CORE & CONSTELLATION
    // -------------------------------------------------------------------------
    const cloudGroup = new THREE.Group();
    cloudGroup.position.set(0, 2.35, 0);
    rootGroup.add(cloudGroup);

    const crystalCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      smokedCoverMat
    );
    const crystalInner = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0x8cc2ba,
        emissive: 0x45a397,
        emissiveIntensity: 1.15,
        metalness: 0.65,
        roughness: 0.16,
      })
    );

    // Constellation particle halo around Random Forest core
    const constellCount = 96;
    const constellPos = new Float32Array(constellCount * 3);
    for (let i = 0; i < constellCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / constellCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const rad = 0.72 + ((i * 19) % 100) / 100 * 0.42;
      constellPos[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
      constellPos[i * 3 + 1] = Math.cos(phi) * rad;
      constellPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
    }
    const constellGeo = new THREE.BufferGeometry();
    constellGeo.setAttribute("position", new THREE.BufferAttribute(constellPos, 3));
    const constellPoints = new THREE.Points(
      constellGeo,
      new THREE.PointsMaterial({
        color: 0xd6c39a,
        size: 0.048,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );

    const uplinkBeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float vertFade = sin(vUv.y * 3.14159);
          float alpha = pow(vertFade, 1.6) * 0.24;
          gl_FragColor = vec4(0.549, 0.761, 0.729, alpha);
        }
      `,
    });
    const uplinkBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.16, 1.85, 24, 1, true),
      uplinkBeamMat
    );
    uplinkBeam.position.y = -1.1;

    // 3 Sleek Horizon Forecast Trajectory Arcs (+1J, +2J, +3J)
    const arcSpecs = [
      { r: 1.08, tilt: 0.35, mat: brassGoldMat },
      { r: 1.32, tilt: -0.45, mat: lidRimMat },
      { r: 1.54, tilt: 0.72, mat: aluminumMat },
    ];
    const forecastArcs: any[] = [];
    for (const as of arcSpecs) {
      const aRing = new THREE.Mesh(
        new THREE.TorusGeometry(as.r, 0.015, 10, 72, Math.PI * 1.45),
        as.mat
      );
      aRing.rotation.set(as.tilt, 0.3, 0);
      cloudGroup.add(aRing);
      forecastArcs.push(aRing);
    }
    cloudGroup.add(crystalCore, crystalInner, constellPoints, uplinkBeam);

    // -------------------------------------------------------------------------
    // 6. STATE INTERPOLATION & RENDER LOOP
    // -------------------------------------------------------------------------
    let disposed = false;
    let isVisible = true;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastOledDraw = -1;

    let smoothExplode = 0.25;
    let smoothCloud = 0;
    let smoothFault = 0;
    let smoothCamDist = 6.4;
    let smoothTargetY = 0.2;

    const updateOledCanvas = (t: number, activePh: CoreHubPhase) => {
      if (!oledCtx) return;
      oledCtx.fillStyle = "#0F2321";
      oledCtx.fillRect(0, 0, 512, 256);

      oledCtx.strokeStyle = "#33706A";
      oledCtx.lineWidth = 3;
      oledCtx.strokeRect(8, 8, 496, 240);

      oledCtx.fillStyle = "#8CC2BA";
      oledCtx.font = "bold 20px monospace";
      oledCtx.fillText(`CORE HUB IP65 · FASE 0${activePh + 1}`, 24, 42);

      oledCtx.fillStyle = activePh === 2 ? "#FF9C92" : "#7FD3A0";
      oledCtx.font = "bold 22px monospace";
      oledCtx.fillText(activePh === 2 ? "WATCHDOG POND-02" : "EDGE FUZZY <15ms", 268, 42);

      // Animated waveform
      oledCtx.beginPath();
      oledCtx.strokeStyle = activePh === 3 ? "#F2C46B" : "#8CC2BA";
      oledCtx.lineWidth = 4;
      for (let x = 24; x <= 488; x += 8) {
        const nx = (x - 24) / 464;
        const y =
          128 +
          Math.sin(nx * 14 - t * 3.4) * 26 * Math.sin(nx * Math.PI) +
          Math.cos(nx * 24 + t * 2.1) * 9;
        if (x === 24) oledCtx.moveTo(x, y);
        else oledCtx.lineTo(x, y);
      }
      oledCtx.stroke();

      oledCtx.fillStyle = "#F2EFE7";
      oledCtx.font = "600 22px monospace";
      oledCtx.fillText("pH 7.18   28.3C   TDS 412   DO 6.1", 24, 218);
      oledTex.needsUpdate = true;
    };

    const drawFrame = (now: number) => {
      if (disposed) return;
      try {
        const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
        lastTime = now;
        if (!isReduced) elapsed += dt;

      const phase = phaseRef.current;

      // Phase-specific targets
      const targetExplode = phase === 1 ? 1.0 : phase === 0 ? 0.18 : 0.08;
      const targetCloud = phase === 3 ? 1.0 : 0.0;
      const targetFault = phase === 2 ? 1.0 : 0.0;
      const targetDist = phase === 1 ? 4.85 : phase === 3 ? 7.2 : 6.4;
      const targetLookY = phase === 1 ? 0.55 : phase === 3 ? 0.85 : 0.15;

      const k = isReduced ? 1 : 1 - Math.exp(-6.5 * dt);
      smoothExplode = lerp(smoothExplode, targetExplode, k);
      smoothCloud = lerp(smoothCloud, targetCloud, k);
      smoothFault = lerp(smoothFault, targetFault, k);
      smoothCamDist = lerp(smoothCamDist, targetDist, k);
      smoothTargetY = lerp(smoothTargetY, targetLookY, k);

      if (!isReduced && !dragStateRef.current.dragging) {
        // Gentle idle studio breath on yaw
        orbitRef.current.targetYaw += dt * 0.12;
      }

      orbitRef.current.yaw = lerp(orbitRef.current.yaw, orbitRef.current.targetYaw, isReduced ? 1 : 0.14);
      orbitRef.current.pitch = lerp(orbitRef.current.pitch, orbitRef.current.targetPitch, isReduced ? 1 : 0.14);

      const { yaw, pitch } = orbitRef.current;
      const horizR = Math.cos(pitch) * smoothCamDist;
      camera.position.set(
        Math.sin(yaw) * horizR,
        Math.sin(pitch) * smoothCamDist + smoothTargetY,
        Math.cos(yaw) * horizR
      );
      camera.lookAt(0, smoothTargetY, phase === 0 || phase === 2 ? 0.85 : 0);

      // Explode Hub PCB strata cleanly
      baseTray.position.y = -0.18 * smoothExplode;
      relayLayer.position.y = 0.08 + 0.36 * smoothExplode;
      mainPcbLayer.position.y = 0.18 + 0.78 * smoothExplode;
      oledLayer.position.y = 0.25 + 1.18 * smoothExplode;
      lidLayer.position.y = 0.26 + 1.62 * smoothExplode;

      gyroRing.rotation.y = elapsed * 0.28;
      gyroRing.rotation.x = 0.32 + Math.sin(elapsed * 0.4) * 0.08;

      // Update Ponds & Stilling Wells
      const pondScale = phase === 1 ? 0.65 : 1.0;
      pondGroup.scale.setScalar(lerp(pondGroup.scale.x, pondScale, k));
      for (const p of pondActors) {
        p.waterMat.uniforms.uTime.value = elapsed;
        const isFaultPond = p.idx === 1 ? smoothFault : 0;
        p.waterMat.uniforms.uFault.value = isFaultPond;
        p.probeMat.color.setHex(isFaultPond > 0.4 ? 0xff9c92 : 0x7fd3a0);
        p.probeMat.emissive.setHex(isFaultPond > 0.4 ? 0xff9c92 : 0x7fd3a0);
        const pulseScale = 0.94 + 0.07 * Math.sin(elapsed * (phase === 2 ? 5.5 : 2.6) + p.idx);
        p.diffuserRing.scale.setScalar(pulseScale);
      }

        // Instanced Telemetry Data Packets along 4 GX16 cables
        const flowSpeed = phase === 2 ? 0.65 : phase === 3 ? 0.55 : 0.34;
        for (let i = 0; i < packetCount; i++) {
          const cIdx = i % 4;
          const laneOffset = Math.floor(i / 4) / (packetCount / 4);
          const rawU = (elapsed * flowSpeed + laneOffset) % 1;
          const u = clamp(rawU < 0 ? rawU + 1 : rawU, 0.0005, 0.9995);
          pondCurves[cIdx].getPointAt(u, tmpVec);
          dummyObj.position.copy(tmpVec);
          dummyObj.scale.setScalar(0.75 + 0.4 * Math.sin(u * Math.PI));
          dummyObj.updateMatrix();
          packetInst.setMatrixAt(i, dummyObj.matrix);
        }
        packetInst.instanceMatrix.needsUpdate = true;

      // Edge Fuzzy Radial Wave Pulses
      for (const pr of pulseRings) {
        const cyc = (elapsed * 0.45 + pr.phase) % 1;
        const activeAmp = phase === 2 ? 0.72 : phase === 0 ? 0.28 : 0.08;
        pr.mesh.scale.setScalar(1 + cyc * 4.2);
        pr.mat.opacity = (1 - cyc) * activeAmp;
      }

      // Hybrid Cloud Optical Crystal Core & Random Forest Constellation
      cloudGroup.visible = smoothCloud > 0.02;
      if (cloudGroup.visible) {
        cloudGroup.scale.setScalar(smoothCloud);
        cloudGroup.position.y = 2.0 + smoothCloud * 0.45 + Math.sin(elapsed * 1.2) * 0.05;
        crystalCore.rotation.y = elapsed * 0.32;
        crystalCore.rotation.x = Math.sin(elapsed * 0.45) * 0.16;
        crystalInner.rotation.y = -elapsed * 0.55;
        constellPoints.rotation.y = elapsed * 0.18;
        constellPoints.rotation.z = Math.sin(elapsed * 0.25) * 0.12;
        forecastArcs.forEach((arc, idx) => {
          arc.rotation.z = elapsed * (0.35 + idx * 0.18) * (idx % 2 === 0 ? 1 : -1);
        });
      }

      floorUniforms.uTime.value = elapsed;
      floorUniforms.uPhase.value = phase;

        if (elapsed - lastOledDraw > 0.08 || lastOledDraw < 0) {
          lastOledDraw = elapsed;
          updateOledCanvas(elapsed, phase);
        }

        renderer.render(scene, camera);
      } catch {
        // Guard frame loop against transient Three.js curve/buffer errors so UI never blanks
      }
    };

    renderOnceRef.current = () => {
      drawFrame(performance.now());
    };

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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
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
      tiMaps.albedoMap.dispose();
      tiMaps.normalMap.dispose();
      tiMaps.roughnessMap.dispose();
      pcbMaps.albedoMap.dispose();
      pcbMaps.bumpMap.dispose();
      pcbMaps.roughnessMap.dispose();
      knurlMaps.bumpMap.dispose();
      knurlMaps.roughnessMap.dispose();
      oledTex.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    renderOnceRef.current?.();
  }, [activePhase, progress]);

  const meta = PHASE_METADATA[activePhase];
  const toneColorClass =
    meta.statusTone === "aman"
      ? "text-[#7FD3A0]"
      : meta.statusTone === "waspada"
        ? "text-[#F2C46B]"
        : meta.statusTone === "bahaya"
          ? "text-[#FF9C92]"
          : "text-[#8CC2BA]";

  const toneDotColor =
    meta.statusTone === "aman"
      ? "bg-[#7FD3A0]"
      : meta.statusTone === "waspada"
        ? "bg-[#F2C46B]"
        : meta.statusTone === "bahaya"
          ? "bg-[#FF9C92]"
          : "bg-[#8CC2BA]";

  return (
    <div
      role="region"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-cursor="drag-3d"
      aria-label={`Visualisasi 3D Core Hub: ${meta.title}. Seret untuk memutar 360 derajat atau gunakan tombol panah dan R untuk reset.`}
      className={`relative flex flex-col justify-between overflow-hidden rounded-[6px] bg-[#111918] text-[#E8ECE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8CC2BA] ${className}`.trim()}
    >
      {/* Top status bar with functional indicator and accessible reset button */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 bg-[#161F1E]/95 px-4 py-3 border-b border-white/10">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${toneDotColor}`} aria-hidden="true" />
            <span className={`text-[13px] font-semibold ${toneColorClass}`}>
              {meta.statusLabel}
            </span>
          </div>
          <div className="mt-0.5 line-clamp-2 sm:truncate text-[15px] sm:text-[16px] leading-snug font-semibold text-[#E8ECE9]">
            {meta.title}
          </div>
          <p className="line-clamp-2 sm:truncate text-[12.5px] sm:text-[13px] leading-snug text-[#9DB0AB]">
            {meta.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetAngle}
          aria-label="Reset sudut pandang 3D ke posisi awal"
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] bg-[#1F2D2B] px-3.5 py-2 text-[13px] font-semibold text-[#E8ECE9] transition-colors hover:bg-[#2A3B38] hover:text-[#8CC2BA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8CC2BA]"
        >
          Reset Sudut 3D
        </button>
      </div>

      {/* Interactive Real-Time Three.js PBR 3D Hardware Canvas (Explicit height prevents ResizeObserver loop) */}
      <div ref={hostRef} className="relative h-[340px] sm:h-[400px] lg:h-[440px] w-full overflow-hidden">
        {fallbackMode ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center bg-[#111918]">
            <div className="mono-label text-[11px] text-[#8CC2BA]">PRATINJAU ARSITEKTUR CORE HUB</div>
            <div className="mt-2 text-[18px] font-semibold text-[#F3F1EC]">{meta.title}</div>
            <p className="mt-2 max-w-[44ch] text-[13px] text-[#9DB0AB]">{meta.subtitle}</p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onDoubleClick={handleResetAngle}
            className={`absolute inset-0 block h-full w-full ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
            style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
          />
        )}
      </div>

      {/* Bottom concise telemetry footer (extra right padding on lg clears ChapterRail hover pill) */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 bg-[#161F1E]/95 px-4 lg:pr-44 py-2.5 border-t border-white/10 text-[12.5px] sm:text-[13px] text-[#9DB0AB]">
        <span>Seret 360° untuk inspeksi PBR 3D · Klik ganda untuk reset sudut</span>
        <span className="font-semibold text-[#8CC2BA] tnum">
          Progres gulir: {Math.round(clamp(progress, 0, 1) * 100)}%
        </span>
      </div>
    </div>
  );
}
