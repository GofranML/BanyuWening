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
    label: "Mode Ikuti Petambak (Arena 4 Kolam)",
    shortLabel: "Arena Petambak",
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
    label: "Bedah PCB Core Hub v4 THT (168×114 mm)",
    shortLabel: "PCB CoreHub v4",
    yaw: 0.56,
    pitch: 0.56,
    dist: 4.35,
    lookAt: [0, 0.95, 0.05],
    explodeHub: 1.0,
    explodePondBox: 0.15,
  },
  ups_power: {
    id: "ups_power",
    label: "Panel Listrik PLN & Mini-UPS 2S Anti-Mati",
    shortLabel: "UPS 2S 0ms",
    yaw: -0.78,
    pitch: 0.46,
    dist: 4.45,
    lookAt: [-0.45, 0.72, 0.05],
    explodeHub: 0.88,
    explodePondBox: 0.1,
  },
  pondsensor_pcb: {
    id: "pondsensor_pcb",
    label: "Bedah PCB Pond Sensor v3 IP67 (60×45 mm)",
    shortLabel: "PondSensor v3",
    yaw: -0.45,
    pitch: 0.48,
    dist: 3.1,
    lookAt: [-2.85, 0.25, 2.05],
    explodeHub: 0.12,
    explodePondBox: 1.0,
  },
  underwater_lele: {
    id: "underwater_lele",
    label: "Bawah Air: Stilling Well, 5 Probe & Ikan Lele",
    shortLabel: "Kolam & Lele",
    yaw: 0.28,
    pitch: 0.34,
    dist: 4.3,
    lookAt: [-0.95, -0.18, 2.75],
    explodeHub: 0.1,
    explodePondBox: 0.45,
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Smart Feeder X-Y & Cloud AI 1–3 Jam",
    shortLabel: "Feeder & Cloud",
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
    label: "Normal & Patroli Ikan Lele",
    shortLabel: "Normal & Lele",
    tone: "aman",
    badgeText: "NORMAL · 4 KOLAM SEHAT",
    powerSource: "PLN 12V (Auto-Charge UPS)",
    vbusVolt: "12.1 V",
    vsysVolt: "5.00 V / 3.30 V",
    espUptimeText: "Stabil · 30/30 Pin Aktif",
    ph: "7.18",
    tempC: "28.3°C",
    tdsPpm: "412 ppm",
    doEst: "6.2 mg/L",
    relayStateText: "Aerator Siklus Hemat",
    littleFsText: "Sync EMQX TLS + RTC OK",
    fishBehaviorText: "Ikan Lele patroli tenang di tengah kolam",
    lcdLine1: "P1:7.18pH 28.3C ",
    lcdLine2: "TDS:412  PLN:ON ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    weningBotNarration:
      "Kondisi 4 kolam optimal! Adaptor PLN 12V (J1) menyuplai sistem lewat Dioda D1 sambil mengisi baterai UPS 2S (U11 TP5100). 10 ikan lele berenang tenang di dalam air jernih.",
    recommendedPreset: "petambak_arena",
    petambakTarget: [0.1, 1.35],
  },
  power_outage: {
    id: "power_outage",
    label: "Simulasi Listrik PLN Mati (UPS 2S 0 ms)",
    shortLabel: "Listrik Mati",
    tone: "waspada",
    badgeText: "PLN PADAM · UPS 2S 0 ms AKTIF",
    powerSource: "Baterai Mini-UPS 2S (D2 OR-ing)",
    vbusVolt: "8.2 V (UPS)",
    vsysVolt: "5.00 V STABIL",
    espUptimeText: "0 ms Failover · TANPA REBOOT",
    ph: "7.14",
    tempC: "28.1°C",
    tdsPpm: "418 ppm",
    doEst: "5.9 mg/L",
    relayStateText: "Edge Fuzzy + Offline-Plus Rp0",
    littleFsText: "LittleFS Rekam Lokal 72 Jam (DS3231)",
    fishBehaviorText: "Ikan Lele tetap aman terjaga tanpa jeda kontrol",
    lcdLine1: "PLN:MATI UPS:8.2",
    lcdLine2: "LOG LITTLEFS 72J",
    voltmeterIn: "08.2",
    voltmeterOut: "5.00",
    weningBotNarration:
      "LISTRIK PLN PADAM! Jalur J1 turun ke 0V, R2/R3 (MAINS_SENSE) langsung mendeteksi, dan Dioda Schottky D2 (1N5822) memindahkan suplai ke baterai 2S 18650 dalam 0 ms tanpa restart ESP32. RTC DS3231 + LittleFS menyimpan log offline hingga 72 jam!",
    recommendedPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
  },
  low_do_fuzzy: {
    id: "low_do_fuzzy",
    label: "Oksigen Turun 02:00 & Edge Fuzzy <15 ms",
    shortLabel: "Edge Fuzzy",
    tone: "bahaya",
    badgeText: "DO KRITIS · AERATOR ON <15 ms",
    powerSource: "PLN 12V + Relay 8-Ch Aktif",
    vbusVolt: "12.0 V",
    vsysVolt: "5.00 V / 3.30 V",
    espUptimeText: "Inferensi Edge Fuzzy 12 ms",
    ph: "6.62",
    tempC: "29.6°C",
    tdsPpm: "548 ppm",
    doEst: "3.4 -> 6.1 mg/L",
    relayStateText: "RLY1-RLY4 AERATOR + POMPA ON",
    littleFsText: "Kirim Alert WA WeningBot",
    fishBehaviorText: "Lele naik ke permukaan (organ labirin) -> pulih oleh aerasi",
    lcdLine1: "DO RENDAH! 02:00",
    lcdLine2: "AERATOR ON <15ms",
    voltmeterIn: "12.0",
    voltmeterOut: "5.00",
    weningBotNarration:
      "Simulasi 02:00 dini hari: oksigen terlarut turun membuat ikan lele naik ke permukaan. Dalam <15 ms, ESP32 memerintahkan Shift Register U5 (SN74HC595N) menyalakan 4 modul Relay Optocoupler — gelembung mikro aerator langsung memulihkan oksigen!",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-0.8, 2.35],
  },
  mud_watchdog: {
    id: "mud_watchdog",
    label: "Lumpur/Lumut & Sensor Health Watchdog",
    shortLabel: "Watchdog Lumpur",
    tone: "bahaya",
    badgeText: "KOLAM 2: SATURATED/FAULT TERISOLASI",
    powerSource: "PLN 12V · Watchdog Aktif",
    vbusVolt: "12.1 V",
    vsysVolt: "5.00 V / 3.30 V",
    espUptimeText: "Graceful Degradation Aktif",
    ph: "7.12",
    tempC: "28.4°C",
    tdsPpm: "430 ppm",
    doEst: "5.8 mg/L (Proxy)",
    relayStateText: "Anti-Panic: Relay Tidak Salah Picu",
    littleFsText: "Pengingat Bilas Probe -> WA",
    fishBehaviorText: "Stilling-Well PVC melindungi probe dari tubrukan lele",
    lcdLine1: "P2 TURB:SATURATD",
    lcdLine2: "ISOLASI+INFO WA ",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    weningBotNarration:
      "Lensa Turbidity Kolam 2 tertutup lumut pekat (flatline)! Sensor Health Watchdog langsung mengisolasi kanal U3 ADS1115 (SATURATED/FAULT) agar pompa tidak menyala palsu, menyalakan LED1 (ALM), dan mengirim pengingat bilas probe ke WhatsApp petambak.",
    recommendedPreset: "underwater_lele",
    petambakTarget: [-1.15, 2.25],
  },
  tds_pulse: {
    id: "tds_pulse",
    label: "Saklar Anti-Korosi TDS (Q_TDS BC327)",
    shortLabel: "Anti-Korosi TDS",
    tone: "brand",
    badgeText: "PONDSENSOR v3 · PULSE TDS 120 ms",
    powerSource: "5V High-Side Switched (Q_TDS)",
    vbusVolt: "12.1 V",
    vsysVolt: "5.00 V (Pulse)",
    espUptimeText: "U10 74HC595 -> Q_DRV -> Q_TDS",
    ph: "7.20 (±0.02)",
    tempC: "28.2°C",
    tdsPpm: "408 ppm (Pulse)",
    doEst: "6.3 mg/L",
    relayStateText: "Zero Ground-Loop pada Probe pH",
    littleFsText: "4x Filter RC EMI FL1-FL4 Aktif",
    fishBehaviorText: "Air bebas elektrolisis, probe awet berbulan-bulan",
    lcdLine1: "TDS_EN:PULSE 120",
    lcdLine2: "pH BERSIH 0 DRFT",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    weningBotNarration:
      "Keunggulan PCB Pond Sensor v3 (60×45mm): U10 mengirim pulsa TDS_EN hanya 120 ms ke Q_DRV (BC547B) & Q_TDS (BC327 PNP). Elektroda TDS mati di luar jam ukur sehingga bebas korosi dan tidak merusak pembacaan probe kaca pH di air yang sama!",
    recommendedPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
  },
  feeder_cloud: {
    id: "feeder_cloud",
    label: "Smart Feeder X-Y, Pakan Lele & AI 1–3 Jam",
    shortLabel: "Feeder & AI",
    tone: "brand",
    badgeText: "LED3 FDR ON · RANDOM FOREST 1–3 JAM",
    powerSource: "PLN 12V + J10 Silo MOSFET Q2",
    vbusVolt: "12.1 V",
    vsysVolt: "5.00 V / 3.30 V",
    espUptimeText: "EMQX TLS 8883 + HITL Gate",
    ph: "7.16",
    tempC: "28.5°C",
    tdsPpm: "425 ppm",
    doEst: "6.1 mg/L (+3J Aman)",
    relayStateText: "Gantry Feeder & Master Silo Aktif",
    littleFsText: "Dual-OTA 60s Rollback Siaga",
    fishBehaviorText: "Ikan Lele berkumpul aktif menyantap pelet otomatis",
    lcdLine1: "FEEDER:MISI P1-4",
    lcdLine2: "AI +3J:AMAN HITL",
    voltmeterIn: "12.1",
    voltmeterOut: "5.00",
    weningBotNarration:
      "CoreHub v4 mengaktifkan LED3 Biru (FDR), membuka motor auger Master Silo (Q2 IRLZ44N di J10), dan menggerakkan gantry X-Y Feeder lewat link UART J9 untuk menebar pelet ke 4 kolam. Sementara itu, Cloud Random Forest memproyeksi kualitas air 1–3 jam ke depan!",
    recommendedPreset: "feeder_cloud",
    petambakTarget: [1.5, 1.15],
  },
};

