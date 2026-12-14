import { useState, useEffect } from "react";
import { X, Loader2, AlertCircle, CheckCircle2, Power } from "lucide-react";
import type { FleetDeviceSummary } from "@/Types";

interface AeratorControlDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentState: {
    isOn: boolean;
    mode: "AUTO" | "MANUAL" | "FAILSAFE";
    dailyDuration: string;
  };
  isWaterCritical: boolean;
  criticalReason?: string;
  targetDeviceLabel?: string;
  scopedDevices?: FleetDeviceSummary[];
  selectedTargetCode?: string;
  onChangeTargetCode?: (code: string) => void;
  onApplyControl: (action: "ON" | "OFF" | "AUTO", durationMin: number) => Promise<boolean>;
  isAdmin?: boolean;
}

export function AeratorControlDialog({
  isOpen,
  onClose,
  currentState,
  isWaterCritical,
  criticalReason = "pH di luar batas aman",
  targetDeviceLabel,
  scopedDevices = [],
  selectedTargetCode,
  onChangeTargetCode,
  onApplyControl,
  isAdmin = false,
}: AeratorControlDialogProps) {
  const [selectedAction, setSelectedAction] = useState<"ON" | "OFF" | "AUTO">("ON");
  const [durationMin, setDurationMin] = useState<number>(30);
  const [loading, setLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedAction(currentState.isOn ? "OFF" : "ON");
      setStatusMessage(null);
      setLoading(false);
    }
  }, [isOpen, currentState.isOn]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    // Check Failsafe rule if user tries to turn off during critical water conditions
    if (selectedAction === "OFF" && isWaterCritical) {
      setStatusMessage({
        type: "error",
        text: isAdmin
          ? `Aerator tidak bisa dimatikan sekarang karena ${criticalReason}. Aturan pengaman lokal di ESP32 menjaganya tetap aktif demi keselamatan ikan.`
          : `Aerator tidak bisa dimatikan sekarang karena ${criticalReason}. Alat tetap menyalakannya otomatis agar ikan aman.`,
      });
      return;
    }

    setLoading(true);
    setStatusMessage({
      type: "info",
      text: isAdmin
        ? "Menghubungkan ke server dan menunggu balasan alat…"
        : "Mengirim perintah ke alat kolam...",
    });

    try {
      const ok = await onApplyControl(selectedAction, durationMin);
      if (ok) {
        const endTime = new Date(Date.now() + durationMin * 60000);
        const timeStr = endTime.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        });
        setStatusMessage({
          type: "success",
          text:
            selectedAction === "AUTO"
              ? "Perangkat dikembalikan ke mode Otomatis."
              : `Aerator ${selectedAction === "ON" ? "menyala" : "mati"} · otomatis kembali ke mode normal pukul ${timeStr} WIB.`,
        });
        setTimeout(() => {
          onClose();
        }, 1600);
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Perangkat tidak merespons dalam 15 detik. Periksa koneksi WiFi di kolam.",
      });
    } finally {
      setLoading(false);
    }
  };

  const getButtonText = () => {
    if (loading) return "Memproses perintah…";
    if (selectedAction === "AUTO") return "Kembalikan ke mode otomatis";
    const durLabel =
      durationMin >= 60 ? `${durationMin / 60} jam` : `${durationMin} menit`;
    return `${selectedAction === "ON" ? "Nyalakan" : "Matikan"} aerator ${durLabel}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 transition-opacity"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      {/* Modal Surface */}
      <div
        className="w-full sm:max-w-lg bg-surface border border-line rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto overscroll-contain safe-bottom shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-line mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center">
              <Power className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="dialog-title" className="text-[16px] font-semibold text-ink">
                Kontrol Aerator Kolam
              </h3>
              <p className="text-[12px] text-muted">
                {targetDeviceLabel ? `${targetDeviceLabel} · ` : ""}Status saat ini: {currentState.isOn ? "Menyala" : "Mati"} (
                {currentState.mode === "AUTO"
                  ? "Otomatis"
                  : currentState.mode === "MANUAL"
                  ? "Manual"
                  : "Pengaman perangkat"}
                )
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded text-muted hover:text-ink hover:bg-surface-2 transition-colors disabled:opacity-50 cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Action Selection */}
        <div className="space-y-4">
          {scopedDevices.length > 1 && onChangeTargetCode && (
            <div className="space-y-1.5">
              <label htmlFor="aerator-target-device" className="text-[12.5px] font-medium text-muted block">
                {isAdmin ? "Node Target Kendali ESP32" : "Pilih Kolam"}
              </label>
              <select
                id="aerator-target-device"
                value={selectedTargetCode || scopedDevices[0]?.device_code || ""}
                onChange={(e) => onChangeTargetCode(e.target.value)}
                disabled={loading}
                className="w-full min-h-[44px] px-3 bg-surface-2 border border-line rounded-lg text-[13px] font-medium text-ink focus:outline-hidden focus:border-brand cursor-pointer"
              >
                {scopedDevices.map((sd) => (
                  <option key={sd.id} value={sd.device_code}>
                    {isAdmin
                      ? `${sd.device_code} · ${sd.pond_name} (${sd.tenant_code || "TENANT-UTAMA"})`
                      : `${sd.pond_name} (${sd.device_code})`}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <span id="control-action-label" className="text-[13px] font-medium text-muted block mb-2">
              Pilih Aksi Kendali
            </span>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="control-action-label">
              <button
                type="button"
                onClick={() => setSelectedAction("ON")}
                disabled={loading}
                aria-pressed={selectedAction === "ON"}
                className={`min-h-[44px] py-2.5 px-3 rounded-[6px] border text-[13px] font-semibold transition-colors cursor-pointer ${
                  selectedAction === "ON"
                    ? "border-brand bg-brand text-brand-ink"
                    : "border-line bg-surface text-ink hover:bg-surface-2"
                }`}
              >
                Nyalakan
              </button>
              <button
                type="button"
                onClick={() => setSelectedAction("OFF")}
                disabled={loading}
                aria-pressed={selectedAction === "OFF"}
                className={`min-h-[44px] py-2.5 px-3 rounded-[6px] border text-[13px] font-semibold transition-colors cursor-pointer ${
                  selectedAction === "OFF"
                    ? "border-brand bg-brand text-brand-ink"
                    : "border-line bg-surface text-ink hover:bg-surface-2"
                }`}
              >
                Matikan
              </button>
              <button
                type="button"
                onClick={() => setSelectedAction("AUTO")}
                disabled={loading}
                aria-pressed={selectedAction === "AUTO"}
                className={`min-h-[44px] py-2.5 px-3 rounded-[6px] border text-[13px] font-semibold transition-colors cursor-pointer ${
                  selectedAction === "AUTO"
                    ? "border-brand bg-brand text-brand-ink"
                    : "border-line bg-surface text-ink hover:bg-surface-2"
                }`}
              >
                Otomatis
              </button>
            </div>
          </div>

          {/* Duration selection (only for manual ON / OFF) */}
          {selectedAction !== "AUTO" && (
            <div>
              <span id="control-duration-label" className="text-[13px] font-medium text-muted block mb-2">
                Durasi Kendali Manual (Otomatis kembali setelah waktu habis)
              </span>
              <div className="grid grid-cols-4 gap-2" role="group" aria-labelledby="control-duration-label">
                {[
                  { label: "15 m", val: 15 },
                  { label: "30 m", val: 30 },
                  { label: "1 jam", val: 60 },
                  { label: "2 jam", val: 120 },
                ].map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setDurationMin(item.val)}
                    disabled={loading}
                    aria-pressed={durationMin === item.val}
                    className={`min-h-[44px] py-2 px-2 text-center rounded-[6px] border text-[13px] font-medium tnum transition-colors cursor-pointer ${
                      durationMin === item.val
                        ? "border-brand bg-brand text-brand-ink font-semibold"
                        : "border-line bg-surface text-ink hover:bg-surface-2"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Feedback banner */}
          {statusMessage && (
            <div
              className={`p-3 rounded-[6px] text-[13px] leading-[19px] flex items-start gap-2.5 ${
                statusMessage.type === "error"
                  ? "bg-bahaya-bg text-bahaya-text border border-bahaya/30"
                  : statusMessage.type === "success"
                  ? "bg-aman-bg text-aman-text border border-aman/30"
                  : "bg-surface-2 text-muted border border-line"
              }`}
            >
              {statusMessage.type === "error" ? (
                <AlertCircle className="w-4 h-4 text-bahaya flex-shrink-0 mt-0.5" />
              ) : statusMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-aman flex-shrink-0 mt-0.5" />
              ) : (
                <Loader2 className="w-4 h-4 text-brand animate-spin flex-shrink-0 mt-0.5" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Failsafe Notice */}
          <div className="p-3 bg-surface-2/60 border border-line rounded-xl text-[12px] text-muted leading-[18px]">
            <p>
              {isAdmin ? (
                <>
                  <strong>Keamanan Perangkat:</strong> Perintah manual memiliki batas waktu
                  (TTL). Bila koneksi terputus atau batas waktu habis, ESP32 akan kembali ke
                  mode otomatis demi menjaga kesehatan kolam.
                </>
              ) : (
                <>
                  <strong>Keamanan Otomatis:</strong> Perintah manual memiliki batas waktu. Bila
                  koneksi putus atau waktu habis, alat otomatis kembali menjaga kolam.
                </>
              )}
            </p>
          </div>

          {/* Action buttons */}
          <div className="pt-3 grid grid-cols-1 sm:flex sm:items-center sm:justify-end gap-2.5 sm:gap-3 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="order-2 sm:order-1 min-h-[44px] px-4 border border-line rounded-lg text-[14px] font-medium text-ink hover:bg-surface-2 transition-colors disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className="order-1 sm:order-2 min-h-[44px] px-5 bg-brand text-brand-ink rounded-lg text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{getButtonText()}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
