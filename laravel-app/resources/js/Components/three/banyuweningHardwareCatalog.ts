export type CoreHubPhase = 0 | 1 | 2 | 3 | 4 | 5;

export type SimulationScenarioId =
  | "normal"
  | "ph_acid"
  | "ph_alkaline"
  | "temp_hot"
  | "temp_cold"
  | "turbid_dirty"
  | "water_low"
  | "manual_feeding"
  | "mud_watchdog"
  | "power_outage"
  | "tds_pulse"
  | "ota_update";

export type TargetPondScope = "all" | 0 | 1 | 2 | 3;

export type V2ScenarioId =
  | "ph_acid"
  | "ph_alkaline"
  | "temp_hot"
  | "temp_cold"
  | "turbid_dirty"
  | "water_low"
  | "mud_watchdog"
  | "power_outage";

export type WaFlowStep = "idle" | "alert" | "typing" | "sent" | "executing" | "resolved";

export type CameraFocusPresetId =
  | "petambak_arena"
  | "tambak_panorama"
  | "petambak_closeup"
  | "corehub_pcb"
  | "ups_power"
  | "pondsensor_pcb"
  | "sensor_xray"
  | "underwater_lele"
  | "feed_storage";

export type WaterLevelState = "NORMAL" | "SURUT";

export interface PondSimState {
  id: number; // 1..4
  ph: number;
  tempC: number;
  tdsPpm: number;
  turbidityNtu: number;
  waterLevel: WaterLevelState;
  aeratorOn: boolean;
  aeratorCount: 1 | 2;
  aeratorSpeed: number;
  dosingMode: "none" | "ph_up" | "ph_down" | "molasses";
  pumpOn: boolean;
  pumpFilling: boolean;
  controlMode: "AUTO" | "MANUAL";
  mossy: boolean;
  sparkleUntil: number;
  feedCountWindow: number;
}

export type BubbleTargetType =
  | { kind: "pond"; pondIdx: number }
  | { kind: "feed_storage" }
  | { kind: "pondsensor"; pondIdx: number }
  | { kind: "corehub" }
  | { kind: "pln_pole" }
  | { kind: "petambak" };

export type PetambakAction =
  | { type: "FEED_PONDS"; pondIndices: number[] }
  | { type: "CHECK_LCD_OFFLINE" }
  | { type: "CLEAN_MOSS"; pondIndices: number[] }
  | { type: "START_GENSET" }
  | { type: "REMEDIATE_POND"; pondIdx: number; label: string };

export interface MlPredictionState {
  status: "AMAN" | "WASPADA" | "BAHAYA";
  confidence: number;
  forecast1to3h: string;
  recommendation: string;
  accuracyPct: number;
  modelVersion: string;
  triggeredPondIdx: number;
}

export function createDefaultPondsState(): PondSimState[] {
  return [1, 2, 3, 4].map((id) => ({
    id,
    ph: 7.2,
    tempC: 28.3,
    tdsPpm: 285,
    turbidityNtu: 18,
    waterLevel: "NORMAL",
    aeratorOn: true,
    aeratorCount: 1,
    aeratorSpeed: 1,
    dosingMode: "none",
    pumpOn: false,
    pumpFilling: false,
    controlMode: "AUTO",
    mossy: false,
    sparkleUntil: 0,
    feedCountWindow: 0,
  }));
}

export interface V2ScenarioWaSpec {
  id: V2ScenarioId;
  shortLabel: string;
  btnColor: string;
  waIncoming: string;
  actionBtnLabel: string;
  processingLabel: string;
  waCommand: (targetLabel: string) => string;
  waBotConfirm: (targetLabel: string) => string;
  waBotResolved: (targetLabel: string) => string;
}

export const V2_SCENARIO_WA_CONFIG: Record<V2ScenarioId, V2ScenarioWaSpec> = {
  ph_acid: {
    id: "ph_acid",
    shortLabel: "pH Asam",
    btnColor: "#059669",
    waIncoming: "⚠️ pH nya terlalu rendah, segera antisipasi!",
    actionBtnLabel: "💧 Naikkan pH",
    processingLabel: "Memproses...",
    waCommand: (t) => `Alirkan cairan penaik pH ke ${t}`,
    waBotConfirm: (t) => `Siap! Meneteskan cairan penaik pH ke ${t}...`,
    waBotResolved: () => "✅ pH kembali normal!",
  },
  ph_alkaline: {
    id: "ph_alkaline",
    shortLabel: "pH Basa",
    btnColor: "#7c3aed",
    waIncoming: "⚠️ pH nya terlalu tinggi (basa), segera antisipasi!",
    actionBtnLabel: "💧 Turunkan pH",
    processingLabel: "Memproses...",
    waCommand: (t) => `Alirkan cairan penurun pH ke ${t}`,
    waBotConfirm: (t) => `Siap! Meneteskan cairan penurun pH ke ${t}...`,
    waBotResolved: () => "✅ pH kembali normal!",
  },
  temp_hot: {
    id: "temp_hot",
    shortLabel: "Suhu Panas",
    btnColor: "#ea580c",
    waIncoming: "🌡️ Suhu air terlalu panas! Segera stabilkan suhu kolam.",
    actionBtnLabel: "💨 Naikkan Kecepatan & Tambah Aerator",
    processingLabel: "2 Aerator Aktif (Max)",
    waCommand: () => "Aktifkan aerator ke-2 & naikkan kecepatan!",
    waBotConfirm: (t) => `Siap! 2 Aerator aktif kencang di ${t}...`,
    waBotResolved: () => "✅ 2 Aerator aktif kencang, suhu mulai stabil!",
  },
  temp_cold: {
    id: "temp_cold",
    shortLabel: "Suhu Dingin",
    btnColor: "#2563eb",
    waIncoming: "❄️ Suhu air terlalu dingin! Segera stabilkan suhu kolam.",
    actionBtnLabel: "💨 Naikkan Kecepatan & Tambah Aerator",
    processingLabel: "2 Aerator Aktif (Max)",
    waCommand: () => "Aktifkan 2 aerator & naikkan kecepatan untuk stabilisasi!",
    waBotConfirm: (t) => `Siap! 2 Aerator aktif kencang di ${t}...`,
    waBotResolved: () => "✅ 2 Aerator aktif, suhu kolam kembali stabil!",
  },
  turbid_dirty: {
    id: "turbid_dirty",
    shortLabel: "Air Keruh",
    btnColor: "#b45309",
    waIncoming: "🟤 Air kolam keruh! Segera jernihkan air.",
    actionBtnLabel: "🧪 Alirkan Cairan Molase",
    processingLabel: "Meneteskan Molase...",
    waCommand: (t) => `Alirkan cairan molase ke ${t}`,
    waBotConfirm: (t) => `Siap! Mengalirkan cairan molase ke ${t}...`,
    waBotResolved: () => "✅ Cairan molase berhasil menjernihkan air!",
  },
  water_low: {
    id: "water_low",
    shortLabel: "Air Surut",
    btnColor: "#0284c7",
    waIncoming: "📉 Ketinggian air kolam surut! Segera tambahkan air.",
    actionBtnLabel: "🚰 Jalankan Pompa Air",
    processingLabel: "Pompa Air ON",
    waCommand: (t) => `Nyalakan pompa pengisian air ${t}`,
    waBotConfirm: (t) => `Siap! Pompa air ON, mengisi ${t}...`,
    waBotResolved: () => "✅ Level air kolam kembali normal!",
  },
  mud_watchdog: {
    id: "mud_watchdog",
    shortLabel: "Sensor Lumutan",
    btnColor: "#65a30d",
    waIncoming: "🌿 Sensor tertutup lumut! Segera bersihkan agar pembacaan akurat.",
    actionBtnLabel: "🧽 Bersihkan Sensor (Lap / Sikat)",
    processingLabel: "Membersihkan Sensor...",
    waCommand: (t) => `Otw bersihkan sensor ${t}`,
    waBotConfirm: (t) => `Siap! Mamang menyikat sensor ${t}...`,
    waBotResolved: () => "✅ Sensor bersih! Data kembali akurat.",
  },
  power_outage: {
    id: "power_outage",
    shortLabel: "Mati Lampu",
    btnColor: "#d97706",
    waIncoming: "⚡ Sinyal terputus! Terdeteksi MATI LAMPU (PLN padam).",
    actionBtnLabel: "🔋 Hidupkan Genset / Baterai",
    processingLabel: "Menuju Genset/Baterai...",
    waCommand: () => "Menuju genset/baterai untuk menyalakan daya cadangan...",
    waBotConfirm: () => "Mamang bergerak cepat menyalakan Genset / Baterai...",
    waBotResolved: () => "✅ Daya cadangan aktif! Sinyal & sistem kembali online.",
  },
};

