import { useState, type RefObject } from "react";
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Brain,
  CheckCircle2,
  CloudDownload,
  Cpu,
  Droplets,
  FlaskConical,
  Mail,
  MessageCircle,
  Power,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import {
  V2_SCENARIO_WA_CONFIG,
  type BubbleTargetType,
  type MlPredictionState,
  type PondSimState,
  type SimulationScenarioId,
  type TargetPondScope,
  type V2ScenarioId,
  type WaterLevelState,
  type WaFlowStep,
} from "./banyuweningHardwareCatalog";

export interface ContextualBubbleMenuProps {
  bubbleRef: RefObject<HTMLDivElement | null>;
  target: BubbleTargetType | null;
  ponds: PondSimState[];
  selectedTargetScope: TargetPondScope;
  onSelectTargetScope: (scope: TargetPondScope) => void;
  onTriggerV2Scenario: (id: V2ScenarioId, scope: TargetPondScope) => void;
  isPowerOutage: boolean;
  isBoxOpen: boolean;
  isXrayMode: boolean;
  hatMode: "caping" | "peci";
  onClose: () => void;
  onFeedPonds: (pondIndices: number[]) => void;
  onToggleAerator: (pondIdx: number) => void;
  onTogglePump: (pondIdx: number) => void;
  onTriggerScenario: (id: SimulationScenarioId, pondIdx?: number) => void;
  onToggleXray: () => void;
  onToggleBoxOpen: () => void;
  onOpenLcdModal: () => void;
  onHardReset: () => void;
  onStartOta: () => void;
  onTogglePowerOutage: () => void;
  onPetambakCheckLcd: () => void;
  onCleanMoss: () => void;
  onToggleHat: () => void;
  onZoomPetambakFace: () => void;
}

