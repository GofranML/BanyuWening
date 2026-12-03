import { memo, useEffect, useRef, useState, type MutableRefObject } from "react";
import { HelloWorldMeshCanvas } from "./HelloWorldMeshCanvas";

export interface FojcikPipelineStepMedia {
  src: string;
  fallback: string;
  title: string;
  num: string;
}

export interface FojcikPipeline3DCanvasProps {
  images: FojcikPipelineStepMedia[];
  progressRef: MutableRefObject<number>;
  className?: string;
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

function createPlaceholderTexture(THREE: any, num: string, title: string): any {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, "#072926");
    grad.addColorStop(0.55, "#134E46");
    grad.addColorStop(1, "#051B18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 320);

    ctx.strokeStyle = "rgba(140, 194, 186, 0.16)";
    ctx.lineWidth = 1;
    for (let x = 32; x < 512; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 32; y < 320; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#8CC2BA";
    ctx.font = "600 18px monospace";
    ctx.fillText(`TAHAP ${num}`, 34, 54);
    ctx.fillStyle = "#F2EFE7";
    ctx.font = "600 24px sans-serif";
    ctx.fillText(title.slice(0, 34), 34, 92);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3D Barrel-Curved Cylindrical Media Carousel inspired by fojcikdominik.com,
 * calibrated for BanyuWening's 5-stage Edge-to-Cloud aquaculture automation pipeline.
 */
export const FojcikPipeline3DCanvas = memo(function FojcikPipeline3DCanvas({
  images,
  progressRef,
  className = "",
}: FojcikPipeline3DCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef(images);
  imagesRef.current = images;

  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const THREE = typeof window !== "undefined" ? window.THREE : undefined;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!THREE || !host || !canvas) {
      setFallback(true);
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
      return undefined;
    }

    const initW = Math.max(1, host.clientWidth);
    const initH = Math.max(1, host.clientHeight);
    const dprCap = Math.min(window.devicePixelRatio || 1, initW < 768 ? 1.35 : 1.75);
    renderer.setPixelRatio(dprCap);
    renderer.setSize(initW, initH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x072926);

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 100);
    camera.position.set(0, 0, 7.6);

    // 1. Deep Nocturnal Aquatic Shader Dome
    const bgUniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    };
    const bgMat = new THREE.ShaderMaterial({
      uniforms: bgUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        uniform vec2 uMouse;
        varying vec2 vUv;
        void main() {
          vec2 q = vUv;
          float wave1 = sin(q.x * 4.2 + uTime * 0.25 + uProgress * 2.5) * 0.08;
          float wave2 = cos(q.y * 3.8 - uTime * 0.18) * 0.06;
          float glow = exp(-length((q - mix(vec2(0.32, 0.52), uMouse, 0.25)) * vec2(1.4, 1.0)) * 2.6);
          vec3 deep = vec3(0.020, 0.106, 0.098);     // #051B18
          vec3 mid = vec3(0.027, 0.161, 0.149);      // #072926
          vec3 aqua = vec3(0.115, 0.455, 0.415);     // #1D746A
          vec3 col = mix(deep, mid, clamp(q.y * 0.65 + wave1 + wave2 + 0.18, 0.0, 1.0));
          col += aqua * glow * 0.42;
          float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
          gl_FragColor = vec4(col + dither, 1.0);
        }
      `,
    });
    const bgQuadGeo = new THREE.PlaneGeometry(2, 2);
    const bgMesh = new THREE.Mesh(bgQuadGeo, bgMat);
    bgMesh.renderOrder = -100;
    bgMesh.frustumCulled = false;
    scene.add(bgMesh);

    // 2. 3D Perspective Telemetry Floor Grid
    const floorUniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
    };
    const floorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      transparent: true,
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
        uniform float uTime;
        uniform float uProgress;
        varying vec3 vWorldPos;
        void main() {
          vec2 g = vWorldPos.xz * 0.62 + vec2(0.0, uProgress * 6.0 + uTime * 0.12);
          vec2 cell = abs(fract(g) - 0.5);
          vec2 line = smoothstep(0.024, 0.0, 0.5 - cell);
          float grid = max(line.x, line.y);
          float distFade = exp(-length(vWorldPos.xz - vec2(0.0, 1.0)) * 0.075);
          vec3 embun = vec3(0.549, 0.761, 0.729);
          gl_FragColor = vec4(embun, grid * distFade * 0.24);
        }
      `,
    });
    const floorGeo = new THREE.PlaneGeometry(46, 46);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -2.55, -6);
    scene.add(floorMesh);