export function computeMlPrediction(
  ponds: PondSimState[],
  validationCount: number
): MlPredictionState {
  let worstScore = 0;
  let worstIdx = 0;
  let reason = "Seluruh 4 kolam berada dalam rentang optimal budidaya lele.";
  let rec = "Pertahankan jadwal pakan 2x sehari dan pantau aerasi hemat.";

  for (let i = 0; i < ponds.length; i++) {
    const p = ponds[i];
    let score = 0;
    let localReason = "";
    let localRec = "";

    if (p.waterLevel === "SURUT") {
      score = Math.max(score, 95);
      localReason = `Kolam ${p.id} SURUT (Float Switch aktif) — risiko pompa kering.`;
      localRec = "Pompa otomatis dimatikan (Anti Dry-Run). Segera buka keran pengisian air.";
    }

    if (p.ph < 6.0) {
      score = Math.max(score, 92);
      localReason = `pH Kolam ${p.id} terlalu ASAM (${p.ph.toFixed(1)}) — stres akut pada lele.`;
      localRec = "Aerator & pompa sirkulasi aktif. Berikan kapur dolomit & ganti 20% air.";
    } else if (p.ph > 8.8) {
      score = Math.max(score, 88);
      localReason = `pH Kolam ${p.id} terlalu BASA (${p.ph.toFixed(1)}) — amonia beracun meningkat.`;
      localRec = "Aktifkan sirkulasi air segar dan kurangi dosis pakan sementara.";
    } else if (p.ph < 6.5 || p.ph > 8.4) {
      score = Math.max(score, 62);
      localReason = `pH Kolam ${p.id} mulai bergeser (${p.ph.toFixed(1)}).`;
      localRec = "Siapkan sirkulasi air dan pantau tren 1–3 jam ke depan.";
    }

    if (p.tempC > 32.5) {
      score = Math.max(score, 86);
      localReason = `Suhu Kolam ${p.id} PANAS (${p.tempC.toFixed(1)}°C) — oksigen terlarut cepat turun.`;
      localRec = "Aerator penuh aktif. Tambahkan air dingin segar & pastikan paranet terpasang.";
    } else if (p.tempC < 24.0) {
      score = Math.max(score, 68);
      localReason = `Suhu Kolam ${p.id} DINGIN (${p.tempC.toFixed(1)}°C) — nafsu makan ikan turun.`;
      localRec = "Kurangi pakan 30% agar tidak mengendap membusuk di dasar kolam.";
    }

    if (p.turbidityNtu > 85 || p.tdsPpm > 600) {
      score = Math.max(score, 90);
      localReason = `Kolam ${p.id} KERUH/KOTOR (${Math.round(p.turbidityNtu)} NTU, ${Math.round(p.tdsPpm)} ppm).`;
      localRec = "Aerator & pompa sirkulasi menyala penuh. Lakukan sifon dasar & ganti 30% air.";
    } else if (p.turbidityNtu > 48 || p.tdsPpm > 450) {
      score = Math.max(score, 60);
      localReason = `Kolam ${p.id} mulai keruh (${Math.round(p.turbidityNtu)} NTU).`;
      localRec = "Kurangi pakan berlebih; jadwalkan ganti air ringan dalam 2 jam.";
    }

    if (p.mossy) {
      score = Math.max(score, 58);
      localReason = `Mud Watchdog: Probe Kolam ${p.id} tertutup lumut (bukan kerusakan air).`;
      localRec = "Pompa ditahan agar tidak salah nyala. Bilas probe di pipa stilling-well.";
    }

    if (score > worstScore) {
      worstScore = score;
      worstIdx = i;
      reason = localReason;
      rec = localRec;
    }
  }

  const status: "AMAN" | "WASPADA" | "BAHAYA" =
    worstScore >= 80 ? "BAHAYA" : worstScore >= 50 ? "WASPADA" : "AMAN";
  const accuracyPct = Math.min(98.9, 93.4 + validationCount * 0.9);
  const confidence = status === "AMAN" ? 96 : status === "WASPADA" ? 89 : 94;

  return {
    status,
    confidence,
    forecast1to3h: reason,
    recommendation: rec,
    accuracyPct,
    modelVersion: `RF-Adaptif v1.${4 + validationCount}`,
    triggeredPondIdx: worstIdx,
  };
}

export interface HardwareFeatureDetail {
  title: string;
  desc: string;
}

export interface ArchChapterSpec {
  phase: CoreHubPhase;
  num: string;
  short_name: string;
  label: string;
  summary: string;
  specs: string;
  clientPitch: string;
  defaultScenario: SimulationScenarioId;
  defaultCameraPreset: CameraFocusPresetId;
  stationName: string;
  petambakTarget: [number, number];
  features: HardwareFeatureDetail[];
  bomHotspotIds: string[];
}

export type HotspotAnchorType =
  | "hub_box"
  | "hub_pcb"
  | "hub_power"
  | "hub_lid"
  | "pln_cable"
  | "pond_cables"
  | "pondsensor_pcb"
  | "pond_underwater"
  | "pond_basin"
  | "pond_aerator"
  | "tank_ph_up"
  | "tank_ph_down"
  | "tank_molasses"
  | "pond_fish"
  | "feed_storage"
  | "cloud_signal"
  | "petambak";

export interface HardwareHotspotSpec {
  id: string;
  designator: string;
  categoryLabel: string;
  shortLabel: string;
  board: "corehub" | "pondsensor" | "pond" | "cloud" | "arena";
  anchorType: HotspotAnchorType;
  localPos: [number, number, number];
  cameraPreset: CameraFocusPresetId;
  petambakTarget: [number, number];
  mainFunction: string;
  clientPitch: string;
  plainDetail: string;
  relatedScenario: SimulationScenarioId;
  showPin?: boolean;
  requiresBoxOpen?: boolean;
}

export interface SimulationScenarioSpec {
  id: SimulationScenarioId;
  label: string;
  shortLabel: string;
  gameEmoji: string;
  tone: "aman" | "waspada" | "bahaya" | "brand";
  badgeText: string;
  powerSource: string;
  vbusVolt: string;
  vsysVolt: string;
  espUptimeText: string;
  ph: string;
  tempC: string;
  tdsPpm: string;
  doEst: string;
  relayStateText: string;
  littleFsText: string;
  fishBehaviorText: string;
  lcdLine1: string;
  lcdLine2: string;
  voltmeterIn: string;
  voltmeterOut: string;
  waTitle: string;
  waMessage: string;
  gameToast: string;
  plainNarration: string;
  recommendedPreset: CameraFocusPresetId;
  petambakTarget: [number, number];
}

export interface CameraPresetSpec {
  id: CameraFocusPresetId;
  label: string;
  shortLabel: string;
  yaw: number;
  pitch: number;
  dist: number;
  lookAt: [number, number, number];
  explodeHub: number;
  explodePondBox: number;
  followPetambak?: boolean;
}

