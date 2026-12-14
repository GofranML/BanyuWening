"use client";

import { Link } from "@inertiajs/react";
import {
  CheckCircle2,
  TriangleAlert,
  OctagonX,
  Fish,
  Zap,
  Info,
} from "lucide-react";
import { getParameterStatus } from "@/lib/formatters";
import type { AeratorState, PredictionResult, SensorReading } from "@/Types";

interface PemilikProcessedDataProps {
  currentReading?: SensorReading | null;
  prediction?: PredictionResult | null;
  aeratorState?: AeratorState;
  scopeLabel?: string;
}

export function PemilikProcessedData({
  currentReading,
  prediction,
  aeratorState,
  scopeLabel,
}: PemilikProcessedDataProps) {
  // Honest standby state when no real sensor reading exists yet (R-17, R-27, R-38)
  if (!currentReading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-display font-semibold text-ink leading-tight">
            Ringkasan Pemilik Kolam
          </h1>
          <p className="text-[13.5px] text-muted mt-1 max-w-2xl">
            {scopeLabel ? `Kolam aktif: ${scopeLabel}. ` : ""}
            Ringkasan kondisi air, kesehatan ikan, dan kerja aerator akan muncul otomatis di sini.
          </p>
        </div>

        <div className="p-6 sm:p-8 bg-surface border border-line rounded-2xl space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <Fish className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[17px] font-semibold text-ink">
                Belum Ada Data Kolam Hari Ini
              </h2>
              <p className="text-[13.5px] text-muted leading-relaxed max-w-2xl">
                Alat di pinggir kolam belum mengirim bacaan pertama. Pastikan kotak kendali sudah tersambung ke listrik dan WiFi kolam menyala.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-line/70 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12.5px] text-muted">
              Ingin melihat contoh tampilan laporan saat kolam sudah aktif?
            </p>
            <Link
              href="/demo"
              className="min-h-[40px] px-4 py-2 rounded-lg border border-line bg-surface-2 hover:border-brand/50 text-[13px] font-semibold text-ink inline-flex items-center transition-colors"
            >
              Coba Mode Demo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const phVal = currentReading.ph;
  const tempVal = currentReading.temperature_c;
  const tdsVal = currentReading.tds_ppm;
  const turbVal = currentReading.turbidity_ntu;
  const paramStatus = getParameterStatus(currentReading);

  const probAmanPct = prediction ? Math.round(prediction.p_aman * 100) : null;
  const issuePenalty =
    (paramStatus.ph === "bahaya" ? 22 : paramStatus.ph === "waspada" ? 8 : 0) +
    (paramStatus.temperature_c === "bahaya" ? 20 : paramStatus.temperature_c === "waspada" ? 7 : 0) +
    (paramStatus.tds_ppm === "bahaya" ? 15 : paramStatus.tds_ppm === "waspada" ? 6 : 0) +
    (paramStatus.turbidity_ntu === "bahaya" ? 12 : paramStatus.turbidity_ntu === "waspada" ? 5 : 0) +
    (currentReading.water_level === "LOW" ? 20 : 0);

  const rawScore = probAmanPct !== null ? Math.round(probAmanPct * 0.98) : Math.max(25, 96 - issuePenalty);
  const wqiScore = Math.max(20, Math.min(99, rawScore));

  const wqiBadge =
    wqiScore >= 80
      ? { text: "Sangat Baik", cls: "bg-aman-bg text-aman-text", numCls: "text-aman" }
      : wqiScore >= 60
      ? { text: "Perlu Dipantau", cls: "bg-waspada-bg text-waspada-text", numCls: "text-waspada" }
      : { text: "Perlu Tindakan Segera", cls: "bg-bahaya-bg text-bahaya-text", numCls: "text-bahaya" };

  const renderStatusIcon = (st: "normal" | "waspada" | "bahaya") => {
    if (st === "normal") return <CheckCircle2 className="w-4 h-4 text-aman shrink-0" aria-hidden="true" />;
    if (st === "waspada") return <TriangleAlert className="w-4 h-4 text-waspada shrink-0" aria-hidden="true" />;
    return <OctagonX className="w-4 h-4 text-bahaya shrink-0" aria-hidden="true" />;
  };

  const hasBahaya =
    paramStatus.ph === "bahaya" ||
    paramStatus.temperature_c === "bahaya" ||
    paramStatus.turbidity_ntu === "bahaya" ||
    currentReading.water_level === "LOW";
  const hasWaspada =
    paramStatus.ph === "waspada" ||
    paramStatus.temperature_c === "waspada" ||
    paramStatus.tds_ppm === "waspada" ||
    paramStatus.turbidity_ntu === "waspada";

  const riskLabel = prediction
    ? prediction.risk === "AMAN"
      ? "Aman"
      : prediction.risk === "WASPADA"
      ? "Waspada"
      : "Bahaya"
    : "Belum tersedia";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-display font-semibold text-ink leading-tight">
          Ringkasan Kondisi &amp; Kesehatan Kolam
        </h1>
        <p className="text-[13.5px] text-muted mt-1 max-w-2xl">
          {scopeLabel ? `${scopeLabel} · ` : ""}
          Ringkasan praktis dari hasil bacaan alat di kolam agar mudah mengambil keputusan pakan dan panen.
        </p>
      </div>

      {/* 1. Kartu Skor Kesehatan Kolam */}
      <div className="p-5 sm:p-7 bg-surface border border-line rounded-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 min-w-0">
            <span className="text-[12.5px] font-semibold text-muted">
              Skor Kualitas Air Saat Ini
            </span>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className={`text-[44px] sm:text-[52px] font-bold font-display leading-none tnum ${wqiBadge.numCls}`}>
                {wqiScore}
              </span>
              <span className="text-[18px] font-semibold text-muted">/ 100</span>
              <span className={`px-3 py-1 rounded-md font-semibold text-[12.5px] ${wqiBadge.cls}`}>
                {wqiBadge.text}
              </span>
            </div>
            <p className="text-[14px] text-ink leading-relaxed max-w-xl">
              {hasBahaya
                ? "Ada ukuran air yang melewati batas aman. Segera cek kolam dan pastikan aerator menyala."
                : hasWaspada
                ? "Sebagian ukuran air mendekati batas aman. Pantau nafsu makan lele dan kerja aerator."
                : "Kondisi air kolam berada dalam batas nyaman untuk pertumbuhan lele dan nafsu makan baik."}
            </p>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line w-full lg:w-[360px] shrink-0 divide-y divide-line/70 text-[13px]">
            <div className="flex items-center justify-between gap-4 py-2 first:pt-0">
              <span className="text-muted">Perkiraan 1–3 Jam</span>
              <span className="text-ink font-semibold text-right whitespace-nowrap">
                {probAmanPct !== null ? `${probAmanPct}% ${riskLabel}` : riskLabel}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <span className="text-muted">Status Aerator</span>
              <span className="text-ink font-semibold text-right whitespace-nowrap">
                {currentReading.aerator_on || aeratorState?.isOn ? "Sedang Menyala" : "Mati (Siaga)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-2">
              <span className="text-muted">Kepekatan Air (TDS)</span>
              <span className="text-ink font-semibold text-right whitespace-nowrap tnum">
                {tdsVal !== null ? `${tdsVal} ppm` : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-2 last:pb-0">
              <span className="text-muted">Lama Aerator Menyala</span>
              <span className="text-ink font-semibold text-right whitespace-nowrap">
                {aeratorState?.dailyDuration || "-"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Penjelasan Kondisi Air */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-line">
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            Catatan Kondisi Air Hari Ini
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
          <div className="p-4 bg-surface-2 rounded-xl border border-line space-y-2">
            <div className="flex items-center gap-2 font-semibold text-ink">
              {renderStatusIcon(paramStatus.ph)}
              <span>
                {paramStatus.ph === "normal"
                  ? "Keasaman Air (pH) Aman"
                  : paramStatus.ph === "waspada"
                  ? "Keasaman Air (pH) Mulai Berubah"
                  : "Keasaman Air (pH) Perlu Penanganan"}
              </span>
            </div>
            <p className="text-muted leading-relaxed">
              pH air saat ini{" "}
              <strong className="tnum text-ink">
                {phVal !== null ? phVal.toFixed(2).replace(".", ",") : "-"}
              </strong>
              .{" "}
              {paramStatus.ph === "normal"
                ? "Masih di rentang nyaman 6,5–8,5 sehingga insang lele tetap sehat."
                : "Di luar rentang nyaman 6,5–8,5; cek sisa pakan atau tambahkan kapur/air baru bila perlu."}
            </p>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line space-y-2">
            <div className="flex items-center gap-2 font-semibold text-ink">
              {renderStatusIcon(paramStatus.temperature_c)}
              <span>
                {paramStatus.temperature_c === "normal"
                  ? "Suhu Air Nyaman"
                  : paramStatus.temperature_c === "waspada"
                  ? "Suhu Air Mulai Hangat/Dingin"
                  : "Suhu Air Ekstrem"}
              </span>
            </div>
            <p className="text-muted leading-relaxed">
              Suhu air terukur{" "}
              <strong className="tnum text-ink">
                {tempVal !== null ? `${tempVal.toFixed(1).replace(".", ",")} °C` : "-"}
              </strong>
              .{" "}
              {paramStatus.temperature_c === "normal"
                ? "Mendukung pencernaan lele agar pakan terserap baik."
                : "Suhu di luar 26–32 °C dapat menurunkan nafsu makan ikan."}
            </p>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line space-y-2">
            <div className="flex items-center gap-2 font-semibold text-ink">
              {renderStatusIcon(paramStatus.turbidity_ntu)}
              <span>
                {paramStatus.turbidity_ntu === "normal"
                  ? "Kekeruhan Air Terkendali"
                  : paramStatus.turbidity_ntu === "waspada"
                  ? "Air Mulai Keruh"
                  : "Air Terlalu Keruh"}
              </span>
            </div>
            <p className="text-muted leading-relaxed">
              Kekeruhan saat ini{" "}
              <strong className="tnum text-ink">
                {turbVal !== null ? `${turbVal.toFixed(1).replace(".", ",")} NTU` : "-"}
              </strong>
              .{" "}
              {paramStatus.turbidity_ntu === "normal"
                ? "Menandakan air sehat tanpa penumpukan sisa pakan berlebih."
                : "Periksa sisa pakan di dasar kolam dan kurangi porsi pakan sementara bila perlu."}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Kerja Aerator & Keamanan Alat */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-line">
          <Zap className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            Kerja Aerator &amp; Keamanan Kolam
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
          <div className="p-4 bg-surface-2 rounded-xl border border-line space-y-1.5">
            <h4 className="font-semibold text-ink">Hemat Listrik Otomatis</h4>
            <p className="text-muted leading-relaxed">
              {aeratorState?.dailyDuration
                ? `Total waktu aerator menyala hari ini: ${aeratorState.dailyDuration}. `
                : ""}
              Alat menyalakan aerator saat air membutuhkan tambahan oksigen dan mematikannya otomatis ketika kondisi sudah kembali normal.
            </p>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line space-y-1.5">
            <h4 className="font-semibold text-ink">Tetap Jalan Tanpa Internet</h4>
            <p className="text-muted leading-relaxed">
              Saklar aerator dijaga langsung oleh kotak kendali di pinggir kolam. Bila internet mati, alat tetap bekerja dan mengirim kabar ke WhatsApp atau Telegram saat kondisi darurat.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Saran Praktis */}
      <section className="p-4 sm:p-5 bg-surface border border-line rounded-2xl flex items-start gap-3 text-[13px]">
        <Info className="w-5 h-5 text-brand shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h4 className="font-semibold text-ink">Saran untuk Pemberian Pakan &amp; Perawatan</h4>
          <p className="text-muted leading-relaxed">
            {hasBahaya
              ? "Tunda pemberian pakan sampai air kembali normal. Pastikan aerator menyala, tambah air bersih secara bertahap, atau taburkan kapur dolomit bila pH rendah."
              : hasWaspada
              ? "Berikan pakan secukupnya dulu dan periksa saluran air masuk. Pastikan aerator berjalan normal terutama menjelang dini hari."
              : "Kondisi air baik untuk pemberian pakan sesuai jadwal rutin. Tetap cek kejernihan sensor seminggu sekali agar hasil bacaan selalu akurat."}
          </p>
        </div>
      </section>
    </div>
  );
}