export function ContextualBubbleMenu({
  bubbleRef,
  target,
  ponds,
  selectedTargetScope,
  onSelectTargetScope,
  onTriggerV2Scenario,
  isPowerOutage,
  isBoxOpen,
  isXrayMode,
  hatMode,
  onClose,
  onFeedPonds,
  onToggleAerator,
  onTogglePump,
  onTriggerScenario,
  onToggleXray,
  onToggleBoxOpen,
  onOpenLcdModal,
  onHardReset,
  onStartOta,
  onTogglePowerOutage,
  onPetambakCheckLcd,
  onCleanMoss,
  onToggleHat,
  onZoomPetambakFace,
}: ContextualBubbleMenuProps) {
  const [showFaultSubmenu, setShowFaultSubmenu] = useState(false);

  if (!target) return null;

  const pond = target.kind === "pond" || target.kind === "pondsensor" ? ponds[target.pondIdx] : null;

  const isPetambakMenu = target.kind === "petambak";

  return (
    <div
      ref={bubbleRef as any}
      onPointerDown={(e) => e.stopPropagation()}
      className={`pointer-events-auto absolute top-0 left-0 z-30 rounded-2xl bg-[#0f241d]/96 border p-3 shadow-2xl backdrop-blur-md text-[#F3F1EC] ${
        isPetambakMenu
          ? "w-[320px] sm:w-[356px] border-[#10b981]"
          : "w-[268px] border-[#3B7B70]"
      }`}
      style={{ opacity: 0 }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1f493b]">
        <div className="text-[12.5px] font-bold text-[#6ee7b7] truncate">
          {target.kind === "pond" && `🐟 Kolam Lele ${target.pondIdx + 1}`}
          {target.kind === "feed_storage" && "🪣 Tong & Gudang Pakan"}
          {target.kind === "pondsensor" && `🔬 PCB PondSensor Kolam ${target.pondIdx + 1}`}
          {target.kind === "corehub" && "🧠 Box IP65 PCB CoreHub"}
          {target.kind === "pln_pole" && "⚡ Tiang Listrik PLN 12V"}
          {target.kind === "petambak" && "🧑‍🌾 Aksi Karakter Petambak & Simulasi"}
        </div>
        <button
          type="button"
          onClick={() => {
            setShowFaultSubmenu(false);
            onClose();
          }}
          aria-label="Tutup menu bubble"
          className="h-6 w-6 rounded-lg bg-[#193632] hover:bg-[#C43C3C] grid place-items-center text-[#EDEAE2]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {target.kind === "pond" && pond && (
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] text-[#B8CCC7] bg-[#132926] rounded-lg px-2 py-1">
            <span>pH {pond.ph.toFixed(1)} · {pond.tempC.toFixed(1)}°C</span>
            <span>{Math.round(pond.turbidityNtu)} NTU · {pond.waterLevel}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              onFeedPonds([target.pondIdx]);
              onClose();
            }}
            className="w-full flex items-center justify-between rounded-xl bg-[#1C7F54] hover:bg-[#229864] px-3 py-1.5 text-[12px] font-bold text-white transition-colors"
          >
            <span>🐟 Beri Makan Kolam {target.pondIdx + 1}</span>
            <span className="text-[10px] opacity-85">Petambak</span>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onToggleAerator(target.pondIdx)}
              className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold border transition-colors ${
                pond.aeratorOn
                  ? "bg-[#155E75] border-[#38BDF8] text-white"
                  : "bg-[#152C29] border-[#2A4F49] text-[#C5D6D2] hover:bg-[#1C3B37]"
              }`}
            >
              🫧 Aerator: {pond.aeratorOn ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={() => onTogglePump(target.pondIdx)}
              className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold border transition-colors ${
                pond.pumpOn
                  ? "bg-[#1D6B5A] border-[#7FD3A0] text-white"
                  : "bg-[#152C29] border-[#2A4F49] text-[#C5D6D2] hover:bg-[#1C3B37]"
              }`}
            >
              💧 Pompa: {pond.pumpOn ? "ON" : "OFF"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onToggleXray();
              onClose();
            }}
            className="w-full rounded-xl bg-[#163632] hover:bg-[#1E4A44] border border-[#2D685F] px-3 py-1.5 text-[11.5px] font-semibold text-[#9BE8DC] text-left"
          >
            🔬 {isXrayMode ? "Matikan Mode X-Ray 5 Sensor" : "Bedah Alur 5 Sensor (X-Ray)"}
          </button>

          <button
            type="button"
            onClick={() => setShowFaultSubmenu((v) => !v)}
            className="w-full rounded-xl bg-[#2A2013] hover:bg-[#3A2C19] border border-[#966C29] px-3 py-1.5 text-[11.5px] font-semibold text-[#F6D587] text-left"
          >
            ⚠️ Uji Gangguan Air {showFaultSubmenu ? "▴" : "▾"}
          </button>

          {showFaultSubmenu && (
            <div className="grid grid-cols-2 gap-1 pt-1">
              {(
                [
                  ["ph_acid", "pH Asam"],
                  ["ph_alkaline", "pH Basa"],
                  ["temp_hot", "Suhu Panas"],
                  ["temp_cold", "Suhu Dingin"],
                  ["turbid_dirty", "Air Keruh"],
                  ["water_low", "Air Surut"],
                  ["mud_watchdog", "Sensor Lumutan"],
                  ["normal", "Reset Normal"],
                ] as Array<[SimulationScenarioId, string]>
              ).map(([sid, label]) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => {
                    onTriggerScenario(sid, target.pondIdx);
                    setShowFaultSubmenu(false);
                    onClose();
                  }}
                  className="rounded-lg bg-[#142B28] hover:bg-[#1F4540] border border-[#28524B] px-2 py-1 text-[10.5px] font-semibold text-[#E8E4DB]"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {target.kind === "feed_storage" && (
        <div className="mt-2 space-y-1.5">
          <div className="text-[11px] text-[#B8CCC7]">Pilih kolam target beri makan:</div>
          <div className="grid grid-cols-2 gap-1.5">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onFeedPonds([idx]);
                  onClose();
                }}
                className="rounded-xl bg-[#196B4A] hover:bg-[#20845C] px-2.5 py-1.5 text-[11.5px] font-bold text-white"
              >
                🐟 Kolam {idx + 1}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onFeedPonds([0, 1, 2, 3]);
              onClose();
            }}
            className="w-full rounded-xl bg-[#D9822B] hover:bg-[#E5923A] px-3 py-1.5 text-[12px] font-bold text-white"
          >
            ✨ Beri Makan Semua 4 Kolam!
          </button>
        </div>
      )}

      {target.kind === "pondsensor" && (
        <div className="mt-2 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onToggleXray();
              onClose();
            }}
            className="w-full rounded-xl bg-[#1A6B9E] hover:bg-[#2081BD] px-3 py-1.5 text-[11.5px] font-bold text-white"
          >
            🔬 {isXrayMode ? "Tutup Mode X-Ray" : "Mode X-Ray 5 Sensor -> PCB"}
          </button>
          <button
            type="button"
            onClick={() => {
              onTriggerScenario("tds_pulse", target.pondIdx);
              onClose();
            }}
            className="w-full rounded-xl bg-[#153531] hover:bg-[#1D4842] border border-[#2C645C] px-3 py-1.5 text-[11.5px] font-semibold text-[#9BE8DC]"
          >
            🛡️ Demo Anti-Karat Q_TDS (BC327)
          </button>
        </div>
      )}

      {target.kind === "corehub" && (
        <div className="mt-2 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onToggleBoxOpen();
              onClose();
            }}
            className="w-full rounded-xl bg-[#163632] hover:bg-[#1E4943] border border-[#2D675E] px-3 py-1.5 text-[11.5px] font-semibold text-[#EDEAE2]"
          >
            📦 {isBoxOpen ? "Tutup Box IP65" : "Buka Tutup Box IP65"}
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenLcdModal();
              onClose();
            }}
            className="w-full rounded-xl bg-[#197D70] hover:bg-[#1F9687] px-3 py-1.5 text-[11.5px] font-bold text-white"
          >
            📟 Zoom Layar LCD 16×2
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onHardReset();
                onClose();
              }}
              className="rounded-xl bg-[#4A1C1C] hover:bg-[#662626] border border-[#9E4242] px-2.5 py-1.5 text-[11px] font-bold text-[#FFD2CE]"
            >
              🔄 Reset SW1
            </button>
            <button
              type="button"
              onClick={() => {
                onStartOta();
                onClose();
              }}
              className="rounded-xl bg-[#164E75] hover:bg-[#1D6596] border border-[#4BAEFF] px-2.5 py-1.5 text-[11px] font-bold text-white"
            >
              ☁️ Update OTA
            </button>
          </div>
        </div>
      )}

      {target.kind === "pln_pole" && (
        <div className="mt-2 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onTogglePowerOutage();
              onClose();
            }}
            className={`w-full rounded-xl px-3 py-2 text-[12px] font-bold text-white ${
              isPowerOutage
                ? "bg-[#1D8A52] hover:bg-[#23A362]"
                : "bg-[#C76A1E] hover:bg-[#DC7927]"
            }`}
          >
            {isPowerOutage
              ? "☀️ Hidupkan Listrik PLN & Auto-Sync"
              : "⚡ Matikan Listrik (Simulasi Mati Lampu)"}
          </button>
          {isPowerOutage && (
            <button
              type="button"
              onClick={() => {
                onPetambakCheckLcd();
                onClose();
              }}
              className="w-full rounded-xl bg-[#2B2412] hover:bg-[#3B3118] border border-[#D49B38] px-3 py-1.5 text-[11.5px] font-bold text-[#F6D587]"
            >
              🔦 Suruh Petambak Cek LCD (Senter)
            </button>
          )}
        </div>
      )}

      {target.kind === "petambak" && (
        <div className="mt-2.5 space-y-2.5">
          {/* LANGKAH 1: 5 TOMBOL TARGET KOLAM */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#a7f3d0]">
              Langkah 1: Pilih Target Kolam (5 Tombol)
            </div>
            <button
              type="button"
              onClick={() => onSelectTargetScope("all")}
              className={`w-full rounded-xl px-3 py-1.5 text-[11.5px] font-extrabold border transition-colors ${
                selectedTargetScope === "all"
                  ? "bg-[#15803d] border-[#4ade80] text-white shadow-sm"
                  : "bg-[#16352b] border-[#2d5a4b] text-[#d1fae5] hover:bg-[#1e473a]"
              }`}
            >
              [1] Semua Kolam (1–4) Serentak
            </button>
            <div className="grid grid-cols-4 gap-1">
              {([0, 1, 2, 3] as const).map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectTargetScope(idx)}
                  className={`rounded-lg py-1.5 text-[10.5px] font-bold border transition-colors ${
                    selectedTargetScope === idx
                      ? "bg-[#15803d] border-[#4ade80] text-white"
                      : "bg-[#16352b] border-[#2d5a4b] text-[#d1fae5] hover:bg-[#1e473a]"
                  }`}
                >
                  [{idx + 2}] Kolam {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* LANGKAH 2: 8 MENU SIMULASI AKTIF */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#a7f3d0]">
              Langkah 2: Pilih 8 Simulasi (Buka HP WA + Action)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
              {(
                [
                  ["ph_acid", "pH Asam", "bg-[#7f1d1d] border-[#f87171] hover:bg-[#991b1b] text-white"],
                  ["ph_alkaline", "pH Basa", "bg-[#581c87] border-[#c084fc] hover:bg-[#6b21a8] text-white"],
                  ["temp_hot", "Suhu Panas", "bg-[#9a3412] border-[#fb923c] hover:bg-[#c2410c] text-white"],
                  ["temp_cold", "Suhu Dingin", "bg-[#1e3a8a] border-[#60a5fa] hover:bg-[#1d4ed8] text-white"],
                  ["turbid_dirty", "Air Keruh", "bg-[#78350f] border-[#fbbf24] hover:bg-[#92400e] text-white"],
                  ["water_low", "Air Surut", "bg-[#0369a1] border-[#38bdf8] hover:bg-[#0284c7] text-white"],
                  ["mud_watchdog", "Sensor Lumutan", "bg-[#3f6212] border-[#a3e635] hover:bg-[#4d7c0f] text-white"],
                  ["power_outage", "Mati Lampu", "bg-[#334155] border-[#fde047] hover:bg-[#475569] text-[#fde047]"],
                ] as Array<[V2ScenarioId, string, string]>
              ).map(([sid, label, cls]) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => {
                    onTriggerV2Scenario(sid, selectedTargetScope);
                    onClose();
                  }}
                  className={`rounded-lg border px-1.5 py-1.5 text-[10.5px] font-bold transition-colors leading-tight ${cls}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* BARIS BAWAH: AKSI BAWAAN PETAMBAK + RESET NORMAL */}
          <div className="pt-1.5 border-t border-[#1f493b] grid grid-cols-2 sm:grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => {
                onFeedPonds(selectedTargetScope === "all" ? [0, 1, 2, 3] : [selectedTargetScope]);
                onClose();
              }}
              className="rounded-lg bg-[#16352b] hover:bg-[#1e473a] border border-[#2d5a4b] px-1.5 py-1.5 text-[10.5px] font-semibold text-[#e2e8f0]"
            >
              🐟 Beri Makan
            </button>
            <button
              type="button"
              onClick={onToggleHat}
              className="rounded-lg bg-[#16352b] hover:bg-[#1e473a] border border-[#2d5a4b] px-1.5 py-1.5 text-[10.5px] font-semibold text-[#e2e8f0]"
            >
              🎩 {hatMode === "caping" ? "Pakai Peci" : "Pakai Caping"}
            </button>
            <button
              type="button"
              onClick={() => {
                onZoomPetambakFace();
                onClose();
              }}
              className="rounded-lg bg-[#16352b] hover:bg-[#1e473a] border border-[#2d5a4b] px-1.5 py-1.5 text-[10.5px] font-semibold text-[#e2e8f0]"
            >
              👤 Lihat Wajah
            </button>
            <button
              type="button"
              onClick={() => {
                onTriggerScenario("normal");
                onClose();
              }}
              className="rounded-lg bg-[#14532d] hover:bg-[#166534] border border-[#4ade80] px-1.5 py-1.5 text-[10.5px] font-bold text-[#dcfce7]"
            >
              ☀️ Reset Normal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export interface PhoneNotificationMockupProps {
  visible: boolean;
  activeV2Scenario: V2ScenarioId | null;
  targetScope: TargetPondScope;
  waFlowStep: WaFlowStep;
  onExecuteWaAction: () => void;
  isPowerOutage: boolean;
  offlineLogsCount: number;
  lastSyncCount: number;
  pond: PondSimState;
  mlState: MlPredictionState;
  acknowledged: boolean;
  onAcknowledge: () => void;
  onClose: () => void;
}

export function PhoneNotificationMockup({
  visible,
  activeV2Scenario,
  targetScope,
  waFlowStep,
  onExecuteWaAction,
  isPowerOutage,
  offlineLogsCount,
  lastSyncCount,
  pond,
  mlState,
  acknowledged,
  onAcknowledge,
  onClose,
}: PhoneNotificationMockupProps) {
  const [channel, setChannel] = useState<"WA" | "TG" | "EMAIL">("WA");
  if (!visible) return null;

  if (activeV2Scenario) {
    const spec = V2_SCENARIO_WA_CONFIG[activeV2Scenario];
    const targetLabel = targetScope === "all" ? "Semua Kolam (1–4)" : `Kolam ${targetScope + 1}`;
    const isBusy = waFlowStep === "typing" || waFlowStep === "sent" || waFlowStep === "executing";
    const isResolved = waFlowStep === "resolved";

    return (
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto flex flex-col sm:flex-row items-end sm:items-center gap-2.5"
      >
        {/* POP-UP HP BENTUK SMARTPHONE NYATA (WHATSAPP BOT BANYUWENING) */}
        <div className="w-[258px] sm:w-[272px] rounded-[28px] bg-[#0f172a] border-[3px] border-[#334155] p-2 shadow-2xl">
          {/* Speaker Notch */}
          <div className="mx-auto mb-1.5 h-1.5 w-12 rounded-full bg-[#475569]" />
          <div className="rounded-[20px] overflow-hidden bg-[#e5ddd5] text-[#0f172a] border border-[#1e293b]">
            {/* Header WA */}
            <div className="flex items-center justify-between px-3 py-2 bg-[#075e54] text-white">
              <div className="min-w-0">
                <div className="text-[11.5px] font-extrabold leading-tight truncate">
                  BanyuWening Bot WA
                </div>
                <div className="text-[9.5px] text-[#a7f3d0] truncate">
                  Target: {targetLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup Pop-up HP WA"
                className="h-6 w-6 rounded-full bg-white/15 hover:bg-[#dc2626] grid place-items-center text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Chat Area */}
            <div className="p-2.5 space-y-2 min-h-[210px] max-h-[275px] overflow-y-auto text-[11px]">
              {/* Bubble 1: Notifikasi Bot Masuk */}
              <div className="max-w-[92%] rounded-xl rounded-tl-none bg-white border border-[#cbd5e1] px-2.5 py-2 shadow-sm">
                <div className="text-[9.5px] font-extrabold text-[#dc2626] tracking-wide">
                  NOTIFIKASI BOT · {spec.shortLabel.toUpperCase()}
                </div>
                <div className="mt-0.5 font-semibold text-[#0f172a] leading-snug">
                  {spec.waIncoming}
                </div>
                <div className="mt-1 text-[9px] text-[#64748b] text-right">Baru saja</div>
              </div>

              {/* Bubble 2: Animasi Typing 3 Titik (...) */}
              {waFlowStep === "typing" && (
                <div className="flex justify-end">
                  <div
                    data-testid="wa-typing-bubble"
                    className="inline-flex items-center gap-1 rounded-2xl rounded-tr-none bg-[#dcf8c6] border border-[#86efac] px-3 py-2 shadow-sm"
                  >
                    <span className="h-2 w-2 rounded-full bg-[#15803d] animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 rounded-full bg-[#15803d] animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 rounded-full bg-[#15803d] animate-bounce" />
                  </div>
                </div>
              )}

              {/* Bubble 3: Perintah Terkirim ke Bot WA */}
              {(waFlowStep === "sent" || waFlowStep === "executing" || isResolved) && (
                <div className="flex justify-end">
                  <div className="max-w-[90%] rounded-xl rounded-tr-none bg-[#dcf8c6] border border-[#4ade80] px-2.5 py-2 shadow-sm">
                    <div className="text-[9px] font-extrabold text-[#166534]">PERINTAH TERKIRIM</div>
                    <div className="mt-0.5 font-semibold text-[#0f172a] leading-snug">
                      {spec.waCommand(targetLabel)}
                    </div>
                  </div>
                </div>
              )}

              {/* Bubble 4: Konfirmasi Bot Sedang Eksekusi (muncul ~0.5 detik setelah perintah terkirim) */}
              {(waFlowStep === "executing" || isResolved) && (
                <div className="max-w-[92%] rounded-xl rounded-tl-none bg-white border border-[#86efac] px-2.5 py-2 shadow-sm">
                  <div className="text-[9.5px] font-extrabold text-[#059669]">BOT KONFIRMASI:</div>
                  <div className="mt-0.5 text-[#1e293b] leading-snug">
                    {spec.waBotConfirm(targetLabel)}
                  </div>
                </div>
              )}

              {/* Bubble 5: Update Bot Pemulihan Selesai */}
              {isResolved && (
                <div className="max-w-[92%] rounded-xl rounded-tl-none bg-[#ecfdf5] border border-[#10b981] px-2.5 py-2 shadow-sm">
                  <div className="font-bold text-[#065f46] leading-snug">
                    {spec.waBotResolved(targetLabel)}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* POP-UP ACTION BUTTON DI SEBELAH KANAN HP */}
        <div className="w-[258px] sm:w-[205px] rounded-2xl bg-[#0f241d]/96 border-2 border-[#10b981] p-3 shadow-2xl text-[#F3F1EC] space-y-2.5">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6ee7b7]">
              ACTION BUTTON
            </div>
            <div className="text-[10px] text-[#a7f3d0]">
              Klik untuk kirim perintah WA:
            </div>
          </div>

          {isResolved ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-[#059669] hover:bg-[#10b981] border border-white/60 px-3 py-2.5 text-[12px] font-extrabold text-white shadow-md transition-colors"
            >
              ✅ Selesai / Tutup
            </button>
          ) : (
            <button
              type="button"
              onClick={onExecuteWaAction}
              disabled={isBusy}
              style={{ backgroundColor: isBusy ? "#1e3a34" : spec.btnColor }}
              className="w-full rounded-xl border border-white/70 px-3 py-2.5 text-[11.5px] font-extrabold text-white shadow-md transition-opacity disabled:opacity-80 leading-snug"
            >
              {waFlowStep === "typing" || waFlowStep === "sent"
                ? "Mengirim perintah..."
                : isBusy
                ? spec.processingLabel
                : spec.actionBtnLabel}
            </button>
          )}

          <div className="rounded-xl bg-[#16352b] border border-[#2d5a4b] p-2 space-y-1 text-[10px] font-semibold">
            <div className={waFlowStep === "typing" ? "text-[#fde047]" : "text-[#94a3b8]"}>
              1. Muncul bubble (...)
            </div>
            <div className={waFlowStep === "sent" ? "text-[#6ee7b7]" : "text-[#94a3b8]"}>
              2. Kirim ke Bot WA
            </div>
            <div className={waFlowStep === "executing" || isResolved ? "text-[#7dd3fc]" : "text-[#94a3b8]"}>
              3. Aksi 3D Berjalan!
            </div>
          </div>
        </div>
      </div>
    );
  }

  const statusTone =
    mlState.status === "BAHAYA"
      ? "text-[#FF8A80]"
      : mlState.status === "WASPADA"
      ? "text-[#FFD659]"
      : "text-[#7FD3A0]";

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto w-[305px] sm:w-[320px] rounded-2xl bg-[#0D1C1A]/96 border border-[#2F635B] shadow-2xl backdrop-blur-md overflow-hidden text-[#EDEAE2]"
    >
      <div className="flex items-center justify-between px-3 py-2 bg-[#132926] border-b border-[#244A44]">
        <div className="flex items-center gap-1.5 text-[11.5px] font-bold">
          <Smartphone className="w-3.5 h-3.5 text-[#7FD3A0]" />
          <span>HP Petambak · Notifikasi</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup mockup HP"
          className="h-6 w-6 rounded-lg bg-[#1A3834] hover:bg-[#C43C3C] grid place-items-center"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Channel Switcher */}
      <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#0F2220] border-b border-[#1E3D38]">
        {(
          [
            ["WA", "WhatsApp", MessageCircle],
            ["TG", "Telegram", Send],
            ["EMAIL", "Email", Mail],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setChannel(id)}
            className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[10.5px] font-bold transition-colors ${
              channel === id
                ? id === "WA"
                  ? "bg-[#1C8547] text-white"
                  : id === "TG"
                  ? "bg-[#1D74B0] text-white"
                  : "bg-[#6C4CB8] text-white"
                : "bg-[#152D2A] text-[#A8BFBA] hover:bg-[#1C3B37]"
            }`}
          >
            <Icon className="w-3 h-3" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="p-3 text-[11px] space-y-2">
        {isPowerOutage ? (
          <div className="rounded-xl bg-[#2B1B12] border border-[#B06D2A] p-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#FFD659]">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>TIDAK ADA SINYAL INTERNET (OFFLINE)</span>
            </div>
            <p className="text-[#E6D1B0] leading-snug">
              Router Wi-Fi ikut padam saat mati lampu. Pesan WA/Telegram tertahan sementara, namun{" "}
              <strong>CoreHub tetap hidup pakai Mini UPS 2S</strong> dan menyimpan{" "}
              <strong className="text-[#7FD3A0]">{offlineLogsCount} paket data</strong> di LittleFS.
            </p>
          </div>
        ) : (
          <>
            {lastSyncCount > 0 && (
              <div className="rounded-lg bg-[#143B2B] border border-[#38B27A] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#9AF0C2]">
                ✅ Auto-Sync Berhasil: {lastSyncCount} data offline LittleFS terkirim tanpa hilang!
              </div>
            )}

            <div className="rounded-xl bg-[#132926] border border-[#244B45] p-2.5 space-y-1 leading-snug">
              <div className="flex items-center justify-between text-[10px] text-[#8EB0A9]">
                <span>
                  {channel === "WA"
                    ? "Fonnte WA · BanyuWening"
                    : channel === "TG"
                    ? "@BanyuWeningAlert_bot"
                    : "SMTP · alert@banyuwening.web.id"}
                </span>
                <span className={`font-bold ${statusTone}`}>{mlState.status}</span>
              </div>
              <div className="font-bold text-[#F5F2EB]">
                [{mlState.status} - KOLAM {pond.id}]
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10.5px] text-[#CFE0DC]">
                <span>• pH: <b>{pond.ph.toFixed(1)}</b></span>
                <span>• Suhu: <b>{pond.tempC.toFixed(1)}°C</b></span>
                <span>• TDS: <b>{Math.round(pond.tdsPpm)} ppm</b></span>
                <span>• Keruh: <b>{Math.round(pond.turbidityNtu)} NTU</b></span>
                <span>• Air: <b>{pond.waterLevel}</b></span>
                <span>• Aerator: <b>{pond.aeratorOn ? "ON" : "OFF"}</b></span>
              </div>
              <div className="pt-1 border-t border-[#22443E] text-[10.5px] text-[#F0DFB6]">
                <b>Saran:</b> {mlState.recommendation}
              </div>
            </div>

            {mlState.status !== "AMAN" && (
              <button
                type="button"
                onClick={onAcknowledge}
                disabled={acknowledged}
                className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11.5px] font-bold transition-colors ${
                  acknowledged
                    ? "bg-[#193B2F] text-[#7FD3A0] border border-[#2F6E54]"
                    : "bg-[#229150] hover:bg-[#28A85D] text-white"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{acknowledged ? "Sudah Ditangani (Acknowledged)" : "Acknowledge & Tangani di 3D"}</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export interface LcdZoomModalProps {
  open: boolean;
  line1: string;
  line2: string;
  isPowerOutage: boolean;
  isDanger: boolean;
  vbusText: string;
  offlineLogsCount: number;
  onClose: () => void;
}

export function LcdZoomModal({
  open,
  line1,
  line2,
  isPowerOutage,
  isDanger,
  vbusText,
  offlineLogsCount,
  onClose,
}: LcdZoomModalProps) {
  if (!open) return null;
  const screenBg = isPowerOutage
    ? "bg-[#3C2B08] border-[#FFD659] text-[#FFE89E]"
    : isDanger
    ? "bg-[#431414] border-[#FF8A80] text-[#FFD0CC]"
    : "bg-[#0D4738] border-[#7FD3A0] text-[#D6FFF0]";

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-[440px] rounded-2xl bg-[#10211F] border border-[#32645C] p-4 shadow-2xl text-[#F3F1EC]">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-bold text-[#7FD3A0]">
            📟 Layar LCD 16×2 Lokal (I2C 0x27 · Box IP65 CoreHub)
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg bg-[#1A3834] hover:bg-[#C43C3C] grid place-items-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`mt-3 rounded-xl border-2 px-4 py-5 font-mono text-[22px] sm:text-[26px] font-bold tracking-[0.08em] leading-snug shadow-inner ${screenBg}`}>
          <div className="truncate">{line1}</div>
          <div className="truncate mt-1">{line2}</div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-lg bg-[#152D2A] p-2">
            <div className="text-[#8CA8A2]">Sumber Daya</div>
            <div className="font-bold text-[#F5D68A]">{vbusText}</div>
          </div>
          <div className="rounded-lg bg-[#152D2A] p-2">
            <div className="text-[#8CA8A2]">Jaringan</div>
            <div className={`font-bold ${isPowerOutage ? "text-[#FF8A80]" : "text-[#7FD3A0]"}`}>
              {isPowerOutage ? "OFFLINE" : "ONLINE"}
            </div>
          </div>
          <div className="rounded-lg bg-[#152D2A] p-2">
            <div className="text-[#8CA8A2]">Log LittleFS</div>
            <div className="font-bold text-[#7DD3FC]">{offlineLogsCount} data</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ScenarioMiniLabDrawerProps {
  open: boolean;
  ponds: PondSimState[];
  activePondIdx: number;
  isPowerOutage: boolean;
  offlineLogsCount: number;
  isXrayMode: boolean;
  otaProgress: number | null;
  mlState: MlPredictionState;
  validationCount: number;
  onSelectPondIdx: (idx: number) => void;
  onUpdatePond: (idx: number, patch: Partial<PondSimState>) => void;
  onTriggerScenario: (id: SimulationScenarioId, pondIdx?: number) => void;
  onTogglePowerOutage: () => void;
  onPetambakCheckLcd: () => void;
  onToggleXray: () => void;
  onHardReset: () => void;
  onStartOta: () => void;
  onFieldValidateMl: () => void;
  onClose: () => void;
}

export function ScenarioMiniLabDrawer({
  open,
  ponds,
  activePondIdx,
  isPowerOutage,
  offlineLogsCount,
  isXrayMode,
  otaProgress,
  mlState,
  validationCount,
  onSelectPondIdx,
  onUpdatePond,
  onTriggerScenario,
  onTogglePowerOutage,
  onPetambakCheckLcd,
  onToggleXray,
  onHardReset,
  onStartOta,
  onFieldValidateMl,
  onClose,
}: ScenarioMiniLabDrawerProps) {
  const [tab, setTab] = useState<"sensors" | "power" | "pcb" | "ml">("sensors");
  if (!open) return null;

  const pond = ponds[activePondIdx] ?? ponds[0];

  return (
    <aside
      onPointerDown={(e) => e.stopPropagation()}
      aria-label="Lab Interaktif 12 Skenario BanyuWening"
      className="absolute top-[64px] left-3 sm:left-4 bottom-[148px] z-30 w-[calc(100%-24px)] sm:w-[370px] flex flex-col rounded-2xl bg-[#0F201E]/95 border border-[#2F635B] shadow-2xl backdrop-blur-md overflow-hidden text-[#EDEAE2]"
    >
      <div className="shrink-0 flex items-center justify-between px-4 py-2.5 bg-[#142C29] border-b border-[#254E48]">
        <div className="flex items-center gap-2 font-bold text-[13.5px] text-[#7FD3A0]">
          <FlaskConical className="w-4 h-4" />
          <span>Lab 8 Skenario Interaktif</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 w-7 rounded-lg bg-[#1A3935] hover:bg-[#C43C3C] grid place-items-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 4 Clean Tabs */}
      <div className="shrink-0 grid grid-cols-4 gap-1 p-1.5 bg-[#102422] border-b border-[#21453F]">
        {(
          [
            ["sensors", "5 Sensor", Droplets],
            ["power", "UPS/PLN", Zap],
            ["pcb", "PCB/OTA", Cpu],
            ["ml", "ML AI", Brain],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-bold transition-colors ${
              tab === id
                ? "bg-[#197D70] text-white"
                : "bg-[#152D2A] text-[#A8C1BC] hover:bg-[#1B3A36]"
            }`}
          >
            <Icon className="w-3 h-3" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-3 text-[12px]">
        {tab === "sensors" && (
          <>
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-bold text-[#9BC0B8]">Target Kolam:</span>
              <div className="flex gap-1">
                {[0, 1, 2, 3].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSelectPondIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                      activePondIdx === idx
                        ? "bg-[#197D70] text-white"
                        : "bg-[#152E2B] text-[#A8C1BC]"
                    }`}
                  >
                    K{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl bg-[#132926] border border-[#224741] p-3">
              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span>1. Sensor pH (PH-4502C)</span>
                  <strong className="text-[#C084FC]">{pond.ph.toFixed(1)}</strong>
                </div>
                <input
                  type="range"
                  min={5.0}
                  max={9.5}
                  step={0.1}
                  value={pond.ph}
                  onChange={(e) => onUpdatePond(activePondIdx, { ph: parseFloat(e.target.value) })}
                  className="w-full accent-[#C084FC]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span>2. Sensor Suhu (DS18B20)</span>
                  <strong className="text-[#FB923C]">{pond.tempC.toFixed(1)}°C</strong>
                </div>
                <input
                  type="range"
                  min={20.0}
                  max={36.0}
                  step={0.2}
                  value={pond.tempC}
                  onChange={(e) => onUpdatePond(activePondIdx, { tempC: parseFloat(e.target.value) })}
                  className="w-full accent-[#FB923C]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span>3. Sensor TDS (Anti-Karat Q_TDS)</span>
                  <strong className="text-[#38BDF8]">{Math.round(pond.tdsPpm)} ppm</strong>
                </div>
                <input
                  type="range"
                  min={150}
                  max={900}
                  step={10}
                  value={pond.tdsPpm}
                  onChange={(e) => onUpdatePond(activePondIdx, { tdsPpm: parseFloat(e.target.value) })}
                  className="w-full accent-[#38BDF8]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span>4. Sensor Turbidity (Optik LED)</span>
                  <strong className="text-[#FACC15]">{Math.round(pond.turbidityNtu)} NTU</strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={180}
                  step={5}
                  value={pond.turbidityNtu}
                  onChange={(e) => onUpdatePond(activePondIdx, { turbidityNtu: parseFloat(e.target.value) })}
                  className="w-full accent-[#FACC15]"
                />
              </label>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>5. Water Level (Float Switch)</span>
                  <strong className="text-[#60A5FA]">{pond.waterLevel}</strong>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(["SURUT", "NORMAL"] as WaterLevelState[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onUpdatePond(activePondIdx, { waterLevel: lvl })}
                      className={`py-1 rounded-lg text-[10.5px] font-bold border ${
                        pond.waterLevel === lvl
                          ? "bg-[#1D6FA5] border-[#60A5FA] text-white"
                          : "bg-[#102422] border-[#244A44] text-[#A8C1BC]"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ["ph_acid", "🧪 pH Asam"],
                  ["ph_alkaline", "⚗️ pH Basa"],
                  ["temp_hot", "🌡️ Suhu Panas"],
                  ["temp_cold", "🌧️ Suhu Dingin"],
                  ["turbid_dirty", "🟤 Air Keruh"],
                  ["water_low", "📉 Air Surut"],
                  ["mud_watchdog", "🌿 Sensor Lumutan"],
                  ["power_outage", "⚡ Mati Lampu"],
                  ["normal", "☀️ Reset Normal"],
                ] as Array<[SimulationScenarioId, string]>
              ).map(([sid, label]) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onTriggerScenario(sid, activePondIdx)}
                  className="rounded-xl bg-[#152F2C] hover:bg-[#1E4540] border border-[#295750] px-2.5 py-1.5 text-[11px] font-bold text-left"
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {tab === "power" && (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-[#132926] border border-[#234A44] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#F5D68A] flex items-center gap-1.5">
                  <BatteryCharging className="w-4 h-4" /> Mini UPS 2S (TP5100 + D1/D2)
                </span>
                <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${isPowerOutage ? "bg-[#6B4212] text-[#FFD659]" : "bg-[#164A34] text-[#7FD3A0]"}`}>
                  {isPowerOutage ? "BATERAI 8.2V" : "PLN 12.1V"}
                </span>
              </div>
              <p className="text-[11px] text-[#BDD0CC] leading-relaxed">
                Saat PLN padam, dioda Schottky D1/D2 langsung menyambung baterai 2S tanpa reboot. Karena internet mati, data disimpan di <b>LittleFS + RTC DS3231</b> ({offlineLogsCount} paket) lalu otomatis <b>Auto-Sync</b> saat PLN menyala.
              </p>
              <button
                type="button"
                onClick={onTogglePowerOutage}
                className={`w-full flex items-center justify-center gap-2 rounded-xl py-2 font-bold text-white ${
                  isPowerOutage ? "bg-[#1D8A52] hover:bg-[#23A362]" : "bg-[#C76A1E] hover:bg-[#DA7825]"
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{isPowerOutage ? "Hidupkan PLN & Jalankan Auto-Sync" : "Matikan Listrik PLN (Simulasi Mati Lampu)"}</span>
              </button>
              {isPowerOutage && (
                <button
                  type="button"
                  onClick={onPetambakCheckLcd}
                  className="w-full rounded-xl bg-[#2B2412] hover:bg-[#3A3018] border border-[#D49B38] py-2 font-bold text-[#F6D587]"
                >
                  🔦 Suruh Petambak Cek Layar LCD (Bawa Senter)
                </button>
              )}
            </div>
          </div>
        )}

        {tab === "pcb" && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onToggleXray}
              className={`w-full rounded-xl py-2 px-3 font-bold border ${
                isXrayMode
                  ? "bg-[#1A6B9E] border-[#7DD3FC] text-white"
                  : "bg-[#142D2A] border-[#2A5851] text-[#EDEAE2]"
              }`}
            >
              🔬 {isXrayMode ? "Matikan Mode X-Ray 5 Sensor" : "Aktifkan Mode X-Ray 5 Sensor -> PCB"}
            </button>

            <button
              type="button"
              onClick={() => onTriggerScenario("tds_pulse", 0)}
              className="w-full rounded-xl bg-[#153430] hover:bg-[#1D4641] border border-[#2D645B] py-2 px-3 font-semibold text-[#9BE8DC]"
            >
              🛡️ Demo Saklar Q_TDS (BC327) Anti Ground-Loop
            </button>

            <button
              type="button"
              onClick={onHardReset}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#4A1C1C] hover:bg-[#662626] border border-[#9E4242] py-2 font-bold text-[#FFD2CE]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Tes Tombol Hard Reset SW1 (ESP32 + 8 Relay)</span>
            </button>

            <div className="rounded-xl bg-[#132926] border border-[#234A44] p-3 space-y-2">
              <div className="font-bold text-[#7DD3FC] flex items-center gap-1.5">
                <CloudDownload className="w-4 h-4" /> Update Firmware Jarak Jauh (OTA Wi-Fi)
              </div>
              <button
                type="button"
                onClick={onStartOta}
                disabled={otaProgress !== null || isPowerOutage}
                className="w-full rounded-xl bg-[#165D8C] hover:bg-[#1C74AE] disabled:opacity-50 py-2 font-bold text-white"
              >
                {otaProgress !== null ? `Flashing OTA... ${otaProgress}%` : "☁️ Kirim Update Firmware OTA"}
              </button>
              {otaProgress !== null && (
                <div className="h-2 w-full rounded-full bg-[#0C1A18] overflow-hidden">
                  <div
                    className="h-full bg-[#38BDF8] transition-all duration-150"
                    style={{ width: `${otaProgress}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "ml" && (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-[#132926] border border-[#234A44] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#9BE8DC] flex items-center gap-1.5">
                  <Activity className="w-4 h-4" /> {mlState.modelVersion}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                    mlState.status === "BAHAYA"
                      ? "bg-[#5C1A1A] text-[#FF9E99]"
                      : mlState.status === "WASPADA"
                      ? "bg-[#593D12] text-[#FFD659]"
                      : "bg-[#154A33] text-[#7FD3A0]"
                  }`}
                >
                  {mlState.status} ({mlState.confidence}%)
                </span>
              </div>
              <div className="text-[11px] text-[#DCE8E5]">
                <b>Prediksi 1–3 Jam:</b> {mlState.forecast1to3h}
              </div>
              <div className="text-[11px] text-[#F0DFB6]">
                <b>Rekomendasi:</b> {mlState.recommendation}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#224741] text-[11px]">
                <span>Akurasi Self-Learning:</span>
                <strong className="text-[#7FD3A0]">{mlState.accuracyPct.toFixed(1)}% ({validationCount} validasi)</strong>
              </div>
              <button
                type="button"
                onClick={onFieldValidateMl}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#1C7F54] hover:bg-[#239965] py-2 font-bold text-white"
              >
                <Sparkles className="w-4 h-4" />
                <span>Validasi Lapangan (Latih Ulang ML)</span>
              </button>
            </div>
            <div className="rounded-xl bg-[#182927] border border-[#274642] p-2.5 text-[10.5px] text-[#B8CCC7] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F2C94C] shrink-0 mt-0.5" />
              <span>
                Ubah slider 5 sensor di tab <b>5 Sensor</b> untuk melihat prediksi Random Forest & pesan WA/Telegram berubah secara real-time!
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
