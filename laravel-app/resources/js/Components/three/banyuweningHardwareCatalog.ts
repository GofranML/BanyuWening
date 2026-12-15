export type CoreHubPhase = 0 | 1 | 2 | 3 | 4 | 5;

export type SimulationScenarioId =
  | "normal"
  | "power_outage"
  | "low_do_fuzzy"
  | "mud_watchdog"
  | "tds_pulse"
  | "feeder_cloud";

export type CameraFocusPresetId =
  | "petambak_arena"
  | "corehub_pcb"
  | "ups_power"
  | "pondsensor_pcb"
  | "underwater_lele"
  | "feeder_cloud";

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
  | "pond_fish"
  | "feeder_gantry"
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
    label: "Lihat Seluruh 4 Kolam & Petambak",
    shortLabel: "4 Kolam",
    yaw: 0.42,
    pitch: 0.44,
    dist: 7.2,
    lookAt: [0, 0.2, 0.95],
    explodeHub: 0,
    explodePondBox: 0,
    followPetambak: true,
  },
  corehub_pcb: {
    id: "corehub_pcb",
    label: "Lihat Isi Kotak Kendali Utama",
    shortLabel: "Isi Kotak Utama",
    yaw: 0.56,
    pitch: 0.56,
    dist: 4.35,
    lookAt: [0, 0.95, 0.05],
    explodeHub: 1.0,
    explodePondBox: 0.15,
  },
  ups_power: {
    id: "ups_power",
    label: "Lihat Baterai Cadangan Anti Mati Listrik",
    shortLabel: "Baterai Cadangan",
    yaw: -0.78,
    pitch: 0.46,
    dist: 4.45,
    lookAt: [-0.45, 0.72, 0.05],
    explodeHub: 0.88,
    explodePondBox: 0.1,
  },
  pondsensor_pcb: {
    id: "pondsensor_pcb",
    label: "Lihat Kotak Sensor Pinggir Kolam",
    shortLabel: "Kotak Sensor",
    yaw: -0.45,
    pitch: 0.48,
    dist: 3.15,
    lookAt: [-2.85, 0.25, 2.05],
    explodeHub: 0.08,
    explodePondBox: 1.0,
  },
  underwater_lele: {
    id: "underwater_lele",
    label: "Lihat Dalam Air: Pipa Sensor & Ikan Lele",
    shortLabel: "Dalam Kolam & Lele",
    yaw: 0.28,
    pitch: 0.34,
    dist: 4.15,
    lookAt: [-0.95, -0.15, 2.75],
    explodeHub: 0.05,
    explodePondBox: 0.42,
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Lihat Pakan Otomatis & Kabar WhatsApp",
    shortLabel: "Pakan & Kabar WA",
    yaw: 0.68,
    pitch: 0.4,
    dist: 7.45,
    lookAt: [0.35, 1.05, 0.95],
    explodeHub: 0.2,
    explodePondBox: 0.12,
  },
};

