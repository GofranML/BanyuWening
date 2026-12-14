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

export interface HardwareHotspotSpec {
  id: string;
  designator: string;
  shortLabel: string;
  board: "corehub" | "pondsensor" | "pond" | "cloud";
  anchorType:
    | "hub_pcb"
    | "hub_power"
    | "hub_lid"
    | "pondsensor_pcb"
    | "pond_underwater"
    | "cloud_gantry";
  localPos: [number, number, number];
  cameraPreset: CameraFocusPresetId;
  petambakTarget: [number, number];
  clientPitch: string;
  technicalSpec: string;
  relatedScenario: SimulationScenarioId;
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
  weningBotNarration: string;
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
    dist: 6.8,
    lookAt: [0, 0.25, 0.95],
    explodeHub: 0.22,
    explodePondBox: 0.15,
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
    dist: 3.1,
    lookAt: [-2.85, 0.25, 2.05],
    explodeHub: 0.12,
    explodePondBox: 1.0,
  },
  underwater_lele: {
    id: "underwater_lele",
    label: "Lihat Dalam Air: Pipa Pelindung & Ikan Lele",
    shortLabel: "Dalam Kolam & Lele",
    yaw: 0.28,
    pitch: 0.34,
    dist: 4.3,
    lookAt: [-0.95, -0.18, 2.75],
    explodeHub: 0.1,
    explodePondBox: 0.45,
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Lihat Pakan Otomatis & Perkiraan Air",
    shortLabel: "Pakan & Perkiraan",
    yaw: 0.72,
    pitch: 0.42,
    dist: 7.45,
    lookAt: [0.35, 1.15, 0.85],
    explodeHub: 0.35,
    explodePondBox: 0.2,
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
    weningBotNarration:
      "Kondisi 4 kolam sehat! Listrik rumah/tambak menyalakan alat sekaligus mengisi baterai cadangan secara otomatis. Ikan lele berenang tenang di air yang terjaga.",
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
    weningBotNarration:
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
    doEst: "3,4 → 6,1 (Pulih)",
    relayStateText: "Aerator & pompa menyala",
    littleFsText: "Kirim peringatan ke WhatsApp",
    fishBehaviorText: "Lele mulai naik mencari udara lalu tenang saat aerator menyala",
    lcdLine1: "OKSIGEN TURUN!  ",
    lcdLine2: "AERATOR MENYALA ",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    weningBotNarration:
      "Simulasi jam 2 dini hari: udara di dalam air berkurang sehingga ikan lele mulai naik ke permukaan. Alat langsung menyalakan gelembung aerator secara otomatis untuk mengembalikan oksigen kolam!",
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
    weningBotNarration:
      "Sensor kekeruhan Kolam 2 tertutup lumut tebal! Alat otomatis mengenali bacaan yang tidak wajar dan mengabaikannya sementara supaya pompa tidak salah menyala, lalu mengingatkan Anda lewat WhatsApp untuk membilas sensor.",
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
    weningBotNarration:
      "Alat biasa sering rusak dalam 2 minggu karena besi sensor terus dialiri listrik di dalam air sampai berkarat. Di BanyuWening, sensor kepekatan air hanya dinyalakan sekejap saat mengukur supaya awet berbulan-bulan dan tidak mengganggu sensor pH.",
    recommendedPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Pakan Otomatis & Perkiraan Air 1–3 Jam",
    shortLabel: "Pakan & Perkiraan",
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
    weningBotNarration:
      "Kotak kendali siap dihubungkan ke alat penebar pakan otomatis untuk 4 kolam sekaligus, sambil memperkirakan kondisi air 1–3 jam ke depan dan memberi kabar ke WhatsApp sebelum ikan sempat stres.",
    recommendedPreset: "feeder_cloud",
    petambakTarget: [1.5, 1.15],
  },
};

