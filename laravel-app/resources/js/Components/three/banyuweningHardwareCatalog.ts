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
  | "tambak_panorama"
  | "petambak_closeup"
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
    label: "Lihat Tambak Bioflok & 4 Kolam",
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
    label: "Lihat Luas Seluruh Kawasan Tambak 1:1",
    shortLabel: "Kawasan Tambak",
    yaw: 0.46,
    pitch: 0.46,
    dist: 19.8,
    lookAt: [0, 0.2, 1.2],
    explodeHub: 0,
    explodePondBox: 0,
  },
  petambak_closeup: {
    id: "petambak_closeup",
    label: "Lihat Dekat Wajah Petambak",
    shortLabel: "Wajah Petambak",
    yaw: 0.18,
    pitch: 0.08,
    dist: 1.52,
    lookAt: [0.0, 0.42, 1.48],
    explodeHub: 0,
    explodePondBox: 0,
    followPetambak: true,
  },
  corehub_pcb: {
    id: "corehub_pcb",
    label: "Lihat Isi Kotak Pintar Utama",
    shortLabel: "Isi Kotak",
    yaw: 0.52,
    pitch: 0.52,
    dist: 4.45,
    lookAt: [0, 0.92, -0.65],
    explodeHub: 1.0,
    explodePondBox: 0.12,
  },
  ups_power: {
    id: "ups_power",
    label: "Lihat Baterai & Tiang Listrik",
    shortLabel: "Listrik & Baterai",
    yaw: -0.68,
    pitch: 0.40,
    dist: 4.85,
    lookAt: [-0.85, 0.65, -0.55],
    explodeHub: 0.88,
    explodePondBox: 0.08,
  },
  pondsensor_pcb: {
    id: "pondsensor_pcb",
    label: "Lihat Kotak Sensor Pinggir Kolam",
    shortLabel: "Kotak Sensor",
    yaw: -0.45,
    pitch: 0.44,
    dist: 3.35,
    lookAt: [-3.85, 0.32, 2.25],
    explodeHub: 0.05,
    explodePondBox: 1.0,
  },
  underwater_lele: {
    id: "underwater_lele",
    label: "Lihat Dalam Kolam & Ikan Lele",
    shortLabel: "Dalam Kolam",
    yaw: 0.24,
    pitch: 0.30,
    dist: 4.35,
    lookAt: [-1.25, -0.05, 3.05],
    explodeHub: 0.0,
    explodePondBox: 0.35,
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Lihat Pakan Otomatis & Kabar WA",
    shortLabel: "Pakan & WA",
    yaw: 0.56,
    pitch: 0.36,
    dist: 9.2,
    lookAt: [0.35, 1.05, 1.25],
    explodeHub: 0.15,
    explodePondBox: 0.1,
  },
};