export const SIMULATION_SCENARIOS: Record<SimulationScenarioId, SimulationScenarioSpec> = {
  normal: {
    id: "normal",
    label: "Kondisi Normal & Ikan Lele Tenang",
    shortLabel: "Kondisi Normal",
    tone: "aman",
    badgeText: "AMAN · 4 KOLAM SEHAT",
    powerSource: "Listrik PLN (Mengisi Baterai)",
    vbusVolt: "Listrik PLN",
    vsysVolt: "Stabil",
    espUptimeText: "Alat berjalan normal",
    ph: "7,18",
    tempC: "28,3°C",
    tdsPpm: "412 (Aman)",
    doEst: "6,2 (Cukup)",
    relayStateText: "Aerator menyala hemat",
    littleFsText: "Tersambung & kirim kabar WA",
    fishBehaviorText: "Ikan lele berenang tenang di dalam kolam",
    lcdLine1: "KOLAM1:pH7.2 28C",
    lcdLine2: "AIR AMAN PLN:ON ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "KABAR WHATSAPP · AMAN",
    waMessage: "4 Kolam sehat. Perkiraan 1-3 jam aman.",
    plainNarration:
      "Kondisi 4 kolam sehat. Listrik rumah atau tambak menyalakan alat sekaligus mengisi baterai cadangan secara otomatis, sementara ikan lele berenang tenang di dalam kolam.",
    recommendedPreset: "petambak_arena",
    petambakTarget: [0.1, 1.35],
  },
  power_outage: {
    id: "power_outage",
    label: "Saat Listrik PLN Mati",
    shortLabel: "Listrik Mati",
    tone: "waspada",
    badgeText: "LISTRIK MATI · BATERAI CADANGAN AKTIF",
    powerSource: "Baterai Cadangan di Dalam Kotak",
    vbusVolt: "Baterai Cadangan",
    vsysVolt: "Tetap Menyala",
    espUptimeText: "Pindah otomatis tanpa mati",
    ph: "7,14",
    tempC: "28,1°C",
    tdsPpm: "418 (Aman)",
    doEst: "5,9 (Cukup)",
    relayStateText: "Tetap memantau tanpa internet",
    littleFsText: "Simpan catatan air 3 hari",
    fishBehaviorText: "Kolam tetap terpantau walau listrik padam",
    lcdLine1: "PLN:MATI BATERAI",
    lcdLine2: "SIMPAN DATA 3HR ",
    voltmeterIn: "08.2",
    voltmeterOut: "5.00",
    waTitle: "INFO WHATSAPP · PLN MATI",
    waMessage: "Baterai cadangan aktif. Data aman 3 hari.",
    plainNarration:
      "Saat listrik PLN padam tengah malam, baterai cadangan di dalam kotak langsung menyambung seketika tanpa membuat alat mati. Catatan kondisi air disimpan aman sampai 3 hari dan dikirim ke WhatsApp saat listrik menyala lagi.",
    recommendedPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
  },
  low_do_fuzzy: {
    id: "low_do_fuzzy",
    label: "Saat Oksigen Turun Dini Hari",
    shortLabel: "Oksigen Turun",
    tone: "bahaya",
    badgeText: "OKSIGEN TURUN · AERATOR MENYALA OTOMATIS",
    powerSource: "Listrik PLN + Saklar Aerator Aktif",
    vbusVolt: "Listrik PLN",
    vsysVolt: "Saklar Aktif",
    espUptimeText: "Respon cepat otomatis",
    ph: "6,62",
    tempC: "29,6°C",
    tdsPpm: "548 (Agak Pekat)",
    doEst: "3,4 ke 6,1 (Pulih)",
    relayStateText: "Aerator & pompa menyala",
    littleFsText: "Kirim peringatan ke WhatsApp",
    fishBehaviorText: "Lele mulai naik mencari udara lalu tenang saat aerator menyala",
    lcdLine1: "OKSIGEN TURUN!  ",
    lcdLine2: "AERATOR MENYALA ",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    waTitle: "PERINGATAN WA · OKSIGEN",
    waMessage: "Oksigen turun! Aerator nyala otomatis.",
    plainNarration:
      "Simulasi jam 2 dini hari: udara di dalam air berkurang sehingga ikan lele mulai naik ke permukaan. Alat langsung menyalakan gelembung aerator secara otomatis untuk mengembalikan oksigen kolam.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-0.8, 2.35],
  },
  mud_watchdog: {
    id: "mud_watchdog",
    label: "Saat Sensor Tertutup Lumut / Lumpur",
    shortLabel: "Sensor Kotor",
    tone: "bahaya",
    badgeText: "KOLAM 2: SENSOR KOTOR · OTOMATIS DIABAIKAN",
    powerSource: "Listrik PLN · Cek Sensor Aktif",
    vbusVolt: "Listrik PLN",
    vsysVolt: "Cek Sensor Aktif",
    espUptimeText: "Tahan alarm palsu",
    ph: "7,12",
    tempC: "28,4°C",
    tdsPpm: "430 (Aman)",
    doEst: "5,8 (Cukup)",
    relayStateText: "Pompa tidak salah menyala",
    littleFsText: "Kirim pengingat bersihkan sensor ke WA",
    fishBehaviorText: "Pipa pelindung menjaga sensor dari tabrakan ikan lele",
    lcdLine1: "SENSOR2 KOTOR   ",
    lcdLine2: "ABAIKAN+INFO WA ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "PENGINGAT WA · BILAS SENSOR",
    waMessage: "Sensor Kolam 2 kotor lumut. Pompa aman.",
    plainNarration:
      "Sensor kekeruhan Kolam 2 tertutup lumut tebal. Alat otomatis mengenali bacaan yang tidak wajar dan mengabaikannya sementara supaya pompa tidak salah menyala, lalu mengingatkan Anda lewat WhatsApp untuk membilas sensor.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
  },
  tds_pulse: {
    id: "tds_pulse",
    label: "Cara Alat Mencegah Sensor Cepat Karatan",
    shortLabel: "Cegah Sensor Karat",
    tone: "brand",
    badgeText: "PENGAWET SENSOR · TIDAK CEPAT KARATAN",
    powerSource: "Listrik Hemat (Nyala Hanya Saat Mengukur)",
    vbusVolt: "Listrik Hemat",
    vsysVolt: "Hanya Saat Ukur",
    espUptimeText: "Sensor lebih awet",
    ph: "7,20 (Stabil)",
    tempC: "28,2°C",
    tdsPpm: "408 (Aman)",
    doEst: "6,3 (Cukup)",
    relayStateText: "Bacaan pH tetap bersih & akurat",
    littleFsText: "Bebas gangguan arus pompa",
    fishBehaviorText: "Air tetap aman, batang sensor tahan berbulan-bulan",
    lcdLine1: "UKUR KEPEKATAN  ",
    lcdLine2: "pH TETAP AKURAT ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "STATUS WA · SENSOR AWET",
    waMessage: "Mode anti-karat aktif. Bacaan pH bersih.",
    plainNarration:
      "Alat biasa sering rusak dalam 2 minggu karena besi sensor terus dialiri listrik di dalam air sampai berkarat. Di BanyuWening, sensor kepekatan air hanya dinyalakan sekejap saat mengukur supaya awet berbulan-bulan dan tidak mengganggu sensor pH.",
    recommendedPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Pakan Otomatis & Perkiraan Air 1–3 Jam",
    shortLabel: "Pakan & Kabar WA",
    tone: "brand",
    badgeText: "PAKAN OTOMATIS · PERKIRAAN AIR 1–3 JAM",
    powerSource: "Listrik PLN + Penebar Pakan Otomatis",
    vbusVolt: "Listrik PLN",
    vsysVolt: "Penebar Pakan Aktif",
    espUptimeText: "Diawasi teknisi 24 jam",
    ph: "7,16",
    tempC: "28,5°C",
    tdsPpm: "425 (Aman)",
    doEst: "6,1 (3 Jam Aman)",
    relayStateText: "Penebar pakan berjalan ke 4 kolam",
    littleFsText: "Perkiraan air dikirim ke WA",
    fishBehaviorText: "Ikan lele berkumpul menyantap pakan otomatis",
    lcdLine1: "TEBAR PAKAN 1-4 ",
    lcdLine2: "3 JAM DEPAN:AMAN",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "WHATSAPP · PAKAN & PREDIKSI",
    waMessage: "Pakan 4 kolam ditebar. 3 jam ke depan aman.",
    plainNarration:
      "Kotak kendali siap dihubungkan ke alat penebar pakan otomatis untuk 4 kolam sekaligus, sambil memperkirakan kondisi air 1 sampai 3 jam ke depan dan memberi kabar ke WhatsApp sebelum ikan sempat stres.",
    recommendedPreset: "feeder_cloud",
    petambakTarget: [1.5, 1.15],
  },
};

