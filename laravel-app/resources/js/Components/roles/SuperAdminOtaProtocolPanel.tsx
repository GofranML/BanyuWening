import { useState, useEffect, useRef, useCallback } from "react";
import {
  Cpu,
  ShieldCheck,
  Upload,
  Rocket,
  RotateCcw,
  RefreshCw,
  Trash2,
  Power,
  Check,
  Copy,
  Terminal,
  AlertTriangle,
  Lock,
  HardDrive,
  ArrowRight,
  Wifi,
  KeyRound,
  Eye,
  EyeOff,
  Play,
  FlaskConical,
  CheckCircle2,
  XCircle,
  Sparkles,
  Users,
  Plus,
  Building2,
  Loader2,
  Radio,
  X,
} from "lucide-react";
import { validateUploadFile } from "@/lib/upload-validation";
import type {
  OtaOverview,
  OtaOverviewDevice,
  OtaSimulationResult,
  OtaUploadProgressState,
  RealtimeConfig,
  RealtimeTransportMode,
  FirmwareReleaseItem,
  FirmwareRolloutItem,
  User,
} from "@/Types";

interface SuperAdminOtaProtocolPanelProps {
  initialOverview?: OtaOverview | null;
  realtimeConfig?: RealtimeConfig;
  realtimeMode?: RealtimeTransportMode;
  users?: User[];
  isTenantMode?: boolean;
  activeTenantCode?: string;
  activeDeviceCode?: string;
}

const ACTIVE_ROLLOUT_STATUSES = new Set([
  "QUEUED",
  "NOTIFIED",
  "DOWNLOADING",
  "VERIFYING",
  "FLASHING",
  "REBOOTING",
  "HEALTH_CHECK",
]);

const OTA_DRAFT_STORAGE_KEY = "bw_ota_upload_draft_v1";
const OTA_SESSION_STORAGE_KEY = "bw_ota_upload_session_v1";
const RESUMABLE_CHUNK_SIZE = 524288; // 512 KB per chunk untuk tahan putus WiFi lambat

interface StoredUploadDraft {
  version?: string;
  channel?: "stable" | "beta" | "canary";
  targetHw?: string;
  minPrevVersion?: string;
  rollbackTimeout?: number;
  isMandatory?: boolean;
  changelog?: string;
  uploadAllowedDeviceIds?: number[];
}

interface StoredUploadSession {
  uploadToken: string;
  fileName: string;
  fileSize: number;
  fileFingerprint: string;
  totalChunks: number;
  chunkSize: number;
  phase: string;
  isIno: boolean;
  receivedCount?: number;
}

function readStoredJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStoredJson(key: string, val: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // abaikan quota/private mode error
  }
}

function removeStoredKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // abaikan
  }
}