export const SIMULATION_SCENARIOS: Record<SimulationScenarioId, SimulationScenarioSpec> = {
  normal: {
    id: "normal",
    label: "Kondisi Normal & Ikan Senang",
    shortLabel: "Normal",
    gameEmoji: "☀️",
    tone: "aman",
    badgeText: "AMAN · 4 KOLAM SEHAT & CERAH",
    powerSource: "Listrik PLN Nyala",
    vbusVolt: "Listrik PLN Nyala",
    vsysVolt: "Stabil",
    espUptimeText: "Semua berjalan normal",
    ph: "7,2",
    tempC: "28,3°C",
    tdsPpm: "Bersih",
    doEst: "Penuh",
    relayStateText: "Gelembung hemat aktif",
    littleFsText: "Tersambung ke WA",
    fishBehaviorText: "Ikan lele berenang senang!",
    lcdLine1: "KOLAM 1-4: AMAN ",
    lcdLine2: "pH 7.2  SUHU 28C",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "KABAR WHATSAPP · AMAN",
    waMessage: "4 Kolam sehat! Ikan lele tenang.",
    gameToast: "☀️ Pagi cerah! Semua 4 kolam sehat dan ikan lele berenang tenang.",
    plainNarration:
      "Semua 4 kolam sehat. Listrik PLN menyalakan alat sekaligus mengisi baterai cadangan, sementara ikan lele berenang riang di air yang bersih.",
    recommendedPreset: "petambak_arena",
    petambakTarget: [0.1, 1.38],
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Lempar Pakan Otomatis & Kabar WA",
    shortLabel: "Beri Makan!",
    gameEmoji: "🐟",
    tone: "brand",
    badgeText: "WAKTU MAKAN · PAKAN OTOMATIS JALAN",
    powerSource: "Listrik PLN + Rel Pakan",
    vbusVolt: "Listrik PLN Nyala",
    vsysVolt: "Pakan Jalan",
    espUptimeText: "Jadwal pakan otomatis",
    ph: "7,2",
    tempC: "28,5°C",
    tdsPpm: "Aman",
    doEst: "Cukup",
    relayStateText: "Rel menebar pelet ke 4 kolam",
    littleFsText: "Kabar terkirim ke WA",
    fishBehaviorText: "Ikan lele berkumpul makan!",
    lcdLine1: "TEBAR PAKAN 1-4 ",
    lcdLine2: "3 JAM DEPAN:AMAN",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "WHATSAPP · WAKTU MAKAN",
    waMessage: "Pakan 4 kolam ditebar! Air 3 jam aman.",
    gameToast: "🐟 Nyam nyam! Rel penebar pakan otomatis sedang memberi makan 4 kolam lele!",
    plainNarration:
      "Alat penebar pakan otomatis berjalan di atas 4 kolam menebarkan pelet merata, lalu mengirim laporan dan perkiraan kondisi air 1 sampai 3 jam ke depan ke WhatsApp Anda.",
    recommendedPreset: "feeder_cloud",
    petambakTarget: [1.35, 1.32],
  },
  power_outage: {
    id: "power_outage",
    label: "Tes Mati Lampu Malam Hari",
    shortLabel: "Tes Mati Lampu",
    gameEmoji: "⚡",
    tone: "waspada",
    badgeText: "LISTRIK PADAM · BATERAI CADANGAN NYALA!",
    powerSource: "Baterai Cadangan Aktif",
    vbusVolt: "Baterai Cadangan",
    vsysVolt: "Tetap Hidup!",
    espUptimeText: "Tidak mati sedetik pun",
    ph: "7,1",
    tempC: "28,1°C",
    tdsPpm: "Aman",
    doEst: "Cukup",
    relayStateText: "Tetap jaga tanpa internet",
    littleFsText: "Simpan data aman 3 hari",
    fishBehaviorText: "Kolam tetap terpantau walau gelap",
    lcdLine1: "PLN MATI!       ",
    lcdLine2: "BATERAI AKTIF!  ",
    voltmeterIn: "08.2",
    voltmeterOut: "5.00",
    waTitle: "INFO WA · LISTRIK PADAM",
    waMessage: "PLN mati, baterai cadangan langsung nyala!",
    gameToast: "⚡ Listrik PLN dimatikan! Lihat perisai kuning: Baterai Cadangan langsung menyala otomatis!",
    plainNarration:
      "Seperti baterai HP yang langsung menyambung saat mati lampu: kotak kendali tidak ikut mati, langsung menyimpan catatan air 3 hari, dan memberi kabar ke WhatsApp Anda.",
    recommendedPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
  },
  low_do_fuzzy: {
    id: "low_do_fuzzy",
    label: "Tes Jam 2 Pagi (Kurang Oksigen)",
    shortLabel: "Tes Oksigen",
    gameEmoji: "🫧",
    tone: "bahaya",
    badgeText: "OKSIGEN TURUN · GELEMBUNG NYALA OTOMATIS!",
    powerSource: "PLN + Pompa Gelembung Penuh",
    vbusVolt: "Listrik PLN Nyala",
    vsysVolt: "Pompa Udara Nyala",
    espUptimeText: "Respon cepat otomatis",
    ph: "6,6",
    tempC: "29,6°C",
    tdsPpm: "Agak Pekat",
    doEst: "Pulih Cepat!",
    relayStateText: "Pompa gelembung menyala deras!",
    littleFsText: "Kirim peringatan ke WA",
    fishBehaviorText: "Ikan naik cari udara lalu segar lagi!",
    lcdLine1: "OKSIGEN TURUN!  ",
    lcdLine2: "GELEMBUNG NYALA!",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    waTitle: "PERINGATAN WA · OKSIGEN",
    waMessage: "Udara air turun! Gelembung nyala otomatis.",
    gameToast: "🫧 Jam 2 dini hari! Ikan mulai butuh udara, mesin gelembung langsung menyala deras otomatis!",
    plainNarration:
      "Saat udara di dalam air menipis tengah malam, ikan mulai naik ke permukaan. Kotak pintar langsung menyalakan mesin gelembung udara otomatis sampai air kembali segar.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
  },
  mud_watchdog: {
    id: "mud_watchdog",
    label: "Tes Sensor Kotor Lumut",
    shortLabel: "Sensor Kotor",
    gameEmoji: "🌿",
    tone: "bahaya",
    badgeText: "KOLAM 2: SENSOR KENA LUMUT · POMPA TETAP AMAN",
    powerSource: "Cek Sensor Otomatis Aktif",
    vbusVolt: "Listrik PLN Nyala",
    vsysVolt: "Anti Alarm Palsu",
    espUptimeText: "Tahu kalau sensor kotor",
    ph: "7,1",
    tempC: "28,4°C",
    tdsPpm: "Aman",
    doEst: "Cukup",
    relayStateText: "Pompa tidak salah nyala",
    littleFsText: "Kirim pengingat bilas ke WA",
    fishBehaviorText: "Ikan aman, tekan tombol Bilas Sensor!",
    lcdLine1: "SENSOR 2 KOTOR! ",
    lcdLine2: "SILAKAN DIBILAS ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "PENGINGAT WA · BILAS",
    waMessage: "Sensor Kolam 2 kena lumut. Yuk dibilas!",
    gameToast: "🌿 Sensor Kolam 2 tertutup lumut hijau! Klik tombol 'Bilas Sensor' untuk membersihkannya!",
    plainNarration:
      "Sensor di Kolam 2 tertutup lumut tebal. Alat pintar langsung tahu itu cuma kotoran sehingga pompa tidak salah menyala, lalu mengirim pengingat ke WhatsApp agar Anda membilasnya.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
  },
  tds_pulse: {
    id: "tds_pulse",
    label: "Tes Pengawet Anti-Karat",
    shortLabel: "Anti-Karat",
    gameEmoji: "🛡️",
    tone: "brand",
    badgeText: "MODE ANTI-KARAT · SENSOR AWET BERBULAN-BULAN",
    powerSource: "Listrik Hemat Sekejap",
    vbusVolt: "Listrik Hemat",
    vsysVolt: "Nyala Sekejap Saja",
    espUptimeText: "Sensor tidak cepat karat",
    ph: "7,2 (Stabil)",
    tempC: "28,2°C",
    tdsPpm: "Aman",
    doEst: "Penuh",
    relayStateText: "Bacaan pH tetap jernih",
    littleFsText: "Sensor awet & hemat biaya",
    fishBehaviorText: "Air bersih, sensor tahan lama!",
    lcdLine1: "MODE ANTI-KARAT ",
    lcdLine2: "SENSOR LEBIH AWET",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    waTitle: "INFO WA · SENSOR AWET",
    waMessage: "Mode anti-karat aktif, sensor awet lama.",
    gameToast: "🛡️ Lihat cahaya biru berkedip: sensor hanya dinyalakan sekejap saat mengukur agar tidak berkarat!",
    plainNarration:
      "Alat biasa cepat karatan dalam 2 minggu karena listrik terus mengalir di air. Di BanyuWening, listrik sensor hanya dinyalakan sekejap saat mengecek agar awet berbulan-bulan.",
    recommendedPreset: "pondsensor_pcb",
    petambakTarget: [-2.85, 1.75],
  },
};