export const CAMERA_PRESETS: Record<CameraFocusPresetId, CameraPresetSpec> = {
  petambak_arena: {
    id: "petambak_arena",
    label: "Area Tambak & 4 Kolam",
    shortLabel: "Area 4 Kolam",
    yaw: 0.30,
    pitch: 0.38,
    dist: 10.6,
    lookAt: [0, 0.28, 1.35],
    explodeHub: 0,
    explodePondBox: 0,
    followPetambak: true,
  },
  tambak_panorama: {
    id: "tambak_panorama",
    label: "Panorama Kawasan Tambak",
    shortLabel: "Panorama",
    yaw: 0.46,
    pitch: 0.46,
    dist: 19.2,
    lookAt: [0, 0.2, 1.2],
    explodeHub: 0,
    explodePondBox: 0,
  },
  petambak_closeup: {
    id: "petambak_closeup",
    label: "Dekat Wajah Petambak",
    shortLabel: "Wajah Petambak",
    yaw: 0.28,
    pitch: 0.07,
    dist: 1.44,
    lookAt: [0.0, 0.42, 1.48],
    explodeHub: 0,
    explodePondBox: 0,
    followPetambak: true,
  },
  corehub_pcb: {
    id: "corehub_pcb",
    label: "Isi Box IP65 PCB CoreHub",
    shortLabel: "PCB CoreHub",
    yaw: 0.52,
    pitch: 0.52,
    dist: 4.35,
    lookAt: [0, 0.92, -0.65],
    explodeHub: 1.0,
    explodePondBox: 0.12,
  },
  ups_power: {
    id: "ups_power",
    label: "Mini UPS 2S & Tiang PLN",
    shortLabel: "UPS & PLN",
    yaw: -0.68,
    pitch: 0.40,
    dist: 4.85,
    lookAt: [-0.85, 0.65, -0.55],
    explodeHub: 0.88,
    explodePondBox: 0.08,
  },
  pondsensor_pcb: {
    id: "pondsensor_pcb",
    label: "Box IP67 PCB PondSensor",
    shortLabel: "PCB PondSensor",
    yaw: -0.45,
    pitch: 0.44,
    dist: 3.25,
    lookAt: [-3.85, 0.32, 2.25],
    explodeHub: 0.05,
    explodePondBox: 1.0,
  },
  sensor_xray: {
    id: "sensor_xray",
    label: "Mode X-Ray 5 Sensor -> PCB",
    shortLabel: "X-Ray 5 Sensor",
    yaw: -0.52,
    pitch: 0.32,
    dist: 4.65,
    lookAt: [-2.4, 0.25, 1.35],
    explodeHub: 0.85,
    explodePondBox: 1.0,
  },
  underwater_lele: {
    id: "underwater_lele",
    label: "Dalam Kolam & 5 Probe Sensor",
    shortLabel: "Dalam Kolam",
    yaw: 0.24,
    pitch: 0.30,
    dist: 4.25,
    lookAt: [-1.25, -0.05, 3.05],
    explodeHub: 0.0,
    explodePondBox: 0.35,
  },
  feed_storage: {
    id: "feed_storage",
    label: "Tong Pakan & Aksi Petambak",
    shortLabel: "Tong Pakan",
    yaw: 0.54,
    pitch: 0.36,
    dist: 8.6,
    lookAt: [1.65, 0.4, 0.95],
    explodeHub: 0.0,
    explodePondBox: 0.0,
  },
};

