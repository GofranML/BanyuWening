import type { ReactNode } from "react";
import { CircleCheck, TriangleAlert, OctagonX, WifiOff, Clock } from "lucide-react";
import type { RiskLevel } from "../Types";

interface StatusCardProps {
  level: RiskLevel | "offline" | "basi";
  title: string;
  subtitle: string;
  prediction?: {
    risk: RiskLevel;
    timeframe: string;
  };
  recommendations?: string[];
  lastUpdate?: string;
  isAdmin?: boolean;
  action?: ReactNode;
}

const icons = {
  AMAN: CircleCheck,
  WASPADA: TriangleAlert,
  BAHAYA: OctagonX,
  offline: WifiOff,
  basi: Clock,
};

function formatPlainRisk(risk: RiskLevel): string {
  if (risk === "AMAN") return "Aman";
  if (risk === "WASPADA") return "Waspada";
  return "Bahaya";
}

export function StatusCard({
  level,
  title,
  subtitle,
  prediction,
  recommendations,
  isAdmin = false,
  action,
}: StatusCardProps) {
  const Icon = icons[level];

  const bgClass =
    level === "AMAN" ? "bg-aman-bg" :
    level === "WASPADA" ? "bg-waspada-bg" :
    level === "BAHAYA" ? "bg-bahaya-bg" :
    level === "offline" ? "bg-offline-bg" :
    "bg-surface";

  const textClass =
    level === "AMAN" ? "text-aman-text" :
    level === "WASPADA" ? "text-waspada-text" :
    level === "BAHAYA" ? "text-bahaya-text" :
    level === "offline" ? "text-offline-text" :
    "text-muted";

  const iconClass =
    level === "AMAN" ? "text-aman" :
    level === "WASPADA" ? "text-waspada" :
    level === "BAHAYA" ? "text-bahaya" :
    level === "offline" ? "text-offline" :
    "text-muted";

  return (
    <div
      role="status"
      aria-live={level === "BAHAYA" ? "assertive" : "polite"}
      className={`rounded-2xl border border-line p-5 sm:p-7 ${bgClass}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
          {Icon && (
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-surface/80 border border-line/70 flex items-center justify-center shrink-0 mt-0.5">
              <Icon className={`w-5 h-5 sm:w-6 sm:h-6 ${iconClass}`} aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-[20px] sm:text-[26px] md:text-[32px] font-display font-semibold tracking-tight text-ink leading-tight">
              {title}
            </h2>
            <p className={`text-[13px] sm:text-[14px] mt-1 ${textClass}`}>
              {subtitle}
            </p>
          </div>
        </div>
        {action && <div className="shrink-0 self-start sm:self-center">{action}</div>}
      </div>

      {prediction && (
        <div className={`mt-4 pt-3.5 border-t ${level === "BAHAYA" ? "border-bahaya/20" : level === "WASPADA" ? "border-waspada/20" : "border-aman/20"}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[12.5px] sm:text-[13px]">
            <span className="text-muted">
              {isAdmin ? "Proyeksi Model ML:" : "Perkiraan 1–3 jam ke depan:"}
            </span>
            <span className="font-semibold text-ink">
              {isAdmin
                ? `Risiko ${prediction.risk} dalam ${prediction.timeframe}`
                : `${formatPlainRisk(prediction.risk)} dalam ${prediction.timeframe}`}
            </span>
          </div>
        </div>
      )}

      {level === "BAHAYA" && recommendations && recommendations.length > 0 && (
        <div className="mt-4 p-3.5 bg-surface rounded-xl border border-line text-[13px] space-y-1">
          <div className="font-semibold text-bahaya-text">Tindakan Cepat di Kolam:</div>
          <ul className="list-disc list-inside text-muted text-[12.5px] space-y-0.5">
            {recommendations.map((rec, i) => (
              <li key={i}>{rec}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