    // 3. Instanced Streaming Telemetry Sparks
    const sparkCount = initW < 768 ? 48 : 84;
    const sparkGeo = new THREE.PlaneGeometry(0.07, 0.07);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xa9f2e8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    const sparkSeeds = Array.from({ length: sparkCount }, (_, idx) => ({
      x: (((idx * 73) % 100) / 100 - 0.5) * 18,
      y: (((idx * 41) % 100) / 100 - 0.45) * 7.5,
      zBase: -((idx * 29) % 100) / 100 * 18 + 3,
      speed: 0.65 + ((idx * 17) % 100) / 100 * 1.1,
      scale: 0.5 + ((idx * 37) % 100) / 100 * 0.9,
    }));
    const dummy = new THREE.Object3D();
    sparkInst.frustumCulled = false;
    scene.add(sparkInst);

    // 4. Five Barrel-Curved 3D Media Screens (Fojcik Cylindrical Showcase)
    const loader = new THREE.TextureLoader();
    const screenGeo = new THREE.PlaneGeometry(4.5, 2.8, 28, 18);
    const loadedTextures: any[] = [];
    const screens: Array<{ mesh: any; mat: any; uniforms: any; idx: number }> = [];

    const initialList = imagesRef.current;
    for (let i = 0; i < initialList.length; i++) {
      const item = initialList[i];
      const placeholderTex = createPlaceholderTexture(THREE, item.num, item.title);
      loadedTextures.push(placeholderTex);

      const uniforms = {
        uMap: { value: placeholderTex },
        uTime: { value: 0 },
        uFocus: { value: i === 0 ? 1 : 0 },
        uScrollVel: { value: 0 },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uScrollVel;
          uniform float uFocus;
          varying vec2 vUv;
          varying vec3 vNormalPos;
          void main() {
            vUv = uv;
            vec3 pos = position;
            // Fojcik barrel/cylindrical screen curvature + velocity kinetic bend
            float nx = pos.x / 2.25;
            float ny = pos.y / 1.40;
            pos.z -= (nx * nx * 0.28 + ny * ny * 0.08) * (0.85 + 0.15 * uFocus);
            pos.y += nx * uScrollVel * 0.35;
            pos.z += abs(nx) * clamp(uScrollVel * 0.18, -0.25, 0.25);
            vNormalPos = vec3(nx, ny, 1.0);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform float uTime;
          uniform float uFocus;
          uniform float uScrollVel;
          uniform vec2 uMouse;
          varying vec2 vUv;
          varying vec3 vNormalPos;

          void main() {
            vec2 uv = vUv;
            // Restrained gentle aquatic optical shimmer on focus screen (never dizzying)
            vec2 mDelta = uv - uMouse;
            float mDist = length(mDelta);
            float ripple = sin(mDist * 20.0 - uTime * 3.0) * exp(-mDist * 7.5) * 0.0024 * uFocus;
            uv += normalize(mDelta + vec2(0.0001)) * ripple;

            // Minimal edge dispersion tied smoothly to scroll speed
            float edge = smoothstep(0.38, 0.96, length(vNormalPos.xy * vec2(0.75, 0.8)));
            float disp = (0.0007 + abs(uScrollVel) * 0.0035) * edge;

            float r = texture2D(uMap, clamp(uv + vec2(disp, 0.0), 0.001, 0.999)).r;
            float g = texture2D(uMap, clamp(uv, 0.001, 0.999)).g;
            float b = texture2D(uMap, clamp(uv - vec2(disp, 0.0), 0.001, 0.999)).b;
            vec3 texCol = vec3(r, g, b);

            // Desaturate and dim distant cards smoothly for crisp foreground hierarchy
            float luma = dot(texCol, vec3(0.299, 0.587, 0.114));
            vec3 dimCol = mix(vec3(luma * 0.65), texCol, mix(0.35, 1.0, uFocus));
            vec3 col = dimCol * mix(0.46, 1.0, uFocus);

            // Subtle Fresnel aqua border highlight + architectural rounded corner vignette
            vec2 bDist = abs(vUv - 0.5) * 2.0;
            float borderGlow = smoothstep(0.92, 0.995, max(bDist.x, bDist.y));
            col += vec3(0.549, 0.761, 0.729) * borderGlow * mix(0.18, 0.55, uFocus);

            float cornerMask = 1.0 - smoothstep(0.955, 1.0, max(bDist.x, bDist.y));
            float alpha = mix(0.42, 0.98, uFocus) * mix(0.85, 1.0, cornerMask);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

      const mesh = new THREE.Mesh(screenGeo, mat);
      mesh.visible = window.innerWidth >= 1024;
      scene.add(mesh);
      screens.push({ mesh, mat, uniforms, idx: i });

      // Async load real photography with automatic fallback retry
      const loadImg = (url: string, allowRetry: boolean) => {
        loader.load(
          url,
          (tex: any) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.encoding = THREE.sRGBEncoding;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.needsUpdate = true;
            loadedTextures.push(tex);
            uniforms.uMap.value = tex;
          },
          undefined,
          () => {
            if (allowRetry && item.fallback && item.fallback !== url) {
              loadImg(item.fallback, false);
            }
          }
        );
      };
      loadImg(item.src, true);
    }

    let isVisible = true;
    let disposed = false;
    let rafId = 0;
    let currentW = initW;
    let currentH = initH;
    let smoothPX = 0;
    let smoothPY = 0;
    let targetPX = 0;
    let targetPY = 0;
    let normMX = 0.5;
    let normMY = 0.5;
    let prevScrollVal = clamp(progressRef.current, 0, 1) * Math.max(1, screens.length - 1);
    let smoothVel = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const handleResize = () => {
      if (disposed || !host) return;
      currentW = Math.max(1, host.clientWidth);
      currentH = Math.max(1, host.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, currentW < 768 ? 1.35 : 1.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(currentW, currentH, false);
      camera.aspect = currentW / currentH;
      camera.updateProjectionMatrix();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reduceMotion) return;
      const rect = canvas.getBoundingClientRect();
      const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const ny = clamp(1 - (e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      normMX = nx;
      normMY = ny;
      targetPX = nx * 2 - 1;
      targetPY = ny * 2 - 1;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !isVisible) return;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!reduceMotion) elapsed += dt;

      smoothPX = lerp(smoothPX, targetPX, 1 - Math.exp(-5 * dt));
      smoothPY = lerp(smoothPY, targetPY, 1 - Math.exp(-5 * dt));

      const rawProg = clamp(progressRef.current, 0, 1);
      const scrollVal = rawProg * Math.max(1, screens.length - 1);
      const instVel = clamp((scrollVal - prevScrollVal) / Math.max(dt, 0.008) * 0.14, -1.2, 1.2);
      prevScrollVal = scrollVal;
      smoothVel = lerp(smoothVel, instVel, 1 - Math.exp(-10 * dt));

      const isDesktop = window.innerWidth >= 1024;
      const padX = 64; // matches Home.tsx lg:px-16
      const gapX = 32; // matches Home.tsx lg:gap-8
      const leftColPx = Math.max(240, (currentW - padX * 2 - gapX) / 2);
      const leftColCenterPx = padX + leftColPx / 2;
      const visibleHalfH = 7.6 * Math.tan((42 * Math.PI) / 360);
      const visibleHalfW = visibleHalfH * (currentW / Math.max(1, currentH));
      const leftColWorldW = (leftColPx / Math.max(1, currentW)) * (visibleHalfW * 2);
      const maxCardW = leftColWorldW * 0.84;
      const maxCardH = visibleHalfH * 2 * 0.48;
      const focalScale = isDesktop
        ? clamp(Math.min(maxCardW / 4.5, maxCardH / 2.8), 0.56, 0.9)
        : 0.72;
      const targetNdcX = (leftColCenterPx / Math.max(1, currentW)) * 2 - 1;
      // Account for top heading + bottom rail so card sits vertically centered inside the PROYEKSI 3D frame
      const targetNdcY = -clamp(38 / Math.max(1, currentH), 0.035, 0.075);
      const focalX = isDesktop ? targetNdcX * visibleHalfW : 0;
      const focalY = isDesktop ? targetNdcY * visibleHalfH : 0;

      camera.position.x = smoothPX * (isDesktop ? 0.08 : 0.03);
      camera.position.y = smoothPY * (isDesktop ? 0.05 : 0.02);
      camera.lookAt(0, 0, 0);

      bgUniforms.uTime.value = elapsed;
      bgUniforms.uProgress.value = rawProg;
      bgUniforms.uMouse.value.set(normMX, normMY);

      floorUniforms.uTime.value = elapsed;
      floorUniforms.uProgress.value = scrollVal;

      for (let i = 0; i < sparkCount; i++) {
        const s = sparkSeeds[i];
        const z = ((s.zBase + scrollVal * 2.4 + elapsed * s.speed) % 18) - 14;
        dummy.position.set(s.x + smoothPX * 0.1, s.y + Math.sin(elapsed + i) * 0.14, z);
        dummy.scale.setScalar(s.scale * (0.7 + 0.3 * Math.sin(elapsed * 2 + i)));
        dummy.updateMatrix();
        sparkInst.setMatrixAt(i, dummy.matrix);
      }
      sparkInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < screens.length; i++) {
        const scr = screens[i];
        scr.mesh.visible = isDesktop;
        if (!isDesktop) continue;
        const delta = i - scrollVal;
        const absD = Math.abs(delta);
        const focus = clamp(1 - smoothstep(0.18, 0.95, absD), 0, 1);

        scr.mesh.position.set(
          focalX + delta * (1.85 * focalScale),
          focalY - delta * (1.55 * focalScale) + Math.sin(elapsed * 0.9 + i) * 0.03 * focus,
          -absD * 2.55 - delta * delta * 0.38
        );
        scr.mesh.rotation.set(
          -0.035 + delta * 0.07 - smoothPY * 0.03 * focus,
          0.11 - delta * 0.30 + smoothPX * 0.045 * focus,
          delta * -0.045
        );
        scr.mesh.scale.setScalar(focalScale * (1 - Math.min(0.32, absD * 0.12)));

        scr.uniforms.uTime.value = elapsed;
        scr.uniforms.uFocus.value = focus;
        scr.uniforms.uScrollVel.value = smoothVel;
        scr.uniforms.uMouse.value.set(normMX, normMY);
      }

      renderer.render(scene, camera);
      if (!reduceMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    function smoothstep(e0: number, e1: number, x: number): number {
      const t = clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      cancelAnimationFrame(rafId);
      setFallback(true);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(host);

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting);
        if (!isVisible && rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        } else if (isVisible && !rafId && !disposed) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.01 }
    );
    io.observe(host);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("webglcontextlost", onContextLost);

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      bgQuadGeo.dispose();
      bgMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      screenGeo.dispose();
      screens.forEach((s) => s.mat.dispose());
      loadedTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, []);

  if (fallback) {
    return (
      <div ref={hostRef} className={`relative h-full w-full ${className}`.trim()}>
        <HelloWorldMeshCanvas className="h-full w-full" />
      </div>
    );
  }

  return (
    <div ref={hostRef} className={`relative h-full w-full overflow-hidden ${className}`.trim()}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </div>
  );
});