export const HARDWARE_HOTSPOTS: HardwareHotspotSpec[] = [
  {
    id: "box_ip65",
    designator: "Kotak Utama",
    categoryLabel: "KOTAK KENDALI UTAMA",
    shortLabel: "Kotak Kendali Tahan Hujan",
    board: "corehub",
    anchorType: "hub_box",
    localPos: [0, 0.25, 0.55],
    cameraPreset: "petambak_arena",
    petambakTarget: [0.0, 1.15],
    mainFunction:
      "Melindungi seluruh mesin pengendali kolam dari hujan, panas matahari, cipratan air, dan debu di area tambak.",
    clientPitch:
      "Cukup pasang 1 kotak utama ini di pinggir kolam untuk mengatur sampai 4 kolam lele sekaligus, sehingga biaya jauh lebih hemat dan pemasangan rapi.",
    plainDetail:
      "Dilengkapi karet penutup rapat, pengunci samping, tombol darurat merah di samping kotak untuk mematikan semua saklar seketika, dan colokan putar kedap air di bagian depan.",
    relatedScenario: "normal",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "u6_rtc_lcd",
    designator: "Layar Angka",
    categoryLabel: "KOTAK KENDALI UTAMA",
    shortLabel: "Layar Angka & Memori 3 Hari",
    board: "corehub",
    anchorType: "hub_lid",
    localPos: [0.0, 0.16, 0.0],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.0, 1.15],
    mainFunction:
      "Menampilkan pH, suhu, kepekatan air, dan status listrik secara langsung di tutup kotak pinggir kolam.",
    clientPitch:
      "Petambak bisa langsung membaca kondisi kolam sambil berjalan keliling tanpa harus selalu membuka HP.",
    plainDetail:
      "Di dalamnya juga ada jam internal dan penyimpanan cadangan hingga 3 hari. Kalau internet di tambak mati, semua catatan air tetap aman dan terkirim otomatis begitu WiFi menyala lagi.",
    relatedScenario: "normal",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "u1_esp32",
    designator: "Otak Alat",
    categoryLabel: "ISI KOTAK UTAMA",
    shortLabel: "Otak Pengendali Otomatis",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.26, 0.24, -0.22],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.35, 0.95],
    mainFunction:
      "Mengatur seluruh pembacaan sensor 4 kolam dan memutuskan kapan aerator atau pompa harus menyala secara otomatis.",
    clientPitch:
      "Tetap bekerja penuh menjaga kolam walau WiFi mati total tengah malam, karena keputusan aerator diambil langsung di dalam kotak.",
    plainDetail:
      "Dipasang dengan dudukan soket yang mudah dilepas-pasang bila suatu saat perlu diservis, sehingga perawatan bisa dilakukan cepat oleh teknisi lokal.",
    relatedScenario: "normal",
    showPin: true,
    requiresBoxOpen: true,
  },
  {
    id: "u2_u4_ads1115",
    designator: "Pembaca Sensor",
    categoryLabel: "ISI KOTAK UTAMA",
    shortLabel: "Pembaca Sensor 4 Kolam",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [0.0, 0.16, 0.45],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.15, 0.98],
    mainFunction:
      "Membaca angka pH, kepekatan air, dan kekeruhan dari 4 kolam secara terpisah dengan ketelitian tinggi.",
    clientPitch:
      "Hasil bacaan Kolam 1, 2, 3, dan 4 tidak akan saling bercampur, jadi petambak tahu persis kolam mana yang sedang butuh perhatian.",
    plainDetail:
      "Dirancang agar tahan terhadap gangguan sinyal WiFi atau mesin pompa di sekitar kolam sehingga angka yang muncul tetap stabil siang dan malam.",
    relatedScenario: "mud_watchdog",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "u5_u10_relays",
    designator: "Saklar Otomatis",
    categoryLabel: "ISI KOTAK UTAMA",
    shortLabel: "8 Saklar Aerator & Pompa",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [0.52, 0.22, -0.05],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.45, 0.95],
    mainFunction:
      "Menyalakan dan mematikan hingga 4 aerator dan 4 pompa air listrik rumah (220V) secara otomatis sesuai kondisi air.",
    clientPitch:
      "Petambak tidak perlu begadang menyalakan aerator dini hari, sekaligus menghemat tagihan listrik karena mesin hanya menyala saat dibutuhkan.",
    plainDetail:
      "Dilengkapi pengaman listrik agar aman disentuh dan mencegah pompa menyala keliru saat listrik baru hidup kembali setelah padam.",
    relatedScenario: "low_do_fuzzy",
    showPin: true,
    requiresBoxOpen: true,
  },
  {
    id: "ups_oring",
    designator: "Baterai Cadangan",
    categoryLabel: "ISI KOTAK UTAMA",
    shortLabel: "Baterai Anti Mati Listrik",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.88, 0.22, -0.45],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
    mainFunction:
      "Menjadi sumber tenaga cadangan otomatis di dalam kotak saat listrik PLN di area tambak padam.",
    clientPitch:
      "Saat listrik mati tengah malam, alat tidak ikut mati dan langsung mengirim kabar ke WhatsApp agar petambak cepat tahu.",
    plainDetail:
      "Begitu listrik PLN kembali menyala, baterai cadangan langsung terisi ulang secara otomatis tanpa perlu dicabut atau dicas terpisah.",
    relatedScenario: "power_outage",
    showPin: true,
    requiresBoxOpen: true,
  },
  {
    id: "lm2596_u9",
    designator: "Penstabil Listrik",
    categoryLabel: "ISI KOTAK UTAMA",
    shortLabel: "Penstabil Arus & Layar Tegangan",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.84, 0.18, 0.38],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
    mainFunction:
      "Menjaga aliran listrik di dalam kotak selalu rata dan aman meskipun tegangan listrik tambak sering naik-turun.",
    clientPitch:
      "Mencegah alat rusak atau mati mendadak saat aerator dan pompa besar baru saja menyala.",
    plainDetail:
      "Dilengkapi layar angka tegangan kecil di dalamnya agar teknisi atau pemilik tambak mudah mengecek kesehatan listrik dan baterai.",
    relatedScenario: "power_outage",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "pln_power_in",
    designator: "Kabel Listrik PLN",
    categoryLabel: "SUMBER LISTRIK",
    shortLabel: "Kabel Listrik Utama (PLN)",
    board: "corehub",
    anchorType: "pln_cable",
    localPos: [-1.72, 0.06, -0.35],
    cameraPreset: "ups_power",
    petambakTarget: [-1.55, 0.55],
    mainFunction:
      "Menyalurkan listrik harian dari stopkontak tambak untuk menyalakan alat dan mengisi baterai cadangan.",
    clientPitch:
      "Hanya memakai adaptor tegangan rendah yang aman di area lembap dekat air kolam.",
    plainDetail:
      "Lampu hijau menandakan listrik PLN aktif. Saat listrik padam, warna berubah merah dan kotak otomatis beralih ke baterai cadangan tanpa jeda.",
    relatedScenario: "power_outage",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "waterproof_cables",
    designator: "Kabel 4 Kolam",
    categoryLabel: "SAMBUNGAN KOLAM",
    shortLabel: "Colokan & Kabel Kedap Air (3–5m)",
    board: "corehub",
    anchorType: "pond_cables",
    localPos: [-0.55, -0.42, 1.35],
    cameraPreset: "petambak_arena",
    petambakTarget: [-0.6, 1.45],
    mainFunction:
      "Menghubungkan kotak kendali utama ke masing-masing kolam (Kolam 1 sampai 4) dengan 1 kabel rapi per kolam.",
    clientPitch:
      "Pinggiran kolam tidak semrawut oleh kabel berserakan, dan colokan putarnya rapat sehingga aman dari hujan lebat.",
    plainDetail:
      "Titik cahaya yang mengalir sepanjang kabel menggambarkan data pH, suhu, kekeruhan, dan ketinggian air yang dikirim terus-menerus dari kolam ke kotak utama.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "pondsensor_pcb",
    designator: "Kotak Pinggir Kolam",
    categoryLabel: "PINGGIR KOLAM",
    shortLabel: "Kotak Sensor Kedap Air Tiap Kolam",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.0, 0.28, 0.0],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    mainFunction:
      "Menggabungkan 5 kabel sensor di setiap kolam menjadi 1 jalur kabel utama yang rapi dan tahan cipratan air.",
    clientPitch:
      "Saat kolam hendak dikuras atau panen lele, petambak cukup memutar dan melepas 1 colokan tanpa membongkar kabel satu per satu.",
    plainDetail:
      "Dipasang tepat di atas pipa pelindung sensor dengan penutup kedap air dan peredam gangguan listrik dari pompa kolam.",
    relatedScenario: "tds_pulse",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "q_tds_filters",
    designator: "Pengawet Sensor",
    categoryLabel: "PINGGIR KOLAM",
    shortLabel: "Pelindung Anti-Karat Sensor",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.22, 0.16, 0.12],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    mainFunction:
      "Mencegah batang sensor kepekatan air cepat berkarat sekaligus menjaga bacaan pH tidak terganggu arus listrik.",
    clientPitch:
      "Menghemat biaya perawatan karena batang sensor tahan berbulan-bulan, bukan rusak dalam 2 minggu seperti alat biasa.",
    plainDetail:
      "Cara kerjanya sederhana: sensor kepekatan air hanya dinyalakan sekejap saat mengambil angka lalu dimatikan lagi sampai jadwal ukur berikutnya.",
    relatedScenario: "tds_pulse",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "stilling_well_lele",
    designator: "Pipa & 5 Sensor",
    categoryLabel: "DALAM KOLAM LELE",
    shortLabel: "Pipa Pelindung & 5 Sensor Air",
    board: "pond",
    anchorType: "pond_underwater",
    localPos: [0.0, 0.24, -0.26],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    mainFunction:
      "Melindungi 5 sensor air (pH, suhu, kepekatan air, kekeruhan, dan pelampung batas air) di dalam pipa berlubang.",
    clientPitch:
      "Sensor aman dari benturan gerombolan ikan lele yang aktif, dan pompa otomatis berhenti jika air kolam surut terlalu rendah.",
    plainDetail:
      "Air kolam masuk perlahan lewat celah lubang pipa sehingga bacaan lebih tenang. Untuk perawatan mingguan, pipa dan sensor tinggal diangkat lalu dibilas air bersih.",
    relatedScenario: "mud_watchdog",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "tarpaulin_ponds",
    designator: "Kolam Terpal",
    categoryLabel: "AREA KOLAM LELE",
    shortLabel: "Kolam Terpal Bundar (1–4 Kolam)",
    board: "pond",
    anchorType: "pond_basin",
    localPos: [0.0, 0.12, 0.35],
    cameraPreset: "petambak_arena",
    petambakTarget: [0.0, 2.15],
    mainFunction:
      "Wadah budidaya lele bundar dengan rangka besi wiremesh, pipa ring penguat atas, dan saluran pembuangan tengah.",
    clientPitch:
      "BanyuWening mendukung mulai dari 1 kolam, 2 kolam, hingga 4 kolam sekaligus tanpa perlu mengganti kotak kendali utama.",
    plainDetail:
      "Dinding kolam pada simulasi dibuat bening agar Anda dapat langsung melihat cara kerja pipa sensor, gelembung aerator, dan gerak ikan lele di dalam air.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "aerator_diffuser",
    designator: "Gelembung Aerator",
    categoryLabel: "DALAM KOLAM LELE",
    shortLabel: "Selang & Batu Gelembung Aerator",
    board: "pond",
    anchorType: "pond_aerator",
    localPos: [0.0, -0.1, 0.16],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    mainFunction:
      "Menyemburkan gelembung udara halus dari dasar kolam untuk menambah oksigen terlarut di dalam air.",
    clientPitch:
      "Menyala otomatis terutama saat dini hari ketika oksigen air turun, mencegah ikan lele stres atau mati lemas.",
    plainDetail:
      "Saat simulasi Oksigen Turun aktif, Anda bisa melihat semburan gelembung aerator langsung meningkat deras untuk memulihkan kualitas air.",
    relatedScenario: "low_do_fuzzy",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "swimming_catfish",
    designator: "Ikan Lele",
    categoryLabel: "DALAM KOLAM LELE",
    shortLabel: "Ikan Lele Budidaya",
    board: "pond",
    anchorType: "pond_fish",
    localPos: [0.18, 0.02, 0.14],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    mainFunction:
      "Menunjukkan reaksi alami ikan lele terhadap perubahan kondisi air di dalam kolam.",
    clientPitch:
      "Membantu petambak memahami tanda awal stres ikan: lele berenang tenang saat air sehat, dan mulai naik ke permukaan saat oksigen menipis.",
    plainDetail:
      "Coba tekan tombol simulasi Oksigen Turun atau Pakan & Kabar WA di bawah untuk melihat perubahan perilaku renang ikan lele secara langsung.",
    relatedScenario: "low_do_fuzzy",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "silo_feeder_gantry",
    designator: "Pakan Otomatis",
    categoryLabel: "PAKAN OTOMATIS",
    shortLabel: "Tangki & Rel Penebar Pakan",
    board: "cloud",
    anchorType: "feeder_gantry",
    localPos: [3.25, 1.05, 2.25],
    cameraPreset: "feeder_cloud",
    petambakTarget: [1.85, 1.35],
    mainFunction:
      "Menyimpan stok pelet di tangki tertutup dan menebarkan pakan secara merata ke atas 4 kolam sesuai jadwal.",
    clientPitch:
      "Mengurangi pakan terbuang yang bisa merusak air kolam, serta meringankan tenaga petambak untuk pemberian pakan rutin.",
    plainDetail:
      "Kotak kendali utama sudah menyediakan sambungan siap pakai ke rel penebar pakan ini, sehingga petambak bisa menambahkannya kapan saja.",
    relatedScenario: "feeder_cloud",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "whatsapp_cloud_signal",
    designator: "Kabar WhatsApp",
    categoryLabel: "KABAR WHATSAPP & PREDIKSI",
    shortLabel: "Pemancar Sinyal & Kabar WhatsApp",
    board: "cloud",
    anchorType: "cloud_signal",
    localPos: [0.0, 0.45, 0.0],
    cameraPreset: "feeder_cloud",
    petambakTarget: [0.45, 1.15],
    mainFunction:
      "Mengirim laporan kondisi kolam dan peringatan dini 1 sampai 3 jam sebelum air memburuk langsung ke WhatsApp HP Anda.",
    clientPitch:
      "Petambak bisa bertindak lebih cepat sebelum ikan sempat sakit, serta mendapat pengingat rutin untuk membersihkan sensor atau mengecek listrik padam.",
    plainDetail:
      "Jika internet sedang putus, alat tetap bekerja otomatis di pinggir kolam tanpa terkunci, dan semua catatan air akan menyusul dikirim saat sinyal kembali.",
    relatedScenario: "feeder_cloud",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "petambak_character",
    designator: "Petambak",
    categoryLabel: "KARAKTER PETAMBAK",
    shortLabel: "Petambak Lele (Karakter Anda)",
    board: "arena",
    anchorType: "petambak",
    localPos: [0.0, 1.18, 0.0],
    cameraPreset: "petambak_arena",
    petambakTarget: [0.1, 1.35],
    mainFunction:
      "Karakter petambak interaktif yang berjaga di dek kolam sambil memantau kondisi 4 kolam dari HP.",
    clientPitch:
      "Anda bisa menggerakkan petambak berkeliling area tambak memakai tombol bulat (joystick) di kiri bawah, tombol W/A/S/D, atau klik lantai kayu dek.",
    plainDetail:
      "Saat petambak berjalan mendekati lingkaran penanda di dek, tombol pintas akan muncul untuk langsung melihat detail bagian alat di dekatnya.",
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
    label: "Satu Kotak Kendali untuk 1–4 Kolam",
    summary:
      "Satu kotak utama tahan air melayani hingga 4 kolam terpal yang berdekatan milik satu petambak. Kabel dan colokan kedap air sepanjang 3–5 meter menjaga hasil bacaan tetap rapi dan akurat.",
    specs: "4 colokan kedap air · 1–4 pipa pelindung sensor · Jangkauan 3–5 meter",
    clientPitch:
      "Cukup beli 1 kotak utama untuk menjaga sampai 4 kolam sekaligus, sehingga biaya pemasangan jauh lebih hemat dibanding membeli alat terpisah untuk tiap kolam.",
    defaultScenario: "normal",
    defaultCameraPreset: "petambak_arena",
    stationName: "Area 4 Kolam Lele",
    petambakTarget: [0.1, 1.35],
    features: [
      {
        title: "4 Colokan Kabel Kedap Air (Jangkauan 3–5 Meter)",
        desc: "Setiap kolam terhubung lewat 1 kabel rapi tahan hujan menuju kotak sensor di pinggir kolam sehingga pinggiran kolam tidak penuh kabel.",
      },
      {
        title: "Bisa Mulai Bertahap (1 Kolam, 2 Kolam, lalu 4 Kolam)",
        desc: "Petambak bisa mulai dari 1 atau 2 kolam dulu, lalu menambah sensor untuk kolam ke-3 dan ke-4 kapan saja tanpa perlu mengganti kotak utama.",
      },
      {
        title: "Rapi, Awet & Mudah Diservis Teknisi Lokal",
        desc: "Komponen di dalamnya disusun rapi dan mudah diganti apabila ada kerusakan, tanpa harus mengirim alat jauh ke luar kota.",
      },
    ],
    bomHotspotIds: ["box_ip65", "waterproof_cables", "tarpaulin_ponds"],
  },
  {
    phase: 1,
    num: "02",
    short_name: "Isi Kotak Utama",
    label: "Isi Kotak Utama yang Rapi & Mudah Dirawat",
    summary:
      "Di dalam kotak utama terdapat otak pengendali, pembaca sensor yang teliti, layar angka di tutup kotak, dan 8 saklar otomatis untuk menyalakan aerator serta pompa air.",
    specs: "Layar angka di alat · 8 saklar aerator & pompa · Kotak tahan hujan",
    clientPitch:
      "Tanpa kabel semrawut di dalam kotak, angka air langsung terbaca di layar pinggir kolam tanpa harus membuka HP, dan perawatannya mudah.",
    defaultScenario: "normal",
    defaultCameraPreset: "corehub_pcb",
    stationName: "Kotak Kendali Utama",
    petambakTarget: [-0.35, 0.95],
    features: [
      {
        title: "Otak Pengendali dengan Sinyal WiFi Kuat",
        desc: "Dirancang khusus agar sinyal WiFi di area kolam tetap lancar sambil menjalankan kendali otomatis langsung dari dalam kotak.",
      },
      {
        title: "Pembaca Sensor Teliti untuk 4 Kolam Terpisah",
        desc: "Membaca pH, kepekatan air, dan kekeruhan tiap kolam secara terpisah sehingga hasil Kolam 1 sampai Kolam 4 tidak saling tercampur.",
      },
      {
        title: "8 Saklar Otomatis untuk Aerator & Pompa 220V",
        desc: "Mengatur hingga 4 aerator dan 4 pompa listrik rumah dengan pengaman khusus agar tidak menyala sendiri secara keliru saat listrik baru hidup.",
      },
      {
        title: "Layar Pinggir Kolam & Tombol Darurat 1 Klik",
        desc: "Angka kondisi air terlihat langsung di kotak, tersedia colokan cadangan sensor oksigen, dan 1 tombol darurat untuk mematikan semua saklar seketika.",
      },
    ],
    bomHotspotIds: ["u1_esp32", "u2_u4_ads1115", "u5_u10_relays", "u6_rtc_lcd"],
  },
  {
    phase: 2,
    num: "03",
    short_name: "Tahan Mati Listrik",
    label: "Tetap Menyala Saat Mati Listrik & Tanpa Internet",
    summary:
      "Saat listrik PLN padam, baterai cadangan di dalam kotak langsung menyambung seketika tanpa membuat alat mati. Bila WiFi terputus, alat tetap menyimpan catatan air hingga 3 hari dan fungsi utama gratis selamanya.",
    specs: "Baterai cadangan otomatis · Simpan data 3 hari · Gratis tanpa langganan",
    clientPitch:
      "Listrik padam dan WiFi mati tengah malam tidak lagi bikin panik: alat tetap hidup, mencatat data 3 hari, dan tidak pernah terkunci meski tanpa langganan.",
    defaultScenario: "power_outage",
    defaultCameraPreset: "ups_power",
    stationName: "Baterai Cadangan & Listrik",
    petambakTarget: [-1.45, 0.55],
    features: [
      {
        title: "Baterai Cadangan Menyambung Seketika Tanpa Mati",
        desc: "Adaptor listrik otomatis mengisi baterai cadangan. Begitu PLN padam, baterai langsung menopang kotak kendali tanpa jeda.",
      },
      {
        title: "Kabar Langsung ke WhatsApp Saat Listrik Padam",
        desc: "Alat langsung mendeteksi saat listrik tambak mati atau baterai mulai habis lalu mengirim peringatan ke WhatsApp Anda.",
      },
      {
        title: "Penstabil Listrik Dua Tahap",
        desc: "Menjaga aliran listrik di dalam kotak tetap stabil meski tegangan PLN di sekitar kolam sering naik-turun.",
      },
      {
        title: "Simpan Catatan 3 Hari & Tetap Jalan Tanpa Internet",
        desc: "Data air disimpan rapi di dalam alat hingga 3 hari saat WiFi mati lalu dikirim otomatis begitu internet menyala lagi. Fungsi utama gratis selamanya.",
      },
    ],
    bomHotspotIds: ["ups_oring", "lm2596_u9", "pln_power_in"],
  },
  {
    phase: 3,
    num: "04",
    short_name: "Sensor Awet",
    label: "Kotak Sensor Kolam yang Awet & Tidak Cepat Karatan",
    summary:
      "Kotak kedap air di pinggir tiap kolam menyatukan 5 sensor ke 1 kabel utama, dilengkapi pengawet sensor agar batang sensor kepekatan air tidak cepat berkarat dan bacaan pH tetap bersih.",
    specs: "Kotak tahan hujan tiap kolam · Cegah sensor karatan · Tahan gangguan pompa",
    clientPitch:
      "Alat biasa sering rusak dalam 2 minggu karena sensor karatan dan mengacaukan angka pH. BanyuWening mencegah karat langsung dari cara kerja alatnya.",
    defaultScenario: "tds_pulse",
    defaultCameraPreset: "pondsensor_pcb",
    stationName: "Kolam 1 · Kotak Sensor Kedap Air",
    petambakTarget: [-2.25, 1.85],
    features: [
      {
        title: "Sensor Kepekatan Air Nyala Sekejap Saja",
        desc: "Sensor hanya dialiri listrik sesaat ketika mengukur, sehingga batang sensor tidak cepat berkarat dan tidak mengganggu bacaan sensor pH di air yang sama.",
      },
      {
        title: "Peredam Gangguan Listrik Pompa & Riak Air",
        desc: "Menjaga angka pH, kekeruhan, dan pelampung air tetap tenang dan akurat meski pompa air listrik 220V menyala di dekat kolam.",
      },
      {
        title: "5 Sensor Lengkap dalam 1 Kotak Ringkas",
        desc: "Mencakup sensor pH, kepekatan air, kekeruhan, suhu tahan air, dan pelampung ketinggian air agar pompa tidak menyala saat air surut.",
      },
    ],
    bomHotspotIds: ["pondsensor_pcb", "q_tds_filters", "stilling_well_lele"],
  },
  {
    phase: 4,
    num: "05",
    short_name: "Tahan Lumpur",
    label: "Pipa Pelindung Lumpur & Aerator Menyala Otomatis",
    summary:
      "Pipa berlubang melindungi 5 sensor dari tabrakan ikan lele, pemeriksaan sensor otomatis mengabaikan bacaan saat sensor kotor tertutup lumut, dan aerator langsung menyala seketika saat oksigen turun.",
    specs: "Pipa pelindung sensor · Deteksi sensor kotor · Aerator menyala seketika",
    clientPitch:
      "Dirancang khusus untuk kondisi nyata kolam lele yang keruh, berlumpur, dan ikannya aktif, bukan hanya alat percobaan untuk air jernih.",
    defaultScenario: "low_do_fuzzy",
    defaultCameraPreset: "underwater_lele",
    stationName: "Dalam Kolam Lele & Pipa Sensor",
    petambakTarget: [-0.85, 2.35],
    features: [
      {
        title: "Pipa Pelindung dari Tabrakan Ikan & Lumpur",
        desc: "Air kolam masuk perlahan lewat celah berlubang sehingga sensor pH dan kekeruhan aman dari benturan gerombolan ikan lele serta arus pompa.",
      },
      {
        title: "Cek Sensor Otomatis (Bebas Alarm Palsu)",
        desc: "Bila sensor kekeruhan tertutup lumut atau macet, alat langsung tahu, menahan alarm palsu, dan mengirim pengingat membersihkan sensor ke WhatsApp.",
      },
      {
        title: "Disesuaikan untuk Ikan Lele & Aerator Cepat Menyala",
        desc: "Karena lele bisa mengambil napas di permukaan air, pembacaan alat sudah dicocokkan dengan alat ukur oksigen dan tes amonia agar aerator menyala tepat waktu.",
      },
    ],
    bomHotspotIds: ["stilling_well_lele", "aerator_diffuser", "swimming_catfish"],
  },
  {
    phase: 5,
    num: "06",
    short_name: "Pakan & Kabar WA",
    label: "Pakan Otomatis, Perkiraan Air 1–3 Jam & Kabar WhatsApp",
    summary:
      "Kotak kendali siap disambungkan ke alat tebar pakan otomatis untuk 4 kolam, sekaligus mengirim data dengan aman ke server 24 jam untuk memperkirakan kondisi air 1–3 jam ke depan dan memberi kabar lewat WhatsApp.",
    specs: "Siap pakan otomatis · Perkiraan air 1–3 jam · Kabar WhatsApp · Diawasi teknisi",
    clientPitch:
      "Bukan hanya memberi tahu saat air sudah buruk, BanyuWening memberi peringatan 1–3 jam sebelum ikan stres langsung ke WhatsApp dan siap ditambah pakan otomatis.",
    defaultScenario: "feeder_cloud",
    defaultCameraPreset: "feeder_cloud",
    stationName: "Pakan Otomatis & Kabar WhatsApp",
    petambakTarget: [1.5, 1.15],
    features: [
      {
        title: "Siap Sambung ke Alat Tebar Pakan Otomatis",
        desc: "Tersedia sambungan siap pakai ke rel penebar pakan otomatis dan tangki pakan cadangan untuk 4 kolam, lengkap dengan tombol pengaman.",
      },
      {
        title: "Perkiraan Kondisi Air 1–3 Jam ke Depan per Kolam",
        desc: "Server yang aktif 24 jam mempelajari pola air masing-masing kolam agar petambak bisa bertindak lebih awal sebelum ikan stres.",
      },
      {
        title: "Diawasi Teknisi & Kabar Cepat lewat WhatsApp",
        desc: "Setiap perubahan pengaturan dan pembaruan alat diperiksa teknisi terlebih dahulu dan bisa dibatalkan bila bermasalah. Pesan peringatan WhatsApp cepat dan hemat biaya.",
      },
    ],
    bomHotspotIds: ["silo_feeder_gantry", "whatsapp_cloud_signal", "petambak_character"],
  },
];