export const HARDWARE_HOTSPOTS: HardwareHotspotSpec[] = [
  {
    id: "u1_esp32",
    designator: "U1",
    shortLabel: "U1 · ESP32 (30/30 Pin)",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.28, 0.24, -0.22],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.35, 0.95],
    clientPitch:
      "Otak utama sistem BanyuWening yang menjalankan kendali otomatis Edge Fuzzy dalam <15 milidetik langsung di pinggir kolam—tetap bekerja penuh meski Wi-Fi mati.",
    technicalSpec:
      "ESP32 DevKit V1 (Soket Female 2×15P 2.54mm), pemanfaatan 30/30 pin 100% (0 pin kosong), cutout GND di bawah antena Wi-Fi, LittleFS 72 jam.",
    relatedScenario: "normal",
  },
  {
    id: "u2_u4_ads1115",
    designator: "U2–U4",
    shortLabel: "U2-U4 · 3× ADS1115 16-Bit",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [0.12, 0.16, 0.44],
    cameraPreset: "corehub_pcb",
    petambakTarget: [-0.15, 0.98],
    clientPitch:
      "Tiga chip pembaca sensor presisi 16-bit membaca pH, TDS, dan kekeruhan untuk 4 kolam sekaligus tanpa gangguan sinyal Wi-Fi, jauh lebih akurat dari ADC bawaan mikrokontroler biasa.",
    technicalSpec:
      "3× GY-ADS1115 10-Pin THT (I2C 3.3V alamat 0x48, 0x49, 0x4A) = 12 kanal analog 16-bit bebas konflik ADC2 ESP32.",
    relatedScenario: "mud_watchdog",
  },
  {
    id: "ups_oring",
    designator: "J1/J2·D1/D2·U11",
    shortLabel: "D1/D2 + U11 · UPS 2S 0 ms",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [-0.95, 0.18, -0.25],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
    clientPitch:
      "Saat listrik PLN padam tengah malam, baterai Mini-UPS otomatis mengambil alih seketika (0 ms) tanpa mematikan atau me-restart alat, dan otomatis mengisi ulang saat PLN menyala.",
    technicalSpec:
      "J1 (12V 5A PLN) + J2 (UPS 2S 8.4V 2×18650) + U11 TP5100 2A Auto-Charger + 2× Schottky 1N5822 (40V 3A) OR-ing + divider R2/R3 (MAINS_SENSE) & R4/R5 (VBAT_SENSE).",
    relatedScenario: "power_outage",
  },
  {
    id: "lm2596_u9",
    designator: "J8·LM2596S·U9",
    shortLabel: "LM2596S Voltmeter + U9 LDO",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [-0.82, 0.18, 0.25],
    cameraPreset: "ups_power",
    petambakTarget: [-1.45, 0.55],
    clientPitch:
      "Penurun tegangan industri dengan layar voltmeter digital memastikan pasokan 5V & 3.3V selalu stabil meski tegangan PLN atau baterai berubah-ubah.",
    technicalSpec:
      "Terminal KF301-4P J8 ke modul eksternal LM2596S + Voltmeter 7-Segmen (VBUS_RAW -> 5V_SYS) + LDO LD1117V33 TO-220 (U9) + Elco 10µF C_U9_OUT.",
    relatedScenario: "power_outage",
  },
  {
    id: "u5_u10_relays",
    designator: "U5/U10·J4_P1-4",
    shortLabel: "U5/U10 74HC595 + 8 Relay",
    board: "corehub",
    anchorType: "hub_power",
    localPos: [0.42, 0.22, -0.18],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.45, 0.95],
    clientPitch:
      "Mengendalikan hingga 4 aerator dan 4 pompa air 220V secara otomatis dan aman dengan isolasi optocoupler serta proteksi anti-kedip saat alat baru menyala.",
    technicalSpec:
      "2× SN74HC595N DIP-16 daisy-chain (U5: 8Ch Relay via J4_P1..P4; U10: 4× TDS_EN + 4× AUX J12) + pull-up R9 10kΩ (~OE boot-safe) + tombol Hard Reset SW1 (D3/D4).",
    relatedScenario: "low_do_fuzzy",
  },
  {
    id: "u6_rtc_lcd",
    designator: "U6·U7·J6",
    shortLabel: "LCD 16×2 + RTC DS3231 72J",
    board: "corehub",
    anchorType: "hub_lid",
    localPos: [0.0, 0.16, 0.0],
    cameraPreset: "corehub_pcb",
    petambakTarget: [0.0, 1.15],
    clientPitch:
      "Petambak bisa langsung membaca pH, suhu, TDS, dan status listrik di layar LCD pinggir kolam tanpa harus membuka HP, disertai jam presisi baterai koin untuk pencatatan offline 72 jam.",
    technicalSpec:
      "LCD 16×2 I2C PCF8574 (J6) & port ekspansi DO Pro (J7) via BSS138 4-Ch Level Shifter (U7 3.3V<->5V) + RTC DS3231 ZS-042 + CR2032 (U6 alamat 0x68).",
    relatedScenario: "power_outage",
  },
  {
    id: "silo_feeder_port",
    designator: "J9–J12·Q2·LED3",
    shortLabel: "J9-J12 · Port X-Y Feeder & Silo",
    board: "corehub",
    anchorType: "hub_pcb",
    localPos: [1.05, 0.2, 0.05],
    cameraPreset: "feeder_cloud",
    petambakTarget: [1.45, 1.05],
    clientPitch:
      "Core Hub v4 sudah dilengkapi jalur ekspansi langsung ke robot pemberi pakan otomatis 2-sumbu (X-Y Smart Feeder) dan motor isi ulang Master Silo anti-macet.",
    technicalSpec:
      "J9 UART + GANTRY_PWR_EN (R18 10k boot-safe GPIO12) + JP1 isolator UART0 + J10 Master Silo (MOSFET Q2 IRLZ44N + Q3 BC547B + D5/D6) + J11 Home Dock (3V3_DOCK_SENS) + LED3 FDR.",
    relatedScenario: "feeder_cloud",
  },
  {
    id: "pondsensor_pcb",
    designator: "PCB2 · 60×45mm",
    shortLabel: "PondSensor v3 IP67 (60×45mm)",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.0, 0.28, 0.0],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    clientPitch:
      "Kotak sambung kedap air IP67 di setiap kolam menyatukan 5 kabel sensor ke 1 kabel trunk GX16-8 yang rapi, tahan hujan, dan mudah dicabut saat perawatan.",
    technicalSpec:
      "BanyuWening_PondSensor_v3_THT_LOKAL (60×45mm, FR-4 1.6mm 100% Full-THT, 56 pad, 13 via, 0 DRC) dalam Box IP67 80×80×50mm, J1 8P ke GX16-8 + C5 10µF.",
    relatedScenario: "tds_pulse",
  },
  {
    id: "q_tds_filters",
    designator: "Q_TDS·Q_DRV·FL1-4",
    shortLabel: "Q_TDS BC327 + 4× Filter RC EMI",
    board: "pondsensor",
    anchorType: "pondsensor_pcb",
    localPos: [0.22, 0.16, 0.12],
    cameraPreset: "pondsensor_pcb",
    petambakTarget: [-2.25, 1.85],
    clientPitch:
      "Mencegah probe TDS cepat berkarat sekaligus menjaga angka pH tetap akurat 100% bebas interferensi listrik pompa air maupun ground-loop antar probe.",
    technicalSpec:
      "Saklar high-side 5V Q_TDS (BC327 PNP) + Q_DRV (BC547B NPN) + R5/R6/R7 (10k/10k/2.2k) + Filter RC Low-Pass FL1-FL3 (1kΩ+100nF) & Debounce Float FL4 (10kΩ+100nF).",
    relatedScenario: "tds_pulse",
  },
  {
    id: "stilling_well_lele",
    designator: "J2–J6 · 5 PROBE",
    shortLabel: "Stilling Well, 5 Probe & Ikan Lele",
    board: "pond",
    anchorType: "pond_underwater",
    localPos: [0.05, 0.26, -0.05],
    cameraPreset: "underwater_lele",
    petambakTarget: [-0.85, 2.35],
    clientPitch:
      "Pipa pelindung berlubang menjaga sensor pH, suhu, TDS, kekeruhan, dan pelampung level air agar tidak tertabrak ikan lele yang agresif sekaligus mencegah pompa menyala kering.",
    technicalSpec:
      "Stilling-Well PVC berlubang + J2 PH-4502C, J3 TDS Meter V1.0, J4 Turbidity Red, J5 DS18B20 Waterproof (KF301-3P), J6 Float Switch Anti Dry-Run (KF301-2P).",
    relatedScenario: "low_do_fuzzy",
  },
];

