import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

export interface HelloWorldInteractiveWordmarkProps {
  text?: string;
  className?: string;
}

const INK_BASE = [17, 25, 24] as const; // #111918
const TEAL_MID = [19, 111, 99] as const; // #136F63
const AQUA_PEAK = [33, 148, 132] as const; // #219484

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function mixWordmarkColor(t: number): string {
  const u = clamp(t, 0, 1);
  if (u <= 0.65) {
    const p = u / 0.65;
    const r = Math.round(INK_BASE[0] + (TEAL_MID[0] - INK_BASE[0]) * p);
    const g = Math.round(INK_BASE[1] + (TEAL_MID[1] - INK_BASE[1]) * p);
    const b = Math.round(INK_BASE[2] + (TEAL_MID[2] - INK_BASE[2]) * p);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const p = (u - 0.65) / 0.35;
  const r = Math.round(TEAL_MID[0] + (AQUA_PEAK[0] - TEAL_MID[0]) * p);
  const g = Math.round(TEAL_MID[1] + (AQUA_PEAK[1] - TEAL_MID[1]) * p);
  const b = Math.round(TEAL_MID[2] + (AQUA_PEAK[2] - TEAL_MID[2]) * p);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * HiDPI native-vector interactive footer wordmark with 2nd-order spring-damper physics,
 * pointer velocity tilt, click/tap radiating ripple wave, and aquatic meniscus underline.
 */
export function HelloWorldInteractiveWordmark({
  text = "BANYUWENING",
  className = "",
}: HelloWorldInteractiveWordmarkProps) {
  const shouldReduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const meniscusBarRef = useRef<HTMLSpanElement>(null);

  const chars = Array.from(text);

  useEffect(() => {
    const el = rootRef.current;
    const row = rowRef.current;
    if (!el || !row || shouldReduceMotion) return undefined;

    const count = chars.length;
    const pos = new Float64Array(count);
    const vel = new Float64Array(count);
    const relCx = new Float64Array(count);
    const relCy = new Float64Array(count);

    let rootW = Math.max(1, el.clientWidth);
    let rowH = Math.max(1, row.clientHeight);
    let mx = -1e4;
    let my = -1e4;
    let prevMx = 0;
    let smoothVx = 0;
    let over = false;
    let isCoarse = false;
    let pulseOriginIdx = -1;
    let pulseStartMs = 0;
    let rafId = 0;
    let lastTime = performance.now();

    const measure = () => {
      const rootRect = el.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      rootW = Math.max(1, rootRect.width);
      rowH = Math.max(1, rowRect.height);
      for (let i = 0; i < count; i++) {
        const span = charRefs.current[i];
        if (!span) continue;
        const r = span.getBoundingClientRect();
        relCx[i] = r.left - rootRect.left + r.width / 2;
        relCy[i] = r.top - rootRect.top + r.height / 2;
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);

    const springStiffness = 220;
    const springDamping = 21;

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      let localMx = -1e4;
      let localMy = -1e4;
      if (over && !isCoarse) {
        const rootRect = el.getBoundingClientRect();
        localMx = mx - rootRect.left;
        localMy = my - rootRect.top;
        const instVx = clamp((mx - prevMx) / Math.max(dt, 0.008) / 1600, -1, 1);
        prevMx = mx;
        smoothVx += (instVx - smoothVx) * Math.min(1, dt * 12);
      } else {
        smoothVx += (0 - smoothVx) * Math.min(1, dt * 8);
      }

      const radius = Math.max(130, rootW * 0.18);
      const maxLiftPx = Math.min(18, rowH * 0.13);
      let pulseAgeSec = -1;
      if (pulseOriginIdx >= 0) {
        pulseAgeSec = (now - pulseStartMs) / 1000;
        if (pulseAgeSec > 1.35) {
          pulseOriginIdx = -1;
          pulseAgeSec = -1;
        }
      }

      let activeMotion = pulseOriginIdx >= 0 || Math.abs(smoothVx) > 0.01;
      let peakActive = 0;
      let weightedXSum = 0;
      let weightTotal = 0;

      for (let i = 0; i < count; i++) {
        const span = charRefs.current[i];
        if (!span) continue;

        let target = 0;
        if (over && !isCoarse) {
          const dist = Math.hypot(relCx[i] - localMx, (relCy[i] - localMy) * 0.65);
          target = Math.exp(-(dist * dist) / (radius * radius));
        }

        if (pulseOriginIdx >= 0 && pulseAgeSec >= 0) {
          const hopDist = Math.abs(i - pulseOriginIdx);
          const waveFront = pulseAgeSec * 11.5;
          const phase = waveFront - hopDist;
          if (phase > 0 && phase < Math.PI * 1.4) {
            const bell = Math.sin(phase) * Math.exp(-hopDist * 0.18) * Math.exp(-pulseAgeSec * 1.65);
            target = Math.max(target, clamp(bell * 0.95, 0, 1));
          }
        }

        const force = (target - pos[i]) * springStiffness - vel[i] * springDamping;
        vel[i] += force * dt;
        pos[i] += vel[i] * dt;

        const active = clamp(pos[i], -0.15, 1.2);
        const tiltDeg = clamp(smoothVx * active * 4.5, -4.5, 4.5);

        if (
          Math.abs(target - pos[i]) > 0.002 ||
          Math.abs(pos[i]) > 0.002 ||
          Math.abs(vel[i]) > 0.002 ||
          Math.abs(tiltDeg) > 0.02
        ) {
          activeMotion = true;
        }

        const clampedWeight = clamp(active, 0, 1);
        if (clampedWeight > peakActive) peakActive = clampedWeight;
        if (clampedWeight > 0.02) {
          weightedXSum += relCx[i] * clampedWeight;
          weightTotal += clampedWeight;
        }

        if (
          Math.abs(active) < 0.001 &&
          Math.abs(vel[i]) < 0.001 &&
          Math.abs(tiltDeg) < 0.02
        ) {
          if (span.style.transform !== "") span.style.transform = "";
          if (span.style.color !== "") span.style.color = "";
          if (span.style.textShadow !== "") span.style.textShadow = "";
        } else {
          const liftPx = active * maxLiftPx;
          const sy = 1 + active * 0.17;
          const sx = 1 + active * 0.018;
          span.style.transform = `translate3d(0, ${(-liftPx).toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1) skewX(${tiltDeg.toFixed(2)}deg)`;
          span.style.transformOrigin = "50% 88%";
          span.style.color = mixWordmarkColor(clampedWeight);
          const shadowAlpha = (clampedWeight * 0.24).toFixed(3);
          span.style.textShadow = `0 6px 18px rgba(19, 111, 99, ${shadowAlpha})`;
        }
      }

      const bar = meniscusBarRef.current;
      if (bar) {
        if (peakActive < 0.01 || weightTotal <= 0) {
          bar.style.opacity = "0";
        } else {
          const centerX = weightedXSum / weightTotal;
          const barW = clamp(rootW * (0.14 + peakActive * 0.12), 56, rootW * 0.36);
          const leftPx = clamp(centerX - barW / 2, 0, Math.max(0, rootW - barW));
          const scaleRatio = clamp(barW / rootW, 0.04, 1);
          bar.style.opacity = clamp(peakActive * 1.1, 0, 1).toFixed(3);
          bar.style.transform = `translate3d(${leftPx.toFixed(1)}px, 0, 0) scaleX(${scaleRatio.toFixed(4)})`;
        }
      }

      if (over || activeMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const kick = () => {
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        isCoarse = true;
        return;
      }
      isCoarse = false;
      if (!over) prevMx = e.clientX;
      mx = e.clientX;
      my = e.clientY;
      over = true;
      kick();
    };

    const onLeave = () => {
      over = false;
      kick();
    };

    const onTriggerPulse = (e: PointerEvent) => {
      const rootRect = el.getBoundingClientRect();
      const clickX = e.clientX - rootRect.left;
      let nearestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < count; i++) {
        const d = Math.abs(relCx[i] - clickX);
        if (d < bestDist) {
          bestDist = d;
          nearestIdx = i;
        }
      }
      pulseOriginIdx = nearestIdx;
      pulseStartMs = performance.now();
      kick();
    };

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerenter", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave, { passive: true });
    el.addEventListener("pointerdown", onTriggerPulse, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerenter", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerdown", onTriggerPulse);
    };
  }, [chars.length, shouldReduceMotion]);

  return (
    <div
      ref={rootRef}
      aria-label={text}
      className={`relative w-full select-none pt-5 sm:pt-8 md:pt-10 pb-2.5 overflow-visible ${className}`.trim()}
    >
      <div
        ref={rowRef}
        className="w-full flex items-baseline justify-between font-bold tracking-[-0.04em] text-[#111918] leading-[0.94] antialiased"
        style={{
          fontSize: "clamp(2.2rem, 10.6vw, 9.6rem)",
          textRendering: "geometricPrecision",
        }}
      >
        {chars.map((char, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            ref={(el) => {
              charRefs.current[idx] = el;
            }}
            style={{ display: "inline-block" }}
          >
            {char}
          </span>
        ))}
      </div>

      {/* Reactive aquatic meniscus underline */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative mt-2 h-[2px] w-full overflow-hidden rounded-full bg-[#111918]/8"
      >
        <span
          ref={meniscusBarRef}
          className="block h-full w-full origin-left rounded-full bg-gradient-to-r from-[#136F63] via-[#219484] to-[#8CC2BA] opacity-0 will-change-transform"
        />
      </div>
    </div>
  );
}
