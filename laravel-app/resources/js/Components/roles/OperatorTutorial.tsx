"use client";

import {
  AlertTriangle,
  Droplets,
  Zap,
  Activity,
} from "lucide-react";

export function OperatorTutorial() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-display font-semibold text-ink leading-tight">
          Panduan Merawat Alat &amp; Membaca Kondisi Kolam
        </h1>
        <p className="text-[13.5px] text-muted mt-1 max-w-3xl">
          Langkah harian yang sederhana untuk menjaga alat pemantau tetap akurat dan kolam lele tetap sehat.
        </p>
      </div>

      {/* Bagian 1: Cek Rutin Harian */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-line">
          <Activity className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            1. Pemeriksaan Harian di Kolam
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="font-semibold text-ink flex items-center gap-2 mb-1.5">
              <span className="w-5 h-5 rounded-md bg-brand text-brand-ink text-[11px] font-bold flex items-center justify-center">
                1
              </span>
              <span>Pagi (05.30 – 06.30 WIB)</span>
            </div>
            <p className="text-muted leading-relaxed">
              Lihat angka pH dan apakah aerator menyala. Waktu subuh paling rawan karena oksigen di kolam menurun semalaman. Pastikan aerator bekerja bila pH mendekati 6,5.
            </p>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="font-semibold text-ink flex items-center gap-2 mb-1.5">
              <span className="w-5 h-5 rounded-md bg-brand text-brand-ink text-[11px] font-bold flex items-center justify-center">
                2
              </span>
              <span>Siang (12.00 – 13.30 WIB)</span>
            </div>
            <p className="text-muted leading-relaxed">
              Pantau suhu air saat matahari terik. Bila suhu naik di atas 31 °C atau status berubah menjadi Waspada, buka aliran air baru perlahan dan nyalakan aerator 30 menit.
            </p>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <div className="font-semibold text-ink flex items-center gap-2 mb-1.5">
              <span className="w-5 h-5 rounded-md bg-brand text-brand-ink text-[11px] font-bold flex items-center justify-center">
                3
              </span>
              <span>Sore (16.30 – 17.30 WIB)</span>
            </div>
            <p className="text-muted leading-relaxed">
              Cek kekeruhan dan kepekatan air (TDS) sekitar 30 menit setelah memberi pakan sore. Jika kekeruhan melonjak di atas 80 NTU, kurangi porsi pakan berikutnya supaya dasar kolam tidak busuk.
            </p>
          </div>
        </div>
      </section>

      {/* Bagian 2: Perawatan Batang Sensor */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-line">
          <Droplets className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            2. Membersihkan &amp; Menyetel Batang Sensor
          </h2>
        </div>

        <div className="space-y-4 text-[13px]">
          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <h4 className="font-semibold text-ink mb-2">
              Menyetel Ulang Sensor pH (Setiap 2 Minggu)
            </h4>
            <ol className="list-decimal list-inside space-y-1.5 text-muted pl-1">
              <li>Angkat batang sensor pH dari kolam dan bilas pelan dengan air bersih.</li>
              <li>Celupkan ujung kaca sensor ke larutan cairan uji <strong>pH 6,86</strong>.</li>
              <li>Tunggu 60 detik sampai angka di layar kotak kendali tenang di sekitar 6,86.</li>
              <li>Bilas lagi, lalu celupkan ke cairan uji <strong>pH 4,01</strong> untuk memastikan bacaan tetap akurat.</li>
              <li>Jangan biarkan ujung sensor pH mengering terlalu lama di luar air.</li>
            </ol>
          </div>

          <div className="p-4 bg-surface-2 rounded-xl border border-line">
            <h4 className="font-semibold text-ink mb-1.5">
              Membersihkan Sensor Kekeruhan &amp; Kepekatan Air (Seminggu Sekali)
            </h4>
            <p className="text-muted leading-relaxed">
              Jika kaca sensor kekeruhan tertutup lumut, alat bisa salah mengira air sedang keruh pekat. Lap bagian kaca sensor secara lembut dengan kain basah yang halus. Jangan menyikatnya dengan sikat kawat karena bisa menggores kaca sensor.
            </p>
          </div>
        </div>
      </section>

      {/* Bagian 3: Menyalakan Aerator Secara Manual */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-line">
          <Zap className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            3. Aturan Menyalakan Aerator Secara Manual
          </h2>
        </div>

        <p className="text-[13px] text-muted leading-relaxed">
          Anda dapat menyalakan atau mematikan aerator langsung lewat menu <strong>Aerator</strong>. Gunakan pilihan waktu otomatis mati agar motor aerator lebih awet:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
          <div className="p-4 bg-aman-bg/60 border border-aman/25 rounded-xl">
            <h4 className="font-semibold text-ink mb-1.5">Pilihan Lama Menyala:</h4>
            <ul className="list-disc list-inside space-y-1 text-ink">
              <li><strong>15 Menit</strong>: tambahan oksigen cepat setelah memberi pakan.</li>
              <li><strong>30 Menit</strong>: membantu mendinginkan kolam saat siang terik.</li>
              <li><strong>1 Jam / 2 Jam</strong>: pemulihan cepat saat pH turun di dini hari.</li>
            </ul>
          </div>

          <div className="p-4 bg-waspada-bg/60 border border-waspada/25 rounded-xl">
            <h4 className="font-semibold text-ink mb-1.5">Jaga Keawetan Mesin Aerator:</h4>
            <p className="text-muted leading-relaxed">
              Bila aerator sudah menyala terus selama 2 jam, istirahatkan mesin sekitar 15–20 menit (kecuali saat air berstatus <strong>Bahaya</strong>, di mana aerator harus tetap menyala untuk menyelamatkan ikan).
            </p>
          </div>
        </div>
      </section>

      {/* Bagian 4: Arti Status & Tindakan Cepat */}
      <section className="bg-surface border border-line rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-line">
          <AlertTriangle className="w-5 h-5 text-brand" aria-hidden="true" />
          <h2 className="text-[16px] sm:text-[17px] font-semibold text-ink">
            4. Arti Status Air &amp; Langkah di Kolam
          </h2>
        </div>

        <div className="overflow-x-auto text-[13px]">
          <table className="w-full text-left border border-line rounded-xl overflow-hidden">
            <thead className="bg-surface-2 text-ink font-semibold">
              <tr>
                <th className="p-3 border-b border-line">Status</th>
                <th className="p-3 border-b border-line">Artinya</th>
                <th className="p-3 border-b border-line">Yang Perlu Dilakukan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-muted">
              <tr>
                <td className="p-3 font-semibold text-aman-text">Aman</td>
                <td className="p-3">Semua ukuran air dalam batas sehat untuk lele.</td>
                <td className="p-3">Lanjutkan jadwal pakan seperti biasa.</td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-waspada-text">Waspada</td>
                <td className="p-3">Ada ukuran air yang mendekati batas (misalnya pH 6,3 atau suhu 31,8 °C).</td>
                <td className="p-3">
                  Nyalakan aerator 30 menit. Periksa apakah ada sisa pakan menumpuk atau saluran air tersumbat.
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-bahaya-text">Bahaya</td>
                <td className="p-3">Kondisi gawat (pH di bawah 6,0, suhu di atas 33 °C, atau air surut).</td>
                <td className="p-3">
                  <strong>Segera cek kolam!</strong> Alat menyalakan aerator otomatis. Taburkan kapur dolomit sedikit demi sedikit bila air asam, alirkan air baru, dan tunda pakan sampai air normal.
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold text-ink">Terputus / Terlambat</td>
                <td className="p-3">Alat tidak mengirim kabar lebih dari 2 menit atau WiFi kolam putus.</td>
                <td className="p-3">
                  Periksa colokan adaptor listrik di kotak kendali pinggir kolam dan pastikan sinyal WiFi kolam menyala.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
