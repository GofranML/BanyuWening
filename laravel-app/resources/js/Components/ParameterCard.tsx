import { Sparkline } from "./Sparkline";
import { StatusBadge } from "./StatusBadge";

interface ParameterGaugeSpec {
  min: number;
  max: number;
  safeMin: number;
  safeMax: number;
  idealLabel: string;
}

interface ParameterCardProps {
  label: string;
  value: number | string | null;
  unit: string;
  status: "normal" | "waspada" | "bahaya";
  statusLabel: string;
  sparklineData: number[];
  gauge?: ParameterGaugeSpec;
}

function getFractionDigits(label: string): number {
  const lower = label.toLowerCase();
  if (lower.includes("ph")) return 2;
  if (lower.includes("suhu") || lower.includes("kekeruhan")) return 1;
  return 0;
}

export function ParameterCard({
  label,
  value,
  unit,
  status,
  statusLabel,
  sparklineData,
  gauge,
}: ParameterCardProps) {
  const badgeLevel = status === "normal" ? "aman" : status;
  const isNumberValue = typeof value === "number" && !isNaN(value);
  const digits = getFractionDigits(label);

  const gaugeSpan = gauge ? Math.max(1e-6, gauge.max - gauge.min) : 1;
  const safeLeftPct = gauge
    ? Math.max(0, Math.min(100, ((gauge.safeMin - gauge.min) / gaugeSpan) * 100))
    : 0;
  const safeWidthPct = gauge
    ? Math.max(0, Math.min(100 - safeLeftPct, ((gauge.safeMax - gauge.safeMin) / gaugeSpan) * 100))
    : 0;
  const markerPct =
    gauge && isNumberValue
      ? Math.max(2, Math.min(98, ((value - gauge.min) / gaugeSpan) * 100))
      : 0;
  const markerBg =
    status === "normal" ? "bg-aman" : status === "waspada" ? "bg-waspada" : "bg-bahaya";

  return (
    <div className="bg-surface border border-line rounded-xl p-4 sm:p-5 flex flex-col justify-between h-full overflow-hidden">
      <div className="min-w-0">
        <div className="text-[12.5px] sm:text-[13px] leading-[18px] font-medium text-muted mb-1.5 truncate" title={label}>
          {label}
        </div>

        {isNumberValue ? (
          <>
            <div className="flex items-baseline gap-1 sm:gap-1.5 mb-2.5">
              <span className="text-[26px] sm:text-[32px] md:text-[36px] leading-[1.1] font-semibold tnum text-ink">
                {new Intl.NumberFormat("id-ID", {
                  minimumFractionDigits: digits,
                  maximumFractionDigits: digits,
                }).format(value)}
              </span>
              {unit && (
                <span className="text-[13px] sm:text-[14px] leading-[20px] font-medium text-muted">
                  {unit}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between mb-3">
              <StatusBadge level={badgeLevel}>{statusLabel}</StatusBadge>
            </div>

            {gauge && (
              <div className="mb-3 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-surface-2 relative" aria-hidden="true">
                  <div
                    className="absolute top-0 bottom-0 rounded-full bg-aman/30"
                    style={{ left: `${safeLeftPct}%`, width: `${safeWidthPct}%` }}
                  />
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-surface ${markerBg}`}
                    style={{ left: `${markerPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-muted">{gauge.idealLabel}</div>
              </div>
            )}
          </>
        ) : (
          <div className="py-2 sm:py-2.5">
            <span className="text-[26px] sm:text-[32px] md:text-[36px] leading-[1.1] font-semibold text-muted">-</span>
            <div className="text-[11.5px] sm:text-[12px] text-muted mt-1">Belum ada data</div>
          </div>
        )}
      </div>

      <div className="pt-2.5 border-t border-line/60 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted font-medium truncate">
          <span className="sm:hidden">6 Jam</span>
          <span className="hidden sm:inline">Tren 6 Jam</span>
        </span>
        <div className="shrink-0">
          <Sparkline
            data={sparklineData}
            status={status}
            width={80}
            height={24}
          />
        </div>
      </div>
    </div>
  );
}