export const HARDWARE_HOTSPOTS: HardwareHotspotSpec[] = [
  {
    id: "box_ip65",
    designator: "Kotak Pintar",
    categoryLabel: "RUMAH ALAT UTAMA",
    shortLabel: "Kotak Pintar Tahan Hujan",
    board: "corehub",
    anchorType: "hub_box",
    localPos: [0, 0.35, 0.55],
    cameraPreset: "petambak_arena",
    petambakTarget: [0.0, 1.2],
    mainFunction:
      "Kotak utama yang menjaga dan mengatur sampai 4 kolam lele sekaligus dari pinggir kolam.",
    clientPitch:
      "Cukup beli 1 kotak saja untuk 4 kolam, jadi jauh lebih hemat dan tidak ribet banyak kabel.",
    plainDetail:
      "Ibarat jas hujan tebal untuk mesin: tertutup karet rapat, ada pengunci samping, atap saung pelindung, dan tombol merah darurat untuk mematikan semua mesin dalam 1 klik.",
    relatedScenario: "normal",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "u6_rtc_lcd",
    designator: "Layar Angka",
    categoryLabel: "RUMAH ALAT UTAMA",
    shortLabel: "Layar Angka Pinggir Kolam",
    board: "corehub",
    anchorType: "hub_lid",
    localPos: [0.0, 0.18, 0.0],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.0, 1.2],
    mainFunction:
      "Layar besar di kotak yang langsung menampilkan kondisi air, suhu, dan status listrik.",
    clientPitch:
      "Anda tinggal melirik layar saat jalan di pinggir kolam tanpa harus selalu membuka HP.",
    plainDetail:
      "Di dalamnya juga ada buku catatan otomatis 3 hari. Kalau WiFi tambak mati, catatan tetap tersimpan rapi dan langsung dikirim saat sinyal kembali.",
    relatedScenario: "normal",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "u1_esp32",
    designator: "Otak Alat",
    categoryLabel: "ISI KOTAK PINTAR",
    shortLabel: "Otak Pengatur Otomatis",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.26, 0.24, -0.22],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.35, 1.05],
    mainFunction:
      "Otak kecil yang membaca semua sensor kolam dan otomatis menyalakan gelembung udara bila air memburuk.",
    clientPitch:
      "Seperti penjaga kolam yang tidak pernah tidur: tetap bekerja otomatis walaupun internet mati total.",
    plainDetail:
      "Dipasang dengan colokan bongkar-pasang yang rapi, jadi sangat mudah diganti kalau suatu saat perlu diservis oleh teknisi sekitar.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "u2_u4_ads1115",
    designator: "Pembaca 4 Kolam",
    categoryLabel: "ISI KOTAK PINTAR",
    shortLabel: "Pembaca Sensor 4 Kolam",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [0.0, 0.16, 0.45],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.15, 1.05],
    mainFunction:
      "Membaca angka kondisi air dari Kolam 1, 2, 3, dan 4 secara terpisah agar tidak tertukar.",
    clientPitch:
      "Anda tahu persis kolam nomor berapa yang airnya butuh perhatian tanpa menebak-nebak.",
    plainDetail:
      "Bekerja teliti siang dan malam tanpa terganggu getaran listrik dari mesin pompa kolam.",
    relatedScenario: "mud_watchdog",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "u5_u10_relays",
    designator: "8 Saklar Otomatis",
    categoryLabel: "ISI KOTAK PINTAR",
    shortLabel: "8 Saklar Gelembung & Pompa",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [0.52, 0.22, -0.05],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.45, 1.05],
    mainFunction:
      "Saklar listrik otomatis untuk menyalakan sampai 4 mesin gelembung udara dan 4 pompa air.",
    clientPitch:
      "Tidak perlu bangun jam 2 pagi untuk mencolokkan aerator, dan listrik lebih hemat karena hanya nyala saat perlu.",
    plainDetail:
      "Dilengkapi pengaman listrik agar aman dan mencegah pompa menyala sendiri secara keliru ketika listrik PLN baru hidup lagi.",
    relatedScenario: "low_do_fuzzy",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "ups_oring",
    designator: "Baterai Cadangan",
    categoryLabel: "ISI KOTAK PINTAR",
    shortLabel: "Baterai Anti Mati Lampu",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.88, 0.22, -0.45],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
    mainFunction:
      "Baterai cadangan di dalam kotak yang langsung menyala tanpa jeda saat listrik PLN padam.",
    clientPitch:
      "Mati lampu tengah malam tidak bikin panik karena alat tetap hidup dan langsung memberi kabar ke WhatsApp.",
    plainDetail:
      "Seperti powerbank otomatis: langsung mengisi ulang sendiri begitu listrik PLN kembali menyala.",
    relatedScenario: "power_outage",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "lm2596_u9",
    designator: "Penstabil Listrik",
    categoryLabel: "ISI KOTAK PINTAR",
    shortLabel: "Penstabil Listrik Aman",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.84, 0.18, 0.38],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.65],
    mainFunction:
      "Menjaga aliran listrik di dalam kotak selalu tenang walau listrik rumah naik-turun.",
    clientPitch:
      "Membuat mesin di dalam kotak lebih awet dan tidak mudah rusak saat pompa air besar menyala.",
    plainDetail:
      "Ada layar angka kecil di dalamnya agar teknisi mudah mengecek kesehatan listrik dan baterai.",
    relatedScenario: "power_outage",
    showPin: false,
    requiresBoxOpen: true,
  },
  {
    id: "pln_power_in",
    designator: "Tiang Listrik PLN",
    categoryLabel: "SUMBER LISTRIK",
    shortLabel: "Tiang & Kabel Listrik PLN",
    board: "corehub",
    anchorType: "pln_cable",
    localPos: [-2.15, 0.45, -0.35],
    cameraPreset: "ups_power",
    petambakTarget: [-1.55, 0.65],
    mainFunction:
      "Sumber listrik harian dari tambak untuk menyalakan alat sekaligus mengisi baterai cadangan.",
    clientPitch:
      "Memakai adaptor tegangan rendah yang aman di area lembap sekitar kolam ikan.",
    plainDetail:
      "Coba klik tombol 'Tes Mati Lampu' di bawah! Lampu tiang PLN akan padam dan baterai cadangan di dalam kotak langsung menyala kuning terang.",
    relatedScenario: "power_outage",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "waterproof_cables",
    designator: "Kabel 4 Kolam",
    categoryLabel: "KABEL KOLAM",
    shortLabel: "Kabel & Colokan Tahan Air",
    board: "corehub",
    anchorType: "pond_cables",
    localPos: [-0.55, -0.35, 1.35],
    cameraPreset: "petambak_arena",
    petambakTarget: [-0.6, 1.45],
    mainFunction:
      "Menyalurkan kabar kondisi air dari 4 kolam ke kotak pintar lewat 1 kabel rapi per kolam.",
    clientPitch:
      "Pinggiran kolam tetap rapi dan colokan putarnya rapat sehingga aman diguyur hujan.",
    plainDetail:
      "Bola-bola cahaya yang berjalan di kabel menunjukkan data kondisi air yang terus dikirim setiap saat.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "pondsensor_pcb",
    designator: "Kotak Pinggir Kolam",
    categoryLabel: "PINGGIR KOLAM",
    shortLabel: "Kotak Sambung Pinggir Kolam",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.0, 0.32, 0.0],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    mainFunction:
      "Kotak kecil tahan cipratan air di pinggir tiap kolam yang merapikan 5 kabel sensor jadi 1 kabel saja.",
    clientPitch:
      "Saat kolam mau panen atau dikuras, cukup putar dan lepas 1 colokan saja tanpa repot bongkar kabel.",
    plainDetail:
      "Dilengkapi pelindung agar bacaan sensor tetap bersih dan tidak kacau saat pompa air menyala di sebelahnya.",
    relatedScenario: "tds_pulse",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "q_tds_filters",
    designator: "Pengawet Sensor",
    categoryLabel: "PINGGIR KOLAM",
    shortLabel: "Pengawet Sensor Anti-Karat",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.22, 0.16, 0.12],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    mainFunction:
      "Menjaga batang besi sensor tidak cepat karatan walaupun terus terendam air kolam.",
    clientPitch:
      "Sensor jadi awet berbulan-bulan, bukan rusak dalam 2 minggu seperti alat biasa.",
    plainDetail:
      "Caranya pintar: listrik sensor hanya dinyalakan sekejap waktu mengecek air lalu dimatikan lagi sampai jadwal cek berikutnya.",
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
    localPos: [0.0, 0.28, -0.26],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    mainFunction:
      "Pipa putih berlubang yang melindungi 5 sensor air (pH, suhu, kekeruhan, kepekatan, dan pelampung batas air).",
    clientPitch:
      "Sensor tidak rusak ditabrak ikan lele yang lincah, dan pompa otomatis berhenti bila air kolam surut.",
    plainDetail:
      "Perawatannya gampang sekali: cukup angkat pipanya seminggu sekali lalu bilas dengan air bersih.",
    relatedScenario: "mud_watchdog",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "tarpaulin_ponds",
    designator: "4 Kolam Bioflok",
    categoryLabel: "AREA KOLAM LELE 1:1",
    shortLabel: "4 Kolam Terpal Bundar Wiremesh Bioflok",
    board: "pond",
    anchorType: "pond_basin",
    localPos: [0.0, 0.18, 0.35],
    cameraPreset: "petambak_arena",
    petambakTarget: [0.0, 2.05],
    mainFunction:
      "Kolam terpal karet PVC bundar dengan rangka besi wiremesh M8, paranet peneduh, central drain pembuangan tengah, dan pipa kontrol leher angsa ke selokan.",
    clientPitch:
      "Anda bisa mulai dari 1 kolam dulu, lalu tambah jadi 2 atau 4 kolam kapan saja tanpa mengganti kotak kendali utama.",
    plainDetail:
      "Dilengkapi jendela pandang bening di sisi depan pada simulasi ini supaya Anda bisa langsung melihat gerombolan ikan lele, selang gelembung uniring, central drain, dan pipa sensor di dalam air.",
    relatedScenario: "normal",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "aerator_diffuser",
    designator: "Blower & Gelembung",
    categoryLabel: "MESIN OKSIGEN BIOFLOK",
    shortLabel: "Mesin Blower Hi-Blow & Pipa Manifold Oksigen",
    board: "pond",
    anchorType: "pond_aerator",
    localPos: [0.0, -0.05, 0.16],
    cameraPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.05],
    mainFunction:
      "Mesin blower udara di rumah jaga yang membagi oksigen lewat pipa manifold dan kran pengatur ke selang uniring di dasar 4 kolam.",
    clientPitch:
      "Menyala otomatis saat oksigen turun di dini hari, mencegah ikan lele stres atau mati mendadak dan menjaga bakteri bioflok tetap aktif.",
    plainDetail:
      "Coba tekan tombol 'Tes Oksigen' di bawah untuk melihat blower bergetar kencang dan menyemburkan gelembung putih deras ke semua kolam!",
    relatedScenario: "low_do_fuzzy",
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
      "Menunjukkan tingkah laku nyata ikan lele sesuai kondisi air di dalam kolam.",
    clientPitch:
      "Berenang tenang saat air sehat, naik mencari udara saat oksigen kurang, dan langsung berkumpul saat diberi makan!",
    plainDetail:
      "Klik tombol 'Beri Makan!' atau 'Tes Oksigen' di bawah untuk melihat perubahan gerak ikan lele secara langsung.",
    relatedScenario: "feeder_cloud",
    showPin: false,
    requiresBoxOpen: false,
  },
  {
    id: "silo_feeder_gantry",
    designator: "Pakan Otomatis",
    categoryLabel: "PAKAN OTOMATIS",
    shortLabel: "Tangki & Rel Pakan Otomatis",
    board: "cloud",
    anchorType: "feeder_gantry",
    localPos: [4.65, 1.35, 2.55],
    cameraPreset: "feeder_cloud",
    petambakTarget: [2.15, 1.55],
    mainFunction:
      "Menyimpan pelet lele di tangki tertutup dan menebarkannya secara otomatis ke atas 4 kolam.",
    clientPitch:
      "Takaran pakan lebih pas sehingga air tidak cepat kotor dan tenaga petambak lebih ringan.",
    plainDetail:
      "Klik tombol 'Beri Makan!' untuk melihat keranjang pakan meluncur di rel dan menebar pelet ke kolam!",
    relatedScenario: "feeder_cloud",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "whatsapp_cloud_signal",
    designator: "Kabar WhatsApp",
    categoryLabel: "KABAR KE HP ANDA",
    shortLabel: "Kabar WhatsApp & Perkiraan Air",
    board: "cloud",
    anchorType: "cloud_signal",
    localPos: [0.0, 0.48, 0.0],
    cameraPreset: "feeder_cloud",
    petambakTarget: [0.45, 1.2],
    mainFunction:
      "Mengirim pesan peringatan ke WhatsApp HP Anda 1 sampai 3 jam sebelum air kolam memburuk.",
    clientPitch:
      "Anda bisa cepat bertindak sebelum ikan sempat stres, plus dapat pengingat saat listrik padam atau sensor perlu dibilas.",
    plainDetail:
      "Walau WiFi sedang putus, kotak di pinggir kolam tetap jalan otomatis tanpa terkunci dan kabar akan menyusul saat sinyal kembali.",
    relatedScenario: "feeder_cloud",
    showPin: true,
    requiresBoxOpen: false,
  },
  {
    id: "petambak_character",
    designator: "Petambak",
    categoryLabel: "KARAKTER ANDA",
    shortLabel: "Karakter Petambak Lele",
    board: "arena",
    anchorType: "petambak",
    localPos: [0.0, 1.35, 0.0],
    cameraPreset: "petambak_closeup",
    petambakTarget: [0.1, 1.38],
    mainFunction:
      "Karakter petambak bebas jalan tanpa batas mengelilingi seluruh kawasan tambak 1:1 — dari 4 kolam bioflok, rumah jaga, pematang kolam tanah, hingga jembatan kayu irigasi.",
    clientPitch:
      "Klik lantai/tanah/pematang mana saja, geser joystick, atau tekan W/A/S/D (+ Shift untuk lari, Space untuk loncat) sambil scroll / cubit touchpad untuk zoom!",
    plainDetail:
      "Anda juga bisa mengganti topinya (Caping Petambak atau Peci Hitam) dan melihat wajahnya dari dekat lewat tombol di atas.",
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
    label: "Satu Kotak Pintar untuk 1–4 Kolam",
    summary:
      "Satu kotak tahan hujan di pinggir kolam bisa menjaga sampai 4 kolam lele sekaligus. Setiap kolam cukup dihubungkan dengan 1 kabel rapi tahan air sepanjang 3–5 meter.",
    specs: "4 colokan tahan air · 1–4 kolam · Jangkauan 3–5 meter",
    clientPitch:
      "Cukup beli 1 kotak utama untuk menjaga sampai 4 kolam sekaligus, jadi jauh lebih hemat dibanding beli alat satu-satu.",
    defaultScenario: "normal",
    defaultCameraPreset: "petambak_arena",
    stationName: "Area 4 Kolam Lele",
    petambakTarget: [0.1, 1.38],
    features: [
      {
        title: "4 Kabel Rapi Tahan Hujan",
        desc: "Tiap kolam terhubung dengan 1 kabel colokan putar yang rapat sehingga pinggiran kolam bersih dan aman saat hujan.",
      },
      {
        title: "Bisa Mulai dari 1 Kolam Dulu",
        desc: "Mulai dari 1 atau 2 kolam dulu, lalu tambah sampai 4 kolam kapan saja tanpa perlu mengganti kotak utama.",
      },
      {
        title: "Mudah Dirawat Teknisi Lokal",
        desc: "Susunan di dalamnya rapi dan mudah diganti jika ada kerusakan, tanpa harus kirim jauh ke luar kota.",
      },
    ],
    bomHotspotIds: ["box_ip65", "waterproof_cables", "tarpaulin_ponds"],
  },
  {
    phase: 1,
    num: "02",
    short_name: "Isi Kotak Utama",
    label: "Isi Kotak Pintar yang Rapi & Gampang Dicek",
    summary:
      "Di dalam kotak terdapat otak pengatur otomatis, pembaca sensor 4 kolam, layar angka di tutup kotak, dan 8 saklar untuk menyalakan gelembung udara serta pompa air.",
    specs: "Layar di kotak · 8 saklar otomatis · Tombol darurat 1 klik",
    clientPitch:
      "Angka air langsung terlihat di layar pinggir kolam tanpa harus buka HP, dan tidak ada kabel semrawut.",
    defaultScenario: "normal",
    defaultCameraPreset: "corehub_pcb",
    stationName: "Kotak Pintar Utama",
    petambakTarget: [-0.35, 1.05],
    features: [
      {
        title: "Otak Pengatur Otomatis Tanpa Internet",
        desc: "Menjaga kolam tetap aman walau WiFi mati, sambil tetap terhubung lancar ke HP saat sinyal aktif.",
      },
      {
        title: "Baca 4 Kolam Secara Terpisah",
        desc: "Hasil pH, suhu, dan kekeruhan Kolam 1 sampai 4 dibaca terpisah sehingga tidak pernah tertukar.",
      },
      {
        title: "8 Saklar Gelembung & Pompa 220V",
        desc: "Menyalakan aerator dan pompa secara otomatis dengan pengaman agar tidak salah menyala saat listrik baru hidup.",
      },
    ],
    bomHotspotIds: ["u1_esp32", "u2_u4_ads1115", "u5_u10_relays", "u6_rtc_lcd"],
  },
  {
    phase: 2,
    num: "03",
    short_name: "Anti Mati Lampu",
    label: "Tetap Hidup Saat Mati Listrik & Tanpa Internet",
    summary:
      "Saat listrik PLN padam, baterai cadangan di dalam kotak langsung menyala tanpa jeda. Saat WiFi mati, catatan air tetap tersimpan aman sampai 3 hari dan fungsi utama gratis selamanya.",
    specs: "Baterai cadangan otomatis · Simpan data 3 hari · Tanpa wajib langganan",
    clientPitch:
      "Mati lampu atau WiFi putus tengah malam tidak lagi bikin panik, dan alat tidak pernah terkunci meski tanpa langganan.",
    defaultScenario: "power_outage",
    defaultCameraPreset: "ups_power",
    stationName: "Baterai Cadangan & Listrik",
    petambakTarget: [-1.45, 0.65],
    features: [
      {
        title: "Baterai Cadangan Langsung Menyala",
        desc: "Begitu PLN padam, baterai di dalam kotak langsung mengambil alih dan otomatis terisi lagi saat PLN menyala.",
      },
      {
        title: "Kabar Cepat ke WhatsApp Saat Listrik Padam",
        desc: "Alat langsung memberi tahu ke WhatsApp Anda begitu listrik di area kolam terputus.",
      },
      {
        title: "Simpan Catatan 3 Hari di Alat",
        desc: "Saat internet putus, semua catatan air tetap aman di dalam alat dan terkirim otomatis saat sinyal pulih.",
      },
    ],
    bomHotspotIds: ["ups_oring", "lm2596_u9", "pln_power_in"],
  },
  {
    phase: 3,
    num: "04",
    short_name: "Sensor Anti-Karat",
    label: "Kotak Sensor Kolam yang Awet & Tidak Cepat Karatan",
    summary:
      "Kotak kecil kedap air di pinggir tiap kolam menyatukan 5 sensor ke 1 kabel utama, dilengkapi pengawet sensor agar besi sensor tidak cepat karatan.",
    specs: "Kotak tahan hujan · Cegah sensor karatan · Bacaan pH bersih",
    clientPitch:
      "Alat biasa sering rusak dalam 2 minggu karena sensor karatan. BanyuWening mencegah karat agar sensor awet berbulan-bulan.",
    defaultScenario: "tds_pulse",
    defaultCameraPreset: "pondsensor_pcb",
    stationName: "Kotak Sensor Pinggir Kolam",
    petambakTarget: [-2.25, 1.85],
    features: [
      {
        title: "Sensor Nyala Sekejap Saja Saat Mengukur",
        desc: "Listrik hanya dialirkan sekejap waktu mengecek air supaya batang sensor tidak cepat berkarat.",
      },
      {
        title: "5 Sensor Lengkap dalam 1 Kotak Ringkas",
        desc: "Mengukur pH, suhu, kepekatan air, kekeruhan, dan pelampung batas ketinggian air.",
      },
    ],
    bomHotspotIds: ["pondsensor_pcb", "q_tds_filters", "stilling_well_lele"],
  },
  {
    phase: 4,
    num: "05",
    short_name: "Tahan Lumpur",
    label: "Pipa Pelindung Lumpur & Gelembung Udara Otomatis",
    summary:
      "Pipa putih berlubang melindungi 5 sensor dari tabrakan ikan lele, cek sensor otomatis mencegah alarm palsu saat kena lumut, dan gelembung udara langsung menyala saat oksigen turun.",
    specs: "Pipa pelindung sensor · Cek sensor kotor · Gelembung nyala otomatis",
    clientPitch:
      "Dibuat khusus untuk kolam lele nyata yang keruh, berlumpur, dan ikannya lincah.",
    defaultScenario: "low_do_fuzzy",
    defaultCameraPreset: "underwater_lele",
    stationName: "Dalam Kolam Lele & Pipa Sensor",
    petambakTarget: [-0.85, 2.35],
    features: [
      {
        title: "Aman dari Tabrakan Ikan Lele",
        desc: "Air masuk perlahan lewat celah pipa sehingga sensor aman dari benturan gerombolan ikan lele.",
      },
      {
        title: "Anti Alarm Palsu Saat Sensor Kotor",
        desc: "Jika sensor tertutup lumut, pompa tidak salah menyala dan alat mengirim pengingat bilas sensor ke WhatsApp.",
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
      "Kotak pintar siap dihubungkan ke rel penebar pakan otomatis untuk 4 kolam, sekaligus mengirim perkiraan kondisi air 1–3 jam ke depan langsung ke WhatsApp HP Anda.",
    specs: "Siap pakan otomatis · Perkiraan air 1–3 jam · Kabar WhatsApp",
    clientPitch:
      "Memberi peringatan 1–3 jam sebelum ikan sempat stres langsung ke WhatsApp, dan siap ditambah alat pakan otomatis.",
    defaultScenario: "feeder_cloud",
    defaultCameraPreset: "feeder_cloud",
    stationName: "Pakan Otomatis & Kabar WhatsApp",
    petambakTarget: [1.35, 1.32],
    features: [
      {
        title: "Rel & Tangki Pakan Otomatis 4 Kolam",
        desc: "Menebar pelet sesuai jadwal ke 4 kolam agar pakan tidak mubazir dan air kolam tetap terjaga.",
      },
      {
        title: "Perkiraan Kondisi Air 1–3 Jam ke Depan",
        desc: "Mempelajari kebiasaan tiap kolam agar petambak bisa bertindak lebih awal sebelum ikan sakit.",
      },
      {
        title: "Kabar Cepat ke WhatsApp & Diawasi Teknisi",
        desc: "Peringatan penting langsung masuk ke WhatsApp Anda, dan setiap pembaruan sistem diperiksa teknisi dulu.",
      },
    ],
    bomHotspotIds: ["silo_feeder_gantry", "whatsapp_cloud_signal", "petambak_character"],
  },
];