export const SIMULATION_SCENARIOS: Record<SimulationScenarioId, SimulationScenarioSpec> = {
  normal: {
    id: "normal",
    label: "Kondisi Normal & Optimal",
    shortLabel: "Normal",
    gameEmoji: "☀️",
    tone: "aman",
    badgeText: "AMAN · 4 KOLAM SEHAT & OPTIMAL",
    powerSource: "Adaptor PLN 12V 5A",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "5,00V Stabil",
    espUptimeText: "Online · Wi-Fi + ML Aktif",
    ph: "7,2",
    tempC: "28,3°C",
    tdsPpm: "285 ppm",
    doEst: "Optimal",
    relayStateText: "Aerator hemat aktif",
    littleFsText: "Tersinkron ke Cloud",
    fishBehaviorText: "Ikan lele berenang tenang",
    lcdLine1: "KOLAM 1-4: AMAN ",
    lcdLine2: "pH 7.2  SUHU 28C",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "BANYUWENING · AMAN",
    waMessage: "4 Kolam sehat! pH 7.2, Suhu 28.3C, TDS 285ppm.",
    gameToast: "☀️ Semua 4 kolam sehat! Klik langsung kolam, tong pakan, tiang PLN, atau PCB untuk berinteraksi.",
    plainNarration:
      "Kondisi baseline optimal: 5 sensor di tiap PCB PondSensor mengirim data stabil via GX16-8 ke CoreHub, dan ikan lele berenang tenang.",
    recommendedPreset: "petambak_arena",
    petambakTarget: [0.1, 1.38],
  },
  manual_feeding: {
    id: "manual_feeding",
    label: "Petambak Beri Makan Manual",
    shortLabel: "Beri Makan",
    gameEmoji: "🐟",
    tone: "brand",
    badgeText: "PAKAN MANUAL · PETAMBAK MENABUR PELET",
    powerSource: "Adaptor PLN 12V 5A",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "5,00V Stabil",
    espUptimeText: "Pantau sisa pakan real-time",
    ph: "7,2",
    tempC: "28,4°C",
    tdsPpm: "305 ppm",
    doEst: "Cukup",
    relayStateText: "Aerator standby normal",
    littleFsText: "Log pakan tercatat",
    fishBehaviorText: "Ikan lele berebut pelet!",
    lcdLine1: "WAKTU PAKAN!    ",
    lcdLine2: "AIR 3 JAM: AMAN ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "INFO · WAKTU PAKAN",
    waMessage: "Petambak menabur pelet. Waspada overfeeding agar air tetap jernih.",
    gameToast: "🐟 Petambak berjalan ke Tong Pakan, mengambil ember pelet, lalu menaburkannya ke kolam!",
    plainNarration:
      "Petambak mengambil pelet dari Tong Pakan dan menaburkannya ke kolam. Jika diberi makan berlebihan berturut-turut, sisa pakan akan menaikkan kekeruhan & TDS!",
    recommendedPreset: "feed_storage",
    petambakTarget: [3.2, -0.6],
  },
  ph_acid: {
    id: "ph_acid",
    label: "pH Air Turun (Asam < 6.0)",
    shortLabel: "pH Asam",
    gameEmoji: "🧪",
    tone: "bahaya",
    badgeText: "BAHAYA · pH ASAM (5,6) AKIBAT HUJAN ASAM",
    powerSource: "PLN 12V + Relay Aerator/Pompa",
    vbusVolt: "PLN 12,0V",
    vsysVolt: "Aerator + Pompa ON",
    espUptimeText: "Buzzer & LED ALM Aktif",
    ph: "5,6 (Asam!)",
    tempC: "26,8°C",
    tdsPpm: "360 ppm",
    doEst: "Menurun",
    relayStateText: "Aerator + Pompa Sirkulasi ON",
    littleFsText: "Kirim Alert WA/Telegram",
    fishBehaviorText: "Ikan gelisah berenang cepat!",
    lcdLine1: "BAHAYA! pH ASAM ",
    lcdLine2: "pH 5.6 AERATOR+ ",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    waTitle: "BAHAYA · pH ASAM (5.6)",
    waMessage: "pH Kolam 1 turun ke 5.6! Aerator & pompa aktif. Beri kapur dolomit.",
    gameToast: "🧪 Hujan asam menurunkan pH ke 5.6! Probe pH berpendar merah, buzzer berbunyi & notif WA/Telegram terkirim!",
    plainNarration:
      "Sensor PH-4502C mendeteksi air asam (< 6.0). Sinyal melewati filter RC FL1 ke ADS1115 CoreHub, memicu LED ALM, Buzzer, Relay Aerator+Pompa, dan peringatan WA/Telegram.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.1, 2.2],
  },
  ph_alkaline: {
    id: "ph_alkaline",
    label: "pH Air Naik (Basa > 8.8)",
    shortLabel: "pH Basa",
    gameEmoji: "⚗️",
    tone: "bahaya",
    badgeText: "BAHAYA · pH BASA (9,1) RISIKO AMONIA",
    powerSource: "PLN 12V + Relay Sirkulasi",
    vbusVolt: "PLN 12,0V",
    vsysVolt: "Aerator + Pompa ON",
    espUptimeText: "Buzzer & LED ALM Aktif",
    ph: "9,1 (Basa!)",
    tempC: "29,2°C",
    tdsPpm: "490 ppm",
    doEst: "Waspada",
    relayStateText: "Aerator + Pompa Sirkulasi ON",
    littleFsText: "Kirim Alert WA/Telegram",
    fishBehaviorText: "Ikan stres karena pH tinggi",
    lcdLine1: "BAHAYA! pH BASA ",
    lcdLine2: "pH 9.1 SIRKULASI",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    waTitle: "BAHAYA · pH BASA (9.1)",
    waMessage: "pH Kolam 1 naik ke 9.1! Risiko amonia beracun. Ganti sebagian air.",
    gameToast: "⚗️ pH air melonjak ke 9.1 (Basa)! Probe pH memancarkan cincin ungu dan pompa sirkulasi otomatis menyala!",
    plainNarration:
      "Saat pH melewati 8.8, amonia menjadi beracun bagi lele. CoreHub langsung menyalakan aerator & pompa sirkulasi serta mengirim peringatan ke WA & Telegram.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.1, 2.2],
  },
  temp_hot: {
    id: "temp_hot",
    label: "Suhu Air Naik (> 32°C Terik)",
    shortLabel: "Suhu Panas",
    gameEmoji: "🌡️",
    tone: "waspada",
    badgeText: "WASPADA · SUHU AIR PANAS (34,2°C)",
    powerSource: "PLN 12V + Aerator Penuh",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "Aerator Penuh ON",
    espUptimeText: "DS18B20 1-Wire Alert",
    ph: "7,4",
    tempC: "34,2°C (Panas!)",
    tdsPpm: "380 ppm",
    doEst: "Turun Cepat",
    relayStateText: "Aerator sirkulasi penuh",
    littleFsText: "Kirim Saran WA/Telegram",
    fishBehaviorText: "Ikan turun ke dasar cari sejuk",
    lcdLine1: "SUHU PANAS 34.2C",
    lcdLine2: "AERATOR PENUH ON",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "WASPADA · SUHU 34.2°C",
    waMessage: "Suhu air terlalu panas! Aerator penuh aktif. Tambahkan air segar.",
    gameToast: "🌡️ Terik siang! Sensor DS18B20 berpendar merah (34.2°C), ikan menyelam ke dasar & aerator menyala penuh!",
    plainNarration:
      "Sensor suhu DS18B20 mendeteksi suhu > 32°C yang membuat oksigen cepat menguap. Aerator menyala penuh dan petambak mendapat saran menambah air segar.",
    recommendedPreset: "petambak_arena",
    petambakTarget: [0.1, 1.38],
  },
  temp_cold: {
    id: "temp_cold",
    label: "Suhu Air Turun (< 24°C Hujan)",
    shortLabel: "Suhu Dingin",
    gameEmoji: "🌧️",
    tone: "waspada",
    badgeText: "WASPADA · HUJAN DINGIN (22,4°C)",
    powerSource: "PLN 12V Stabil",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "5,00V Stabil",
    espUptimeText: "DS18B20 Cold Alert",
    ph: "6,8",
    tempC: "22,4°C (Dingin)",
    tdsPpm: "260 ppm",
    doEst: "Cukup",
    relayStateText: "Aerator sedang aktif",
    littleFsText: "Kirim Saran Pakan WA",
    fishBehaviorText: "Ikan melambat di dasar kolam",
    lcdLine1: "SUHU DINGIN 22C ",
    lcdLine2: "KURANGI PAKAN!  ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "WASPADA · SUHU 22.4°C",
    waMessage: "Hujan dingin! Kurangi pakan 30% agar tidak membusuk di dasar kolam.",
    gameToast: "🌧️ Hujan dingin! Sensor DS18B20 berpendar biru es (22.4°C), gerakan ikan melambat & WA menyarankan kurangi pakan.",
    plainNarration:
      "Saat hujan dingin menurunkan suhu < 24°C, metabolisme ikan melambat. BanyuWening mengirim peringatan agar dosis pakan dikurangi sehingga air tidak busuk.",
    recommendedPreset: "petambak_arena",
    petambakTarget: [0.1, 1.38],
  },
  turbid_dirty: {
    id: "turbid_dirty",
    label: "Air Keruh & TDS Pekat (> 600 ppm)",
    shortLabel: "Air Keruh",
    gameEmoji: "🟤",
    tone: "bahaya",
    badgeText: "BAHAYA · AIR KERUH (125 NTU) & TDS 740 PPM",
    powerSource: "PLN 12V + Sirkulasi Penuh",
    vbusVolt: "PLN 12,0V",
    vsysVolt: "Aerator + Pompa ON",
    espUptimeText: "ML Klasifikasi: BAHAYA",
    ph: "6,4",
    tempC: "29,4°C",
    tdsPpm: "740 ppm (Tinggi)",
    doEst: "Kritis",
    relayStateText: "Aerator + Pompa Sirkulasi ON",
    littleFsText: "Alert WA + Telegram",
    fishBehaviorText: "Ikan stres di air keruh pekat",
    lcdLine1: "AIR KERUH!125NTU",
    lcdLine2: "TDS 740 POMPA ON",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    waTitle: "BAHAYA · AIR KERUH & TDS",
    waMessage: "Turbidity 125 NTU & TDS 740 ppm! Segera sifon & ganti 30% air.",
    gameToast: "🟤 Air keruh & TDS tinggi! Lihat sinar LED sensor Turbidity terhalang partikel lumpur & pompa sirkulasi menyala!",
    plainNarration:
      "Partikel lumpur menghalangi berkas cahaya optik sensor Turbidity dan memantulkan pulsa elektroda TDS. CoreHub menyalakan aerator + pompa sirkulasi dan mengirim alert.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
  },
  water_low: {
    id: "water_low",
    label: "Air Surut (Float Switch Anti Dry-Run)",
    shortLabel: "Air Surut",
    gameEmoji: "📉",
    tone: "bahaya",
    badgeText: "DARURAT · AIR SURUT · POMPA OFF (ANTI DRY-RUN)",
    powerSource: "PLN 12V · Proteksi Pompa",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "Pompa Dimatikan Aman",
    espUptimeText: "Float Switch Triggered",
    ph: "7,1",
    tempC: "29,1°C",
    tdsPpm: "410 ppm",
    doEst: "Waspada",
    relayStateText: "POMPA OFF (Anti Dry-Run!)",
    littleFsText: "Alert Darurat WA/TG",
    fishBehaviorText: "Ruang renang ikan menyempit!",
    lcdLine1: "AIR SURUT! BOCOR",
    lcdLine2: "POMPA OFF AMAN! ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "DARURAT · AIR SURUT",
    waMessage: "Float Switch Kolam 1 SURUT! Pompa dimatikan otomatis (Anti Dry-Run).",
    gameToast: "📉 Permukaan air turun drastis! Pelampung Float Switch turun dan langsung memutus pompa agar tidak terbakar kering!",
    plainNarration:
      "Saat kolam bocor atau menguap drastis, Float Switch turun dan melewati filter debounce FL4 ke ESP32. Pompa otomatis dimatikan (Anti Dry-Run) dan peringatan darurat dikirim.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
  },
  mud_watchdog: {
    id: "mud_watchdog",
    label: "Sensor Kena Lumut (Mud Watchdog)",
    shortLabel: "Sensor Lumut",
    gameEmoji: "🌿",
    tone: "bahaya",
    badgeText: "KOLAM 2: SENSOR KENA LUMUT · ANTI ALARM PALSU",
    powerSource: "PLN 12V · Watchdog Aktif",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "Anti Alarm Palsu",
    espUptimeText: "Mud Watchdog Aktif",
    ph: "7,1",
    tempC: "28,4°C",
    tdsPpm: "295 ppm",
    doEst: "Cukup",
    relayStateText: "Pompa ditahan aman",
    littleFsText: "Pengingat Bilas WA",
    fishBehaviorText: "Ikan aman · Bilas Sensor!",
    lcdLine1: "SENSOR 2 KOTOR! ",
    lcdLine2: "SILAKAN DIBILAS ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "PENGINGAT · BILAS SENSOR",
    waMessage: "Sensor Kolam 2 tertutup lumut. Klik Bilas Sensor agar bersih!",
    gameToast: "🌿 Sensor Kolam 2 tertutup lumut hijau! Klik tombol 'Bilas Sensor' agar Petambak membersihkannya!",
    plainNarration:
      "Mud Watchdog mengenali pembacaan statis akibat lumut sehingga pompa tidak salah menyala, lalu mengirim pengingat ke WA/Telegram agar petambak membilas probe.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
  },
  power_outage: {
    id: "power_outage",
    label: "Mati Lampu (UPS 2S + Offline LittleFS)",
    shortLabel: "Mati Lampu",
    gameEmoji: "⚡",
    tone: "waspada",
    badgeText: "PLN PADAM · UPS 2S AKTIF · MODE OFFLINE LITTLEFS",
    powerSource: "Mini UPS 2S Li-Ion (8,2V)",
    vbusVolt: "UPS 8,2V (Baterai)",
    vsysVolt: "5,00V Tanpa Reboot",
    espUptimeText: "OFFLINE · Log LittleFS",
    ph: "7,1",
    tempC: "28,1°C",
    tdsPpm: "290 ppm",
    doEst: "Terpantau",
    relayStateText: "Hemat baterai · LCD Lokal",
    littleFsText: "Simpan Lokal (RTC DS3231)",
    fishBehaviorText: "Kolam tetap terpantau walau gelap",
    lcdLine1: "PLN MATI!UPS8.2V",
    lcdLine2: "OFFLINE LITTLEFS",
    voltmeterIn: "08.2",
    voltmeterOut: "5.00",
    waTitle: "OFFLINE · NO INTERNET",
    waMessage: "Router mati! Data disimpan aman di LittleFS. Hidupkan PLN untuk Auto-Sync.",
    gameToast: "⚡ PLN padam & Wi-Fi mati! Baterai UPS 2S langsung menyala, data tersimpan di LittleFS. Suruh Petambak cek LCD!",
    plainNarration:
      "Dioda Schottky D1/D2 langsung mengalihkan daya ke Mini UPS 2S tanpa reboot. Karena internet mati, data disimpan lokal di LittleFS dengan jam RTC DS3231 dan otomatis disinkronkan saat PLN hidup!",
    recommendedPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
  },
  tds_pulse: {
    id: "tds_pulse",
    label: "Bedah 5 Sensor -> PCB + Anti-Karat Q_TDS",
    shortLabel: "X-Ray 5 Sensor",
    gameEmoji: "🔬",
    tone: "brand",
    badgeText: "MODE X-RAY · 5 SENSOR -> PONDSENSOR -> COREHUB",
    powerSource: "PLN 12V + Q_TDS Time-Mux",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "Q_TDS BC327 Pulsed",
    espUptimeText: "Anti Ground-Loop & Karat",
    ph: "7,2 (Bersih)",
    tempC: "28,2°C",
    tdsPpm: "285 ppm",
    doEst: "Optimal",
    relayStateText: "Sinyal 5 warna -> GX16-8",
    littleFsText: "Filter RC FL1-FL4 Aktif",
    fishBehaviorText: "Alur 5 sensor terlihat jelas!",
    lcdLine1: "X-RAY 5 SENSOR  ",
    lcdLine2: "Q_TDS ANTI-KARAT",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "DIAGNOSTIK · 5 SENSOR",
    waMessage: "Mode X-Ray aktif: pH, Suhu, TDS (Q_TDS), Turbidity, Float -> CoreHub.",
    gameToast: "🔬 Mode X-Ray aktif! Lihat 5 sinyal warna mengalir dari probe ke PCB PondSensor (FL1-FL4 & Q_TDS) lalu ke PCB CoreHub!",
    plainNarration:
      "Lima sensor masuk ke PCB PondSensor melalui 4 filter RC EMI (FL1–FL4) dan saklar PNP Q_TDS (BC327) anti ground-loop, lalu disatukan ke 1 kabel trunk GX16-8 menuju CoreHub.",
    recommendedPreset: "sensor_xray",
    petambakTarget: [-2.4, 1.55],
  },
  ota_update: {
    id: "ota_update",
    label: "Update Firmware OTA & ML Self-Learning",
    shortLabel: "OTA & ML",
    gameEmoji: "☁️",
    tone: "brand",
    badgeText: "OTA WI-FI · UPDATE FIRMWARE & ML ADAPTIF",
    powerSource: "PLN 12V + Wi-Fi Cloud",
    vbusVolt: "PLN 12,1V",
    vsysVolt: "Dual-OTA ESP32",
    espUptimeText: "Flashing Nirkabel Aman",
    ph: "7,2",
    tempC: "28,3°C",
    tdsPpm: "285 ppm",
    doEst: "Optimal",
    relayStateText: "Zero downtime saat update",
    littleFsText: "Model RF Adaptif Terbaru",
    fishBehaviorText: "Pembaruan tanpa cabut alat!",
    lcdLine1: "OTA UPDATE WIFI ",
    lcdLine2: "FLASHING AMAN...",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "OTA · FIRMWARE BARU",
    waMessage: "Pembaruan firmware ESP32 via Wi-Fi selesai tanpa mencabut alat!",
    gameToast: "☁️ Paket firmware biru meluncur dari Cloud langsung ke antena Wi-Fi ESP32 di PCB CoreHub!",
    plainNarration:
      "BanyuWening mendukung update firmware jarak jauh (Dual-OTA) via Wi-Fi serta pembelajaran mesin adaptif (Self-Learning) dari validasi lapangan petambak.",
    recommendedPreset: "corehub_pcb",
    petambakTarget: [0.35, 1.2],
  },
};

