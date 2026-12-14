import { memo, useEffect, useState } from "react";

export interface ChapterItem {
  id: string;
  roman: string;
  label: string;
}

const CHAPTERS: ChapterItem[] = [
  { id: "top", roman: "I", label: "Awal" },
  { id: "siklus-24-jam", roman: "II", label: "Siklus 24 Jam" },
  { id: "cara-kerja", roman: "III", label: "Cara Kerja" },
  { id: "arsitektur-3d", roman: "IV", label: "Bentuk 3D" },
  { id: "paket-harga", roman: "V", label: "Paket" },
  { id: "simulator", roman: "VI", label: "Hitung Biaya" },
  { id: "faq", roman: "VII", label: "Tanya Jawab" },
];

export interface ChapterRailProps {
  onLightPaper: boolean;
}

/**
 * Persistent Roman-numeral editorial chapter rail inspired by Shopify Editions Winter '26,
 * calibrated for BanyuWening sections with automatic dark/kapur contrast inversion.
 */
export const ChapterRail = memo(function ChapterRail({ onLightPaper }: ChapterRailProps) {
  const [activeId, setActiveId] = useState<string>("top");
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    let rafId = 0;
    const detectActive = () => {
      rafId = 0;
      const probeY = window.innerHeight * 0.42;
      let current = "top";
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= probeY) {
          current = ch.id;
        }
      }
      setActiveId((prev) => (prev === current ? prev : current));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(detectActive);
      }
    };

    detectActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const handleJump = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  const isExpanded = hovered;
  const activeChapter = CHAPTERS.find((c) => c.id === activeId) ?? CHAPTERS[0];

  // Keep Hero Stage 01-03 clean (Hero already has its own bottom stage HUD)
  if (activeId === "top") return null;

  return (
    <aside
      aria-label="Navigasi bab halaman"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`hidden xl:flex fixed right-5 bottom-4 z-40 flex-col items-end gap-1.5 select-none pointer-events-auto transition-all duration-300 ${
        onLightPaper ? "text-[#14302D]" : "text-[#F2EFE7]"
      }`}
    >
      {isExpanded ? (
        <nav
          className={`flex flex-col gap-0.5 w-[166px] rounded-xl px-3 py-2.5 backdrop-blur-md border transition-colors duration-300 ${
            onLightPaper
              ? "bg-[#F3F1EC]/92 border-[#14302D]/15 shadow-sm"
              : "bg-[#0F2321]/85 border-[#8CC2BA]/22 shadow-lg"
          }`}
        >
          {CHAPTERS.map((ch) => {
            const isActive = activeId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  handleJump(ch.id);
                  setHovered(false);
                }}
                aria-current={isActive ? "location" : undefined}
                className={`group flex items-center justify-between gap-2 py-0.5 text-left text-[11px] leading-tight transition-opacity duration-200 cursor-pointer ${
                  isActive ? "opacity-100 font-semibold" : "opacity-55 hover:opacity-95"
                }`}
              >
                <span className="truncate">{ch.label}</span>
                <span
                  aria-hidden="true"
                  className={`flex-1 border-b border-dotted transition-all duration-300 ${
                    isActive
                      ? "border-current/60 opacity-100"
                      : "border-current/25 opacity-0 group-hover:opacity-60"
                  }`}
                />
                <span
                  className={`font-mono text-[9.5px] tracking-wider tnum shrink-0 ${
                    isActive
                      ? onLightPaper
                        ? "text-[#136F63]"
                        : "text-[#8CC2BA]"
                      : ""
                  }`}
                >
                  {ch.roman}
                </span>
              </button>
            );
          })}
        </nav>
      ) : (
        <button
          type="button"
          onClick={() => setHovered(true)}
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 backdrop-blur-md border text-[11px] font-medium transition-colors cursor-pointer ${
            onLightPaper
              ? "bg-[#F3F1EC]/88 border-[#14302D]/18 text-[#14302D] hover:border-[#136F63]/50 shadow-xs"
              : "bg-[#0F2321]/78 border-[#8CC2BA]/25 text-[#F2EFE7] hover:border-[#8CC2BA]/55 shadow-md"
          }`}
        >
          <span className={`font-mono text-[10px] ${onLightPaper ? "text-[#136F63]" : "text-[#8CC2BA]"}`}>
            {activeChapter.roman}
          </span>
          <span>{activeChapter.label}</span>
        </button>
      )}
    </aside>
  );
});