export const HARDWARE_HOTSPOTS: HardwareHotspotSpec[] = [
  {
    id: "u1_esp32",
    designator: "Otak Alat",
    shortLabel: "Otak Pengendali Utama",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.28, 0.24, -0.22],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.35, 0.95],
    clientPitch:
      "Otak utama BanyuWening yang membaca kondisi 4 kolam dan langsung menyalakan aerator atau pompa sendiri di pinggir kolam—tetap bekerja penuh walau WiFi mati.",
    technicalSpec:
      "Dipasang memakai dudukan khusus agar mudah dicabut-pasang bila perlu perawatan, dengan sinyal WiFi yang kuat dan penyimpanan data cadangan hingga 3 hari.",
    relatedScenario: "normal",
  },
  {
    id: "u2_u4_ads1115",
    designator: "Pembaca Sensor",
    shortLabel: "Pembaca Sensor 4 Kolam",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [0.12, 0.16, 0.44],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.15, 0.98],
    clientPitch:
      "Tiga pembaca sensor berketelitian tinggi untuk memantau pH, kepekatan air, dan kekeruhan di 4 kolam sekaligus secara terpisah sehingga angkanya tidak tercampur.",
    technicalSpec:
      "Memiliki 12 jalur pembacaan terpisah yang bebas gangguan sinyal WiFi sehingga angka kondisi air tetap stabil siang dan malam.",
    relatedScenario: "mud_watchdog",
  },
  {
    id: "ups_oring",
    designator: "Baterai Cadangan",
    shortLabel: "Baterai Anti Mati Listrik",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.95, 0.18, -0.25],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
    clientPitch:
      "Saat listrik PLN padam tengah malam, baterai cadangan langsung menyambung seketika tanpa membuat alat mati, lalu otomatis mengisi ulang saat listrik menyala lagi.",
    technicalSpec:
      "Dilengkapi pengisi daya otomatis dan pendeteksi listrik padam yang langsung memberi kabar ke WhatsApp bila listrik tambak mati atau baterai menipis.",
    relatedScenario: "power_outage",
  },
  {
    id: "lm2596_u9",
    designator: "Penstabil Listrik",
    shortLabel: "Penstabil Arus & Layar Tegangan",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.82, 0.18, 0.25],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
    clientPitch:
      "Menjaga aliran listrik di dalam kotak selalu stabil dan aman walau listrik PLN naik-turun, lengkap dengan layar angka tegangan supaya mudah dicek.",
    technicalSpec:
      "Jalur listrik untuk otak alat dan saklar dipisah sehingga alat tidak pernah mati mendadak saat aerator atau pompa baru menyala.",
    relatedScenario: "power_outage",
  },
  {
    id: "u5_u10_relays",
    designator: "Saklar Otomatis",
    shortLabel: "8 Saklar Aerator & Pompa",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [0.42, 0.22, -0.18],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.45, 0.95],
    clientPitch:
      "Menyalakan hingga 4 aerator dan 4 pompa listrik rumah (220V) secara otomatis dan aman, disertai pengaman agar pompa tidak salah menyala saat alat baru dihidupkan.",
    technicalSpec:
      "Dilengkapi pemisah arus listrik demi keamanan petambak dan satu tombol darurat untuk mematikan semua saklar seketika bila diperlukan.",
    relatedScenario: "low_do_fuzzy",
  },
  {
    id: "u6_rtc_lcd",
    designator: "Layar & Memori",
    shortLabel: "Layar Angka & Simpan Data 3 Hari",
    board: "corehub",
    anchorType: "hub_lid",
    localPos: [0.0, 0.16, 0.0],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.0, 1.15],
    clientPitch:
      "Petambak bisa langsung melihat pH, suhu, kepekatan air, dan status listrik di layar kotak pinggir kolam tanpa harus membuka HP, plus jam internal untuk simpan data 3 hari.",
    technicalSpec:
      "Tersedia juga colokan cadangan bila suatu saat petambak ingin menambahkan sensor oksigen tambahan.",
    relatedScenario: "power_outage",
  },
  {
    id: "silo_feeder_port",
    designator: "Jalur Pakan",
    shortLabel: "Sambungan Alat Pakan Otomatis",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [1.05, 0.2, 0.05],
    cameraPreset: "feeder_cloud",
    petambakTarget: [1.45, 1.05],
    clientPitch:
      "Kotak kendali sudah siap disambungkan ke alat penebar pakan otomatis dan tangki pakan cadangan kapan saja tanpa perlu mengganti kotak utama.",
    technicalSpec:
      "Tersedia lampu penanda khusus saat jadwal pakan berjalan serta pengaman agar pakan tidak macet atau tumpah berlebihan.",
    relatedScenario: "feeder_cloud",
  },
  {
    id: "pondsensor_pcb",
    designator: "Kotak Pinggir Kolam",
    shortLabel: "Kotak Sambung Kedap Air Tiap Kolam",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.0, 0.28, 0.0],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    clientPitch:
      "Kotak kecil tahan hujan di pinggir tiap kolam yang merapikan 5 kabel sensor menjadi 1 kabel utama dengan colokan putar kedap air, mudah dicabut saat kolam dikuras.",
    technicalSpec:
      "Tertutup rapat tahan cipratan air dan hujan, dirancang rapi tanpa kabel semrawut sehingga mudah dirawat petambak maupun teknisi lokal.",
    relatedScenario: "tds_pulse",
  },
  {
    id: "q_tds_filters",
    designator: "Pengawet Sensor",
    shortLabel: "Pelindung Anti-Karat Sensor",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.22, 0.16, 0.12],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    clientPitch:
      "Mencegah batang sensor kepekatan air cepat berkarat sekaligus menjaga angka pH tetap akurat dan tidak terganggu oleh getaran listrik pompa air.",
    technicalSpec:
      "Menyalakan sensor kepekatan air hanya sekejap saat mengambil angka dan dilengkapi peredam gangguan riak air pada pelampung.",
    relatedScenario: "tds_pulse",
  },
  {
    id: "stilling_well_lele",
    designator: "Pipa & 5 Sensor",
    shortLabel: "Pipa Pelindung, 5 Sensor & Ikan Lele",
    board: "pond",
    anchorType: "pond_underwater",
    localPos: [0.05, 0.26, -0.05],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    clientPitch:
      "Pipa berlubang melindungi sensor pH, suhu, kepekatan air, kekeruhan, dan pelampung ketinggian air agar tidak rusak tertabrak ikan lele sekaligus mencegah pompa menyala saat air surut.",
    technicalSpec:
      "Air kolam mengalir tenang masuk ke dalam pipa sehingga pembacaan lebih stabil dan sensor mudah diangkat untuk dibilas seminggu sekali.",
    relatedScenario: "low_do_fuzzy",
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
      "Cukup beli 1 kotak utama untuk menjaga sampai 4 kolam sekaligus—biaya pemasangan jauh lebih hemat dibanding membeli alat terpisah untuk tiap kolam.",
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
        title: "Bisa Mulai Bertahap (1 Kolam → 2 Kolam → 4 Kolam)",
        desc: "Petambak bisa mulai dari 1 atau 2 kolam dulu, lalu menambah sensor untuk kolam ke-3 dan ke-4 kapan saja tanpa perlu mengganti kotak utama.",
      },
      {
        title: "Rapi, Awet & Mudah Diservis Teknisi Lokal",
        desc: "Komponen di dalamnya disusun rapi dan mudah diganti apabila ada kerusakan, tanpa harus mengirim alat jauh ke luar kota.",
      },
    ],
    bomHotspotIds: ["u1_esp32", "pondsensor_pcb", "stilling_well_lele"],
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
      "Listrik padam dan WiFi mati tengah malam tidak lagi bikin panik—alat tetap hidup, mencatat data 3 hari, dan tidak pernah terkunci meski tanpa langganan.",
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
    bomHotspotIds: ["ups_oring", "lm2596_u9", "u6_rtc_lcd"],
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
      "Alat biasa sering rusak dalam 2 minggu karena sensor karatan dan mengacaukan angka pH—BanyuWening mencegah karat langsung dari cara kerja alatnya.",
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
      "Dirancang khusus untuk kondisi nyata kolam lele yang keruh, berlumpur, dan ikannya aktif—bukan hanya alat percobaan untuk air jernih.",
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
    bomHotspotIds: ["stilling_well_lele", "u5_u10_relays", "u2_u4_ads1115"],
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
      "Bukan hanya memberi tahu saat air sudah buruk—BanyuWening memberi peringatan 1–3 jam SEBELUM ikan stres langsung ke WhatsApp dan siap ditambah pakan otomatis.",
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
        title: "Diawasi Teknisi & Kabar Hemat lewat WeningBot WA",
        desc: "Setiap perubahan pengaturan dan pembaruan alat diperiksa teknisi terlebih dahulu dan bisa dibatalkan bila bermasalah. Pesan WeningBot di WhatsApp cepat dan hemat biaya.",
      },
    ],
    bomHotspotIds: ["silo_feeder_port", "u1_esp32", "u6_rtc_lcd"],
  },
];
