import {
  BarChart3,
  TrendingUp,
  CheckCircle2,
  TriangleAlert,
  OctagonX,
  Database,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from "lucide-react";
import { getParameterStatus } from "@/lib/formatters";
import type { SensorReading } from "@/Types";

interface AnalisDetailedDataProps {
  allReadings?: SensorReading[];
}

function calcStats(arr: number[]) {
  if (arr.length === 0) return null;
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const sum = arr.reduce((acc, val) => acc + val, 0);
  const avg = sum / arr.length;
  const variance = arr.reduce((acc, val) => acc + Math.pow(val - avg, 2), 0) / arr.length;
  const std = Math.sqrt(variance);
  return { min, max, avg, std };
}

function formatNum(val: number, digits: number): string {
  return val.toFixed(digits).replace(".", ",");
}

function formatRate(rate: number | null, unit: string, digits: number): string {
  if (rate === null) return "-";
  const sign = rate > 0 ? "+" : "";
  return `${sign}${formatNum(rate, digits)} ${unit}`;
}

export function AnalisDetailedData({ allReadings = [] }: AnalisDetailedDataProps) {
  const safeReadings = allReadings || [];

  // Honest empty state when there are no readings yet (R-17, R-27, R-38)
  if (safeReadings.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-display font-semibold text-ink leading-tight">
            Analisis Data Kualitas Air
          </h1>
          <p className="text-[13.5px] text-muted mt-1 max-w-2xl">
            Ringkasan statistik, kecepatan perubahan air per jam, dan perbandingan standar budidaya lele.
          </p>
        </div>

        <div className="p-6 sm:p-8 bg-surface border border-line rounded-2xl flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[17px] font-semibold text-ink">
              Belum Ada Data untuk Dianalisis
            </h2>
            <p className="text-[13.5px] text-muted leading-relaxed max-w-xl">
              Tabel statistik, laju perubahan air per jam, dan pemeriksaan standar SNI akan terisi otomatis setelah alat di kolam mengirimkan bacaan sensor.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const phValues = safeReadings.map((r) => r.ph).filter((v): v is number => v !== null);
  const tempValues = safeReadings.map((r) => r.temperature_c).filter((v): v is number => v !== null);
  const tdsValues = safeReadings.map((r) => r.tds_ppm).filter((v): v is number => v !== null);
  const turbValues = safeReadings.map((r) => r.turbidity_ntu).filter((v): v is number => v !== null);

  const phStats = calcStats(phValues);
  const tempStats = calcStats(tempValues);
  const tdsStats = calcStats(tdsValues);
  const turbStats = calcStats(turbValues);

  const latest = safeReadings[safeReadings.length - 1];
  const latestStatus = getParameterStatus(latest);

  // Compute real ~1-hour slope from actual readings
  const computeHourlySlope = (getter: (r: SensorReading) => number | null): number | null => {
    if (safeReadings.length < 2) return null;
    const latestTime = new Date(latest.ts).getTime();
    const latestVal = getter(latest);
    if (latestVal === null || Number.isNaN(latestTime)) return null;

    const targetTime = latestTime - 3600_000;
    let base: SensorReading | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < safeReadings.length - 1; i++) {
      const r = safeReadings[i];
      if (getter(r) === null) continue;
      const t = new Date(r.ts).getTime();
      if (Number.isNaN(t)) continue;
      const dist = Math.abs(t - targetTime);
      if (dist < bestDist) {
        bestDist = dist;
        base = r;
      }
    }
    if (!base) return null;
    const baseTime = new Date(base.ts).getTime();
    const hoursDiff = (latestTime - baseTime) / 3600_000;
    if (hoursDiff < 5 / 60) return null;
    const baseVal = getter(base);
    if (baseVal === null) return null;
    return (latestVal - baseVal) / hoursDiff;
  };

  const phSlope = computeHourlySlope((r) => r.ph);
  const tempSlope = computeHourlySlope((r) => r.temperature_c);
  const tdsSlope = computeHourlySlope((r) => r.tds_ppm);
  const turbSlope = computeHourlySlope((r) => r.turbidity_ntu);

  const statusBadgeText = (st: "normal" | "waspada" | "bahaya") => {
    if (st === "normal") return { label: "Ideal", cls: "text-aman-text", Icon: CheckCircle2 };
    if (st === "waspada") return { label: "Mendekati Batas", cls: "text-waspada-text", Icon: TriangleAlert };
    return { label: "Di Luar Batas", cls: "text-bahaya-text", Icon: OctagonX };
  };

  const phBadge = statusBadgeText(latestStatus.ph);
  const tempBadge = statusBadgeText(latestStatus.temperature_c);
  const tdsBadge = statusBadgeText(latestStatus.tds_ppm);
  const turbBadge = statusBadgeText(latestStatus.turbidity_ntu);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-display font-semibold text-ink leading-tight">
          Analisis Data Kualitas Air
        </h1>
        <p className="text-[13.5px] text-muted mt-1 max-w-3xl">
          Ringkasan angka rata-rata, kecepatan perubahan air per jam, dan kesesuaian terhadap standar budidaya ikan lele (SNI).
        </p>
      </div>

      {/* 1. Ringkasan Statistik Deskriptif */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-brand" aria-hidden="true" />
            <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
              1. Ringkasan Data ({safeReadings.length} Pembacaan Terakhir)
            </h2>
          </div>
          <span className="text-[12px] text-muted">Data aktual kolam</span>
        </div>

        <div className="overflow-x-auto text-[13px]">
          <table className="w-full text-left border border-line rounded-xl overflow-hidden">
            <thead className="bg-surface-2 text-ink font-semibold">
              <tr>
                <th className="p-3 border-b border-line">Ukuran Air</th>
                <th className="p-3 border-b border-line">Rata-Rata</th>
                <th className="p-3 border-b border-line">Terendah</th>
                <th className="p-3 border-b border-line">Tertinggi</th>
                <th className="p-3 border-b border-line">Simpangan (σ)</th>
                <th className="p-3 border-b border-line">Kondisi Terbaru</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-muted">
              <tr>
                <td className="p-3 font-medium text-ink">Keasaman (pH)</td>
                <td className="p-3 font-semibold text-ink tnum">{phStats ? formatNum(phStats.avg, 2) : "-"}</td>
                <td className="p-3 tnum">{phStats ? formatNum(phStats.min, 2) : "-"}</td>
                <td className="p-3 tnum">{phStats ? formatNum(phStats.max, 2) : "-"}</td>
                <td className="p-3 font-mono text-[12px] tnum">{phStats ? `±${formatNum(phStats.std, 3)}` : "-"}</td>
                <td className={`p-3 font-medium ${phBadge.cls}`}>
                  <span className="inline-flex items-center gap-1.5">
                    <phBadge.Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{phBadge.label}</span>
                  </span>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-ink">Suhu Air (°C)</td>
                <td className="p-3 font-semibold text-ink tnum">{tempStats ? `${formatNum(tempStats.avg, 1)} °C` : "-"}</td>
                <td className="p-3 tnum">{tempStats ? `${formatNum(tempStats.min, 1)} °C` : "-"}</td>
                <td className="p-3 tnum">{tempStats ? `${formatNum(tempStats.max, 1)} °C` : "-"}</td>
                <td className="p-3 font-mono text-[12px] tnum">{tempStats ? `±${formatNum(tempStats.std, 2)}` : "-"}</td>
                <td className={`p-3 font-medium ${tempBadge.cls}`}>
                  <span className="inline-flex items-center gap-1.5">
                    <tempBadge.Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{tempBadge.label}</span>
                  </span>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-ink">Kepekatan Air (TDS)</td>
                <td className="p-3 font-semibold text-ink tnum">{tdsStats ? `${Math.round(tdsStats.avg)} ppm` : "-"}</td>
                <td className="p-3 tnum">{tdsStats ? `${Math.round(tdsStats.min)} ppm` : "-"}</td>
                <td className="p-3 tnum">{tdsStats ? `${Math.round(tdsStats.max)} ppm` : "-"}</td>
                <td className="p-3 font-mono text-[12px] tnum">{tdsStats ? `±${formatNum(tdsStats.std, 1)}` : "-"}</td>
                <td className={`p-3 font-medium ${tdsBadge.cls}`}>
                  <span className="inline-flex items-center gap-1.5">
                    <tdsBadge.Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{tdsBadge.label}</span>
                  </span>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-ink">Kekeruhan (NTU)</td>
                <td className="p-3 font-semibold text-ink tnum">{turbStats ? `${formatNum(turbStats.avg, 1)} NTU` : "-"}</td>
                <td className="p-3 tnum">{turbStats ? `${formatNum(turbStats.min, 1)} NTU` : "-"}</td>
                <td className="p-3 tnum">{turbStats ? `${formatNum(turbStats.max, 1)} NTU` : "-"}</td>
                <td className="p-3 font-mono text-[12px] tnum">{turbStats ? `±${formatNum(turbStats.std, 1)}` : "-"}</td>
                <td className={`p-3 font-medium ${turbBadge.cls}`}>
                  <span className="inline-flex items-center gap-1.5">
                    <turbBadge.Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{turbBadge.label}</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Laju Perubahan Per Jam */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-line">
          <TrendingUp className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            2. Kecepatan Perubahan Air (1 Jam Terakhir)
          </h2>
        </div>

        <p className="text-[13px] text-muted leading-relaxed">
          Perubahan mendadak sering lebih berisiko bagi ikan dibanding angka sesaat. Misalnya, pH yang turun cepat dalam 30 menit lebih membuat lele stres dibanding pH 6,7 yang stabil.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="text-[12px] text-muted mb-1">Perubahan pH</div>
            <div className="text-[22px] font-bold text-ink tnum">
              {formatRate(phSlope, "/ jam", 2)}
            </div>
            <div className="text-[11.5px] text-muted mt-1.5 flex items-center gap-1">
              <Minus className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{phSlope === null ? "Butuh rentang data ≥ 5 menit" : Math.abs(phSlope) < 0.2 ? "Perubahan wajar" : "Perubahan cukup cepat"}</span>
            </div>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="text-[12px] text-muted mb-1">Perubahan Suhu</div>
            <div className="text-[22px] font-bold text-ink tnum">
              {formatRate(tempSlope, "°C / jam", 2)}
            </div>
            <div className="text-[11.5px] text-muted mt-1.5 flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{tempSlope === null ? "Butuh rentang data ≥ 5 menit" : Math.abs(tempSlope) < 1.0 ? "Perubahan wajar" : "Perubahan cukup cepat"}</span>
            </div>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="text-[12px] text-muted mb-1">Perubahan Kepekatan (TDS)</div>
            <div className="text-[22px] font-bold text-ink tnum">
              {formatRate(tdsSlope, "ppm / jam", 1)}
            </div>
            <div className="text-[11.5px] text-muted mt-1.5 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{tdsSlope === null ? "Butuh rentang data ≥ 5 menit" : Math.abs(tdsSlope) < 25 ? "Perubahan wajar" : "Perubahan cukup cepat"}</span>
            </div>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="text-[12px] text-muted mb-1">Perubahan Kekeruhan</div>
            <div className="text-[22px] font-bold text-ink tnum">
              {formatRate(turbSlope, "NTU / jam", 1)}
            </div>
            <div className="text-[11.5px] text-muted mt-1.5 flex items-center gap-1">
              <ArrowDownRight className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{turbSlope === null ? "Butuh rentang data ≥ 5 menit" : Math.abs(turbSlope) < 15 ? "Perubahan wajar" : "Perubahan cukup cepat"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Perbandingan Standar Mutu SNI */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-line">
          <CheckCircle2 className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            3. Perbandingan Standar Budidaya Lele (SNI 01-6484.3-2000)
          </h2>
        </div>

        <div className="overflow-x-auto text-[13px]">
          <table className="w-full text-left border border-line rounded-xl overflow-hidden">
            <thead className="bg-surface-2 text-ink font-semibold">
              <tr>
                <th className="p-3 border-b border-line">Ukuran Air</th>
                <th className="p-3 border-b border-line">Batas Aman SNI</th>
                <th className="p-3 border-b border-line">Bacaan Terbaru</th>
                <th className="p-3 border-b border-line">Artinya Bagi Ikan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-muted">
              <tr>
                <td className="p-3 font-medium text-ink">pH Air Kolam</td>
                <td className="p-3 font-semibold text-ink">6,50 – 8,50</td>
                <td className={`p-3 font-bold tnum ${phBadge.cls}`}>
                  {latest.ph !== null ? `${formatNum(latest.ph, 2)} (${phBadge.label})` : "-"}
                </td>
                <td className="p-3">Menjaga insang ikan tetap sehat dan tidak iritasi.</td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-ink">Suhu Air</td>
                <td className="p-3 font-semibold text-ink">25,0 – 30,0 °C (batas 32 °C)</td>
                <td className={`p-3 font-bold tnum ${tempBadge.cls}`}>
                  {latest.temperature_c !== null ? `${formatNum(latest.temperature_c, 1)} °C (${tempBadge.label})` : "-"}
                </td>
                <td className="p-3">Menjaga nafsu makan dan pencernaan lele tetap baik.</td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-ink">Kepekatan Air (TDS)</td>
                <td className="p-3 font-semibold text-ink">&lt; 1000 ppm (nyaman &lt; 600)</td>
                <td className={`p-3 font-bold tnum ${tdsBadge.cls}`}>
                  {latest.tds_ppm !== null ? `${latest.tds_ppm} ppm (${tdsBadge.label})` : "-"}
                </td>
                <td className="p-3">Menandakan kadar kotoran dan sisa pakan terlarut di kolam.</td>
              </tr>
              <tr>
                <td className="p-3 font-medium text-ink">Kekeruhan</td>
                <td className="p-3 font-semibold text-ink">&lt; 100 NTU (nyaman &lt; 80)</td>
                <td className={`p-3 font-bold tnum ${turbBadge.cls}`}>
                  {latest.turbidity_ntu !== null ? `${formatNum(latest.turbidity_ntu, 1)} NTU (${turbBadge.label})` : "-"}
                </td>
                <td className="p-3">Air terlalu keruh menandakan sisa pakan atau lumpur menumpuk.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Saran Pergantian Air */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-2.5">
        <h3 className="text-[15.5px] font-semibold text-ink">
          4. Catatan Tindak Lanjut Berdasarkan Data Terbaru
        </h3>
        <p className="text-[13px] text-muted leading-relaxed">
          {latest.tds_ppm !== null && latest.tds_ppm > 600
            ? `Kepekatan air saat ini ${latest.tds_ppm} ppm (cukup tinggi). Pertimbangkan mengganti sebagian air kolam (20–30%) dan mengurangi pakan sementara.`
            : latest.tds_ppm !== null
            ? `Kepekatan air saat ini ${latest.tds_ppm} ppm masih dalam batas nyaman. Kolam belum perlu kuras besar, cukup tambah air baru bila susut karena penguapan.`
            : "Pantau terus perubahan pH, suhu, dan kekeruhan sebelum jadwal pakan sore."}
        </p>
      </section>
    </div>
  );
}