async function computeBlobSha256Hex(blob: Blob): Promise<string | null> {
  if (typeof window === "undefined" || !window.crypto?.subtle) return null;
  try {
    const buf = await blob.arrayBuffer();
    const digest = await window.crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

function generateUploadToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  }
  return "bw_" + Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function recalculateStatsFromRollouts(
  rollouts: FirmwareRolloutItem[],
  prevStats?: OtaOverview["stats"]
): OtaOverview["stats"] {
  const base: OtaOverview["stats"] = prevStats || {
    total_releases: 0,
    active_releases: 0,
    total_rollouts: rollouts.length,
    in_progress_rollouts: 0,
    completed_rollouts: 0,
    rolled_back_rollouts: 0,
  };
  return {
    ...base,
    in_progress_rollouts: rollouts.filter((r) => ACTIVE_ROLLOUT_STATUSES.has(r.status)).length,
    completed_rollouts: rollouts.filter((r) => r.status === "COMPLETED").length,
    rolled_back_rollouts: rollouts.filter((r) => r.status === "ROLLED_BACK").length,
  };
}

const HARDWARE_PROFILES = [
  { value: "ESP32-WROOM-CoreHub-v2", label: "ESP32-WROOM CoreHub v2 (2-3x ADS1115 + MCP23017)" },
  { value: "ESP32-WROOM-Entry1K-v1", label: "ESP32-WROOM Entry 1K v1 (1 Kolam Relay 4-Ch)" },
  { value: "ESP32-S3-Juragan4K-v2", label: "ESP32-S3 Juragan 4K v2 (PSRAM + DO Pro Expansion)" },
  { value: "ESP32-C3-MiniNode-v1", label: "ESP32-C3 Mini Node v1 (Sensor Satelit Ringkas)" },
];

function getCsrfToken(): string {
  if (typeof document === "undefined") return "";
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "";
}

function parseWsOrigin(wsBase: string): { host: string; port: number; tls: boolean } {
  try {
    const u = new URL(wsBase);
    const tls = u.protocol === "wss:";
    const port = u.port ? Number(u.port) : tls ? 443 : 80;
    return { host: u.hostname, port, tls };
  } catch {
    return { host: "127.0.0.1", port: 8081, tls: false };
  }
}

function normalizeSemver(ver?: string | null): [number, number, number] {
  if (!ver) return [0, 0, 0];
  const m = ver.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

function compareSemverGte(currentVer?: string | null, minVer?: string | null): boolean {
  if (!minVer || !minVer.trim()) return true;
  const a = normalizeSemver(currentVer);
  const b = normalizeSemver(minVer);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return true;
}

function checkClientCompat(
  device: OtaOverviewDevice,
  release: FirmwareReleaseItem
): { compatible: boolean; authorized: boolean; reasons: string[] } {
  const devHw = (device.hardware_profile || "ESP32-WROOM-CoreHub-v2").trim().toLowerCase();
  const targetHw = (release.target_hardware || "*").trim().toLowerCase();
  const hwMatch = targetHw === "*" || targetHw === "all" || devHw === targetHw;
  const verOk = compareSemverGte(device.firmware_version, release.min_previous_version);
  const authorized = (release.allowed_device_ids || []).includes(device.id);
  const reasons: string[] = [];

  if (!hwMatch) {
    reasons.push(`Hardware alat (${device.hardware_profile}) ≠ target (${release.target_hardware})`);
  }
  if (!verOk) {
    reasons.push(`Versi ${device.firmware_version} < min (${release.min_previous_version})`);
  }
  if (!authorized) {
    reasons.push("Token alat belum diberi akses versi ini");
  }

  return { compatible: hwMatch && verOk, authorized, reasons };
}

export function SuperAdminOtaProtocolPanel({
  initialOverview,
  realtimeConfig,
  realtimeMode = "CONNECTING",
  users = [],
  isTenantMode = false,
  activeTenantCode,
  activeDeviceCode,
}: SuperAdminOtaProtocolPanelProps) {
  const [overview, setOverview] = useState<OtaOverview | null>(initialOverview ?? null);
  const [loading, setLoading] = useState(!initialOverview);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Quick device registration + tenant/account assignment (Super Admin)
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [regDeviceCode, setRegDeviceCode] = useState("");
  const [regDeviceName, setRegDeviceName] = useState("");
  const [regPondName, setRegPondName] = useState("");
  const [regHardwareProfile, setRegHardwareProfile] = useState("ESP32-WROOM-CoreHub-v2");
  const [regTenantCode, setRegTenantCode] = useState("");
  const [regUserIds, setRegUserIds] = useState<number[]>([]);
  const [regGrantOta, setRegGrantOta] = useState(true);
  const [issuedDeviceBanner, setIssuedDeviceBanner] = useState<{ code: string; token: string } | null>(null);

  // Per-device tenant/user assignment inline editor
  const [editingAssignId, setEditingAssignId] = useState<number | null>(null);
  const [assignTenantCode, setAssignTenantCode] = useState("");
  const [assignUserIds, setAssignUserIds] = useState<number[]>([]);
  const [assignGrantOta, setAssignGrantOta] = useState(true);

  // Release upload form (dipulihkan otomatis dari localStorage agar metadata tidak hilang saat WiFi putus/reload)
  const initialDraft = readStoredJson<StoredUploadDraft>(OTA_DRAFT_STORAGE_KEY);
  const [version, setVersion] = useState(initialDraft?.version || "");
  const [channel, setChannel] = useState<"stable" | "beta" | "canary">(initialDraft?.channel || "stable");
  const [targetHw, setTargetHw] = useState(initialDraft?.targetHw || "ESP32-WROOM-CoreHub-v2");
  const [minPrevVersion, setMinPrevVersion] = useState(initialDraft?.minPrevVersion || "");
  const [rollbackTimeout, setRollbackTimeout] = useState(initialDraft?.rollbackTimeout || 60);
  const [isMandatory, setIsMandatory] = useState(Boolean(initialDraft?.isMandatory));
  const [changelog, setChangelog] = useState(initialDraft?.changelog || "");
  const [binaryFile, setBinaryFile] = useState<File | null>(null);
  const [uploadAllowedDeviceIds, setUploadAllowedDeviceIds] = useState<number[]>(
    initialDraft?.uploadAllowedDeviceIds || (initialOverview?.devices || []).map((d) => d.id)
  );
  const [resumableSessionBanner, setResumableSessionBanner] = useState<StoredUploadSession | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  // Per-device token visibility + hardware editing + device filter selector
  const [revealedTokens, setRevealedTokens] = useState<Record<number, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedDeviceFilter, setSelectedDeviceFilter] = useState<number | "ALL">("ALL");

  // Simulator state
  const [simDeviceId, setSimDeviceId] = useState<number>(initialOverview?.devices?.[0]?.id || 1);
  const [simReleaseId, setSimReleaseId] = useState<number>(initialOverview?.releases?.[0]?.id || 0);
  const [simScenario, setSimScenario] = useState<
    "NORMAL_SUCCESS" | "INCOMPATIBLE_BLOCKED" | "CHECKSUM_TAMPERED" | "WATCHDOG_ROLLBACK_60S"
  >("NORMAL_SUCCESS");
  const [simResult, setSimResult] = useState<OtaSimulationResult | null>(null);

  // Code snippet tab
  const [snippetTab, setSnippetTab] = useState<"esp32" | "esp32_hybrid" | "cirkit" | "curl">("esp32");

  // Realtime upload/compile progress & live rollout sync state
  const [uploadProgress, setUploadProgress] = useState<OtaUploadProgressState | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadPollRef = useRef<number | null>(null);
  const uploadTimerRef = useRef<number | null>(null);
  const activeUploadTokenRef = useRef<string>("");
  const abortFlagRef = useRef<boolean>(false);
  const syncLiveLockRef = useRef<boolean>(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://banyuwening.banyuwening.web.id";
  const wsBase = realtimeConfig?.ws_base_url || "ws://127.0.0.1:8081";
  const wsMeta = parseWsOrigin(wsBase);

  const syncSelectionsFromOverview = (ov: OtaOverview) => {
    setOverview(ov);
    if (ov.devices.length > 0 && !ov.devices.some((d) => d.id === simDeviceId)) {
      setSimDeviceId(ov.devices[0].id);
    }
    if (ov.releases.length > 0 && !ov.releases.some((r) => r.id === simReleaseId)) {
      setSimReleaseId(ov.releases[0].id);
    }
  };

  const refreshOverview = async () => {
    setLoading(true);
    try {
      const res = await fetch("/dashboard/ota/overview", {
        headers: { Accept: "application/json" },
      });
      const json = await res.json();
      if (res.ok && json.overview) {
        syncSelectionsFromOverview(json.overview);
      }
    } catch {
      // Abaikan jika gagal sementara
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialOverview) {
      void refreshOverview();
    }
  }, [initialOverview]);

  const pollLiveRollouts = useCallback(async () => {
    if (syncLiveLockRef.current) return;
    syncLiveLockRef.current = true;
    try {
      const res = await fetch("/dashboard/ota/rollouts/live", {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return;
      const json = await res.json();
      if (!json?.live) return;

      const liveRollouts: FirmwareRolloutItem[] = Array.isArray(json.live.rollouts)
        ? json.live.rollouts
        : [];
      const liveDevices: Array<Partial<OtaOverviewDevice> & { id: number }> = Array.isArray(
        json.live.devices
      )
        ? json.live.devices
        : [];

      setOverview((prev) => {
        if (!prev) return prev;
        const devMap = new Map(liveDevices.map((d) => [d.id, d]));
        const mergedDevices = prev.devices.map((d) => {
          const patch = devMap.get(d.id);
          return patch ? { ...d, ...patch } : d;
        });
        return {
          ...prev,
          rollouts: liveRollouts,
          devices: mergedDevices,
          stats: json.live.stats || prev.stats,
        };
      });
      setLastSyncedAt(new Date().toLocaleTimeString("id-ID", { hour12: false }));
    } catch {
      // tetap tenang jika polling sementara gagal
    } finally {
      syncLiveLockRef.current = false;
    }
  }, []);

  // Terima event WebSocket realtime (ota.status, ota.manifest, ota.upload_progress)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOtaEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<any>).detail;
      const eventName = detail?.event;
      const payload = detail?.payload;
      if (!eventName || !payload) return;

      if (eventName === "ota.upload_progress") {
        if (
          activeUploadTokenRef.current &&
          payload.upload_token === activeUploadTokenRef.current
        ) {
          setUploadProgress((prev) => {
            if (!prev) return prev;
            const nextPct = Math.max(prev.percent, Number(payload.percent ?? prev.percent));
            return {
              ...prev,
              phase: payload.phase || prev.phase,
              stageLabel: payload.stage_label || prev.stageLabel,
              percent: nextPct,
              detail: payload.detail || prev.detail,
              logLine: payload.log_line ?? prev.logLine,
              elapsedSec:
                typeof payload.elapsed_s === "number" ? payload.elapsed_s : prev.elapsedSec,
              done: payload.phase === "COMPLETED" || prev.done,
              error: payload.phase === "FAILED" ? payload.detail || "Upload gagal." : prev.error,
            };
          });
        }
        return;
      }

      if (eventName === "ota.manifest") {
        void pollLiveRollouts();
        return;
      }

      if (eventName === "ota.status") {
        const rolloutId = Number(payload.rollout_id || 0);
        if (!rolloutId) {
          void pollLiveRollouts();
          return;
        }

        let foundRollout = false;
        setOverview((prev) => {
          if (!prev) return prev;
          const idx = prev.rollouts.findIndex((r) => r.id === rolloutId);
          if (idx === -1) {
            return prev;
          }
          foundRollout = true;
          const nextRollouts = prev.rollouts.map((r) =>
            r.id === rolloutId
              ? {
                  ...r,
                  status: payload.status || r.status,
                  progress_pct:
                    typeof payload.progress_pct === "number"
                      ? payload.progress_pct
                      : r.progress_pct,
                  active_partition: payload.active_partition ?? r.active_partition,
                  transport: payload.transport || r.transport,
                  boot_health_ok:
                    payload.boot_health_ok !== undefined
                      ? payload.boot_health_ok
                      : r.boot_health_ok,
                  error_message:
                    payload.error_message !== undefined ? payload.error_message : r.error_message,
                  bytes_written:
                    payload.bytes_written !== undefined ? payload.bytes_written : r.bytes_written,
                  bytes_total:
                    payload.bytes_total !== undefined ? payload.bytes_total : r.bytes_total,
                  speed_kbps:
                    payload.speed_kbps !== undefined ? payload.speed_kbps : r.speed_kbps,
                  phase_detail:
                    payload.phase_detail !== undefined ? payload.phase_detail : r.phase_detail,
                  updated_at: payload.updated_at || r.updated_at,
                }
              : r
          );

          const nextDevices =
            payload.status === "COMPLETED" && payload.device_code
              ? prev.devices.map((d) =>
                  d.device_code === payload.device_code
                    ? {
                        ...d,
                        firmware_version: payload.to_version || d.firmware_version,
                        status: "ONLINE",
                        transport_protocol: payload.transport || d.transport_protocol,
                      }
                    : d
                )
              : prev.devices;

          return {
            ...prev,
            rollouts: nextRollouts,
            devices: nextDevices,
            stats: recalculateStatsFromRollouts(nextRollouts, prev.stats),
          };
        });

        setLastSyncedAt(new Date().toLocaleTimeString("id-ID", { hour12: false }));
        if (!foundRollout) {
          void pollLiveRollouts();
        }
      }
    };

    window.addEventListener("bw:ota-event", handleOtaEvent);
    return () => window.removeEventListener("bw:ota-event", handleOtaEvent);
  }, [pollLiveRollouts]);

  // Adaptive background polling untuk Riwayat & Progres Rollout (1s saat rollout aktif, 5s HTTP fallback, 12s WS idle)
  const hasActiveRollout = (overview?.rollouts || []).some((r) =>
    ACTIVE_ROLLOUT_STATUSES.has(r.status)
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const intervalMs = hasActiveRollout
      ? 1000
      : realtimeMode === "WEBSOCKET"
      ? 12000
      : 5000;

    const timerId = window.setInterval(() => {
      if (!document.hidden) {
        void pollLiveRollouts();
      }
    }, intervalMs);

    const onVisibility = () => {
      if (!document.hidden) {
        void pollLiveRollouts();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasActiveRollout, realtimeMode, pollLiveRollouts]);

  // Simpan metadata form otomatis ke localStorage agar tidak pernah hilang saat gangguan WiFi
  useEffect(() => {
    if (isTenantMode) return;
    writeStoredJson(OTA_DRAFT_STORAGE_KEY, {
      version,
      channel,
      targetHw,
      minPrevVersion,
      rollbackTimeout,
      isMandatory,
      changelog,
      uploadAllowedDeviceIds,
    });
  }, [
    isTenantMode,
    version,
    channel,
    targetHw,
    minPrevVersion,
    rollbackTimeout,
    isMandatory,
    changelog,
    uploadAllowedDeviceIds,
  ]);

  // Monitor status online/offline browser
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Cleanup XHR & timers saat unmount
  useEffect(() => {
    return () => {
      abortFlagRef.current = true;
      if (uploadPollRef.current !== null) window.clearInterval(uploadPollRef.current);
      if (uploadTimerRef.current !== null) window.clearInterval(uploadTimerRef.current);
      if (xhrRef.current) xhrRef.current.abort();
    };
  }, []);

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleQuickRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regDeviceCode.trim() || !regDeviceName.trim() || !regPondName.trim()) {
      setNotice({ type: "err", text: "Lengkapi kode alat, nama perangkat, dan nama kolam." });
      return;
    }

    setBusyKey("register-device");
    setNotice(null);
    try {
      const ownerId = regUserIds[0] || null;
      const res = await fetch("/dashboard/devices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
          device_code: regDeviceCode.trim().toUpperCase(),
          name: regDeviceName.trim(),
          pond_name: regPondName.trim(),
          hardware_profile: regHardwareProfile,
          tenant_code: regTenantCode.trim() || undefined,
          owner_user_id: ownerId,
          assigned_user_ids: regUserIds,
          grant_ota_permission: regGrantOta,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json?.message || "Gagal mendaftarkan alat IoT baru." });
      } else {
        setIssuedDeviceBanner({ code: json.device.device_code, token: json.plain_token });
        setRegDeviceCode("");
        setRegDeviceName("");
        setRegPondName("");
        setRegTenantCode("");
        setRegUserIds([]);
        setShowAddDevice(false);
        await refreshOverview();
        setNotice({ type: "ok", text: json.message });
      }
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Kesalahan jaringan." });
    } finally {
      setBusyKey(null);
    }
  };

  const openDeviceAssignEditor = (dev: OtaOverviewDevice) => {
    if (editingAssignId === dev.id) {
      setEditingAssignId(null);
      return;
    }
    setEditingAssignId(dev.id);
    setAssignTenantCode(dev.tenant_code || "TENANT-UTAMA");
    setAssignUserIds(dev.assigned_user_ids || []);
    setAssignGrantOta(true);
  };

  const handleSaveDeviceAssignment = async (dev: OtaOverviewDevice) => {
    setBusyKey(`assign-${dev.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/dashboard/devices/${dev.id}/assignment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
          tenant_code: assignTenantCode.trim() || "TENANT-UTAMA",
          owner_user_id: assignUserIds[0] || null,
          assigned_user_ids: assignUserIds,
          grant_ota_permission: assignGrantOta,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json?.message || "Gagal menyimpan penugasan tenant alat." });
      } else {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        setEditingAssignId(null);
        setNotice({ type: "ok", text: json.message });
      }
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Kesalahan jaringan." });
    } finally {
      setBusyKey(null);
    }
  };

  const clearUploadTrackers = () => {
    if (uploadPollRef.current !== null) {
      window.clearInterval(uploadPollRef.current);
      uploadPollRef.current = null;
    }
    if (uploadTimerRef.current !== null) {
      window.clearInterval(uploadTimerRef.current);
      uploadTimerRef.current = null;
    }
  };

  const waitWithOnlineWakeup = (ms: number): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") {
        setTimeout(resolve, ms);
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        window.removeEventListener("online", done);
        resolve();
      };
      const timer = window.setTimeout(done, ms);
      window.addEventListener("online", done, { once: true });
    });
  };

  const attachBackgroundProcessingMonitor = useCallback(
    (uploadToken: string, storedMeta: StoredUploadSession, startedAtMs: number) => {
      activeUploadTokenRef.current = uploadToken;
      abortFlagRef.current = false;
      setBusyKey("upload");
      clearUploadTrackers();

      setUploadProgress((prev) =>
        prev || {
          active: true,
          uploadToken,
          phase: "COMPILING",
          stageLabel: storedMeta.isIno
            ? "Melanjutkan Kompilasi di Server"
            : "Memproses Keamanan di Server",
          percent: storedMeta.isIno ? 30 : 70,
          uploadedBytes: storedMeta.fileSize,
          totalBytes: storedMeta.fileSize,
          uploadSpeedKbps: 0,
          elapsedSec: 0,
          detail: "Menyambung kembali ke proses kompilasi/signing di server...",
          logLine: null,
          isIno: storedMeta.isIno,
          error: null,
          done: false,
          chunksCompleted: storedMeta.totalChunks,
          totalChunks: storedMeta.totalChunks,
          resumed: true,
        }
      );

      uploadTimerRef.current = window.setInterval(() => {
        setUploadProgress((prev) => {
          if (!prev || !prev.active) return prev;
          return {
            ...prev,
            elapsedSec: Math.round(((Date.now() - startedAtMs) / 1000) * 10) / 10,
          };
        });
      }, 500);

      uploadPollRef.current = window.setInterval(async () => {
        if (abortFlagRef.current) return;
        try {
          const res = await fetch(
            `/dashboard/ota/uploads/${encodeURIComponent(uploadToken)}/status`,
            { headers: { Accept: "application/json" } }
          );
          if (!res.ok) {
            if (res.status === 404) {
              clearUploadTrackers();
              removeStoredKey(OTA_SESSION_STORAGE_KEY);
              setBusyKey(null);
              activeUploadTokenRef.current = "";
            }
            return;
          }
          const json = await res.json();
          const sess = json?.session;
          if (!sess) return;

          const p = sess.progress;
          if (sess.status === "COMPLETED") {
            clearUploadTrackers();
            removeStoredKey(OTA_SESSION_STORAGE_KEY);
            removeStoredKey(OTA_DRAFT_STORAGE_KEY);
            setResumableSessionBanner(null);
            activeUploadTokenRef.current = "";
            setBusyKey(null);

            if (sess.overview) syncSelectionsFromOverview(sess.overview);
            if (sess.release?.id) setSimReleaseId(sess.release.id);
            setVersion("");
            setChangelog("");
            setBinaryFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
            setNotice({
              type: "ok",
              text: sess.message || "Firmware berhasil diproses & ditandatangani.",
            });
            setUploadProgress((prev) =>
              prev
                ? {
                    ...prev,
                    active: false,
                    phase: "COMPLETED",
                    stageLabel: "Selesai & Siap OTA",
                    percent: 100,
                    detail: sess.message || "Firmware siap untuk OTA.",
                    done: true,
                    error: null,
                    retrying: false,
                    offlinePaused: false,
                  }
                : null
            );
            return;
          }

          if (sess.status === "FAILED") {
            clearUploadTrackers();
            removeStoredKey(OTA_SESSION_STORAGE_KEY);
            setResumableSessionBanner(null);
            activeUploadTokenRef.current = "";
            setBusyKey(null);
            const errMsg = sess.error || sess.message || "Pemrosesan firmware gagal di server.";
            setNotice({ type: "err", text: errMsg });
            setUploadProgress((prev) =>
              prev
                ? {
                    ...prev,
                    active: false,
                    phase: "FAILED",
                    stageLabel: "Gagal",
                    detail: errMsg,
                    error: errMsg,
                    retrying: false,
                    offlinePaused: false,
                  }
                : null
            );
            return;
          }

          if (p) {
            setUploadProgress((prev) => {
              if (!prev) return prev;
              const nextPct = Math.max(prev.percent, Number(p.percent ?? prev.percent));
              return {
                ...prev,
                phase: p.phase || prev.phase,
                stageLabel: p.stage_label || prev.stageLabel,
                percent: nextPct,
                detail: p.detail || prev.detail,
                logLine: p.log_line ?? prev.logLine,
                elapsedSec: typeof p.elapsed_s === "number" ? p.elapsed_s : prev.elapsedSec,
                retrying: false,
                offlinePaused: false,
              };
            });
          }
        } catch {
          // WiFi terputus sementara saat server mengompilasi -> tetap tenang & tunggu sinyal kembali
          setUploadProgress((prev) =>
            prev && prev.active
              ? {
                  ...prev,
                  offlinePaused: true,
                  retrying: true,
                  detail:
                    "WiFi terputus sementara — kompilasi tetap berjalan aman di server, menyambung ulang...",
                }
              : prev
          );
        }
      }, 700);
    },
    []
  );

  // Pulihkan sesi unggah / kompilasi yang tertunda setelah reload atau WiFi putus
  useEffect(() => {
    if (isTenantMode) return;
    const saved = readStoredJson<StoredUploadSession>(OTA_SESSION_STORAGE_KEY);
    if (!saved?.uploadToken) return;

    void (async () => {
      try {
        const res = await fetch(
          `/dashboard/ota/uploads/${encodeURIComponent(saved.uploadToken)}/status`,
          { headers: { Accept: "application/json" } }
        );
        if (!res.ok) {
          if (res.status === 404) removeStoredKey(OTA_SESSION_STORAGE_KEY);
          return;
        }
        const json = await res.json();
        const sess = json?.session;
        if (!sess) return;

        if (sess.status === "COMPLETED") {
          removeStoredKey(OTA_SESSION_STORAGE_KEY);
          removeStoredKey(OTA_DRAFT_STORAGE_KEY);
          if (sess.overview) syncSelectionsFromOverview(sess.overview);
          if (sess.release?.id) setSimReleaseId(sess.release.id);
          setVersion("");
          setChangelog("");
          setNotice({
            type: "ok",
            text: sess.message || "Unggahan & kompilasi sebelumnya telah selesai di server.",
          });
        } else if (sess.status === "PROCESSING") {
          attachBackgroundProcessingMonitor(saved.uploadToken, saved, Date.now());
        } else if (sess.status === "UPLOADING") {
          setResumableSessionBanner({
            ...saved,
            receivedCount: Array.isArray(sess.received_chunks) ? sess.received_chunks.length : 0,
          });
        } else if (sess.status === "FAILED") {
          removeStoredKey(OTA_SESSION_STORAGE_KEY);
        }
      } catch {
        // biarkan sesi tersimpan untuk dicek lagi nanti
      }
    })();
  }, [isTenantMode, attachBackgroundProcessingMonitor]);

  const handleCancelUpload = async () => {
    abortFlagRef.current = true;
    clearUploadTrackers();
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    const tok = activeUploadTokenRef.current || resumableSessionBanner?.uploadToken || "";
    activeUploadTokenRef.current = "";
    removeStoredKey(OTA_SESSION_STORAGE_KEY);
    setResumableSessionBanner(null);
    setBusyKey(null);
    setUploadProgress((prev) =>
      prev
        ? {
            ...prev,
            active: false,
            phase: "FAILED",
            stageLabel: "Dibatalkan",
            detail: "Unggah firmware dibatalkan oleh administrator.",
            error: "Dibatalkan",
            retrying: false,
            offlinePaused: false,
          }
        : null
    );

    if (tok) {
      try {
        await fetch(`/dashboard/ota/uploads/${encodeURIComponent(tok)}`, {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            "X-CSRF-TOKEN": getCsrfToken(),
          },
        });
      } catch {
        // best-effort cleanup
      }
    }
  };

  const handleUploadRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyKey === "upload") return;
    if (!version.trim() || !binaryFile) {
      setNotice({ type: "err", text: "Isi versi firmware dan pilih file .bin atau .ino terlebih dahulu." });
      return;
    }

    const check = await validateUploadFile(binaryFile, "firmware", 1);
    if (!check.ok) {
      setNotice({ type: "err", text: check.error || "File firmware (.bin / .ino) tidak valid." });
      return;
    }

    const isIno = binaryFile.name.toLowerCase().endsWith(".ino");
    const chunkSize = RESUMABLE_CHUNK_SIZE;
    const totalChunks = Math.max(1, Math.ceil(binaryFile.size / chunkSize));
    const fileFingerprint = `${binaryFile.name}:${binaryFile.size}:${binaryFile.lastModified}`;

    const savedSession = readStoredJson<StoredUploadSession>(OTA_SESSION_STORAGE_KEY);
    const shouldResumeSame =
      savedSession &&
      savedSession.fileFingerprint === fileFingerprint &&
      savedSession.totalChunks === totalChunks &&
      savedSession.chunkSize === chunkSize;

    const uploadToken = shouldResumeSame ? savedSession.uploadToken : generateUploadToken();
    activeUploadTokenRef.current = uploadToken;
    abortFlagRef.current = false;

    const sessionRecord: StoredUploadSession = {
      uploadToken,
      fileName: binaryFile.name,
      fileSize: binaryFile.size,
      fileFingerprint,
      totalChunks,
      chunkSize,
      phase: "UPLOADING",
      isIno,
    };
    writeStoredJson(OTA_SESSION_STORAGE_KEY, sessionRecord);
    setResumableSessionBanner(null);

    setBusyKey("upload");
    setNotice(null);
    clearUploadTrackers();

    const startedAtMs = Date.now();
    const uploadMaxPct = isIno ? 15 : 60;

    setUploadProgress({
      active: true,
      uploadToken,
      phase: "UPLOADING",
      stageLabel: shouldResumeSame ? "Melanjutkan Unggah File" : "Menyiapkan Sesi Tahan Putus",
      percent: 2,
      uploadedBytes: 0,
      totalBytes: binaryFile.size,
      uploadSpeedKbps: 0,
      elapsedSec: 0,
      detail: `Menginisialisasi sesi unggah ${binaryFile.name} (${totalChunks} chunk × 512 KB)...`,
      logLine: null,
      isIno,
      error: null,
      done: false,
      retrying: false,
      retryCount: 0,
      offlinePaused: false,
      chunksCompleted: 0,
      totalChunks,
      resumed: Boolean(shouldResumeSame),
    });

    uploadTimerRef.current = window.setInterval(() => {
      setUploadProgress((prev) => {
        if (!prev || !prev.active) return prev;
        return {
          ...prev,
          elapsedSec: Math.round(((Date.now() - startedAtMs) / 1000) * 10) / 10,
        };
      });
    }, 500);

    try {
      // 1. Init / Resume session di server (retry otomatis jika jaringan lambat/terputus)
      let initJson: any = null;
      for (let attempt = 1; attempt <= 15; attempt++) {
        if (abortFlagRef.current) throw new Error("__ABORTED__");
        try {
          const res = await fetch("/dashboard/ota/uploads/init", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
              "X-CSRF-TOKEN": getCsrfToken(),
            },
            body: JSON.stringify({
              upload_token: uploadToken,
              version: version.trim(),
              channel,
              target_hardware: targetHw.trim(),
              min_previous_version: minPrevVersion.trim() || null,
              rollback_timeout_s: rollbackTimeout,
              is_mandatory: isMandatory,
              changelog: changelog.trim() || null,
              allowed_device_ids: uploadAllowedDeviceIds,
              file_name: binaryFile.name,
              file_size: binaryFile.size,
              chunk_size: chunkSize,
              total_chunks: totalChunks,
              file_fingerprint: fileFingerprint,
            }),
          });
          const parsed = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
              throw new Error(parsed?.message || "Validasi metadata firmware ditolak server.");
            }
            throw new Error(`__RETRY__:${parsed?.message || `HTTP ${res.status}`}`);
          }
          initJson = parsed;
          break;
        } catch (err: any) {
          if (err?.message && !String(err.message).startsWith("__RETRY__:") && err.name !== "TypeError") {
            throw err;
          }
          const delayMs = Math.min(10000, 1000 * Math.pow(2, Math.min(4, attempt - 1)));
          setUploadProgress((prev) =>
            prev
              ? {
                  ...prev,
                  retrying: true,
                  retryCount: attempt,
                  offlinePaused: !navigator.onLine,
                  detail: `WiFi lambat/terputus saat inisialisasi — mencoba ulang #${attempt}...`,
                }
              : prev
          );
          await waitWithOnlineWakeup(delayMs);
        }
      }

      if (!initJson) {
        throw new Error("Gagal menghubungi server setelah beberapa kali percobaan.");
      }

      if (initJson.status === "COMPLETED" || initJson.status === "PROCESSING") {
        attachBackgroundProcessingMonitor(uploadToken, sessionRecord, startedAtMs);
        return;
      }

      const missingChunks: number[] = Array.isArray(initJson.missing_chunks)
        ? initJson.missing_chunks
        : Array.from({ length: totalChunks }, (_, i) => i);
      const alreadyDoneCount = totalChunks - missingChunks.length;
      let baseUploadedBytes = alreadyDoneCount * chunkSize;

      // 2. Unggah tiap chunk yang belum ada di server dengan SHA-256 + auto-retry tak hilang data
      for (let i = 0; i < missingChunks.length; i++) {
        if (abortFlagRef.current) throw new Error("__ABORTED__");
        const chunkIndex = missingChunks[i];
        const start = chunkIndex * chunkSize;
        const end = Math.min(binaryFile.size, start + chunkSize);
        const blob = binaryFile.slice(start, end);
        const chunkSha = await computeBlobSha256Hex(blob);

        let chunkUploaded = false;
        for (let attempt = 1; attempt <= 30 && !chunkUploaded; attempt++) {
          if (abortFlagRef.current) throw new Error("__ABORTED__");

          if (typeof navigator !== "undefined" && !navigator.onLine) {
            setUploadProgress((prev) =>
              prev
                ? {
                    ...prev,
                    retrying: true,
                    offlinePaused: true,
                    retryCount: attempt,
                    detail: `Koneksi WiFi terputus — bertahan aman di chunk ${chunkIndex + 1}/${totalChunks}, menunggu sinyal kembali...`,
                  }
                : prev
            );
            await waitWithOnlineWakeup(2000);
          }

          try {
            const fd = new FormData();
            fd.append("chunk_index", String(chunkIndex));
            if (chunkSha) fd.append("chunk_sha256", chunkSha);
            fd.append("chunk", blob, `${binaryFile.name}.part${chunkIndex}`);

            const chunkRes = await new Promise<{ ok: boolean; status: number; json: any }>(
              (resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhrRef.current = xhr;
                xhr.open(
                  "POST",
                  `/dashboard/ota/uploads/${encodeURIComponent(uploadToken)}/chunk`,
                  true
                );
                xhr.timeout = 45000;
                xhr.setRequestHeader("Accept", "application/json");
                xhr.setRequestHeader("X-CSRF-TOKEN", getCsrfToken());

                xhr.upload.onprogress = (ev) => {
                  if (!ev.lengthComputable) return;
                  const totalSent = Math.min(binaryFile.size, baseUploadedBytes + ev.loaded);
                  const ratio = binaryFile.size > 0 ? totalSent / binaryFile.size : 1;
                  const elapsedS = Math.max(0.1, (Date.now() - startedAtMs) / 1000);
                  const speedKbps = Math.round((totalSent / 1024 / elapsedS) * 10) / 10;
                  const mappedPct = Math.max(
                    2,
                    Math.min(uploadMaxPct, Math.round(ratio * uploadMaxPct))
                  );
                  const doneCount = alreadyDoneCount + i;

                  setUploadProgress((prev) =>
                    prev
                      ? {
                          ...prev,
                          phase: "UPLOADING",
                          stageLabel: `Mengunggah Bagian ${doneCount + 1}/${totalChunks}`,
                          percent: Math.max(prev.percent, mappedPct),
                          uploadedBytes: totalSent,
                          totalBytes: binaryFile.size,
                          uploadSpeedKbps: speedKbps,
                          retrying: false,
                          offlinePaused: false,
                          chunksCompleted: doneCount,
                          totalChunks,
                          detail: `Mengunggah chunk ${doneCount + 1}/${totalChunks} · ${formatBytesShort(
                            totalSent
                          )} / ${formatBytesShort(binaryFile.size)} (${speedKbps} KB/s)...`,
                        }
                      : prev
                  );
                };

                xhr.onload = () => {
                  let parsed: any = {};
                  try {
                    parsed = JSON.parse(xhr.responseText || "{}");
                  } catch {
                    parsed = {};
                  }
                  resolve({
                    ok: xhr.status >= 200 && xhr.status < 300,
                    status: xhr.status,
                    json: parsed,
                  });
                };

                xhr.onerror = () => reject(new Error("__NET_ERR__"));
                xhr.ontimeout = () => reject(new Error("__NET_TIMEOUT__"));
                xhr.onabort = () => reject(new Error("__ABORTED__"));
                xhr.send(fd);
              }
            );

            xhrRef.current = null;

            if (chunkRes.ok) {
              chunkUploaded = true;
              baseUploadedBytes = Math.min(binaryFile.size, baseUploadedBytes + (end - start));
              const completedNow = alreadyDoneCount + i + 1;
              writeStoredJson(OTA_SESSION_STORAGE_KEY, {
                ...sessionRecord,
                receivedCount: completedNow,
              });
              setUploadProgress((prev) =>
                prev
                  ? {
                      ...prev,
                      chunksCompleted: completedNow,
                      retrying: false,
                      offlinePaused: false,
                    }
                  : prev
              );
            } else if (
              chunkRes.status >= 400 &&
              chunkRes.status < 500 &&
              chunkRes.status !== 408 &&
              chunkRes.status !== 429 &&
              chunkRes.json?.error !== "CHUNK_CHECKSUM_MISMATCH"
            ) {
              throw new Error(chunkRes.json?.message || `Chunk #${chunkIndex} ditolak server.`);
            } else {
              throw new Error(`__RETRY__:${chunkRes.json?.message || `HTTP ${chunkRes.status}`}`);
            }
          } catch (err: any) {
            xhrRef.current = null;
            if (err?.message === "__ABORTED__" || abortFlagRef.current) {
              throw new Error("__ABORTED__");
            }
            if (
              err?.message &&
              !String(err.message).startsWith("__NET_") &&
              !String(err.message).startsWith("__RETRY__:")
            ) {
              throw err;
            }

            const delayMs = Math.min(10000, 1000 * Math.pow(2, Math.min(4, attempt - 1)));
            setUploadProgress((prev) =>
              prev
                ? {
                    ...prev,
                    retrying: true,
                    retryCount: attempt,
                    offlinePaused: typeof navigator !== "undefined" ? !navigator.onLine : false,
                    detail: `WiFi lambat/terputus — bertahan di chunk ${chunkIndex + 1}/${totalChunks}, mencoba ulang otomatis #${attempt}...`,
                  }
                : prev
            );
            await waitWithOnlineWakeup(delayMs);
          }
        }

        if (!chunkUploaded) {
          throw new Error(`Gagal mengunggah chunk #${chunkIndex + 1} setelah 30 kali percobaan.`);
        }
      }

      // 3. Finalisasi sesi di server (spawns detached compile/scan; tahan putus WiFi)
      let finResult: { status: number; json: any } | null = null;
      for (let attempt = 1; attempt <= 15; attempt++) {
        if (abortFlagRef.current) throw new Error("__ABORTED__");
        try {
          const res = await fetch(
            `/dashboard/ota/uploads/${encodeURIComponent(uploadToken)}/finalize`,
            {
              method: "POST",
              headers: {
                Accept: "application/json",
                "X-CSRF-TOKEN": getCsrfToken(),
              },
            }
          );
          const parsed = await res.json().catch(() => ({}));
          if (res.ok || res.status === 202) {
            finResult = { status: res.status, json: parsed };
            break;
          }
          if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
            throw new Error(parsed?.message || "Finalisasi unggahan firmware ditolak server.");
          }
          throw new Error(`__RETRY__:${parsed?.message || `HTTP ${res.status}`}`);
        } catch (err: any) {
          if (err?.message && !String(err.message).startsWith("__RETRY__:") && err.name !== "TypeError") {
            throw err;
          }
          const delayMs = Math.min(10000, 1000 * Math.pow(2, Math.min(4, attempt - 1)));
          setUploadProgress((prev) =>
            prev
              ? {
                  ...prev,
                  retrying: true,
                  retryCount: attempt,
                  detail: `Menunggu koneksi stabil untuk memicu kompilasi server (percobaan #${attempt})...`,
                }
              : prev
          );
          await waitWithOnlineWakeup(delayMs);
        }
      }

      if (!finResult) {
        throw new Error("Gagal memicu finalisasi di server.");
      }

      if (finResult.status === 202 && finResult.json?.processing) {
        writeStoredJson(OTA_SESSION_STORAGE_KEY, {
          ...sessionRecord,
          phase: "PROCESSING",
          receivedCount: totalChunks,
        });
        attachBackgroundProcessingMonitor(uploadToken, sessionRecord, startedAtMs);
        return;
      }

      // Selesai sinkron (misal pada environment cepat atau test)
      clearUploadTrackers();
      removeStoredKey(OTA_SESSION_STORAGE_KEY);
      removeStoredKey(OTA_DRAFT_STORAGE_KEY);
      activeUploadTokenRef.current = "";
      setBusyKey(null);

      if (finResult.json.overview) syncSelectionsFromOverview(finResult.json.overview);
      if (finResult.json.release?.id) setSimReleaseId(finResult.json.release.id);
      setVersion("");
      setChangelog("");
      setBinaryFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setNotice({ type: "ok", text: finResult.json.message });
      setUploadProgress((prev) =>
        prev
          ? {
              ...prev,
              active: false,
              phase: "COMPLETED",
              stageLabel: "Selesai & Siap OTA",
              percent: 100,
              detail: finResult.json.message || "Firmware berhasil diproses & ditandatangani.",
              done: true,
              error: null,
              retrying: false,
              offlinePaused: false,
            }
          : prev
      );
    } catch (err: any) {
      clearUploadTrackers();
      xhrRef.current = null;
      setBusyKey(null);
      if (err?.message !== "__ABORTED__" && !abortFlagRef.current) {
        const msg = err?.message || "Kesalahan jaringan saat mengunggah firmware.";
        setNotice({ type: "err", text: msg });
        setUploadProgress((prev) =>
          prev
            ? {
                ...prev,
                active: false,
                phase: "FAILED",
                stageLabel: "Gagal",
                detail: msg,
                error: msg,
                retrying: false,
                offlinePaused: false,
              }
            : prev
        );
      }
    }
  };

  const handleCancelRollout = async (ro: FirmwareRolloutItem) => {
    setBusyKey(`cancel-ro-${ro.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/dashboard/ota/rollouts/${ro.id}/cancel`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json?.message || "Gagal membatalkan rollout." });
      } else {
        if (json.live) {
          setOverview((prev) =>
            prev
              ? {
                  ...prev,
                  rollouts: json.live.rollouts || prev.rollouts,
                  stats: json.live.stats || prev.stats,
                }
              : prev
          );
        }
        setNotice({ type: "ok", text: json.message });
      }
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Kesalahan jaringan saat membatalkan rollout." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateSampleRelease = async (
    targetHardwareProfile: string,
    sampleVersion: string,
    allowedIds: number[]
  ) => {
    setBusyKey("sample-" + sampleVersion);
    setNotice(null);
    try {
      const res = await fetch("/dashboard/ota/releases/sample", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
          version: sampleVersion,
          channel: "beta",
          target_hardware: targetHardwareProfile,
          allowed_device_ids: allowedIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json?.message || "Gagal membuat sampel rilis uji." });
      } else {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        if (json.release?.id) setSimReleaseId(json.release.id);
        setNotice({ type: "ok", text: json.message });
      }
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Kesalahan jaringan." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateDeviceProfile = async (
    device: OtaOverviewDevice,
    nextHardware: string
  ) => {
    setBusyKey(`hw-${device.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/dashboard/ota/devices/${device.id}/profile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
          hardware_profile: nextHardware,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        setNotice({ type: "ok", text: json.message });
      } else {
        setNotice({ type: "err", text: json?.message || "Gagal memperbarui profil alat." });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleDeviceReleaseAccess = async (
    release: FirmwareReleaseItem,
    deviceId: number
  ) => {
    const currentAllowed = release.allowed_device_ids || [];
    const exists = currentAllowed.includes(deviceId);
    const nextAllowed = exists
      ? currentAllowed.filter((id) => id !== deviceId)
      : [...currentAllowed, deviceId];

    setBusyKey(`acc-${release.id}-${deviceId}`);
    setNotice(null);
    try {
      const res = await fetch(`/dashboard/ota/releases/${release.id}/access`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({ allowed_device_ids: nextAllowed }),
      });
      const json = await res.json();
      if (res.ok) {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        setNotice({ type: "ok", text: json.message });
      } else {
        setNotice({ type: "err", text: json?.message || "Gagal memperbarui hak akses perangkat." });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRolloutSingleDevice = async (
    release: FirmwareReleaseItem,
    device: OtaOverviewDevice
  ) => {
    setBusyKey(`rollout-${release.id}-${device.id}`);
    setNotice(null);
    try {
      let lastErr = "Kesalahan jaringan saat menjadwalkan rollout.";
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const res = await fetch("/dashboard/ota/rollout", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
              "X-CSRF-TOKEN": getCsrfToken(),
            },
            body: JSON.stringify({
              release_id: release.id,
              device_ids: [device.id],
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok) {
            if (json.overview) syncSelectionsFromOverview(json.overview);
            setNotice({
              type: "ok",
              text: `Rollout ${release.version} berhasil dikirim khusus ke ${device.device_code} (${device.pond_name}).`,
            });
            return;
          }
          if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
            setNotice({ type: "err", text: json?.message || "Rollout ditolak oleh validasi kompatibilitas." });
            return;
          }
          lastErr = json?.message || `HTTP ${res.status}`;
        } catch (err: any) {
          lastErr = err?.message || "Koneksi terputus.";
        }
        if (attempt < 3) {
          await waitWithOnlineWakeup(1200 * attempt);
        }
      }
      setNotice({ type: "err", text: `Gagal mengirim Push Update setelah 3 percobaan: ${lastErr}` });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunSimulation = async () => {
    if (!simDeviceId || !simReleaseId) {
      setNotice({
        type: "err",
        text: "Pilih alat IoT dan rilis firmware terlebih dahulu (atau klik 'Buat Sampel Firmware Uji').",
      });
      return;
    }

    setBusyKey("simulate");
    setNotice(null);
    try {
      const res = await fetch("/dashboard/ota/simulate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
          device_id: simDeviceId,
          release_id: simReleaseId,
          scenario: simScenario,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json?.message || "Simulasi gagal dijalankan." });
      } else {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        if (json.simulation) setSimResult(json.simulation);
        setNotice({
          type: json.simulation?.passed ? "ok" : "err",
          text: json.simulation?.summary || "Simulasi selesai.",
        });
      }
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Kesalahan jaringan saat menjalankan simulasi." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleRelease = async (release: FirmwareReleaseItem) => {
    setBusyKey(`toggle-${release.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/dashboard/ota/releases/${release.id}/toggle`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
      });
      const json = await res.json();
      if (res.ok) {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        setNotice({ type: "ok", text: json.message });
      } else {
        setNotice({ type: "err", text: json?.message || "Gagal mengubah status rilis." });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRelease = async (release: FirmwareReleaseItem) => {
    if (!window.confirm(`Hapus rilis firmware ${release.version}?`)) return;
    setBusyKey(`del-${release.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/dashboard/ota/releases/${release.id}`, {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          "X-CSRF-TOKEN": getCsrfToken(),
        },
      });
      const json = await res.json();
      if (res.ok) {
        if (json.overview) syncSelectionsFromOverview(json.overview);
        setNotice({ type: "ok", text: json.message });
      } else {
        setNotice({ type: "err", text: json?.message || "Gagal menghapus rilis." });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const releases = overview?.releases || [];
  const rollouts = overview?.rollouts || [];
  const allOtaDevices = overview?.devices || [];
  const devices =
    activeTenantCode && activeTenantCode !== "ALL"
      ? allOtaDevices.filter(
          (d) => (d.tenant_code || "TENANT-UTAMA").toUpperCase() === activeTenantCode.toUpperCase()
        )
      : allOtaDevices;
  const stats = overview?.stats;

  useEffect(() => {
    if (activeDeviceCode && activeDeviceCode !== "ALL") {
      const matched = devices.find((d) => d.device_code === activeDeviceCode);
      if (matched) {
        setSelectedDeviceFilter(matched.id);
        return;
      }
    }
    setSelectedDeviceFilter("ALL");
  }, [activeTenantCode, activeDeviceCode, overview?.devices?.length]);

  const visibleDevices =
    selectedDeviceFilter === "ALL"
      ? devices
      : devices.filter((d) => d.id === selectedDeviceFilter);

  const activeSimDevice = devices.find((d) => d.id === simDeviceId) || devices[0];
  const sampleToken =
    activeSimDevice?.plain_token ||
    activeSimDevice?.api_token_prefix ||
    "bw_dev_MASUKKAN_TOKEN_ALAT_DISINI";
  const sampleCode = activeSimDevice?.device_code || "ESP32-NODE-01";
  const sampleHw = activeSimDevice?.hardware_profile || "ESP32-WROOM-CoreHub-v2";

  const stateSteps = [
    {
      id: "1. ACL & COMPAT GATE",
      desc: "Server memvalidasi token alat (bw_dev_...), izin per-device (allowed_device_ids), kecocokan target_hardware, & versi minimum.",
    },
    {
      id: "2. SIGNED MANIFEST",
      desc: "Alat memeriksa pembaruan via /ws/ota atau GET /api/http/ota/check dan memverifikasi tanda tangan HMAC-SHA256.",
    },
    {
      id: "3. DOWNLOAD KE ota_1",
      desc: "Binary .bin diunduh ke partisi cadangan sambil menghitung stream SHA-256. Mismatch -> dibatalkan seketika.",
    },
    {
      id: "4. FLASH & TRIAL BOOT",
      desc: "esp_ota_set_boot_partition() menjadwalkan partisi baru sebagai trial boot lalu ESP32 restart.",
    },
    {
      id: "5. WATCHDOG 60s",
      desc: "Jika sensor, WiFi, & heap sehat 60 detik -> COMPLETED. Jika crash/timeout -> bootloader rollback otomatis ke ota_0.",
    },
  ];

  const esp32OtaCode = `#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Update.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include "esp_ota_ops.h"

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

const int LED_PIN = 2;
volatile bool ledState = false;
volatile bool ledBlinking = false;
const unsigned long BLINK_INTERVAL_MS = 500;
const unsigned long OTA_POLL_INTERVAL_MS = 10000;

// Terikat ketat pada 1 alat & profil hardware tertentu
const char* DEVICE_CODE      = "${sampleCode}";
const char* HARDWARE_PROFILE = "${sampleHw}";
const char* DEVICE_TOKEN     = "${sampleToken}";
const char* OTA_CHECK_URL    = "${origin}/api/http/ota/check";
const char* OTA_STATUS_URL   = "${origin}/api/http/ota/status";

Preferences otaPrefs;

void setLed(bool on) {
  ledState = on;
  digitalWrite(LED_PIN, ledState ? HIGH : LOW);
  Serial.printf("[LED] D2 (GPIO %d) -> %s\\n", LED_PIN, ledState ? "ON" : "OFF");
}

void reportOtaStatus(int rolloutId, const char* status, int pct, bool healthOk, const char* err = nullptr, const char* toVersion = nullptr) {
  StaticJsonDocument<320> doc;
  doc["rollout_id"] = rolloutId;
  if (toVersion && strlen(toVersion) > 0) doc["to_version"] = toVersion;
  doc["status"] = status;
  doc["progress_pct"] = pct;
  doc["active_partition"] = esp_ota_get_running_partition()->label;
  doc["boot_health_ok"] = healthOk;
  if (err) doc["error_message"] = err;

  String body;
  serializeJson(doc, body);

  WiFiClientSecure client;
  client.setInsecure();
  client.setNoDelay(true);
  HTTPClient http;
  http.setTimeout(10000);
  if (!http.begin(client, OTA_STATUS_URL)) return;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  http.addHeader("X-Device-Token", DEVICE_TOKEN);
  http.POST(body);
  http.end();
}

void performOtaUpdate(int rolloutId, const char* firmwareUrl, size_t expectedSize = 0, const char* toVersion = nullptr, const char* expectedMd5 = nullptr) {
  const char* nextPartLabel = "app1";
  const esp_partition_t* nextPart = esp_ota_get_next_update_partition(NULL);
  if (nextPart) nextPartLabel = nextPart->label;

  WiFi.setSleep(false); // Maksimalkan throughput WiFi selama transfer OTA
  size_t updateSize = expectedSize > 0 ? expectedSize : UPDATE_SIZE_UNKNOWN;
  if (!Update.begin(updateSize)) {
    reportOtaStatus(rolloutId, "FAILED", 0, false, Update.errorString(), toVersion);
    WiFi.setSleep(true);
    return;
  }
  if (expectedMd5 && strlen(expectedMd5) == 32) {
    Update.setMD5(expectedMd5);
  }

  // 1 koneksi TLS Keep-Alive (reuse) + stream buffer 4 KB sejajar flash SPI
  // Dilengkapi adaptive chunking (128 KB -> 64 KB -> 32 KB -> 16 KB) & exact byte-cursor resume saat WiFi lambat/putus
  size_t adaptiveChunk = 131072;
  const size_t IO_BUF_SIZE = 4096;
  uint8_t* ioBuf = (uint8_t*)malloc(IO_BUF_SIZE);
  if (!ioBuf) {
    Update.abort();
    reportOtaStatus(rolloutId, "FAILED", 0, false, "Out of heap for OTA IO buffer", toVersion);
    WiFi.setSleep(true);
    return;
  }

  WiFiClientSecure dlClient;
  dlClient.setInsecure();
  dlClient.setHandshakeTimeout(20);
  dlClient.setNoDelay(true);

  HTTPClient http;
  http.setReuse(true);
  http.setTimeout(30000);

  size_t written = 0;
  bool ok = true;
  int totalRetryCount = 0;
  unsigned long tStart = millis();

  Serial.printf("[OTA] Mulai download %s (%lu KB) -> partisi %s\\n", toVersion ? toVersion : "-", (unsigned long)(updateSize / 1024), nextPartLabel);

  while (written < updateSize) {
    bool segmentAdvanced = false;

    for (int attempt = 1; attempt <= 15 && written < updateSize && !segmentAdvanced; attempt++) {
      // Jika WiFi putus di tengah flashing, JANGAN abort: tunggu WiFi reconnect & lanjut dari byte 'written'!
      if (WiFi.status() != WL_CONNECTED) {
        Serial.println("[OTA] WiFi terputus di tengah flashing — menunggu auto-reconnect...");
        dlClient.stop();
        WiFi.reconnect();
        unsigned long waitStart = millis();
        while (WiFi.status() != WL_CONNECTED && (millis() - waitStart) < 180000UL) {
          delay(250);
          yield();
        }
        if (WiFi.status() != WL_CONNECTED) {
          break;
        }
        WiFi.setSleep(false);
        totalRetryCount++;
      }

      // Hitung Range tepat dari kursor 'written' saat ini (aman meski koneksi sebelumnya putus di tengah chunk)
      size_t reqStart = written;
      size_t reqEnd = min(reqStart + adaptiveChunk - 1, updateSize - 1);
      size_t reqTarget = (reqEnd - reqStart) + 1;

      if (!http.begin(dlClient, firmwareUrl)) {
        dlClient.stop();
        totalRetryCount++;
        delay(min(5000, 600 * attempt));
        continue;
      }
      http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
      http.addHeader("X-Device-Token", DEVICE_TOKEN);
      http.addHeader("X-OTA-Rollout-Id", String(rolloutId));
      http.addHeader("X-Active-Partition", nextPartLabel);
      if (totalRetryCount > 0) {
        http.addHeader("X-OTA-Retry-Count", String(totalRetryCount));
      }
      http.addHeader("Accept-Encoding", "identity");
      http.addHeader("Range", String("bytes=") + String((unsigned long)reqStart) + "-" + String((unsigned long)reqEnd));

      unsigned long segStartMs = millis();
      int code = http.GET();
      if (code != HTTP_CODE_PARTIAL_CONTENT && code != HTTP_CODE_OK) {
        http.end();
        dlClient.stop();
        totalRetryCount++;
        if (adaptiveChunk > 16384) adaptiveChunk = max((size_t)16384, adaptiveChunk / 2);
        delay(min(5000, 700 * attempt));
        continue;
      }

      // Jika server tidak mengirim Range (HTTP 200 penuh) padahal kita sudah di offset > 0, hindari duplikasi flash
      if (code == HTTP_CODE_OK && reqStart > 0) {
        http.end();
        dlClient.stop();
        totalRetryCount++;
        delay(500);
        continue;
      }

      WiFiClient* stream = http.getStreamPtr();
      size_t segRead = 0;
      unsigned long lastMs = millis();
      bool flashWriteErr = false;

      while (segRead < reqTarget) {
        size_t avail = stream->available();
        if (avail > 0) {
          size_t toRead = min(avail, min(IO_BUF_SIZE, reqTarget - segRead));
          int len = stream->readBytes(ioBuf, toRead);
          if (len > 0) {
            if (Update.write(ioBuf, len) != (size_t)len) {
              flashWriteErr = true;
              break;
            }
            segRead += len;
            written += len;
            lastMs = millis();
          }
        } else {
          if (!http.connected() && stream->available() == 0) break;
          if (millis() - lastMs > 20000) break; // Toleransi 20s untuk WiFi sangat lambat
          delay(1);
          yield();
        }
      }

      http.end();
      if (flashWriteErr) {
        ok = false;
        break;
      }

      if (segRead == reqTarget) {
        segmentAdvanced = true;
        unsigned long segMs = max(1UL, millis() - segStartMs);
        unsigned long segKbps = (segRead * 1000UL) / (segMs * 1024UL);
        if (segKbps < 35 && adaptiveChunk > 16384) {
          adaptiveChunk = max((size_t)16384, adaptiveChunk / 2);
        } else if (segKbps > 80 && adaptiveChunk < 131072) {
          adaptiveChunk = min((size_t)131072, adaptiveChunk * 2);
        }
      } else {
        // Putus di tengah segmen: byte yang sudah masuk 'written' TETAP aman di flash!
        // Perkecil ukuran chunk dan lanjut tepat dari byte 'written' berikutnya.
        dlClient.stop();
        totalRetryCount++;
        if (adaptiveChunk > 16384) adaptiveChunk = max((size_t)16384, adaptiveChunk / 2);
        Serial.printf("[OTA] Koneksi terputus di %lu KB — resume tepat dari offset berikutnya (chunk=%lu KB)...\\n",
          (unsigned long)(written / 1024), (unsigned long)(adaptiveChunk / 1024));
        delay(min(5000, 600 * attempt));
      }
    }

    if (!ok || !segmentAdvanced) { ok = false; break; }

    unsigned long elapsedMs = max(1UL, millis() - tStart);
    unsigned long kbps = (written * 1000UL) / (elapsedMs * 1024UL);
    int pct = (int)min((unsigned long)95, max((unsigned long)3, (unsigned long)((written * 95ULL) / updateSize)));
    Serial.printf("[OTA] FLASHING %d%% (%lu/%lu KB) | %lu KB/s | chunk=%lu KB | part=%s\\n",
      pct, (unsigned long)(written / 1024), (unsigned long)(updateSize / 1024), kbps, (unsigned long)(adaptiveChunk / 1024), nextPartLabel);
  }

  free(ioBuf);
  dlClient.stop();
  WiFi.setSleep(true);

  if (!ok || written != updateSize || !Update.end(false) || !Update.isFinished()) {
    int errPct = updateSize > 0 ? (int)((written * 95ULL) / updateSize) : 0;
    reportOtaStatus(rolloutId, "FAILED", errPct, false, Update.errorString(), toVersion);
    Update.abort();
    return;
  }

  otaPrefs.begin("ota", false);
  otaPrefs.putInt("pending_id", rolloutId);
  if (toVersion && strlen(toVersion) > 0) otaPrefs.putString("pending_ver", toVersion);
  otaPrefs.end();

  Serial.println("[OTA] REBOOTING (98%) -> Boot ke partisi baru...");
  reportOtaStatus(rolloutId, "REBOOTING", 98, true, nullptr, toVersion);
  delay(350);
  ESP.restart();
}

int consecutiveCheckFailures = 0;

void checkOta() {
  if (WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client; client.setInsecure(); client.setHandshakeTimeout(15); client.setNoDelay(true);
  HTTPClient http; http.useHTTP10(true); http.setTimeout(15000);
  if (!http.begin(client, OTA_CHECK_URL)) return;
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  http.addHeader("X-Device-Token", DEVICE_TOKEN);
  int code = http.GET();
  if (code == HTTP_CODE_OK) {
    consecutiveCheckFailures = 0;
    StaticJsonDocument<1536> res;
    if (deserializeJson(res, http.getString()) == DeserializationError::Ok && (res["update_available"] | false)) {
      JsonObject m = res["manifest"].as<JsonObject>();
      const char* url = m["download_url"] | "";
      if (strlen(url) > 0) {
        int rid = m["rollout_id"] | 0;
        size_t sz = m["size_bytes"] | 0;
        const char* ver = m["version"] | "";
        const char* md5 = m["md5"] | "";
        http.end();
        performOtaUpdate(rid, url, sz, ver, md5);
        return;
      }
    }
  } else if (++consecutiveCheckFailures >= 3) {
    consecutiveCheckFailures = 0;
    WiFi.disconnect(false); WiFi.reconnect();
  }
  http.end();
}

void blinkTask(void* pv) {
  while (true) {
    if (ledBlinking) setLed(!ledState);
    vTaskDelay(pdMS_TO_TICKS(BLINK_INTERVAL_MS));
  }
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(50);
  pinMode(LED_PIN, OUTPUT);
  xTaskCreate(blinkTask, "blinkTask", 2048, NULL, 1, NULL);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);

  esp_ota_mark_app_valid_cancel_rollback();
  otaPrefs.begin("ota", false);
  int pid = otaPrefs.getInt("pending_id", 0);
  String pver = otaPrefs.getString("pending_ver", "");
  if (pid > 0) {
    otaPrefs.remove("pending_id");
    otaPrefs.remove("pending_ver");
    reportOtaStatus(pid, "COMPLETED", 100, true, nullptr, pver.c_str());
    Serial.println("[OTA] COMPLETED (100%) -> Boot health terkonfirmasi!");
  }
  otaPrefs.end();

  checkOta();
}

unsigned long lastOtaPoll = 0;
void loop() {
  if (WiFi.status() == WL_CONNECTED && millis() - lastOtaPoll >= OTA_POLL_INTERVAL_MS) {
    lastOtaPoll = millis();
    checkOta();
  }
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\\n'); cmd.trim(); cmd.toUpperCase();
    if (cmd == "ON") { ledBlinking = false; setLed(true); }
    else if (cmd == "OFF") { ledBlinking = false; setLed(false); }
    else if (cmd == "KEDIP" || cmd == "KEDIP2" || cmd == "BLINK") { ledBlinking = true; setLed(true); }
    else if (cmd == "CHECK") { checkOta(); }
  }
}`;

  const esp32HybridOtaCode = `// ============================================================================
// BANYUWENING HYBRID DUAL-OTA (WS INSTANT TRIGGER + FAST HTTP KEEP-ALIVE)
// 1. Subscribe /ws/ota (<50ms push trigger saat admin klik Push Update)
// 2. Tutup WS sementara sebelum download HTTP Keep-Alive 128 KB (bebas heap collision & anti-stuck!)
// 3. Reconnect setelah reboot untuk konfirmasi COMPLETED (100%)
// ============================================================================
#include <WiFi.h>
#include <WebSocketsClient.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Update.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include "esp_ota_ops.h"

const char* DEVICE_CODE  = "${sampleCode}";
const char* DEVICE_TOKEN = "${sampleToken}";
const char* WS_HOST      = "${wsMeta.host}";
const uint16_t WS_PORT   = ${wsMeta.port};
const char* OTA_STATUS   = "${origin}/api/http/ota/status";

WebSocketsClient wsOta;
Preferences otaPrefs;
volatile bool otaPending = false;
int pendingRolloutId = 0;
size_t pendingSize = 0;
String pendingUrl = "", pendingVer = "", pendingMd5 = "";

void onWsOtaEvent(WStype_t type, uint8_t* payload, size_t len) {
  if (type != WStype_TEXT) return;
  StaticJsonDocument<1536> doc;
  if (deserializeJson(doc, payload, len) != DeserializationError::Ok) return;
  if (String(doc["type"] | "") == "ota.manifest") {
    JsonObject m = doc["payload"].as<JsonObject>();
    pendingRolloutId = m["rollout_id"] | 0;
    pendingSize = m["size_bytes"] | 0;
    pendingUrl = m["download_url"] | "";
    pendingVer = m["version"] | "";
    pendingMd5 = m["md5"] | "";
    if (pendingUrl.length() > 0) otaPending = true;
  }
}

void setupHybridOta() {
  String path = String("/ws/ota?token=") + DEVICE_TOKEN;
  ${wsMeta.tls ? "wsOta.beginSSL(WS_HOST, WS_PORT, path.c_str(), \"\", \"banyuwening.ota.v1\");" : "wsOta.begin(WS_HOST, WS_PORT, path.c_str(), \"banyuwening.ota.v1\");"}
  wsOta.onEvent(onWsOtaEvent);
  wsOta.setReconnectInterval(5000);
  wsOta.enableHeartbeat(25000, 5000, 2);
}

void loopHybridOta() {
  wsOta.loop();
  if (otaPending) {
    otaPending = false;
    wsOta.disconnect(); // Bebaskan RAM TLS ~45 KB sebelum HTTP Keep-Alive 128 KB!
    // Panggil performOtaUpdate(pendingRolloutId, pendingUrl.c_str(), pendingSize, pendingVer.c_str(), pendingMd5.c_str());
  }
}`;

  const cirkitSimulationCode = `// ============================================================================
// BANYUWENING DUAL-OTA SIMULATOR SKETCH (CIRKIT DESIGNER / WOKWI ESP32)
// Perangkat Target : ${sampleCode} (${sampleHw})
// Endpoint Server  : ${origin}
// ============================================================================
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID    = "Wokwi-GUEST";   // Ganti jika di Cirkit/WiFi lokal
const char* WIFI_PASS    = "";
const char* DEVICE_TOKEN = "${sampleToken}";
const char* OTA_CHECK    = "${origin}/api/http/ota/check";
const char* OTA_STATUS   = "${origin}/api/http/ota/status";

String currentPartition = "ota_0";
String currentFirmware  = "${activeSimDevice?.firmware_version || "v1.4.2-failsafe"}";

void sendStatus(int rolloutId, const char* st, int pct, bool ok, const char* err = nullptr) {
  HTTPClient http;
  http.begin(OTA_STATUS);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  StaticJsonDocument<256> doc;
  doc["rollout_id"] = rolloutId;
  doc["status"] = st;
  doc["progress_pct"] = pct;
  doc["active_partition"] = currentPartition;
  doc["boot_health_ok"] = ok;
  if (err) doc["error_message"] = err;
  String out; serializeJson(doc, out);
  int code = http.POST(out);
  Serial.printf("[OTA STATUS] %s (%d%%) -> HTTP %d\\n", st, pct, code);
  http.end();
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print("."); }
  Serial.printf("\\n[READY] %s (${sampleHw}) Ver=%s\\n", "${sampleCode}", currentFirmware.c_str());

  // 1. Cek update firmware khusus token alat ini
  HTTPClient http;
  http.begin(OTA_CHECK);
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int code = http.GET();
  String payload = http.getString();
  http.end();

  Serial.printf("[CHECK] HTTP %d -> %s\\n", code, payload.c_str());
  StaticJsonDocument<1024> res;
  if (deserializeJson(res, payload) == DeserializationError::Ok && res["update_available"] == true) {
    int rolloutId = res["manifest"]["rollout_id"];
    String nextVer = res["manifest"]["version"].as<String>();
    String dlUrl   = res["manifest"]["download_url"].as<String>();

    sendStatus(rolloutId, "DOWNLOADING", 35, true);
    HTTPClient dl;
    dl.begin(dlUrl);
    dl.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
    int dlCode = dl.GET();
    dl.end();

    if (dlCode == 200) {
      sendStatus(rolloutId, "VERIFYING", 75, true);
      currentPartition = "ota_1";
      sendStatus(rolloutId, "HEALTH_CHECK", 90, true);
      delay(1500); // Simulasi boot health window
      currentFirmware = nextVer;
      sendStatus(rolloutId, "COMPLETED", 100, true);
      Serial.println("[OTA SUKSES] Firmware aktif: " + currentFirmware);
    } else {
      sendStatus(rolloutId, "FAILED", 0, false, "Download ditolak gerbang kompatibilitas/token");
    }
  }
}

void loop() { delay(10000); }`;

  const curlOtaCode = `# Target Alat IoT: ${sampleCode} (${sampleHw})
# 1. Cek manifest update khusus token alat ini:
curl -X GET ${origin}/api/http/ota/check \\
  -H "Authorization: Bearer ${sampleToken}"

# 2. Unduh binary (otomatis 403 bila token tidak diberi akses, atau 422 bila hardware tidak cocok):
curl -L -D - -o firmware_${sampleCode}.bin \\
  -H "Authorization: Bearer ${sampleToken}" \\
  ${origin}/api/http/ota/download/${releases[0]?.version || "v1.5.0-ota"}

# 3. Laporkan Boot Health Check 60s:
curl -X POST ${origin}/api/http/ota/status \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${sampleToken}" \\
  -d '{"rollout_id": 1, "status": "COMPLETED", "progress_pct": 100, "active_partition": "ota_1", "boot_health_ok": true}'`;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header & Ringkasan 5 Lapis Keamanan */}
      <div className="p-4 sm:p-6 bg-surface border border-line rounded-[6px] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand mb-1">
              <Cpu className="w-4 h-4 shrink-0" />
              <span>Dual-OTA Per Alat IoT · Token-Scoped ACL &amp; Compatibility Gate</span>
            </div>
            <h2 className="text-[18px] sm:text-[20px] font-display font-semibold text-ink">
              {isTenantMode
                ? "Update Firmware Alat IoT Saya (Self-OTA Terisolasi Tenant)"
                : "Manajemen Update Firmware ESP32 Per Perangkat IoT & Simulator OTA"}
            </h2>
            <p className="text-[13px] text-muted mt-1 max-w-3xl">
              {isTenantMode
                ? "Halaman ini terisolasi khusus untuk tenant/tambak Anda. Anda hanya melihat alat IoT yang ditugaskan kepada akun Anda dan dapat menjalankan pembaruan firmware maupun uji simulasi secara mandiri."
                : "Setiap alat IoT terisolasi ke tenant & akun peternak masing-masing, memiliki token unik (bw_dev_...) dan profil hardware tersendiri. Super Admin menentukan peternak penerima alat, versi firmware yang diizinkan, serta dapat menguji OTA lewat simulator."}
            </p>
          </div>
          <button
            type="button"
            onClick={refreshOverview}
            disabled={loading}
            className="min-h-[40px] px-3.5 bg-surface-2 hover:bg-brand/10 border border-line rounded-[6px] text-xs font-semibold text-ink inline-flex items-center gap-1.5 self-start lg:self-auto shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Muat Ulang Status</span>
          </button>
        </div>

        {/* Diagram State Machine */}
        <div className="pt-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2.5">
            5 Tahap Pengamanan &amp; Validasi Dual-OTA Per-Alat
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {stateSteps.map((s, idx) => (
              <div key={s.id} className="relative p-3 bg-bg border border-line rounded-[6px]">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-mono text-[11px] font-bold text-brand">{s.id}</span>
                  {idx < stateSteps.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-muted hidden md:block shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-muted leading-snug">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Statistik OTA */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            { label: "Total Rilis", val: stats.total_releases },
            { label: "Rilis Aktif", val: stats.active_releases },
            { label: "Total Rollout", val: stats.total_rollouts },
            { label: "Sedang Berjalan", val: stats.in_progress_rollouts },
            { label: "Selesai (Valid)", val: stats.completed_rollouts },
            { label: "Auto-Rollback", val: stats.rolled_back_rollouts },
          ].map((k) => (
            <div key={k.label} className="p-3.5 bg-surface border border-line rounded-[6px]">
              <div className="text-[11px] text-muted font-medium">{k.label}</div>
              <div className="text-[22px] font-semibold tnum text-ink mt-0.5">{k.val}</div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div
          className={`p-3.5 rounded-[6px] border text-xs font-medium flex items-start gap-2 ${
            notice.type === "ok"
              ? "bg-aman-bg border-aman/30 text-aman-text"
              : "bg-bahaya-bg border-bahaya/30 text-bahaya-text"
          }`}
        >
          {notice.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* BAGIAN UTAMA BARU: KONTROL FIRMWARE & TOKEN PER ALAT IOT          */}
      {/* ================================================================= */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold text-ink flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-brand" />
              <span>Manajemen Akses &amp; Update Firmware Per Alat IoT ({devices.length} Node)</span>
            </h3>
            <p className="text-[12px] text-muted">
              Atur profil hardware tiap node, lihat token autentikasinya, pilih versi firmware mana yang boleh diakses
              alat tersebut, lalu kirim update khusus ke alat yang diinginkan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isTenantMode && (
              <button
                type="button"
                onClick={() => setShowAddDevice(!showAddDevice)}
                className="min-h-[36px] px-3 bg-brand text-brand-ink rounded-[6px] text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddDevice ? "Tutup Form Alat Baru" : "+ Daftarkan Alat IoT & Assign Akun"}</span>
              </button>
            )}
            {!isTenantMode && (
              <>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() =>
                    handleCreateSampleRelease(
                      "ESP32-WROOM-CoreHub-v2",
                      "v1.5.0-corehub",
                      devices.filter((d) => (d.hardware_profile || "ESP32-WROOM-CoreHub-v2") === "ESP32-WROOM-CoreHub-v2").map((d) => d.id)
                    )
                  }
                  className="min-h-[36px] px-3 bg-brand/10 hover:bg-brand/20 text-brand border border-brand/25 rounded-[6px] text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>+ Sampel Firmware CoreHub v2</span>
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() =>
                    handleCreateSampleRelease(
                      "ESP32-S3-Juragan4K-v2",
                      "v2.0.0-s3-only",
                      devices.filter((d) => d.hardware_profile === "ESP32-S3-Juragan4K-v2").map((d) => d.id)
                    )
                  }
                  className="min-h-[36px] px-3 bg-surface-2 hover:bg-brand/10 text-ink border border-line rounded-[6px] text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-waspada" />
                  <span>+ Sampel Firmware Khusus ESP32-S3</span>
                </button>
              </>
            )}
          </div>
        </div>

        {issuedDeviceBanner && (
          <div className="p-3.5 rounded-[6px] bg-aman-bg border border-aman/30 text-xs space-y-1.5">
            <div className="font-semibold text-aman-text">
              Alat IoT {issuedDeviceBanner.code} berhasil didaftarkan &amp; diterbitkan token uniknya:
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="px-2.5 py-1 rounded bg-surface border border-line font-mono text-ink break-all">
                {issuedDeviceBanner.token}
              </code>
              <button
                type="button"
                onClick={() => copyText(issuedDeviceBanner.token, "quick-dev-tok")}
                className="min-h-[32px] px-2.5 bg-brand text-brand-ink rounded text-[11px] font-semibold cursor-pointer"
              >
                {copiedKey === "quick-dev-tok" ? "Tersalin" : "Salin Token"}
              </button>
            </div>
          </div>
        )}

        {!isTenantMode && showAddDevice && (
          <form
            onSubmit={handleQuickRegisterDevice}
            className="p-4 sm:p-5 bg-surface border border-brand/35 rounded-[8px] space-y-4"
          >
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h4 className="text-[14px] font-semibold text-ink flex items-center gap-2">
                <Plus className="w-4 h-4 text-brand" />
                <span>Daftarkan Alat IoT Baru &amp; Tentukan Akun Peternak Pemilik (Isolasi Tenant)</span>
              </h4>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">Kode Alat *</label>
                <input
                  type="text"
                  required
                  placeholder="ESP32-TAMBAK-B01"
                  value={regDeviceCode}
                  onChange={(e) => setRegDeviceCode(e.target.value)}
                  className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">Nama Perangkat *</label>
                <input
                  type="text"
                  required
                  placeholder="Node Tambak Pak Budi 01"
                  value={regDeviceName}
                  onChange={(e) => setRegDeviceName(e.target.value)}
                  className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">Nama Kolam *</label>
                <input
                  type="text"
                  required
                  placeholder="Kolam Bioflok B1"
                  value={regPondName}
                  onChange={(e) => setRegPondName(e.target.value)}
                  className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">Profil Hardware</label>
                <select
                  value={regHardwareProfile}
                  onChange={(e) => setRegHardwareProfile(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink cursor-pointer"
                >
                  {HARDWARE_PROFILES.map((hp) => (
                    <option key={hp.value} value={hp.value}>
                      {hp.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">Kode Tenant / Toko</label>
                <input
                  type="text"
                  placeholder="Otomatis mengikuti akun peternak"
                  value={regTenantCode}
                  onChange={(e) => setRegTenantCode(e.target.value)}
                  className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink"
                />
              </div>
            </div>

            {users.filter((u) => u.role !== "ADMIN").length > 0 && (
              <div className="p-3 rounded-[6px] bg-surface-2 border border-line space-y-2">
                <div className="text-[11px] font-semibold text-ink">
                  Pilih Akun Peternak yang Diberi Akses Alat Ini (Peternak lain tidak akan melihat alat ini):
                </div>
                <div className="flex flex-wrap gap-2">
                  {users
                    .filter((u) => u.role !== "ADMIN")
                    .map((u) => {
                      const uid = Number(u.id);
                      const checked = regUserIds.includes(uid);
                      return (
                        <label
                          key={`reg-u-${uid}`}
                          className={`min-h-[34px] px-2.5 py-1 rounded-[6px] border text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer ${
                            checked
                              ? "bg-brand/10 border-brand/40 text-ink font-semibold"
                              : "bg-surface border-line text-muted"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setRegUserIds((prev) =>
                                e.target.checked ? [...prev, uid] : prev.filter((x) => x !== uid)
                              );
                              if (e.target.checked && !regTenantCode && u.tenant_code) {
                                setRegTenantCode(u.tenant_code);
                              }
                            }}
                          />
                          <span>
                            {u.name} ({u.role} · {u.tenant_code || "TENANT-UTAMA"})
                          </span>
                        </label>
                      );
                    })}
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-ink pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regGrantOta}
                    onChange={(e) => setRegGrantOta(e.target.checked)}
                  />
                  <span>Beri izin akun terpilih untuk melakukan Update Firmware Mandiri (Self-OTA)</span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddDevice(false)}
                className="h-9 px-3 border border-line rounded-[6px] text-xs font-medium text-muted cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyKey === "register-device"}
                className="h-9 px-4 bg-brand text-brand-ink rounded-[6px] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyKey === "register-device" ? "Mendaftarkan..." : "Simpan Alat & Terbitkan Token"}
              </button>
            </div>
          </form>
        )}

        {/* Bar Pemilih Alat IoT (Fokus Per Alat atau Semua Alat) */}
        {devices.length > 0 && (
          <div className="p-3 bg-surface border border-line rounded-[8px] space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Pilih Alat IoT untuk Kelola Token, Versi Firmware &amp; Uji Update:
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDeviceFilter("ALL")}
                className={`min-h-[38px] px-3 py-1.5 rounded-[6px] border text-xs font-semibold cursor-pointer transition-colors ${
                  selectedDeviceFilter === "ALL"
                    ? "bg-brand text-brand-ink border-brand"
                    : "bg-surface-2 text-ink border-line hover:border-brand/50"
                }`}
              >
                Semua Alat IoT ({devices.length})
              </button>
              {devices.map((dev) => {
                const isSelected = selectedDeviceFilter === dev.id;
                return (
                  <button
                    key={`tab-dev-${dev.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedDeviceFilter(dev.id);
                      setSimDeviceId(dev.id);
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[6px] border text-xs font-medium cursor-pointer transition-colors flex items-center gap-2 ${
                      isSelected
                        ? "bg-brand text-brand-ink border-brand font-semibold"
                        : "bg-surface-2 text-ink border-line hover:border-brand/50"
                    }`}
                  >
                    <span className="font-mono font-bold">{dev.device_code}</span>
                    <span className={isSelected ? "opacity-85" : "text-muted"}>· {dev.pond_name}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                        isSelected
                          ? "bg-brand-ink/15 text-brand-ink"
                          : "bg-surface border border-line text-brand"
                      }`}
                    >
                      {dev.firmware_version}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 ${selectedDeviceFilter === "ALL" ? "lg:grid-cols-2" : ""} gap-4`}>
          {visibleDevices.map((dev) => {
            const showFull = Boolean(revealedTokens[dev.id]);
            const tokenValue = showFull
              ? dev.plain_token || dev.api_token_prefix || "(token belum diterbitkan)"
              : dev.api_token_prefix || "(token belum diterbitkan)";

            return (
              <div
                key={dev.id}
                className="bg-surface border border-line rounded-[8px] p-4 sm:p-5 space-y-4 shadow-xs"
              >
                {/* Header Perangkat + Status */}
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-line">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[15px] text-ink">{dev.device_code}</span>
                      <span className="px-2 py-0.5 rounded bg-brand/10 text-brand font-mono text-[11px] font-semibold">
                        {dev.firmware_version}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                          dev.status === "ONLINE"
                            ? "bg-aman-bg text-aman-text"
                            : "bg-surface-2 text-muted"
                        }`}
                      >
                        {dev.status}
                      </span>
                    </div>
                    <div className="text-[12px] text-muted mt-0.5">
                      {dev.name} · {dev.pond_name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-2 border border-line font-mono text-brand font-semibold">
                        <Building2 className="w-3 h-3" />
                        <span>{dev.tenant_code || "TENANT-UTAMA"}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-2 border border-line text-muted">
                        <Users className="w-3 h-3" />
                        <span>
                          {(dev.assigned_user_ids || []).length > 0
                            ? `${(dev.assigned_user_ids || []).length} akun diberi akses`
                            : "Khusus Super Admin"}
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isTenantMode && (
                      <button
                        type="button"
                        onClick={() => openDeviceAssignEditor(dev)}
                        className="min-h-[34px] px-2.5 rounded-[6px] text-[11px] font-semibold border border-line bg-surface-2 text-ink hover:border-brand/50 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Users className="w-3 h-3 text-brand" />
                        <span>Atur Tenant &amp; Akun</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSimDeviceId(dev.id);
                        const matchRel = releases.find((r) => checkClientCompat(dev, r).compatible);
                        if (matchRel) setSimReleaseId(matchRel.id);
                        document.getElementById("ota-simulator-lab")?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className={`min-h-[34px] px-2.5 rounded-[6px] text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                        simDeviceId === dev.id
                          ? "bg-brand text-brand-ink border-brand"
                          : "bg-surface-2 text-ink border-line hover:border-brand/50"
                      }`}
                    >
                      <FlaskConical className="w-3 h-3" />
                      <span>{simDeviceId === dev.id ? "Terpilih di Simulator" : "Uji Simulasi Alat Ini"}</span>
                    </button>
                  </div>
                </div>

                {/* Editor Penugasan Akun Peternak & Tenant untuk Alat Ini */}
                {!isTenantMode && editingAssignId === dev.id && (
                  <div className="p-3 rounded-[6px] bg-brand/5 border border-brand/30 space-y-2.5 text-xs">
                    <div className="font-semibold text-ink">
                      Atur Tenant &amp; Akun Peternak untuk {dev.device_code}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-muted mb-1">
                          Kode Tenant
                        </label>
                        <input
                          type="text"
                          value={assignTenantCode}
                          onChange={(e) => setAssignTenantCode(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-[6px] bg-surface border border-line font-mono text-xs text-ink"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11.5px] text-ink pt-4 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={assignGrantOta}
                          onChange={(e) => setAssignGrantOta(e.target.checked)}
                        />
                        <span>Izinkan update firmware mandiri</span>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {users
                        .filter((u) => u.role !== "ADMIN")
                        .map((u) => {
                          const uid = Number(u.id);
                          const checked = assignUserIds.includes(uid);
                          return (
                            <label
                              key={`asgn-${dev.id}-${uid}`}
                              className={`px-2 py-1 rounded border text-[11px] inline-flex items-center gap-1.5 cursor-pointer ${
                                checked
                                  ? "bg-brand/15 border-brand text-ink font-semibold"
                                  : "bg-surface border-line text-muted"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setAssignUserIds((prev) =>
                                    e.target.checked ? [...prev, uid] : prev.filter((x) => x !== uid)
                                  )
                                }
                              />
                              <span>
                                {u.name} ({u.role})
                              </span>
                            </label>
                          );
                        })}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingAssignId(null)}
                        className="h-8 px-2.5 rounded border border-line text-[11px] text-muted cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `assign-${dev.id}`}
                        onClick={() => handleSaveDeviceAssignment(dev)}
                        className="h-8 px-3 rounded bg-brand text-brand-ink text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busyKey === `assign-${dev.id}` ? "Menyimpan..." : "Simpan Akses Tenant"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Token Unik Alat + Profil Hardware */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-2.5 rounded-[6px] bg-surface-2 border border-line space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                      <span>Token Unik Alat ({dev.token_active ? "Aktif" : "Dicabut"})</span>
                      <div className="flex items-center gap-1.5">
                        {dev.plain_token && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedTokens((prev) => ({ ...prev, [dev.id]: !prev[dev.id] }))
                            }
                            className="text-muted hover:text-brand cursor-pointer p-0.5"
                            title={showFull ? "Sembunyikan token" : "Tampilkan token lengkap"}
                          >
                            {showFull ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {dev.plain_token && (
                          <button
                            type="button"
                            onClick={() => copyText(dev.plain_token!, `tok-${dev.id}`)}
                            className="text-muted hover:text-brand cursor-pointer p-0.5"
                            title="Salin token alat"
                          >
                            {copiedKey === `tok-${dev.id}` ? (
                              <Check className="w-3.5 h-3.5 text-aman" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-ink break-all">
                      {tokenValue}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                      Profil Hardware IoT
                    </label>
                    <select
                      value={dev.hardware_profile}
                      disabled={busyKey === `hw-${dev.id}`}
                      onChange={(e) => handleUpdateDeviceProfile(dev, e.target.value)}
                      className="w-full min-h-[42px] px-2.5 rounded-[6px] bg-surface-2 border border-line text-[11.5px] font-medium text-ink cursor-pointer"
                    >
                      {HARDWARE_PROFILES.map((hp) => (
                        <option key={hp.value} value={hp.value}>
                          {hp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Matriks Versi Firmware yang Boleh Diakses Alat Ini */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Versi Firmware Tersedia &amp; Hak Akses Alat Ini
                  </div>
                  {releases.length === 0 ? (
                    <div className="p-3 rounded-[6px] border border-dashed border-line text-[12px] text-muted text-center">
                      Belum ada rilis firmware. Unggah file `.bin` atau klik tombol <strong>+ Sampel Firmware CoreHub v2</strong> di atas.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                      {releases.map((rel) => {
                        const compat = checkClientCompat(dev, rel);
                        const isCurrent = dev.firmware_version === rel.version;

                        return (
                          <div
                            key={`${dev.id}-${rel.id}`}
                            className={`p-3 rounded-[6px] border text-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                              !compat.compatible
                                ? "bg-bahaya-bg/40 border-bahaya/30"
                                : compat.authorized
                                ? "bg-aman-bg/35 border-aman/30"
                                : "bg-surface-2/70 border-line"
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-ink">{rel.version}</span>
                                <span className="px-1.5 py-0.2 rounded bg-surface border border-line text-[10px] font-mono text-muted">
                                  {rel.target_hardware}
                                </span>
                                {isCurrent && (
                                  <span className="px-1.5 py-0.2 rounded bg-brand text-brand-ink text-[10px] font-semibold">
                                    Terpasang
                                  </span>
                                )}
                              </div>
                              {!compat.compatible ? (
                                <div className="text-[11px] text-bahaya-text flex items-center gap-1 font-medium">
                                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    Tidak Support: {compat.reasons.filter((r) => !r.includes("Token alat")).join(" · ")}
                                  </span>
                                </div>
                              ) : compat.authorized ? (
                                <div className="text-[11px] text-aman-text flex items-center gap-1 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Kompatibel &amp; Token alat ini diberi akses unduh/update.</span>
                                </div>
                              ) : (
                                <div className="text-[11px] text-muted">
                                  Kompatibel dengan hardware ini, namun akses token belum diberikan.
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isTenantMode && (
                                <button
                                  type="button"
                                  disabled={!compat.compatible || busyKey === `acc-${rel.id}-${dev.id}`}
                                  onClick={() => handleToggleDeviceReleaseAccess(rel, dev.id)}
                                  className={`min-h-[36px] px-2.5 rounded-[6px] border text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                                    compat.authorized
                                      ? "bg-surface border-line text-ink hover:bg-bahaya/10 hover:text-bahaya"
                                      : "bg-surface border-brand/40 text-brand hover:bg-brand/10"
                                  }`}
                                >
                                  {compat.authorized ? "Cabut Akses" : "Beri Akses"}
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={
                                  !rel.is_active ||
                                  !compat.compatible ||
                                  (isTenantMode && !compat.authorized) ||
                                  busyKey === `rollout-${rel.id}-${dev.id}`
                                }
                                onClick={() => handleRolloutSingleDevice(rel, dev)}
                                className="min-h-[36px] px-2.5 bg-brand text-brand-ink rounded-[6px] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                                title={
                                  !compat.compatible
                                    ? "Tidak dapat rollout karena hardware atau versi minimum tidak cocok"
                                    : `Push firmware ${rel.version} khusus ke ${dev.device_code}`
                                }
                              >
                                <Rocket className="w-3 h-3" />
                                <span>Push Update</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* LABORATORIUM UJI & SIMULATOR UPDATE FIRMWARE DUAL-OTA              */}
      {/* ================================================================= */}
      <div id="ota-simulator-lab" className="p-4 sm:p-6 bg-surface border border-brand/35 rounded-[8px] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <div className="flex items-center gap-2 text-brand text-xs font-semibold uppercase tracking-wider mb-1">
              <FlaskConical className="w-4 h-4" />
              <span>Laboratorium Uji &amp; Simulasi Protokol OTA ESP32</span>
            </div>
            <h3 className="text-[16px] font-semibold text-ink">
              Uji End-to-End Update Firmware, Proteksi Kompatibilitas, SHA-256 &amp; Rollback 60s
            </h3>
            <p className="text-[12px] text-muted mt-0.5">
              Simulasi ini menguji alur protokol <code>banyuwening.ota.v1</code> secara langsung dengan token alat asli untuk mendeteksi bug sebelum deployment lapangan.
            </p>
          </div>
          <button
            type="button"
            disabled={busyKey === "simulate" || releases.length === 0 || devices.length === 0}
            onClick={handleRunSimulation}
            className="min-h-[42px] px-4 bg-brand text-brand-ink rounded-[6px] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{busyKey === "simulate" ? "Menjalankan Simulasi..." : "Jalankan Simulasi OTA"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              1. Pilih Alat IoT Target (Beserta Token-nya)
            </label>
            <select
              value={simDeviceId}
              onChange={(e) => setSimDeviceId(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink cursor-pointer"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.device_code} ({d.hardware_profile} · {d.firmware_version})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              2. Pilih Versi Firmware Target
            </label>
            <select
              value={simReleaseId}
              onChange={(e) => setSimReleaseId(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink cursor-pointer"
            >
              {releases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.version} ({r.target_hardware})
                </option>
              ))}
              {releases.length === 0 && <option value={0}>Belum ada rilis firmware</option>}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              3. Pilih Skenario Pengujian Bug/Error
            </label>
            <select
              value={simScenario}
              onChange={(e) => setSimScenario(e.target.value as any)}
              className="w-full min-h-[42px] px-3 rounded-[6px] bg-surface-2 border border-line text-xs text-ink cursor-pointer"
            >
              <option value="NORMAL_SUCCESS">1. Update Normal sampai Selesai (COMPLETED)</option>
              <option value="INCOMPATIBLE_BLOCKED">2. Uji Blokir Alat Tidak Support / Tanpa Akses (403/422)</option>
              <option value="CHECKSUM_TAMPERED">3. Uji File .bin Corrupt / SHA-256 Mismatch (Batal Flash)</option>
              <option value="WATCHDOG_ROLLBACK_60S">4. Uji Gagal Boot 60s -&gt; Auto-Rollback Partisi ota_0</option>
            </select>
          </div>
        </div>

        {simResult && (
          <div className="p-4 rounded-[6px] bg-surface-2 border border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                {simResult.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-aman shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-bahaya shrink-0" />
                )}
                <span>{simResult.summary}</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="px-2 py-0.5 rounded bg-surface border border-line">
                  HTTP {simResult.http_status}
                </span>
                <span className="px-2 py-0.5 rounded bg-surface border border-line">
                  Partisi: {simResult.active_partition}
                </span>
                <span className="px-2 py-0.5 rounded bg-brand/10 text-brand font-bold">
                  Ver Akhir: {simResult.final_device_version}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {simResult.steps.map((st) => (
                <div key={st.step} className="p-2.5 rounded-[4px] bg-surface border border-line text-[11.5px]">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-mono font-bold text-brand">{st.step}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded font-mono text-[10px] font-semibold ${
                        st.status === "OK"
                          ? "bg-aman-bg text-aman-text"
                          : st.status === "ROLLED_BACK"
                          ? "bg-waspada-bg text-waspada-text"
                          : "bg-bahaya-bg text-bahaya-text"
                      }`}
                    >
                      {st.status}
                    </span>
                  </div>
                  <p className="text-muted leading-snug">{st.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Manajemen Rilis & Upload Firmware Binary (Khusus Super Admin) */}
      {!isTenantMode && (
      <form
        onSubmit={handleUploadRelease}
        className="p-4 sm:p-5 bg-surface border border-line rounded-[6px] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-brand" />
            <h3 className="text-[15px] font-semibold text-ink">
              Unggah Binary Firmware (.bin) atau Sketch Arduino (.ino) &amp; Tentukan Alat Penerima
            </h3>
          </div>
          <span className="text-[11px] text-muted">Maks. 16 MB · Auto-Compile .ino → .bin oleh AI Agent + SHA-256 &amp; HMAC</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Versi Firmware
            </label>
            <input
              type="text"
              required
              placeholder="v1.5.0-ota"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">Channel</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as "stable" | "beta" | "canary")}
              className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs text-ink"
            >
              <option value="stable">stable (Produksi)</option>
              <option value="beta">beta (Pilot Kolam)</option>
              <option value="canary">canary (Uji Terbatas)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Target Hardware yang Didukung
            </label>
            <select
              value={targetHw}
              onChange={(e) => setTargetHw(e.target.value)}
              className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink"
            >
              {HARDWARE_PROFILES.map((hp) => (
                <option key={hp.value} value={hp.value}>
                  {hp.value}
                </option>
              ))}
              <option value="*">* (Universal Semua Hardware)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Batas Rollback Watchdog (detik)
            </label>
            <input
              type="number"
              min={15}
              max={300}
              value={rollbackTimeout}
              onChange={(e) => setRollbackTimeout(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs tnum text-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              File Firmware (.bin / .ino)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".bin,.ino,application/octet-stream,text/plain"
              disabled={busyKey === "upload"}
              onChange={async (e) => {
                const selected = e.target.files?.[0] || null;
                if (selected) {
                  const check = await validateUploadFile(selected, "firmware", e.target.files?.length || 1);
                  if (!check.ok) {
                    setNotice({ type: "err", text: check.error || "File firmware tidak valid." });
                    e.target.value = "";
                    setBinaryFile(null);
                    return;
                  }
                }
                setBinaryFile(selected);
              }}
              className="w-full text-xs text-ink file:mr-3 file:py-1.5 file:px-3 file:rounded-[4px] file:border file:border-line file:text-xs file:font-semibold file:bg-surface-2 file:text-ink"
            />
            {binaryFile && binaryFile.name.toLowerCase().endsWith(".ino") && (
              <div className="mt-1.5 p-2 rounded bg-brand/10 border border-brand/25 text-[11px] text-ink">
                <strong className="text-brand">Mode Auto-Compile AI Agent:</strong> File{" "}
                <code>{binaryFile.name}</code> akan diaudit &amp; dikompilasi otomatis menjadi{" "}
                <code>.bin</code> bertanda tangan SHA-256/HMAC untuk OTA.
              </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Versi Minimum Sebelumnya (Opsional)
            </label>
            <input
              type="text"
              placeholder="v1.4.0-failsafe"
              value={minPrevVersion}
              onChange={(e) => setMinPrevVersion(e.target.value)}
              className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs font-mono text-ink"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Catatan Rilis (Changelog)
            </label>
            <input
              type="text"
              placeholder="Perbaikan watchdog ADS1115 & retry HTTP OTA"
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
              className="w-full h-9 px-3 rounded-[6px] bg-surface-2 border border-line text-xs text-ink"
            />
          </div>
        </div>

        {/* Checklist Perangkat yang Diberi Akses Rilis Baru Ini */}
        <div className="p-3 rounded-[6px] bg-surface-2 border border-line space-y-2">
          <div className="text-[11px] font-semibold text-ink">
            Pilih Alat IoT yang Diberi Akses ke Firmware Ini (Token Scoped):
          </div>
          <div className="flex flex-wrap gap-2">
            {devices.map((d) => {
              const checked = uploadAllowedDeviceIds.includes(d.id);
              const hwMatches =
                targetHw === "*" ||
                (d.hardware_profile || "ESP32-WROOM-CoreHub-v2").toLowerCase() === targetHw.toLowerCase();
              return (
                <label
                  key={`up-${d.id}`}
                  className={`min-h-[36px] px-3 py-1.5 rounded-[6px] border text-[11.5px] font-mono inline-flex items-center gap-2 cursor-pointer ${
                    !hwMatches
                      ? "bg-bahaya-bg/30 border-bahaya/30 text-muted"
                      : checked
                      ? "bg-brand/10 border-brand/40 text-ink font-semibold"
                      : "bg-surface border-line text-muted"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setUploadAllowedDeviceIds((prev) =>
                        e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)
                      )
                    }
                  />
                  <span>
                    {d.device_code} ({d.hardware_profile})
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Banner Sesi Resumable Tersimpan (jika reload/putus saat unggah bertahap) */}
        {resumableSessionBanner && busyKey !== "upload" && (
          <div className="p-3 rounded-[6px] bg-waspada-bg/50 border border-waspada/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <strong className="text-ink">Sesi Unggah Tersimpan:</strong>{" "}
              <span className="font-mono text-ink">{resumableSessionBanner.fileName}</span>{" "}
              <span className="text-muted">
                ({resumableSessionBanner.receivedCount ?? 0}/{resumableSessionBanner.totalChunks} chunk
                tersimpan aman di server). Pilih ulang file yang sama lalu klik Unggah untuk melanjutkan otomatis tanpa mengulang dari 0%.
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelUpload}
              className="h-7 px-2.5 rounded border border-line bg-surface text-[11px] font-semibold text-muted hover:text-bahaya cursor-pointer"
            >
              Buang Sesi
            </button>
          </div>
        )}

        {/* Realtime Progress Bar Unggah & Auto-Compile .ino */}
        {uploadProgress && (
          <div
            className={`p-3.5 rounded-[6px] border space-y-2.5 ${
              uploadProgress.phase === "FAILED"
                ? "bg-bahaya-bg/60 border-bahaya/40"
                : uploadProgress.done
                ? "bg-aman-bg/60 border-aman/40"
                : uploadProgress.retrying || uploadProgress.offlinePaused || !isOnline
                ? "bg-waspada-bg/55 border-waspada/40"
                : "bg-surface-2 border-brand/35"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {uploadProgress.active ? (
                  <Loader2 className="w-4 h-4 text-brand animate-spin shrink-0" />
                ) : uploadProgress.done ? (
                  <CheckCircle2 className="w-4 h-4 text-aman shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-bahaya shrink-0" />
                )}
                <span className="text-xs font-semibold text-ink truncate">
                  {uploadProgress.stageLabel}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-surface border border-line font-mono text-[10px] tnum text-muted">
                  {uploadProgress.elapsedSec.toFixed(1)}s
                </span>
                {typeof uploadProgress.totalChunks === "number" && uploadProgress.totalChunks > 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-surface border border-line font-mono text-[10px] tnum text-muted">
                    Chunk {uploadProgress.chunksCompleted ?? 0}/{uploadProgress.totalChunks}
                  </span>
                )}
                {(uploadProgress.retrying || uploadProgress.offlinePaused || !isOnline) && (
                  <span className="px-1.5 py-0.5 rounded bg-waspada-bg text-waspada-text border border-waspada/30 font-mono text-[10px] font-semibold">
                    {uploadProgress.offlinePaused || !isOnline
                      ? "WiFi Terputus · Menunggu Sinyal"
                      : `Auto-Retry #${uploadProgress.retryCount || 1}`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold tnum text-ink">
                  {uploadProgress.percent}%
                </span>
                {uploadProgress.active ? (
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="h-7 px-2 rounded border border-bahaya/40 bg-surface text-[11px] font-semibold text-bahaya hover:bg-bahaya/10 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Batalkan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setUploadProgress(null)}
                    className="text-muted hover:text-ink cursor-pointer p-0.5"
                    title="Tutup panel progres"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="h-2 bg-surface rounded-full overflow-hidden border border-line/60">
              <div
                className={`h-full transition-all duration-300 ${
                  uploadProgress.phase === "FAILED"
                    ? "bg-bahaya"
                    : uploadProgress.done
                    ? "bg-aman"
                    : "bg-brand"
                }`}
                style={{ width: `${uploadProgress.percent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono">
              {[
                { key: "UPLOADING", label: "1. Upload" },
                { key: "SECURITY_SCAN", label: "2. Keamanan" },
                ...(uploadProgress.isIno ? [{ key: "COMPILING", label: "3. Compile .ino" }] : []),
                { key: "SIGNING", label: uploadProgress.isIno ? "4. Sign HMAC" : "3. Sign HMAC" },
              ].map((step, idx, arr) => {
                const order = arr.map((a) => a.key);
                const curIdx =
                  uploadProgress.phase === "COMPLETED"
                    ? order.length
                    : order.indexOf(uploadProgress.phase);
                const isDoneStep = curIdx > idx || uploadProgress.done;
                const isCurStep = curIdx === idx && uploadProgress.active;
                return (
                  <span
                    key={step.key}
                    className={`px-2 py-0.5 rounded border ${
                      isDoneStep
                        ? "bg-aman-bg text-aman-text border-aman/30 font-semibold"
                        : isCurStep
                        ? "bg-brand/15 text-brand border-brand/40 font-semibold"
                        : "bg-surface text-muted border-line"
                    }`}
                  >
                    {isDoneStep ? "✓ " : ""}
                    {step.label}
                  </span>
                );
              })}
              {uploadProgress.totalBytes > 0 && (
                <span className="ml-auto text-muted tnum">
                  {formatBytesShort(uploadProgress.uploadedBytes)} /{" "}
                  {formatBytesShort(uploadProgress.totalBytes)}
                  {uploadProgress.uploadSpeedKbps > 0
                    ? ` · ${uploadProgress.uploadSpeedKbps} KB/s`
                    : ""}
                </span>
              )}
            </div>

            <div className="text-[11px] text-ink">{uploadProgress.detail}</div>
            {uploadProgress.logLine && (
              <div className="px-2.5 py-1.5 rounded bg-surface border border-line font-mono text-[10.5px] text-muted truncate">
                {uploadProgress.logLine}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isMandatory}
              onChange={(e) => setIsMandatory(e.target.checked)}
              className="rounded border-line"
            />
            <span>Rilis wajib (Mandatory Security/Safety Patch)</span>
          </label>
          <button
            type="submit"
            disabled={busyKey === "upload"}
            className="min-h-[40px] px-4 bg-brand text-brand-ink rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {busyKey === "upload" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>
              {busyKey === "upload"
                ? `${uploadProgress?.stageLabel || "Memproses"} (${uploadProgress?.percent ?? 0}%)`
                : "Unggah & Sign Firmware"}
            </span>
          </button>
        </div>
      </form>
      )}

      {/* Tabel Daftar Rilis Firmware & Status Rollout (Khusus Super Admin) */}
      {!isTenantMode && (
      <div className="bg-surface border border-line rounded-[6px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">
            Daftar Rilis Firmware &amp; Alat Terotorisasi ({releases.length})
          </h3>
          <span className="text-[11px] text-muted">Klik tombol Aktif/Nonaktif atau Hapus rilis</span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-line">
          {releases.map((r) => (
            <div key={`m-rel-${r.id}`} className="p-4 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono font-bold text-ink">{r.version}</div>
                  <div className="text-[11px] text-muted">
                    {r.target_hardware} · {(r.allowed_device_ids || []).length} alat diizinkan
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyKey === `toggle-${r.id}`}
                    onClick={() => handleToggleRelease(r)}
                    className="min-h-[36px] px-2.5 bg-surface-2 border border-line text-ink rounded-[4px] text-[11px] font-semibold cursor-pointer"
                  >
                    {r.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `del-${r.id}`}
                    onClick={() => handleDeleteRelease(r)}
                    className="min-h-[36px] px-2 text-bahaya bg-bahaya/10 rounded-[4px] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 border-b border-line text-muted uppercase text-[10px] font-semibold">
              <tr>
                <th className="px-4 py-2.5">Versi &amp; Target Hardware</th>
                <th className="px-4 py-2.5">Alat Diizinkan</th>
                <th className="px-4 py-2.5">Ukuran &amp; SHA-256</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Kelola</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {releases.map((r) => (
                <tr key={r.id} className="hover:bg-surface-2/40">
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-ink flex items-center gap-1.5 flex-wrap">
                      <span>{r.version}</span>
                      <span className="px-1.5 py-0.5 rounded bg-surface-2 border border-line text-[10px] uppercase">
                        {r.channel}
                      </span>
                      {r.source_type === "ino" && (
                        <span className="px-1.5 py-0.5 rounded bg-brand/10 text-brand text-[10px] font-bold">
                          .INO → .BIN ({r.compile_status || "COMPILED"})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-brand mt-0.5">{r.target_hardware}</div>
                    {r.source_type === "ino" && r.compile_log?.ai_notes && (
                      <div className="text-[10.5px] text-muted mt-0.5 max-w-xs truncate" title={String(r.compile_log.ai_notes)}>
                        AI Compiler ({r.compile_log.fqbn || "esp32"}): {String(r.compile_log.ai_notes)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink">
                    {(r.allowed_device_ids || []).length} / {devices.length} node
                  </td>
                  <td className="px-4 py-3 font-mono text-[10.5px] text-muted">
                    <div>{(r.file_size_bytes / 1024).toFixed(1)} KB · {r.rollback_timeout_s}s</div>
                    <div>SHA: {r.sha256_checksum.slice(0, 16)}...</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-[4px] text-[10px] font-semibold ${
                        r.is_active ? "bg-aman-bg text-aman-text" : "bg-surface-2 text-muted"
                      }`}
                    >
                      {r.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === `toggle-${r.id}`}
                        onClick={() => handleToggleRelease(r)}
                        className="h-8 px-2.5 bg-surface-2 border border-line text-ink rounded-[4px] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Power className="w-3 h-3" />
                        <span>{r.is_active ? "Nonaktifkan" : "Aktifkan"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `del-${r.id}`}
                        onClick={() => handleDeleteRelease(r)}
                        className="h-8 px-2 text-muted hover:text-bahaya rounded-[4px] cursor-pointer"
                        title="Hapus Rilis"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {releases.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    Belum ada rilis binary firmware `.bin` diunggah.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Tabel Riwayat Rollout Perangkat */}
      <div className="bg-surface border border-line rounded-[6px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-semibold text-ink">
              Riwayat &amp; Progres Rollout Dual-OTA Perangkat
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] font-mono text-[10px] font-semibold border ${
                realtimeMode === "WEBSOCKET"
                  ? "bg-aman-bg text-aman-text border-aman/30"
                  : "bg-brand/10 text-brand border-brand/25"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  realtimeMode === "WEBSOCKET" || hasActiveRollout
                    ? "bg-aman animate-pulse"
                    : "bg-brand"
                }`}
              />
              <span>
                {realtimeMode === "WEBSOCKET"
                  ? hasActiveRollout
                    ? "LIVE · WS + Sync 1s"
                    : "LIVE · WS /ws/ota"
                  : hasActiveRollout
                  ? "LIVE · Auto-Sync 1s"
                  : "Auto-Sync 5s"}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted">
            {lastSyncedAt && <span className="font-mono tnum">Sinkron {lastSyncedAt}</span>}
            <span>WS /ws/ota, HTTP Keep-Alive &amp; Simulator</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 border-b border-line text-muted uppercase text-[10px] font-semibold">
              <tr>
                <th className="px-4 py-2.5">Perangkat</th>
                <th className="px-4 py-2.5">Transisi Versi</th>
                <th className="px-4 py-2.5">Partisi &amp; Transport</th>
                <th className="px-4 py-2.5">Progres</th>
                <th className="px-4 py-2.5">Status &amp; Boot Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rollouts.map((ro) => {
                const isBad = ro.status === "ROLLED_BACK" || ro.status === "FAILED" || ro.status === "CANCELLED";
                const isDone = ro.status === "COMPLETED";
                const isActiveRo = ACTIVE_ROLLOUT_STATUSES.has(ro.status);
                const hasLiveBytes =
                  typeof ro.bytes_total === "number" && ro.bytes_total > 0;
                return (
                  <tr key={ro.id} className="hover:bg-surface-2/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-ink">{ro.device_code}</div>
                      <div className="text-[11px] text-muted">{ro.pond_name}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink">
                      {ro.from_version || "-"} → <strong>{ro.to_version}</strong>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted">
                      <div>Partisi: {ro.active_partition || "-"}</div>
                      <div>Transport: {ro.transport}</div>
                    </td>
                    <td className="px-4 py-3 min-w-[165px]">
                      <div className="flex items-center justify-between gap-2 text-[11px] tnum mb-1">
                        <span className="font-semibold text-ink">{ro.progress_pct}%</span>
                        {hasLiveBytes && (
                          <span className="font-mono text-[10px] text-muted">
                            {Math.round((ro.bytes_written || 0) / 1024)} /{" "}
                            {Math.round((ro.bytes_total || 0) / 1024)} KB
                            {ro.speed_kbps ? ` · ${ro.speed_kbps} KB/s` : ""}
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 bg-surface-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isBad ? "bg-bahaya" : isDone ? "bg-aman" : "bg-brand"
                          }`}
                          style={{ width: `${ro.progress_pct}%` }}
                        />
                      </div>
                      {ro.phase_detail && isActiveRo && (
                        <div className="text-[10px] text-muted mt-1 truncate max-w-[220px]" title={ro.phase_detail}>
                          {ro.phase_detail}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] font-mono text-[10px] font-semibold ${
                            isDone
                              ? "bg-aman-bg text-aman-text"
                              : isBad
                              ? "bg-bahaya-bg text-bahaya-text"
                              : "bg-waspada-bg text-waspada-text"
                          }`}
                        >
                          {isBad && <AlertTriangle className="w-3 h-3" />}
                          {isActiveRo && <Loader2 className="w-3 h-3 animate-spin" />}
                          {ro.status}
                        </span>
                        {isActiveRo && (
                          <button
                            type="button"
                            disabled={busyKey === `cancel-ro-${ro.id}`}
                            onClick={() => handleCancelRollout(ro)}
                            className="px-1.5 py-0.5 rounded border border-line bg-surface-2 hover:border-bahaya/40 hover:text-bahaya text-[10px] font-semibold text-muted cursor-pointer disabled:opacity-40"
                            title="Batalkan rollout yang macet atau sedang antri"
                          >
                            {busyKey === `cancel-ro-${ro.id}` ? "..." : "Batalkan"}
                          </button>
                        )}
                      </div>
                      {ro.error_message && (
                        <div className="text-[11px] text-bahaya-text mt-1">{ro.error_message}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rollouts.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    Belum ada riwayat rollout firmware OTA.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Kode Firmware ESP32 & Sketch Simulasi Cirkit Designer / Wokwi */}
      <div className="bg-surface border border-line rounded-[6px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-brand shrink-0" />
            <h3 className="text-sm font-semibold text-ink">
              Kode ESP32 &amp; Sketch Simulasi Cirkit / Wokwi (Otomatis Memakai Token {sampleCode})
            </h3>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSnippetTab("esp32")}
              className={`min-h-[36px] px-3 py-1 rounded-[4px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                snippetTab === "esp32" ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"
              }`}
            >
              ESP32 Optimal (HTTP Keep-Alive 128KB)
            </button>
            <button
              type="button"
              onClick={() => setSnippetTab("esp32_hybrid")}
              className={`min-h-[36px] px-3 py-1 rounded-[4px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                snippetTab === "esp32_hybrid" ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"
              }`}
            >
              ESP32 Hybrid (WS Instant + Fast HTTP)
            </button>
            <button
              type="button"
              onClick={() => setSnippetTab("cirkit")}
              className={`min-h-[36px] px-3 py-1 rounded-[4px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                snippetTab === "cirkit" ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"
              }`}
            >
              Simulasi Cirkit / Wokwi
            </button>
            <button
              type="button"
              onClick={() => setSnippetTab("curl")}
              className={`min-h-[36px] px-3 py-1 rounded-[4px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                snippetTab === "curl" ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"
              }`}
            >
              cURL Fallback
            </button>
            <button
              type="button"
              onClick={() =>
                copyText(
                  snippetTab === "esp32"
                    ? esp32OtaCode
                    : snippetTab === "esp32_hybrid"
                    ? esp32HybridOtaCode
                    : snippetTab === "cirkit"
                    ? cirkitSimulationCode
                    : curlOtaCode,
                  "ota-code"
                )
              }
              className="min-h-[36px] px-2.5 py-1 text-xs text-muted hover:text-brand inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === "ota-code" ? (
                <Check className="w-3.5 h-3.5 text-aman" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === "ota-code" ? "Tersalin" : "Salin"}</span>
            </button>
          </div>
        </div>

        <pre className="p-4 bg-surface-2 border border-line rounded-[6px] text-[11.5px] font-mono text-ink overflow-x-auto leading-relaxed">
          {snippetTab === "esp32"
            ? esp32OtaCode
            : snippetTab === "esp32_hybrid"
            ? esp32HybridOtaCode
            : snippetTab === "cirkit"
            ? cirkitSimulationCode
            : curlOtaCode}
        </pre>

        <div className="mt-4 p-4 bg-surface-2 border border-line rounded-[6px] space-y-2">
          <p className="text-xs font-semibold text-ink">
            Catatan Optimasi &amp; Checklist Dual-OTA ESP32 (Keep-Alive 128 KB + Hybrid WS)
          </p>
          <ul className="text-[11.5px] text-muted space-y-1 list-disc pl-4 leading-relaxed">
            <li>
              <strong className="text-ink">Unggah Resumable 512 KB + Kompilasi Latar Belakang:</strong> Metadata form
              disimpan di <code>localStorage</code>, file dipecah per chunk 512 KB dengan verifikasi{" "}
              <code>SHA-256</code> &amp; auto-retry saat WiFi lambat/terputus, serta kompilasi <code>.ino</code>{" "}
              dijalankan terpisah di server agar tidak pernah hilang atau terputus.
            </li>
            <li>
              <strong className="text-ink">ESP32 Adaptive Chunk &amp; Exact Byte-Cursor Resume:</strong> Memakai{" "}
              <code>http.setReuse(true)</code>, chunk adaptif (<code>128 KB -&gt; 16 KB</code>), jeda auto-reconnect
              WiFi hingga 180s di tengah flashing tanpa <code>Update.abort()</code>, dan pemulihan persis di byte{" "}
              <code>written</code> terakhir + header <code>X-OTA-Retry-Count</code>.
            </li>
            <li>
              <strong className="text-ink">Progres Realtime Selaras Arduino IDE:</strong> Setiap segmen Range{" "}
              mengirim header <code>X-OTA-Rollout-Id</code> &amp; <code>X-Active-Partition</code> sehingga server
              menghitung persentase byte-exact (<code>3%..95%</code>) &amp; kecepatan KB/s secara sinkron tanpa extra POST di tengah flashing.
            </li>
            <li>
              <strong className="text-ink">Mode Hybrid (WS Trigger + Fast HTTP):</strong> Kanal <code>/ws/ota</code>{" "}
              dipakai untuk notifikasi instan (&lt;50ms) dengan anti-echo &amp; write-queue non-blocking, lalu diputus sesaat
              sebelum download HTTP agar tidak terjadi heap collision atau penumpukan frame WebSocket.
            </li>
            <li>
              <strong className="text-ink">Auto-Compile .ino -&gt; .bin Ber-Cache Persisten:</strong>{" "}
              <code>arduino-cli</code> memakai <code>--build-cache-path</code> + <code>PartitionScheme=min_spiffs</code>{" "}
              sehingga kompilasi ulang jauh lebih cepat sekaligus memancarkan progres kompilasi realtime ke UI.
            </li>
            <li>
              <strong className="text-ink">Verifikasi MD5 Hardware &amp; Anti Ping-Pong:</strong>{" "}
              <code>Update.setMD5()</code> memverifikasi integritas flash sebelum reboot, dan{" "}
              <code>Preferences</code> mengirim <code>COMPLETED (100%)</code> setelah{" "}
              <code>esp_ota_mark_app_valid_cancel_rollback()</code> sukses.
            </li>
          </ul>
        </div>
        </div>
    </div>
  );
}