export const HARDWARE_HOTSPOTS: HardwareHotspotSpec[] = [
  {
    id: "box_ip65",
    designator: "PCB CoreHub",
    categoryLabel: "PCB 1 · MASTER BASE STATION",
    shortLabel: "Box IP65 & PCB CoreHub (1–4 Kolam)",
    board: "corehub",
    anchorType: "hub_box",
    localPos: [0, 0.35, 0.55],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.0, 1.2],
    mainFunction:
      "Kotak pusat kedap air IP65 berisi PCB CoreHub (ESP32, 3× ADS1115, 2× SN74HC595N 8-Relay, RTC DS3231, Mini UPS 2S TP5100, LCD 16×2).",
    clientPitch:
      "Cukup 1 kotak utama untuk menjaga hingga 4 kolam sekaligus (Aerator + Pompa di tiap kolam).",
    plainDetail:
      "Klik untuk membuka menu kotak CoreHub: buka tutup box, zoom layar LCD 16×2, tes Hard Reset SW1, atau jalankan Update Firmware OTA.",
    relatedScenario: "normal",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "u6_rtc_lcd",
    designator: "Layar LCD 16×2",
    categoryLabel: "DISPLAY & LOG OFFLINE",
    shortLabel: "Layar LCD 16×2 I2C & RTC DS3231",
    board: "corehub",
    anchorType: "hub_lid",
    localPos: [0.0, 0.18, 0.0],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.0, 1.2],
    mainFunction:
      "Menampilkan nilai sensor, status listrik UPS, dan jumlah log LittleFS langsung di tepi kolam tanpa perlu membuka HP.",
    clientPitch:
      "Saat mati lampu & Wi-Fi putus, petambak cukup melihat layar LCD ini dan semua catatan tetap tersimpan rapi dengan stempel waktu RTC DS3231.",
    plainDetail:
      "Begitu listrik dan internet kembali menyala, seluruh catatan offline langsung disinkronkan (Auto-Sync) ke Cloud & WhatsApp/Telegram.",
    relatedScenario: "power_outage",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "u1_esp32",
    designator: "ESP32 Master",
    categoryLabel: "ISI PCB COREHUB",
    shortLabel: "Mikrokontroler ESP32 + 3× ADS1115",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.26, 0.24, -0.22],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.35, 1.05],
    mainFunction:
      "Otak utama pembaca 12 kanal ADC 16-bit (3× ADS1115), kontrol 8 relay via 2× SN74HC595N, penyimpanan LittleFS, dan Wi-Fi Dual-OTA.",
    clientPitch:
      "Tetap bekerja otomatis menjaga kolam walau internet putus total, dan dapat diperbarui jarak jauh via OTA.",
    plainDetail:
      "Setiap kolam dibaca terpisah lewat 3 modul ADS1115 (0x48, 0x49, 0x4A) agar bebas konflik Wi-Fi/ADC2.",
    relatedScenario: "ota_update",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "u2_u4_ads1115",
    designator: "3× ADS1115",
    categoryLabel: "ISI PCB COREHUB",
    shortLabel: "3× Modul ADC 16-Bit ADS1115",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [0.0, 0.2, 0.45],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.35, 1.05],
    mainFunction:
      "Membaca sinyal analog pH, TDS, dan Turbidity dari 4 kolam (total 12 kanal) secara presisi tinggi 16-bit.",
    clientPitch:
      "Pembacaan pH, kekeruhan, dan TDS jauh lebih stabil dan akurat dibanding ADC internal biasa.",
    plainDetail:
      "Terhubung lewat bus I2C 3.3V bersama RTC DS3231 dan Level Shifter BSS138.",
    relatedScenario: "tds_pulse",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "u5_u10_relays",
    designator: "8 Relay (Aerator+Pompa)",
    categoryLabel: "AKTUATOR 4 KOLAM",
    shortLabel: "2× SN74HC595N & 8 Channel Relay",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [0.55, 0.22, -0.05],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.35, 1.05],
    mainFunction:
      "Mengendalikan 4 Aerator dan 4 Pompa Air secara independen untuk Kolam 1–4, plus 4 jalur kontrol Q_TDS.",
    clientPitch:
      "Dilengkapi proteksi anti-glitch saat boot dan tombol Hard Reset SW1 yang langsung mengamankan semua relay.",
    plainDetail:
      "Dapat bekerja otomatis (AUTO ML) maupun dikendalikan manual dari web (MANUAL Override).",
    relatedScenario: "temp_hot",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "ups_oring",
    designator: "Mini UPS 2S",
    categoryLabel: "ANTI MATI LAMPU",
    shortLabel: "Baterai Mini UPS 2S (TP5100 + D1/D2 OR-ing)",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.82, 0.22, -0.35],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
    mainFunction:
      "Baterai 2S Li-Ion (8.4V) dengan auto-charger TP5100 dan dioda Schottky 1N5822 (D1/D2) untuk peralihan tanpa jeda saat PLN padam.",
    clientPitch:
      "Alat tidak pernah reboot saat listrik mati, tetap mencatat data ke LittleFS hingga 6–12 jam.",
    plainDetail:
      "Coba klik Tiang Listrik PLN untuk mematikan listrik dan melihat peralihan UPS 2S + Mode Offline secara langsung.",
    relatedScenario: "power_outage",
    showPin: true,
    requiresBoxOpen: true,
  },
  {
    id: "lm2596_u9",
    designator: "LM2596S Voltmeter",
    categoryLabel: "REGULATOR DAYA",
    shortLabel: "Step-Down LM2596S + Voltmeter 7-Segment",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.75, 0.2, 0.5],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
    mainFunction:
      "Menurunkan tegangan 12V PLN atau 8.4V UPS menjadi 5.00V stabil dengan layar voltmeter fisik.",
    clientPitch:
      "Petambak bisa langsung melihat tegangan masuk (12.1V PLN vs 8.2V Baterai) dan tegangan keluar (5.00V).",
    plainDetail:
      "Dilengkapi LDO LD1117V33 (3.3V) terpisah untuk IC eksternal agar sistem sangat stabil.",
    relatedScenario: "power_outage",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "pln_power_in",
    designator: "Tiang PLN (Klik Tes Mati Lampu)",
    categoryLabel: "SUMBER LISTRIK",
    shortLabel: "Tiang Listrik PLN & Adaptor 12V 5A",
    board: "corehub",
    anchorType: "pln_cable",
    localPos: [-2.15, 1.55, -0.55],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
    mainFunction:
      "Suplai utama 12V 5A dari PLN yang sekaligus mengisi baterai Mini UPS 2S melalui TP5100.",
    clientPitch:
      "Klik tiang ini untuk mensimulasikan mati lampu total (UPS aktif + Offline LittleFS) lalu hidupkan kembali untuk melihat Auto-Sync!",
    plainDetail:
      "Sensor MAINS_SENSE pada GPIO34 langsung mendeteksi hilangnya tegangan PLN dalam milidetik.",
    relatedScenario: "power_outage",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "waterproof_cables",
    designator: "Kabel GX16-8",
    categoryLabel: "PENGHUBUNG 2-PCB",
    shortLabel: "4 Kabel Trunk Shielded GX16-8 (3–5m)",
    board: "pondsensor",
    anchorType: "pond_cables",
    localPos: [-1.8, -0.35, 1.15],
    cameraPreset: "sensor_xray",
    petambakTarget: [-1.8, 1.55],
    mainFunction:
      "Menghubungkan tiap PCB PondSensor (Kolam 1–4) ke port P1–P4 di PCB CoreHub dalam 1 kabel rapi tahan hujan.",
    clientPitch:
      "Tidak ada kabel semrawut di pinggir kolam; cukup 1 konektor putar GX16-8 per kolam.",
    plainDetail:
      "Membawa daya 5V, kontrol TDS_EN, GND shield, pH, TDS, Turbidity, 1-Wire DS18B20, dan Float Switch.",
    relatedScenario: "tds_pulse",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "pondsensor_pcb",
    designator: "PCB PondSensor",
    categoryLabel: "PCB 2 · JUNCTION BOX IP67",
    shortLabel: "Box IP67 & PCB PondSensor (5 Sensor + Filter RC)",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.0, 0.25, 0.0],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    mainFunction:
      "Menyatukan 5 sensor kolam (pH, Suhu, TDS, Turbidity, Float) dengan 4 filter RC EMI (FL1–FL4) dan saklar Q_TDS anti ground-loop.",
    clientPitch:
      "Sinyal analog bebas noise kabel panjang dan probe TDS tidak pernah mengganggu probe pH.",
    plainDetail:
      "Klik untuk membuka Mode X-Ray 5 Sensor dan melihat aliran 5 sinyal warna masuk ke PondSensor lalu ke CoreHub.",
    relatedScenario: "tds_pulse",
    showPin: true,
    requiresBoxOpen: true,
  },
  {
    id: "q_tds_filters",
    designator: "Q_TDS Anti-Karat",
    categoryLabel: "PROTEKSI SENSOR",
    shortLabel: "Saklar High-Side PNP Q_TDS (BC327) + FL1–FL4",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.05, 0.14, 0.05],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    mainFunction:
      "Memutus-nyambung daya probe TDS secara high-side hanya saat sampling singkat.",
    clientPitch:
      "Mencegah korosi/karat pada batang elektroda TDS dan menghilangkan gangguan ground-loop pada probe pH.",
    plainDetail:
      "Dikendalikan oleh sinyal TDS_EN dari Shift Register U10 di CoreHub melalui transistor Q_DRV (BC547B).",
    relatedScenario: "tds_pulse",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "stilling_well_lele",
    designator: "5 Probe Sensor",
    categoryLabel: "SENSOR DALAM AIR",
    shortLabel: "Pipa Stilling-Well & 5 Sensor Kualitas Air",
    board: "pond",
    anchorType: "pond_underwater",
    localPos: [0.0, 0.15, -0.4],
    cameraPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
    mainFunction:
      "Melindungi 5 probe (pH, DS18B20, TDS, Turbidity Optik, Float Switch) dari benturan ikan lele.",
    clientPitch:
      "Dilengkapi Mud Watchdog untuk mengenali lumut agar pompa tidak salah menyala.",
    plainDetail:
      "Buka Lab 12 Skenario atau klik kolam untuk menguji reaksi fisik setiap sensor secara langsung!",
    relatedScenario: "mud_watchdog",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "tarpaulin_ponds",
    designator: "4 Kolam Terpal",
    categoryLabel: "KOLAM BUDIDAYA",
    shortLabel: "4 Kolam Terpal Bundar (Klik Tiap Kolam!)",
    board: "pond",
    anchorType: "pond_basin",
    localPos: [0, 0.1, 0],
    cameraPreset: "petambak_arena",
    petambakTarget: [0.1, 1.38],
    mainFunction:
      "Empat kolam terpal bundar lengkap dengan wiremesh M8, central drain, jendela pandang bening, dan 22 ikan lele 3D.",
    clientPitch:
      "Klik langsung Kolam 1, 2, 3, atau 4 untuk membuka Bubble Menu (Beri Makan, Aerator/Pompa, X-Ray Sensor, Uji Gangguan Air).",
    plainDetail:
      "Setiap kolam punya parameter pH, Suhu, TDS, Turbidity, dan ketinggian air independen yang bisa diuji real-time.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "aerator_diffuser",
    designator: "Blower & Gelembung",
    categoryLabel: "MESIN OKSIGEN KOLAM",
    shortLabel: "Mesin Blower Hi-Blow & Diffuser Uniring",
    board: "pond",
    anchorType: "pond_aerator",
    localPos: [0.0, -0.05, 0.16],
    cameraPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.05],
    mainFunction:
      "Menyuplai oksigen terlarut ke dasar 4 kolam melalui pipa manifold dan selang uniring.",
    clientPitch:
      "Menyala otomatis saat oksigen turun di dini hari atau saat pH/suhu/kekeruhan memburuk.",
    plainDetail:
      "Dapat dikontrol otomatis oleh ML Random Forest maupun manual override dari Bubble Menu kolam.",
    relatedScenario: "temp_hot",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "tank_ph_up",
    designator: "Tabung Penaik pH",
    categoryLabel: "TANGKI DOSING OTOMATIS",
    shortLabel: "Tabung Penyimpanan Cairan Penaik pH (pH Up)",
    board: "pond",
    anchorType: "tank_ph_up",
    localPos: [0, 1.05, 0],
    cameraPreset: "petambak_arena",
    petambakTarget: [-3.25, 0.55],
    mainFunction:
      "Menyimpan cairan penaik pH (pH Up) yang dialirkan otomatis melalui pipa hijau ke nozzle dosing di 4 kolam saat air terlalu asam.",
    clientPitch:
      "Saat Bot WA menerima perintah 'Naikkan pH', pompa dosing langsung mengalirkan cairan dari tabung ini ke kolam target tanpa perlu takar manual.",
    plainDetail:
      "Terhubung langsung ke 4 kolam lewat pipa khusus Penaik pH dengan aliran terkontrol otomatis.",
    relatedScenario: "ph_acid",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "tank_ph_down",
    designator: "Tabung Penurun pH",
    categoryLabel: "TANGKI DOSING OTOMATIS",
    shortLabel: "Tabung Penyimpanan Cairan Penurun pH (pH Down)",
    board: "pond",
    anchorType: "tank_ph_down",
    localPos: [0, 1.05, 0],
    cameraPreset: "petambak_arena",
    petambakTarget: [-4.05, 0.55],
    mainFunction:
      "Menyimpan cairan penurun pH (pH Down) yang dialirkan otomatis melalui pipa biru ke nozzle dosing di 4 kolam saat air terlalu basa.",
    clientPitch:
      "Mencegah lonjakan amonia beracun akibat pH tinggi dengan injeksi cairan penurun pH presisi lewat perintah Bot WA.",
    plainDetail:
      "Terhubung ke seluruh 4 kolam melalui pipa khusus Penurun pH yang terpisah agar cairan tidak tercampur.",
    relatedScenario: "ph_alkaline",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "tank_molasses",
    designator: "Tabung Molase",
    categoryLabel: "TANGKI DOSING OTOMATIS",
    shortLabel: "Tabung Penyimpanan Cairan Molase",
    board: "pond",
    anchorType: "tank_molasses",
    localPos: [0, 1.05, 0],
    cameraPreset: "petambak_arena",
    petambakTarget: [-4.85, 0.55],
    mainFunction:
      "Menyimpan cairan molase penjernih air yang dialirkan melalui pipa amber ke nozzle dosing di 4 kolam saat air keruh.",
    clientPitch:
      "Menjernihkan air keruh dan menstabilkan mikroba baik di kolam secara otomatis begitu petambak klik 'Alirkan Cairan Molase' di pop-up WA.",
    plainDetail:
      "Memiliki jalur pipa sendiri menuju nozzle tiap kolam sehingga dosis molase cepat merata.",
    relatedScenario: "turbid_dirty",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "swimming_catfish",
    designator: "Ikan Lele",
    categoryLabel: "PENGHUNI KOLAM",
    shortLabel: "Ikan Lele Budidaya",
    board: "pond",
    anchorType: "pond_fish",
    localPos: [0.18, 0.05, 0.14],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    mainFunction:
      "Menunjukkan respons biologis ikan lele secara real-time terhadap kualitas air dan pemberian pakan.",
    clientPitch:
      "Berenang tenang saat normal, naik mencari udara saat Low DO, turun ke dasar saat suhu panas, dan langsung berebut saat diberi makan!",
    plainDetail:
      "Klik kolam lalu pilih 'Beri Makan' untuk melihat ikan berkumpul menyantap pelet.",
    relatedScenario: "manual_feeding",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "feed_storage_station",
    designator: "Tong Pakan (Klik Beri Makan)",
    categoryLabel: "PAKAN & PERALATAN TAMBAK",
    shortLabel: "Gudang & Tong Penyimpanan Pelet Lele",
    board: "arena",
    anchorType: "feed_storage",
    localPos: [4.15, 0.55, -1.35],
    cameraPreset: "feed_storage",
    petambakTarget: [3.2, -0.6],
    mainFunction:
      "Tempat penyimpanan karung pelet 781-2 dan tong pakan terbuka untuk pemberian pakan manual oleh Petambak.",
    clientPitch:
      "Klik Tong Pakan ini untuk memilih kolam yang ingin diberi makan — Petambak akan berjalan mengambil ember pelet dan menaburkannya ke kolam!",
    plainDetail:
      "Hati-hati memberi makan berlebihan (overfeeding): sisa pelet yang menumpuk akan menaikkan kekeruhan & TDS secara otomatis.",
    relatedScenario: "manual_feeding",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "whatsapp_cloud_signal",
    designator: "WA / Telegram / OTA",
    categoryLabel: "INTEGRASI WEBSITE & CLOUD",
    shortLabel: "Notifikasi WA, Telegram, Email & OTA Cloud",
    board: "cloud",
    anchorType: "cloud_signal",
    localPos: [0.0, 0.48, 0.0],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.45, 1.2],
    mainFunction:
      "Mengirim peringatan anomali real-time ke WhatsApp, Telegram (@BanyuWeningAlert_bot), dan Email, serta mengirim Update Firmware OTA.",
    clientPitch:
      "Petambak langsung menerima rekomendasi tindakan lapangan + prediksi ML 1–3 jam ke depan di HP.",
    plainDetail:
      "Saat mati lampu (offline), sinyal terputus dan data disimpan lokal di LittleFS lalu otomatis tersinkron saat internet pulih.",
    relatedScenario: "ota_update",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "petambak_character",
    designator: "Petambak",
    categoryLabel: "KARAKTER INTERAKTIF",
    shortLabel: "Karakter Petambak BanyuWening",
    board: "arena",
    anchorType: "petambak",
    localPos: [0.0, 1.35, 0.0],
    cameraPreset: "petambak_closeup",
    petambakTarget: [0.1, 1.38],
    mainFunction:
      "Karakter interaktif yang bisa mengambil & menabur pakan, mengecek layar LCD saat mati lampu dengan senter, membilas lumut sensor, dan menangani anomali kolam.",
    clientPitch:
      "Bisa juga dikendalikan bebas pakai W/A/S/D, Shift lari, Space loncat, joystick, atau klik lantai mana saja!",
    plainDetail:
      "Klik karakter Petambak untuk memunculkan menu aksi cepat sesuai kondisi kolam saat ini.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: false,
  },
];

