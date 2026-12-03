import { memo, useEffect, useRef } from "react";

/**
 * Hydro-Optic Sonar Caliper Reticle Cursor calibrated for BanyuWening interactive 3D canvases:
 * - Strictly scoped to Hero Stage 01 ([data-cursor="explore"]) and Core Hub 3D ([data-cursor="drag-3d"]).
 * - Layer 1: Crisp 1:1 focal diamond locked directly to pointer.
 * - Layer 2: Rotating vector sonar caliper arcs (Embun #8CC2BA + champagne-brass #D6C39A compass ticks).
 * - Layer 3: Offset native-sharp micro-telemetry badge (zero CSS scale blur, never overlaps the center dot).
 * - Layer 4: Subtle water-droplet sonar pulse on pointerdown.
 */
export const PrecisionCursor = memo(function PrecisionCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const chevronGroupRef = useRef<SVGGElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const tagTextRef = useRef<HTMLSpanElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const finePointer = window.matchMedia?.("(pointer: fine)").matches;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return undefined;

    const dotEl = dotRef.current;
    const ringWrapEl = ringWrapRef.current;
    const svgEl = svgRef.current;
    const chevronEl = chevronGroupRef.current;
    const tagEl = tagRef.current;
    const tagTextEl = tagTextRef.current;
    const rippleEl = rippleRef.current;
    if (!dotEl || !ringWrapEl || !svgEl || !chevronEl || !tagEl || !tagTextEl || !rippleEl) {
      return undefined;
    }

    let targetX = -160;
    let targetY = -160;
    let ringX = -160;
    let ringY = -160;
    let tagX = -160;
    let tagY = -160;
    let angleDeg = 0;
    let velocityBoost = 0;
    let visible = false;
    let mode: "" | "explore" | "drag-3d" = "";
    let rafId = 0;
    let lastTime = performance.now();

    const updateMode = (target: EventTarget | null) => {
      if (!(target instanceof Element)) {
        visible = false;
        mode = "";
        return;
      }

      // Yield cleanly to native clickable controls
      if (target.closest("a, button, [role='button'], [role='tab'], input, select")) {
        visible = false;
        return;
      }

      const host = target.closest("[data-cursor]");
      const attr = host?.getAttribute("data-cursor");

      if (attr === "drag-3d") {
        visible = true;
        if (mode !== "drag-3d") {
          mode = "drag-3d";
          tagTextEl.textContent = "SERET 360°";
          chevronEl.style.opacity = "0.92";
          ringWrapEl.dataset.mode = "drag-3d";
        }
        return;
      }

      if (attr === "explore") {
        visible = true;
        if (mode !== "explore") {
          mode = "explore";
          tagTextEl.textContent = "";
          chevronEl.style.opacity = "0";
          ringWrapEl.dataset.mode = "explore";
        }
        return;
      }

      visible = false;
      mode = "";
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ringX += (targetX - ringX) * 0.18;
      ringY += (targetY - ringY) * 0.18;
      tagX += (targetX - tagX) * 0.14;
      tagY += (targetY - tagY) * 0.14;

      velocityBoost *= Math.exp(-7 * dt);
      angleDeg = (angleDeg + (24 + velocityBoost * 220) * dt) % 360;

      const op = visible ? "1" : "0";
      dotEl.style.opacity = op;
      ringWrapEl.style.opacity = visible ? "0.95" : "0";
      tagEl.style.opacity = visible && mode === "drag-3d" ? "1" : "0";

      dotEl.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%) rotate(45deg)`;
      ringWrapEl.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%)`;
      svgEl.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
      tagEl.style.transform = `translate3d(${(tagX + 24).toFixed(1)}px, ${(tagY + 18).toFixed(1)}px, 0)`;

      if (visible) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const ensureLoop = () => {
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const dx = e.clientX - targetX;
      const dy = e.clientY - targetY;
      targetX = e.clientX;
      targetY = e.clientY;
      velocityBoost = Math.min(1.8, Math.hypot(dx, dy) * 0.025);

      const wasVisible = visible;
      updateMode(e.target);

      if (visible && !wasVisible) {
        ringX = targetX;
        ringY = targetY;
        tagX = targetX;
        tagY = targetY;
      }

      if (visible || wasVisible) {
        ensureLoop();
      }
    };

    const onScrollSync = () => {
      if (targetX < 0 || targetY < 0) return;
      const el = document.elementFromPoint(targetX, targetY);
      const wasVisible = visible;
      updateMode(el);
      if (visible !== wasVisible) {
        if (visible) {
          ringX = targetX;
          ringY = targetY;
          tagX = targetX;
          tagY = targetY;
        }
        ensureLoop();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if ((e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") || !visible) return;
      rippleEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      rippleEl.animate(
        [
          { opacity: 0.85, transform: `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(0.35)` },
          { opacity: 0, transform: `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(2.15)` },
        ],
        { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
      );
    };

    const onPointerLeave = () => {
      visible = false;
      dotEl.style.opacity = "0";
      ringWrapEl.style.opacity = "0";
      tagEl.style.opacity = "0";
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("scroll", onScrollSync, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScrollSync);
      document.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] hidden lg:block">
      {/* Layer 1: Razor-sharp 1:1 Focal Diamond */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 w-[6px] h-[6px] bg-[#F2EFE7] border border-[#0F2321]/75 shadow-[0_0_10px_rgba(140,194,186,0.65)] transition-opacity duration-150"
        style={{ opacity: 0, willChange: "transform, opacity" }}
      />

      {/* Layer 2: Rotating Vector Hydro-Sonar Caliper Arcs */}
      <div
        ref={ringWrapRef}
        className="fixed top-0 left-0 w-[44px] h-[44px] transition-opacity duration-200"
        style={{ opacity: 0, willChange: "transform, opacity" }}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 44 44"
          width={44}
          height={44}
          className="block overflow-visible"
          style={{ willChange: "transform" }}
        >
          {/* Dark optical backing strokes so reticle stays razor-sharp over both bright Kapur sky and dark portal */}
          <path
            d="M 22 4 A 18 18 0 0 1 39.2 16.5"
            fill="none"
            stroke="#0F2321"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeOpacity="0.55"
          />
          <path
            d="M 22 40 A 18 18 0 0 1 4.8 27.5"
            fill="none"
            stroke="#0F2321"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeOpacity="0.55"
          />
          {/* Twin opposing hydro-caliper arcs (#8CC2BA Embun) */}
          <path
            d="M 22 4 A 18 18 0 0 1 39.2 16.5"
            fill="none"
            stroke="#8CC2BA"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeOpacity="0.96"
          />
          <path
            d="M 22 40 A 18 18 0 0 1 4.8 27.5"
            fill="none"
            stroke="#8CC2BA"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeOpacity="0.96"
          />
          {/* Subtle inner broken horizon ring */}
          <circle
            cx="22"
            cy="22"
            r="13.5"
            fill="none"
            stroke="#F2EFE7"
            strokeWidth="0.7"
            strokeDasharray="2 5"
            strokeOpacity="0.44"
          />
          {/* Dark backing + 4 Champagne-Brass compass degree ticks (#D6C39A) */}
          <line x1="22" y1="1.5" x2="22" y2="5" stroke="#0F2321" strokeWidth="2.6" strokeLinecap="round" strokeOpacity="0.55" />
          <line x1="22" y1="39" x2="22" y2="42.5" stroke="#0F2321" strokeWidth="2.6" strokeLinecap="round" strokeOpacity="0.55" />
          <line x1="1.5" y1="22" x2="5" y2="22" stroke="#0F2321" strokeWidth="2.6" strokeLinecap="round" strokeOpacity="0.55" />
          <line x1="39" y1="22" x2="42.5" y2="22" stroke="#0F2321" strokeWidth="2.6" strokeLinecap="round" strokeOpacity="0.55" />
          <line x1="22" y1="1.5" x2="22" y2="5" stroke="#D6C39A" strokeWidth="1.25" strokeLinecap="round" />
          <line x1="22" y1="39" x2="22" y2="42.5" stroke="#D6C39A" strokeWidth="1.25" strokeLinecap="round" />
          <line x1="1.5" y1="22" x2="5" y2="22" stroke="#D6C39A" strokeWidth="1.25" strokeLinecap="round" />
          <line x1="39" y1="22" x2="42.5" y2="22" stroke="#D6C39A" strokeWidth="1.25" strokeLinecap="round" />
          {/* 3D Orbit chevrons visible in drag-3d mode */}
          <g ref={chevronGroupRef} style={{ opacity: 0, transition: "opacity 180ms ease" }}>
            <polyline
              points="11,19 8.5,22 11,25"
              fill="none"
              stroke="#F2EFE7"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points="33,19 35.5,22 33,25"
              fill="none"
              stroke="#F2EFE7"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>

      {/* Layer 3: Offset Native-Sharp Micro-Telemetry Badge (Never overlaps dot or arcs) */}
      <div
        ref={tagRef}
        className="fixed top-0 left-0 inline-flex items-center gap-1.5 rounded-full bg-[#0F2321]/88 border border-[#8CC2BA]/35 px-2.5 py-[3px] shadow-[0_8px_20px_rgba(0,0,0,0.42)] backdrop-blur-md transition-opacity duration-200"
        style={{ opacity: 0, willChange: "transform, opacity" }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#8CC2BA]" />
        <span
          ref={tagTextRef}
          className="font-mono text-[9.5px] leading-none tracking-[0.14em] uppercase text-[#F2EFE7] font-medium whitespace-nowrap"
        />
      </div>

      {/* Layer 4: Water-Droplet Sonar Ripple on Click */}
      <div
        ref={rippleRef}
        className="fixed top-0 left-0 w-8 h-8 rounded-full border border-[#8CC2BA]"
        style={{ opacity: 0, willChange: "transform, opacity" }}
      />
    </div>
  );
});