export const ARCH_CHAPTERS: ArchChapterSpec[] = [
  {
    phase: 0,
    num: "01",
    short_name: "Topologi 1:4",
    label: "Topologi Modular 1 Core Hub IP65 : 1–4 Kolam Terpal",
    summary:
      "Satu Core Hub pusat di Box IP65 (200×155×80 mm) melayani hingga 4 kolam lele berdempetan lewat soket kedap air GX16-8 dan kabel shielded 3–5 meter menuju Box IP67 Pond Sensor di tiap kolam.",
    specs: "4 Port GX16-8 Shielded · Box IP65 + 4× Box IP67 · 100% Full-THT Lokal (0 SMD)",
    clientPitch:
      "Cukup beli 1 otak pusat untuk menjaga sampai 4 kolam sekaligus—biaya instalasi hemat hingga 60% dibanding beli alat terpisah per kolam.",
    defaultScenario: "normal",
    defaultCameraPreset: "petambak_arena",
    stationName: "Plaza Tambak 4 Kolam",
    petambakTarget: [0.1, 1.35],
    features: [
      {
        title: "4 Port Trunk Kedap Air GX16-8 (J3_P1..P4)",
        desc: "Setiap kolam terhubung lewat 1 kabel shielded 8-inti (5V, TDS_EN, GND, pH, TDS, Turbidity, 1-Wire DS18B20, Float Switch) berjarak efektif 3–5 meter.",
      },
      {
        title: "Skalabilitas UMKM Bertahap (1K -> 2K -> 4K)",
        desc: "Petambak bisa mulai dari 1–2 kolam lalu mencolokkan modul kolam ke-3 dan ke-4 kapan saja (plug & play) tanpa mengganti Core Hub.",
      },
      {
        title: "Standar Manufaktur Lokal Full-THT (0 DRC)",
        desc: "Double-Layer FR-4 1.6 mm dengan 100% kaki komponen Through-Hole (0 SMD), routing chamfer 45°, dan lubang via untented sehingga mudah diservis teknisi lokal.",
      },
    ],
    bomHotspotIds: ["u1_esp32", "pondsensor_pcb", "stilling_well_lele"],
  },
  {
    phase: 1,
    num: "02",
    short_name: "Core Hub v4",
    label: "Bedah PCB Core Hub v4 THT Lokal (168×114 mm · 30/30 Pin)",
    summary:
      "Carrier PCB Core Hub v4 memanfaatkan 100% pin ESP32 DevKit V1 (30/30 pin terpakai) dengan 3× ADS1115 16-bit, 2× Shift Register SN74HC595N, Level Shifter BSS138, LCD 16×2, dan 8-Ch Relay Optocoupler.",
    specs: "168×114 mm · 292 Pad THT · 3× ADS1115 (12-Ch) · 2× SN74HC595N · 8 Relay",
    clientPitch:
      "Dirancang rapi tanpa kabel semrawut (zero jumper breadboard), setiap komponen bisa dicabut-pasang lewat soket IC sehingga perawatan cepat dan awet bertahun-tahun.",
    defaultScenario: "normal",
    defaultCameraPreset: "corehub_pcb",
    stationName: "Pos Core Hub v4 IP65",
    petambakTarget: [-0.35, 0.95],
    features: [
      {
        title: "ESP32 DevKit V1 30/30 Pin + Cutout Antena Wi-Fi (U1)",
        desc: "Semua 30 pin dimanfaatkan optimal dengan zona bebas tembaga (GND cutout) di bawah antena agar sinyal Wi-Fi kolam tetap kuat dan stabil.",
      },
      {
        title: "3× ADC Eksternal 16-Bit GY-ADS1115 (U2, U3, U4)",
        desc: "Menyediakan 12 kanal analog presisi (0x48, 0x49, 0x4A) untuk pH, TDS, dan kekeruhan 4 kolam sekaligus mengatasi konflik ADC2 ESP32 saat Wi-Fi aktif.",
      },
      {
        title: "2× Shift Register SN74HC595N + 8 Relay Optocoupler (U5, U10)",
        desc: "U5 menggerakkan 4 modul Relay 2-Ch (4 Aerator + 4 Pompa AC 220V) dengan R9 10kΩ (~OE) anti-glitch saat boot; U10 mengatur 4× TDS_EN & 4× output AUX (J12).",
      },
      {
        title: "LCD 16×2 I2C, Slot DO Pro & Hard Reset Instan (U7, J6, J7, SW1)",
        desc: "Level Shifter BSS138 (U7) menghubungkan LCD 16×2 & ekspansi DO Pro 5V, sementara SW1 + D3/D4 me-reset ESP32 sekaligus mematikan 8 relay dalam 1 klik darurat.",
      },
    ],
    bomHotspotIds: ["u1_esp32", "u2_u4_ads1115", "u5_u10_relays", "u6_rtc_lcd"],
  },
  {
    phase: 2,
    num: "03",
    short_name: "Anti Mati Listrik",
    label: "Proteksi Listrik Mati: Mini-UPS 2S, Schottky 0 ms & LittleFS 72 Jam",
    summary:
      "Saat PLN padam, Dioda Schottky 1N5822 (D1/D2) memindahkan suplai ke baterai Mini-UPS 2S 8.4V dalam 0 ms tanpa reboot ESP32. RTC DS3231 + LittleFS merekam data 72 jam penuh meski internet terputus.",
    specs: "J1 12V + J2 UPS 2S · TP5100 Auto-Charge · D1/D2 1N5822 · LM2596S · Offline-Plus Rp0",
    clientPitch:
      "Listrik padam dan Wi-Fi mati tengah malam adalah momok petambak—BanyuWening tetap menyala 0 ms tanpa reboot, mencatat log 72 jam, dan bebas kunci langganan (Anti-Bricking).",
    defaultScenario: "power_outage",
    defaultCameraPreset: "ups_power",
    stationName: "Panel Daya & Mini-UPS 2S",
    petambakTarget: [-1.45, 0.55],
    features: [
      {
        title: "Schottky OR-ing 0 ms Anti-Reboot (D1, D2 1N5822 & U11 TP5100)",
        desc: "Adaptor PLN 12V (J1) otomatis mengisi baterai UPS 2S 18650 (J2) lewat TP5100. Saat PLN padam, D2 langsung menopang VBUS_RAW seketika tanpa restart MCU.",
      },
      {
        title: "Deteksi PLN & Baterai Real-Time (R2/R3 & R4/R5)",
        desc: "Pembagi tegangan presisi ke GPIO34 (MAINS_SENSE) & GPIO35 (VBAT_SENSE) memicu notifikasi WhatsApp otomatis begitu listrik tambak padam atau baterai menipis.",
      },
      {
        title: "Dual-Stage Power Stabil (LM2596S Voltmeter + LDO U9 LD1117V33)",
        desc: "Buck LM2596S (via J8) menjaga rel 5V_SYS selalu presisi 5.00V, lalu LDO U9 menyuplai 3V3_SYS terpisah untuk IC agar tidak pernah brownout saat Wi-Fi memancar.",
      },
      {
        title: "RTC DS3231 + LittleFS 72 Jam & Mode Offline-Plus Rp0",
        desc: "Log pembacaan tersimpan lokal berstempel waktu presisi (CR2032) selama 72 jam lalu auto-sync saat online kembali. Kontrol lokal aktif selamanya tanpa biaya bulanan wajib.",
      },
    ],
    bomHotspotIds: ["ups_oring", "lm2596_u9", "u6_rtc_lcd"],
  },
  {
    phase: 3,
    num: "04",
    short_name: "Pond Sensor v3",
    label: "Bedah PCB Pond Sensor v3 THT (60×45 mm) & Anti-Korosi TDS",
    summary:
      "Dipasang di dalam Box IP67 (80×80×50 mm) tepat di atas tiap kolam: dilengkapi 4 filter RC peredam noise pompa dan saklar transistor high-side Q_TDS (BC327) + Q_DRV (BC547B) anti-korosi & anti ground-loop.",
    specs: "60×45 mm Box IP67 · Q_TDS BC327 + Q_DRV BC547B · FL1–FL4 RC Filter · 5 Sensor",
    clientPitch:
      "Alat IoT murah sering rusak dalam 2 minggu karena probe TDS karatan dan mengacaukan sensor pH—saklar pulsa BC327 BanyuWening menuntaskan masalah itu secara hardware.",
    defaultScenario: "tds_pulse",
    defaultCameraPreset: "pondsensor_pcb",
    stationName: "Kolam 01 · Box IP67 PondSensor v3",
    petambakTarget: [-2.25, 1.85],
    features: [
      {
        title: "Saklar Daya High-Side TDS (Q_TDS BC327 + Q_DRV BC547B)",
        desc: "Daya 5V probe TDS (J3) hanya dinyalakan sesaat (120 ms) saat pengukuran oleh U10 Core Hub, mencegah korosi elektrolisis sekaligus mencegah kebocoran arus (ground-loop) ke probe kaca pH.",
      },
      {
        title: "3× Filter RC Low-Pass EMI (FL1–FL3) + Debounce Float (FL4)",
        desc: "Resistor 1kΩ + MLCC 100nF membuang gangguan elektromagnetik pompa 220V pada sinyal pH, TDS, & Turbidity; FL4 (10kΩ+100nF) meredam riak air pada pelampung.",
      },
      {
        title: "Integrasi 5 Probe Lapangan dalam 1 Papan Ringkas",
        desc: "J2 (PH-4502C), J3 (TDS Meter V1.0), J4 (Turbidity Red), J5 (Terminal Sekrup KF301-3P DS18B20 Waterproof), dan J6 (KF301-2P Float Switch Anti Dry-Run).",
      },
    ],
    bomHotspotIds: ["pondsensor_pcb", "q_tds_filters", "stilling_well_lele"],
  },
  {
    phase: 4,
    num: "05",
    short_name: "Anti-Lumpur & Lele",
    label: "Ketahanan Lumpur, Watchdog Probe & Edge Fuzzy Ikan Lele <15 ms",
    summary:
      "Stilling-Well PVC melindungi 5 probe dari tubrukan lele, Sensor Health Watchdog mengisolasi lensa jenuh lumut tanpa false-alarm, dan Edge Fuzzy <15 ms langsung mengaktifkan aerator saat oksigen turun.",
    specs: "Stilling Well PVC · Isolasi SATURATED/FAULT · Edge Fuzzy <15 ms · Anti Dry-Run",
    clientPitch:
      "Dirancang khusus untuk karakter nyata kolam lele yang keruh, berlumpur, dan ikannya aktif—bukan sekadar prototipe laboratorium di air jernih.",
    defaultScenario: "low_do_fuzzy",
    defaultCameraPreset: "underwater_lele",
    stationName: "Dek Kolam Lele & Stilling Well",
    petambakTarget: [-0.85, 2.35],
    features: [
      {
        title: "Pipa Stilling-Well PVC Pelindung Fisik & Lumpur",
        desc: "Air kolam masuk perlahan lewat celah berlubang sehingga probe kaca pH dan sensor optik aman dari benturan gerombolan ikan lele serta arus pompa.",
      },
      {
        title: "Sensor Health Watchdog (Graceful Degradation)",
        desc: "Jika lensa turbidity tertutup lumut atau nilai sensor macet (flatline), Watchdog menandai SATURATED/FAULT, menahan alarm palsu, dan mengirim pengingat bilas 1-klik via WA.",
      },
      {
        title: "Kalibrasi Organ Labirin Lele & Respon Aerasi <15 ms",
        desc: "Proxy multivariat (suhu, pH, TDS, kekeruhan, diurnal) terkalibrasi DO Meter Portabel & Test Kit Amonia mencegah salah tafsir perilaku lele naik ke permukaan dan langsung memicu aerator.",
      },
    ],
    bomHotspotIds: ["stilling_well_lele", "u5_u10_relays", "u2_u4_ads1115"],
  },
  {
    phase: 5,
    num: "06",
    short_name: "Feeder & Cloud AI",
    label: "Ekspansi X-Y Smart Feeder, Random Forest 1–3 Jam & WeningBot WA",
    summary:
      "Core Hub v4 siap terhubung ke robot X-Y Smart Feeder & Master Silo (J9–J12), sekaligus mengirim data via EMQX TLS 8883 ke AI Random Forest (prediksi risiko 1–3 jam), HITL Gate, dan WeningBot WhatsApp.",
    specs: "J9 UART Feeder · J10 Silo Q2 IRLZ44N · EMQX TLS 8883 · Random Forest 1–3J · HITL",
    clientPitch:
      "Bukan hanya memantau kondisi sekarang—BanyuWening memberi peringatan 1–3 jam SEBELUM ikan stres langsung ke WhatsApp dan siap di-upgrade ke pakan otomatis X-Y Feeder.",
    defaultScenario: "feeder_cloud",
    defaultCameraPreset: "feeder_cloud",
    stationName: "Pos Master Silo, Feeder & Cloud",
    petambakTarget: [1.5, 1.15],
    features: [
      {
        title: "Blok Robotika Core Hub v4 (J9 UART, J10 Silo, J11 Dock, J12 AUX)",
        desc: "Link serial + interlock E-Stop ke XYFeeder v1 (dengan JP1 isolator USB flash & R18 boot-safe), MOSFET Q2 IRLZ44N untuk Auger Silo, Q3 BC547B Vibrator, dan LED3 Biru (FDR).",
      },
      {
        title: "Prediksi Kualitas Air Random Forest 1–3 Jam per Kolam",
        desc: "Broker EMQX TLS Port 8883 + FastAPI Always-On + Supabase Pro menganalisis tren tiap pond_id agar petambak bisa bertindak sebelum risiko fatal terjadi.",
      },
      {
        title: "HITL Engineer Safety Gate, Dual-OTA 60s & WeningBot WA",
        desc: "Zero autonomous push: pembaruan parameter wajib lolos verifikasi Engineer + auto-rollback 60 detik. >90% pesan WeningBot WA berbasis Rule-Based hemat biaya Rp0 LLM.",
      },
    ],
    bomHotspotIds: ["silo_feeder_port", "u1_esp32", "u6_rtc_lcd"],
  },
];