export const ARCH_CHAPTERS: ArchChapterSpec[] = [
  {
    phase: 0,
    num: "01",
    short_name: "1 Alat 4 Kolam",
    label: "Satu PCB CoreHub untuk 1–4 Kolam",
    summary:
      "Satu kotak tahan hujan IP65 di pinggir kolam menjaga sampai 4 kolam lele sekaligus. Tiap kolam dihubungkan lewat 1 kabel trunk shielded GX16-8.",
    specs: "2-PCB (1 CoreHub + 4 PondSensor) · 4 Kabel GX16-8",
    clientPitch:
      "Cukup 1 kotak utama untuk 4 kolam, jauh lebih hemat dan rapi tanpa kabel semrawut.",
    defaultScenario: "normal",
    defaultCameraPreset: "petambak_arena",
    stationName: "Area 4 Kolam Lele",
    petambakTarget: [0.1, 1.38],
    features: [
      {
        title: "4 Kabel Trunk Shielded GX16-8",
        desc: "Tiap kolam terhubung dengan 1 colokan putar kedap air menuju port P1–P4 CoreHub.",
      },
      {
        title: "Kontrol Independen per Kolam",
        desc: "Klik langsung Kolam 1–4 di 3D untuk memberi makan, mengatur aerator/pompa, atau menguji sensor.",
      },
    ],
    bomHotspotIds: ["box_ip65", "waterproof_cables", "tarpaulin_ponds"],
  },
  {
    phase: 1,
    num: "02",
    short_name: "PCB CoreHub",
    label: "Isi PCB CoreHub: ESP32, 3× ADS1115 & 8 Relay",
    summary:
      "Di dalam Box IP65 terdapat ESP32 Master, 3× ADS1115 16-bit, 2× SN74HC595N untuk 8 Relay (Aerator + Pompa di 4 kolam), RTC DS3231, LCD 16×2, dan tombol Hard Reset SW1.",
    specs: "ESP32 · 3× ADS1115 · 8 Relay · LCD 16×2 · SW1 Reset",
    clientPitch:
      "Angka kualitas air langsung terbaca di layar LCD tepi kolam tanpa harus membuka HP.",
    defaultScenario: "normal",
    defaultCameraPreset: "corehub_pcb",
    stationName: "Kotak PCB CoreHub",
    petambakTarget: [-0.35, 1.05],
    features: [
      {
        title: "8 Channel Relay (Aerator + Pompa)",
        desc: "Setiap kolam memiliki kontrol Aerator dan Pompa Air sendiri dengan proteksi anti-glitch.",
      },
      {
        title: "Layar LCD 16×2 & Buzzer Lokal",
        desc: "Memberikan status dan alarm langsung di pinggir kolam saat terjadi anomali.",
      },
    ],
    bomHotspotIds: ["u1_esp32", "u2_u4_ads1115", "u5_u10_relays", "u6_rtc_lcd"],
  },
  {
    phase: 2,
    num: "03",
    short_name: "Mini UPS & Offline",
    label: "Tetap Hidup Saat Mati Lampu & Offline LittleFS",
    summary:
      "Saat listrik PLN padam, dioda Schottky D1/D2 langsung mengalihkan daya ke Mini UPS 2S (TP5100) tanpa reboot. Saat internet mati, data disimpan di LittleFS + RTC DS3231 dan otomatis tersinkron saat PLN nyala.",
    specs: "UPS 2S 8.4V · TP5100 · LittleFS + RTC DS3231 · Auto-Sync",
    clientPitch:
      "Mati lampu dan Wi-Fi putus tidak membuat data hilang — petambak tetap bisa mengecek LCD lokal dengan senter.",
    defaultScenario: "power_outage",
    defaultCameraPreset: "ups_power",
    stationName: "Mini UPS 2S & Tiang PLN",
    petambakTarget: [-1.45, 0.65],
    features: [
      {
        title: "Seamless OR-ing Tanpa Reboot",
        desc: "Voltmeter LM2596S langsung berpindah dari 12.1V ke 8.2V UPS sambil menjaga output 5.00V stabil.",
      },
      {
        title: "Auto-Sync Saat Listrik Pulih",
        desc: "Begitu PLN & internet menyala kembali, seluruh log offline meluncur otomatis ke Cloud & WA/Telegram.",
      },
    ],
    bomHotspotIds: ["ups_oring", "lm2596_u9", "pln_power_in"],
  },
  {
    phase: 3,
    num: "04",
    short_name: "PCB PondSensor",
    label: "5 Sensor -> PCB PondSensor -> PCB CoreHub",
    summary:
      "Box IP67 di pinggir tiap kolam menyatukan 5 sensor (pH, Suhu, TDS, Turbidity, Float Switch) melalui 4 filter RC EMI (FL1–FL4) dan saklar Q_TDS (BC327) anti ground-loop & anti-karat.",
    specs: "5 Sensor · 4 Filter RC FL1–FL4 · Q_TDS BC327",
    clientPitch:
      "Elektroda TDS hanya dinyalakan sekejap saat sampling sehingga awet berbulan-bulan dan bacaan pH tetap bersih.",
    defaultScenario: "tds_pulse",
    defaultCameraPreset: "sensor_xray",
    stationName: "PCB PondSensor & X-Ray",
    petambakTarget: [-2.25, 1.85],
    features: [
      {
        title: "Mode X-Ray 5 Sensor",
        desc: "Lihat animasi fisik tiap sensor dan 5 aliran sinyal warna mengalir ke PondSensor lalu ke CoreHub.",
      },
      {
        title: "Filter RC EMI & Debounce",
        desc: "Menyaring gangguan kabel panjang dan riak air pada pelampung Float Switch.",
      },
    ],
    bomHotspotIds: ["pondsensor_pcb", "q_tds_filters", "stilling_well_lele"],
  },
  {
    phase: 4,
    num: "05",
    short_name: "Tahan Lumpur & DO",
    label: "Pipa Stilling-Well, Mud Watchdog & Aerator Otomatis",
    summary:
      "Pipa pelindung menjaga 5 probe dari ikan lele. Mud Watchdog mencegah alarm palsu saat kena lumut, Float Switch mencegah pompa kering (Anti Dry-Run), dan aerator menyala otomatis saat oksigen turun.",
    specs: "Mud Watchdog · Anti Dry-Run · Aerator Otomatis",
    clientPitch:
      "Dirancang khusus untuk kolam lele nyata yang berlumpur dan dinamis.",
    defaultScenario: "temp_hot",
    defaultCameraPreset: "underwater_lele",
    stationName: "Dalam Kolam & 5 Probe",
    petambakTarget: [-0.85, 2.35],
    features: [
      {
        title: "Uji Semua 5 Parameter Air",
        desc: "Simulasikan pH asam/basa, suhu panas/dingin, air keruh, air surut, sensor lumutan, dan mati lampu.",
      },
      {
        title: "Aksi Bilas Sensor oleh Petambak",
        desc: "Saat lumut menempel di Kolam 2, klik untuk menyuruh Petambak membilas probe secara langsung.",
      },
    ],
    bomHotspotIds: ["stilling_well_lele", "aerator_diffuser", "swimming_catfish"],
  },
  {
    phase: 5,
    num: "06",
    short_name: "Pakan, ML & Notif",
    label: "Pakan Manual Petambak, WA/Telegram, ML & OTA",
    summary:
      "Petambak menabur pakan manual dari Tong Pakan, sementara sistem memantau kualitas air dengan Random Forest Self-Learning, mengirim notifikasi WA/Telegram/Email, dan mendukung update firmware OTA.",
    specs: "WA + Telegram + Email · ML Adaptif · Dual-OTA Wi-Fi",
    clientPitch:
      "Peringatan 1–3 jam sebelum air memburuk langsung masuk ke WhatsApp & Telegram lengkap dengan tombol Acknowledge.",
    defaultScenario: "manual_feeding",
    defaultCameraPreset: "feed_storage",
    stationName: "Tong Pakan & Cloud",
    petambakTarget: [3.2, -0.6],
    features: [
      {
        title: "Interaksi Pakan Manual & Overfeeding",
        desc: "Klik kolam atau Tong Pakan agar Petambak mengambil ember pelet & menaburkannya ke kolam.",
      },
      {
        title: "Multi-Channel Alert & OTA Wi-Fi",
        desc: "Mockup HP menampilkan pesan WhatsApp, Telegram, & Email real-time serta simulasi update firmware OTA.",
      },
    ],
    bomHotspotIds: ["feed_storage_station", "whatsapp_cloud_signal", "petambak_character"],
  },
];
