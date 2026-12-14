import { useState, useEffect } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import {
  LayoutDashboard,
  LineChart,
  Bell,
  Power,
  Cpu,
  FileSpreadsheet,
  Moon,
  Sun,
  BookOpen,
  Users,
  Wrench,
  BarChart3,
  Fish,
  LogOut,
  Bot,
  Globe,
  UserCog,
  ShieldCheck,
  Menu,
  X,
  Building2,
  RefreshCw,
  ChevronDown,
  Scale,
  Play,
} from "lucide-react";

import { StatusCard } from "@/Components/StatusCard";
import { ParameterCard } from "@/Components/ParameterCard";
import { StatusBadge } from "@/Components/StatusBadge";
import { PredictionPanel } from "@/Components/PredictionPanel";
import { AeratorControlDialog } from "@/Components/AeratorControlDialog";
import { ChartsSection } from "@/Components/ChartsSection";
import { AlertsSection } from "@/Components/AlertsSection";
import { ExportSection } from "@/Components/ExportSection";
import { HarvestEvaluationPanel } from "@/Components/HarvestEvaluationPanel";

// Role-specific views
import { SuperAdminDocs } from "@/Components/roles/SuperAdminDocs";
import { SuperAdminUserManagement } from "@/Components/roles/SuperAdminUserManagement";
import { SuperAdminTenantManagement } from "@/Components/roles/SuperAdminTenantManagement";
import { SuperAdminNotificationConfig } from "@/Components/roles/SuperAdminNotificationConfig";
import { SuperAdminContentManagement } from "@/Components/roles/SuperAdminContentManagement";
import { SuperAdminSecurityBackup } from "@/Components/roles/SuperAdminSecurityBackup";
import { SuperAdminOtaProtocolPanel } from "@/Components/roles/SuperAdminOtaProtocolPanel";
import { OperatorTutorial } from "@/Components/roles/OperatorTutorial";
import { AnalisDetailedData } from "@/Components/roles/AnalisDetailedData";
import { PemilikProcessedData } from "@/Components/roles/PemilikProcessedData";
import { UserProfileSettings } from "@/Components/UserProfileSettings";

import {
  DEFAULT_ROLE_PERMISSIONS,
  type User,
  type SensorReading,
  type PredictionResult,
  type AlertItem,
  type DeviceInfo,
  type AeratorState,
  type LandingContentSettings,
  type BackupItem,
  type SecurityStats,
  type ManagedDevice,
  type FleetDeviceSummary,
  type Tenant,
  type MlPerformanceOverview,
  type OtaOverview,
  type PondHarvestCycleItem,
  type PermissionKey,
  type RealtimeConfig,
  type RealtimeTransportMode,
  type UserPermissions,
} from "@/Types";

import { BanyuWeningRealtimeClient } from "@/lib/realtime-client";

import {
  getOverallStatus,
  getParameterStatus,
  formatRelativeTime,
  getRoleBadgeLabel,
} from "@/lib/formatters";

type TabId =
  | "profil"
  | "ringkasan"
  | "grafik"
  | "peringatan"
  | "aerator"
  | "prediksi"
  | "ekspor"
  | "dokumentasi"
  | "manajemen-akun"
  | "manajemen-tenant"
  | "manajemen-konten"
  | "konfigurasi-bot"
  | "keamanan-backup"
  | "tutorial"
  | "analisis-lengkap"
  | "laporan-pemilik"
  | "ota-mandiri"
  | "evaluasi-panen";

interface DashboardProps {
  user: User;
  currentReading: SensorReading;
  prediction: PredictionResult;
  allReadings: SensorReading[];
  alerts: AlertItem[];
  device: DeviceInfo;
  tenantDevices?: FleetDeviceSummary[];
  activeTenantCode?: string | null;
  activeDeviceCode?: string | null;
  aeratorState: AeratorState;
  users: User[];
  tenants?: Tenant[];
  devices?: ManagedDevice[];
  otaOverview?: OtaOverview | null;
  mlOverview?: MlPerformanceOverview | null;
  harvestCycles?: PondHarvestCycleItem[];
  realtimeConfig?: RealtimeConfig;
  notificationConfig?: any;
  dispatchLogs?: any[];
  landingContent?: LandingContentSettings;
  backups?: BackupItem[];
  securityStats?: SecurityStats;
}

export default function Dashboard({
  user: propUser,
  currentReading: initialCurrentReading,
  prediction: initialPrediction,
  allReadings: initialAllReadings = [],
  alerts: initialAlerts = [],
  device: propDevice,
  tenantDevices: initialTenantDevices = [],
  activeTenantCode: propActiveTenantCode,
  activeDeviceCode: propActiveDeviceCode,
  aeratorState: initialAeratorState,
  users = [],
  tenants: initialTenants = [],
  devices: initialDevices = [],
  otaOverview: initialOtaOverview,
  mlOverview: initialMlOverview,
  harvestCycles: initialHarvestCycles = [],
  realtimeConfig: initialRealtimeConfig,
  landingContent: initialLandingContent,
  backups: initialBackups = [],
  securityStats: initialSecurityStats,
}: DashboardProps) {
  const pageProps = usePage<any>().props;
  const landingContent = initialLandingContent || pageProps.landingContent;
  const backups = initialBackups.length > 0 ? initialBackups : pageProps.backups || [];
  const securityStats = initialSecurityStats || pageProps.securityStats;
  const tenantDevices: FleetDeviceSummary[] =
    initialTenantDevices.length > 0 ? initialTenantDevices : pageProps.tenantDevices || [];
  const managedDevices: ManagedDevice[] =
    initialDevices.length > 0 ? initialDevices : pageProps.devices || [];
  const tenants: Tenant[] =
    initialTenants.length > 0 ? initialTenants : pageProps.tenants || [];
  const otaOverview: OtaOverview | null =
    initialOtaOverview !== undefined ? initialOtaOverview : pageProps.otaOverview || null;
  const harvestCycles: PondHarvestCycleItem[] =
    initialHarvestCycles.length > 0 ? initialHarvestCycles : pageProps.harvestCycles || [];
  const mlOverview: MlPerformanceOverview | null =
    initialMlOverview !== undefined ? initialMlOverview : pageProps.mlOverview || null;
  const realtimeConfig: RealtimeConfig | undefined =
    initialRealtimeConfig || pageProps.realtimeConfig;

  const user: User = propUser || pageProps.user || pageProps.auth?.user || {
    id: 1,
    name: "Administrator",
    email: "admin@banyuwening.id",
    role: "ADMIN",
    title: "Super Administrator",
    pond_name: "Kolam Terpal Sangkuriang 01",
    avatar_initials: "SA",
    phone: "",
  };

  const defaultDevice: DeviceInfo = propDevice || {
    device_code: "ESP32-NODE-01",
    name: "Node Sensor Kolam 01",
    pond_name: "Kolam Terpal Sangkuriang 01",
    firmware_version: "v1.4.2-failsafe",
    status: "ONLINE",
    transport_protocol: "STANDBY",
    mode: "AUTO",
    aerator_on: false,
  };

  // Live Realtime State (diperbarui via WebSocket multi-protokol atau otomatis via HTTP Fallback)
  const [currentReading, setCurrentReading] = useState<SensorReading>(initialCurrentReading);
  const [prediction, setPrediction] = useState<PredictionResult>(initialPrediction);
  const [allReadings, setAllReadings] = useState<SensorReading[]>(initialAllReadings);
  const [alerts, setAlerts] = useState<AlertItem[]>(initialAlerts);
  const [device, setDevice] = useState<DeviceInfo>(defaultDevice);
  const [realtimeMode, setRealtimeMode] = useState<RealtimeTransportMode>("CONNECTING");
  const [transportReason, setTransportReason] = useState<string>("");

  const [activeTab, setActiveTab] = useState<TabId>(
    user.role === "PEMILIK" && (user.permissions?.view_owner_report ?? true)
      ? "laporan-pemilik"
      : (user.permissions?.view_summary ?? true)
      ? "ringkasan"
      : "profil"
  );
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);
  const [isControlModalOpen, setIsControlModalOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [tenantSubTab, setTenantSubTab] = useState<"tenants" | "devices">("tenants");
  const [tenantDeviceSection, setTenantDeviceSection] = useState<"crud" | "ota">("crud");

  const activeTenantCode: string =
    propActiveTenantCode !== undefined && propActiveTenantCode !== null
      ? propActiveTenantCode
      : pageProps.activeTenantCode ||
        (user.role === "ADMIN" ? "ALL" : user.tenant_code || "TENANT-UTAMA");

  const activeDeviceCode: string =
    propActiveDeviceCode !== undefined && propActiveDeviceCode !== null
      ? propActiveDeviceCode
      : pageProps.activeDeviceCode || "ALL";

  const scopedTenantDevices: FleetDeviceSummary[] =
    activeTenantCode !== "ALL"
      ? tenantDevices.filter(
          (td) =>
            (td.tenant_code || "TENANT-UTAMA").toUpperCase() ===
            activeTenantCode.toUpperCase()
        )
      : tenantDevices;

  const activeTenantObj = tenants.find(
    (t) => t.code.toUpperCase() === activeTenantCode.toUpperCase()
  );

  const scopeLabel =
    activeTenantCode === "ALL"
      ? "Semua Tenant (Agregasi Armada)"
      : activeDeviceCode === "ALL"
      ? `${activeTenantObj?.name || activeTenantCode} · Semua Alat (${scopedTenantDevices.length})`
      : `${device.device_code} · ${device.pond_name}`;

  const [aeratorTargetCode, setAeratorTargetCode] = useState<string>(
    activeDeviceCode !== "ALL"
      ? activeDeviceCode
      : scopedTenantDevices[0]?.device_code || ""
  );

  useEffect(() => {
    if (activeDeviceCode !== "ALL") {
      setAeratorTargetCode(activeDeviceCode);
    } else if (
      scopedTenantDevices.length > 0 &&
      !scopedTenantDevices.some((d) => d.device_code === aeratorTargetCode)
    ) {
      setAeratorTargetCode(scopedTenantDevices[0].device_code);
    }
  }, [activeDeviceCode, activeTenantCode, tenantDevices.length]);

  const handleSelectScope = (
    nextTenantCode: string,
    nextDeviceCode: string = "ALL",
    nextTab?: TabId,
    nextSubTab?: "tenants" | "devices"
  ) => {
    if (nextTab) setActiveTab(nextTab);
    if (nextSubTab) setTenantSubTab(nextSubTab);

    const targetTab = nextTab || activeTab;
    const query: Record<string, string> = {
      tenant_code: nextTenantCode,
      device_code:
        nextTenantCode !== "ALL" && nextDeviceCode ? nextDeviceCode : "ALL",
    };
    if (targetTab) {
      query.tab = targetTab;
    }
    if (
      (nextTab === "manajemen-tenant" || targetTab === "manajemen-tenant") &&
      (nextSubTab || tenantSubTab)
    ) {
      query.subtab = nextSubTab || tenantSubTab;
    }

    router.get("/dashboard", query, {
      preserveScroll: true,
      preserveState: true,
    });
  };

  const selectMobileTab = (tab: TabId) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  // Aerator runtime state
  const [aeratorState, setAeratorState] = useState<AeratorState>(
    initialAeratorState || {
      isOn: false,
      mode: "AUTO",
      dailyDuration: "0 jam 0 menit",
    }
  );

  // Sinkronisasi props Inertia saat reload parsial / navigasi
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      const subTabParam = urlParams.get("subtab");
      if (subTabParam === "ota") {
        setTenantSubTab("devices");
        setTenantDeviceSection("ota");
      } else if (subTabParam === "devices") {
        setTenantSubTab("devices");
        setTenantDeviceSection("crud");
      } else if (subTabParam === "tenants") {
        setTenantSubTab("tenants");
      }
      if (tabParam === "tenant" || tabParam === "manajemen-tenant" || tabParam === "tenants") {
        setActiveTab("manajemen-tenant");
      } else if (tabParam === "ota-mandiri") {
        if (hasPerm("manage_users")) {
          setActiveTab("manajemen-tenant");
          setTenantSubTab("devices");
          setTenantDeviceSection("ota");
        } else {
          setActiveTab("ota-mandiri");
        }
      } else if (tabParam === "users" || tabParam === "akun" || tabParam === "manajemen-akun") {
        setActiveTab("manajemen-akun");
      } else if (
        tabParam === "ringkasan" ||
        tabParam === "grafik" ||
        tabParam === "peringatan" ||
        tabParam === "aerator" ||
        tabParam === "prediksi" ||
        tabParam === "ekspor" ||
        tabParam === "dokumentasi" ||
        tabParam === "laporan-pemilik"
      ) {
        setActiveTab(tabParam as TabId);
      }
    }
  }, []);

  useEffect(() => {
    setCurrentReading(initialCurrentReading);
  }, [initialCurrentReading]);

  useEffect(() => {
    setPrediction(initialPrediction);
  }, [initialPrediction]);

  useEffect(() => {
    setAllReadings(initialAllReadings);
  }, [initialAllReadings]);

  useEffect(() => {
    setAlerts(initialAlerts);
  }, [initialAlerts]);

  useEffect(() => {
    if (propDevice) setDevice(propDevice);
  }, [propDevice]);

  // Realtime WebSocket-first + Automatic HTTP Fallback lifecycle
  useEffect(() => {
    if (!realtimeConfig) return;

    const client = new BanyuWeningRealtimeClient(
      realtimeConfig,
      {
        onModeChange: (mode, reason) => {
          setRealtimeMode(mode);
          if (reason) setTransportReason(reason);
        },
        onTelemetry: (reading, devicePatch) => {
          setCurrentReading(reading);
          setAllReadings((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.ts === reading.ts) return prev;
            return [...prev.slice(-287), reading];
          });
          if (devicePatch) {
            setDevice((prev) => ({ ...prev, ...devicePatch }));
          }
          setAeratorState((prev) => ({
            ...prev,
            isOn: Boolean(reading.aerator_on),
            mode: reading.mode || prev.mode,
          }));
        },
        onPrediction: (nextPrediction, nextAlert) => {
          setPrediction(nextPrediction);
          if (nextAlert) {
            setAlerts((prev) => {
              if (prev.some((a) => a.id === nextAlert.id)) return prev;
              return [nextAlert, ...prev].slice(0, 50);
            });
          }
        },
        onAlertsRefresh: (nextAlerts) => {
          setAlerts(nextAlerts);
        },
        onControlUpdate: (ctrl) => {
          setAeratorState((prev) => ({
            ...prev,
            isOn: typeof ctrl.aerator_on === "boolean" ? ctrl.aerator_on : prev.isOn,
            mode: ctrl.mode || prev.mode,
          }));
        },
      },
      activeDeviceCode || device.device_code
    );

    client.start();
    return () => client.stop();
  }, [realtimeConfig, activeDeviceCode]);

  // Dark mode effect
  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.setAttribute("data-theme", "dark");
    } else {
      root.setAttribute("data-theme", "light");
    }
  }, [isDarkMode]);

  const handleLogout = () => {
    router.post("/logout");
  };

  const role = user.role;
  const isAdmin = role === "ADMIN";

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    setIsDarkMode((prev) => !prev);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove("theme-switching");
      });
    });
  };
  const resolvedPerms: UserPermissions = {
    ...(DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.OPERATOR),
    ...(user.permissions || {}),
  };
  const hasPerm = (key: PermissionKey): boolean => Boolean(resolvedPerms[key]);
  // Backup & keamanan basis data hanya untuk peran ADMIN (server menolak 403 untuk peran lain)
  const canSeeBackups = role === "ADMIN" && hasPerm("manage_backups");
  const hasAnyAdminMenu =
    hasPerm("view_docs_api") ||
    hasPerm("manage_users") ||
    hasPerm("manage_landing") ||
    hasPerm("manage_notifications") ||
    canSeeBackups;
  const overall = getOverallStatus(currentReading, prediction);
  const paramStatus = getParameterStatus(currentReading);

  // Sparklines from last 72 readings (6h)
  const safeReadings = allReadings || [];
  const last6h = safeReadings.slice(-72);
  const phSparkline = last6h.map((r) => r.ph || 0);
  const tempSparkline = last6h.map((r) => r.temperature_c || 0);
  const tdsSparkline = last6h.map((r) => r.tds_ppm || 0);
  const turbSparkline = last6h.map((r) => r.turbidity_ntu || 0);

  const getStatusLabel = (status: "normal" | "waspada" | "bahaya") => {
    if (status === "normal") return "Normal";
    if (status === "waspada") return "Mendekati batas";
    return "Di luar batas";
  };

  // Handler for aerator control
  const handleApplyControl = async (
    action: "ON" | "OFF" | "AUTO",
    durationMin: number
  ): Promise<boolean> => {
    const resolvedTargetDevice =
      activeDeviceCode !== "ALL" && activeDeviceCode !== "BELUM-TERHUBUNG"
        ? activeDeviceCode
        : aeratorTargetCode ||
          scopedTenantDevices[0]?.device_code ||
          (device.device_code !== "BELUM-TERHUBUNG" && device.device_code !== "SEMUA-TENANT"
            ? device.device_code
            : undefined);

    return new Promise((resolve) => {
      router.post(
        "/dashboard/aerator",
        {
          action,
          duration_minutes: durationMin,
          device_code: resolvedTargetDevice,
        },
        {
          preserveScroll: true,
          onSuccess: () => {
            setAeratorState({
              isOn: action === "ON" ? true : action === "OFF" ? false : aeratorState.isOn,
              mode: action === "AUTO" ? "AUTO" : "MANUAL",
              dailyDuration: aeratorState.dailyDuration,
            });
            resolve(true);
          },
          onError: () => {
            resolve(false);
          },
        }
      );
    });
  };

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col md:flex-row font-sans selection:bg-brand selection:text-brand-ink">
      {/* ======================================================== */}
      {/* 1. SIDEBAR DESKTOP                                       */}
      {/* ======================================================== */}
      <aside className="hidden md:flex md:w-68 xl:w-72 flex-col justify-between border-r border-line bg-surface p-4 shrink-0 sticky top-0 h-screen overflow-y-auto overscroll-contain">
        <div className="space-y-5">
          {/* Logo & Brand Header */}
          <Link href="/" className="flex items-center gap-3 px-2 py-1">
            <img
              src={isDarkMode ? "/brand/logogram-gelap.svg" : "/brand/logogram.svg"}
              alt="BanyuWening Logo"
              width={28}
              height={34}
              className="w-auto h-7"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-display font-semibold text-[17px] tracking-tight text-ink leading-tight truncate">
                BanyuWening
              </span>
              <span className="text-[11px] text-muted font-medium truncate">
                {isAdmin ? "Panel Operasional & Admin" : "Pemantau Kolam"}
              </span>
            </div>
          </Link>

          {/* User Profile Card */}
          <button
            type="button"
            onClick={() => setActiveTab("profil")}
            className={`w-full text-left p-3 rounded-xl border space-y-2 cursor-pointer transition-colors group ${
              activeTab === "profil"
                ? "bg-brand/10 border-brand"
                : "bg-surface-2 hover:bg-brand/10 border-line hover:border-brand/40"
            }`}
            title="Buka Pengaturan Profil & Keamanan"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-brand text-brand-ink font-bold text-[12px] flex items-center justify-center shrink-0">
                {user.avatar_initials || user.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-ink truncate leading-tight group-hover:text-brand transition-colors" title={user.name}>
                  {user.name}
                </div>
                <div className="text-[11px] font-medium text-brand truncate">
                  {getRoleBadgeLabel(user.role)}
                </div>
              </div>
            </div>
            <div className="text-[11px] text-muted truncate border-t border-line/60 pt-1.5 flex items-center justify-between gap-2">
              <span className="truncate">{user.pond_name || device.pond_name}</span>
              <span className={`text-[10.5px] shrink-0 ${activeTab === "profil" ? "text-brand font-semibold" : "text-muted group-hover:text-brand"}`}>
                {activeTab === "profil" ? "Profil Aktif" : "Pengaturan Akun"}
              </span>
            </div>
          </button>

          {/* Navigation Menu */}
          <nav className="space-y-1" aria-label="Menu Navigasi Utama">
            <div className="pb-1 px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
              Utama
            </div>
            {/* Laporan Eksekutif Kolam */}
            {hasPerm("view_owner_report") && (
              <button
                type="button"
                onClick={() => setActiveTab("laporan-pemilik")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "laporan-pemilik"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <Fish className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">
                  {isAdmin ? "Laporan Eksekutif Kolam" : "Ringkasan Pemilik"}
                </span>
              </button>
            )}

            {hasPerm("view_summary") && (
              <button
                type="button"
                onClick={() => setActiveTab("ringkasan")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "ringkasan"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">
                  {isAdmin ? "Ringkasan Realtime" : "Pantau Kolam"}
                </span>
              </button>
            )}

            {hasPerm("view_charts") && (
              <button
                type="button"
                onClick={() => setActiveTab("grafik")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "grafik"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <LineChart className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">
                  {isAdmin ? "Grafik Riwayat" : "Grafik Air"}
                </span>
              </button>
            )}

            {hasPerm("view_alerts") && (
              <button
                type="button"
                onClick={() => setActiveTab("peringatan")}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "peringatan"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">
                    {isAdmin ? "Peringatan & Log" : "Peringatan"}
                  </span>
                </div>
                <span className="text-[10.5px] px-1.5 py-0.5 rounded-md bg-brand-ink/15 font-semibold tnum shrink-0 ml-2">
                  {alerts.length}
                </span>
              </button>
            )}

            {/* Aerator */}
            {hasPerm("control_aerator") && (
              <button
                type="button"
                onClick={() => setActiveTab("aerator")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "aerator"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <Power className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">
                  {isAdmin ? "Kendali Aerator" : "Aerator"}
                </span>
              </button>
            )}

            {/* Prediksi ML */}
            {hasPerm("view_predictions") && (
              <button
                type="button"
                onClick={() => setActiveTab("prediksi")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "prediksi"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">
                  {isAdmin ? "Prediksi Machine Learning" : "Perkiraan Air"}
                </span>
              </button>
            )}

            {/* Ekspor CSV */}
            {hasPerm("export_csv") && (
              <button
                type="button"
                onClick={() => setActiveTab("ekspor")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "ekspor"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate whitespace-nowrap">
                  {isAdmin ? "Ekspor CSV" : "Unduh Data"}
                </span>
              </button>
            )}

            {/* Bibit Masuk & Evaluasi Panen */}
            {hasPerm("view_summary") && (
              <button
                type="button"
                onClick={() => setActiveTab("evaluasi-panen")}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "evaluasi-panen"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">Bibit &amp; Panen</span>
                </span>
                {harvestCycles.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold shrink-0 ${
                      activeTab === "evaluasi-panen"
                        ? "bg-brand-ink/15 text-brand-ink"
                        : "bg-brand/10 text-brand"
                    }`}
                  >
                    {harvestCycles.length}
                  </span>
                )}
              </button>
            )}

            {/* Kelola Alat Kolam (Non-Admin dengan izin update firmware) */}
            {hasPerm("update_device_firmware") && !hasPerm("manage_users") && (
              <button
                type="button"
                onClick={() => setActiveTab("ota-mandiri")}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  activeTab === "ota-mandiri"
                    ? "bg-brand text-brand-ink font-semibold"
                    : "text-ink hover:bg-surface-2"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">
                    {isAdmin ? "Kelola Alat IoT" : "Alat Kolam"}
                  </span>
                </span>
                {tenantDevices.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold shrink-0 ${
                      activeTab === "ota-mandiri"
                        ? "bg-brand-ink/15 text-brand-ink"
                        : "bg-brand/10 text-brand"
                    }`}
                  >
                    {tenantDevices.length}
                  </span>
                )}
              </button>
            )}

            {/* MENU ADMINISTRASI & SUPER ADMIN */}
            {hasAnyAdminMenu && (
              <>
                <div className="pt-3 pb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-muted">
                  Menu Super Admin
                </div>

                {hasPerm("view_docs_api") && (
                  <button
                    onClick={() => setActiveTab("dokumentasi")}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-left text-[13px] font-medium transition-colors cursor-pointer group ${
                      activeTab === "dokumentasi"
                        ? "bg-brand text-brand-ink font-semibold"
                        : "text-ink hover:bg-surface-2"
                    }`}
                    title="Dokumentasi Lengkap, OTA ESP32, RF MLOps & API Swagger"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span className="truncate whitespace-nowrap">Dokumentasi Lengkap</span>
                  </button>
                )}

                {hasPerm("manage_users") && (
                  <div className="space-y-1">
                    <button
                      onClick={() => {
                        setTenantSubTab("tenants");
                        setTenantDeviceSection("crud");
                        setActiveTab("manajemen-tenant");
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[6px] text-left text-[13px] font-medium transition-colors cursor-pointer group ${
                        activeTab === "manajemen-tenant"
                          ? "bg-brand text-brand-ink font-semibold"
                          : "text-ink hover:bg-surface-2"
                      }`}
                      title="Kelola Mitra Multi-Tenant Tambak & Alokasi Node IoT"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="w-4 h-4 shrink-0" />
                        <span className="truncate whitespace-nowrap">Mitra Multi-Tenant</span>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 ${
                          activeTab === "manajemen-tenant"
                            ? "bg-brand-ink/20 text-brand-ink"
                            : "bg-brand/10 text-brand"
                        }`}
                      >
                        {tenants.length} Tenant
                      </span>
                    </button>

                    <div className="pl-5 ml-3 border-l border-line space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTenantSubTab("tenants");
                          setTenantDeviceSection("crud");
                          setActiveTab("manajemen-tenant");
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] text-left text-[12px] transition-colors cursor-pointer ${
                          activeTab === "manajemen-tenant" && tenantSubTab === "tenants"
                            ? "bg-brand/15 text-brand font-semibold"
                            : "text-muted hover:text-ink hover:bg-surface-2"
                        }`}
                      >
                        <span className="truncate">Daftar Mitra Tenant</span>
                        <span className="text-[10px] font-mono">{tenants.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTenantSubTab("devices");
                          setTenantDeviceSection("crud");
                          setActiveTab("manajemen-tenant");
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] text-left text-[12px] transition-colors cursor-pointer ${
                          activeTab === "manajemen-tenant" && tenantSubTab === "devices"
                            ? "bg-brand/15 text-brand font-semibold"
                            : "text-muted hover:text-ink hover:bg-surface-2"
                        }`}
                      >
                        <span className="truncate">Kelola Alat IoT</span>
                        <span className="text-[10px] font-mono">{scopedTenantDevices.length}</span>
                      </button>
                    </div>
                  </div>
                )}

                {hasPerm("manage_users") && (
                  <button
                    onClick={() => setActiveTab("manajemen-akun")}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-left text-[13px] font-medium transition-colors cursor-pointer group ${
                      activeTab === "manajemen-akun"
                        ? "bg-brand text-brand-ink font-semibold"
                        : "text-ink hover:bg-surface-2"
                    }`}
                    title="Buat & Kelola Akun serta Kustom Hak Akses"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="truncate whitespace-nowrap">Buat & Kelola Akun</span>
                  </button>
                )}

                {hasPerm("manage_landing") && (
                  <button
                    onClick={() => setActiveTab("manajemen-konten")}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-left text-[13px] font-medium transition-colors cursor-pointer group ${
                      activeTab === "manajemen-konten"
                        ? "bg-brand text-brand-ink font-semibold"
                        : "text-ink hover:bg-surface-2"
                    }`}
                    title="Manajemen Konten Landing"
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span className="truncate whitespace-nowrap">Manajemen Konten Landing</span>
                  </button>
                )}

                {hasPerm("manage_notifications") && (
                  <button
                    onClick={() => setActiveTab("konfigurasi-bot")}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-left text-[13px] font-medium transition-colors cursor-pointer group ${
                      activeTab === "konfigurasi-bot"
                        ? "bg-brand text-brand-ink font-semibold"
                        : "text-ink hover:bg-surface-2"
                    }`}
                    title="Konfigurasi Bot & Notifikasi"
                  >
                    <Bot className="w-4 h-4 shrink-0" />
                    <span className="truncate whitespace-nowrap">Konfigurasi Bot & Notifikasi</span>
                  </button>
                )}

                {canSeeBackups && (
                  <button
                    onClick={() => setActiveTab("keamanan-backup")}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-left text-[13px] font-medium transition-colors cursor-pointer group ${
                      activeTab === "keamanan-backup"
                        ? "bg-brand text-brand-ink font-semibold"
                        : "text-ink hover:bg-surface-2"
                    }`}
                    title="Keamanan & Backup Basis Data"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span className="truncate whitespace-nowrap">Keamanan & Backup</span>
                  </button>
                )}
              </>
            )}

            {/* MENU PANDUAN LAPANGAN: Tutorial SOP */}
            {hasPerm("view_tutorial") && (
              <>
                <div className="pt-3 pb-1 px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  Catatan &amp; Panduan
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("tutorial")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab === "tutorial"
                      ? "bg-brand text-brand-ink font-semibold"
                      : "text-ink hover:bg-surface-2"
                  }`}
                >
                  <Wrench className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">
                    {isAdmin ? "Tutorial Alat & SOP" : "Panduan Kolam"}
                  </span>
                </button>
              </>
            )}

            {/* MENU KAJIAN AKUAKULTUR: Analisis Lengkap */}
            {hasPerm("view_analis_data") && (
              <>
                <div className="pt-3 pb-1 px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  {isAdmin ? "Kajian Akuakultur" : "Analisis"}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("analisis-lengkap")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab === "analisis-lengkap"
                      ? "bg-brand text-brand-ink font-semibold"
                      : "text-ink hover:bg-surface-2"
                  }`}
                >
                  <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">
                    {isAdmin ? "Pembacaan Data Lengkap" : "Analisis Air"}
                  </span>
                </button>
              </>
            )}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-4 border-t border-line space-y-2.5">
          {/* Link to Demo Simulator */}
          <Link
            href="/demo"
            className="w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg bg-surface-2 hover:bg-brand/10 border border-line text-[12.5px] font-medium text-ink transition-colors"
          >
            <span className="flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Coba Mode Demo</span>
            </span>
          </Link>

          {/* Theme & Logout Button */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex-1 min-h-[40px] px-2.5 py-2 border border-line rounded-lg text-muted hover:text-ink hover:bg-surface-2 transition-colors flex items-center justify-center gap-1.5 text-[12px] cursor-pointer"
              aria-label="Toggle tema gelap/terang"
            >
              {isDarkMode ? <Sun className="w-3.5 h-3.5 text-[#F2C46B]" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{isDarkMode ? "Terang" : "Gelap"}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 min-h-[40px] px-2.5 py-2 border border-line rounded-lg text-muted hover:text-bahaya-text hover:bg-bahaya-bg transition-colors flex items-center justify-center gap-1.5 text-[12px] cursor-pointer"
              title="Keluar dari sesi akun"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ======================================================== */}
      {/* 2. MAIN CONTENT AREA                                     */}
      {/* ======================================================== */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 md:pb-8">
        {/* Mobile Header (56px) */}
        <header className="md:hidden h-14 border-b border-line bg-surface px-3 sm:px-4 flex items-center justify-between gap-2 sticky top-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <Link href="/" aria-label="BanyuWening" className="shrink-0 min-h-[44px] inline-flex items-center">
              <img
                src={isDarkMode ? "/brand/logogram-gelap.svg" : "/brand/logogram.svg"}
                alt=""
                width={26}
                height={32}
              />
            </Link>
            <button
              type="button"
              onClick={() => selectMobileTab("profil")}
              className="text-left min-w-0 min-h-[44px] flex flex-col justify-center cursor-pointer"
              title="Buka Pengaturan Profil & 2FA"
            >
              <div className="text-[13px] font-semibold text-ink leading-tight truncate max-w-[140px]">
                {user.name}
              </div>
              <div className="text-[10px] text-brand font-medium truncate">
                {getRoleBadgeLabel(user.role)}
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasPerm("control_aerator") && (
              <button
                type="button"
                onClick={() => setIsControlModalOpen(true)}
                className="min-h-[44px] px-2.5 rounded-[6px] border border-brand/30 bg-brand/10 text-brand text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                title="Kendali Cepat Aerator"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Aerator</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[44px] min-w-[44px] rounded-lg border border-line text-muted hover:text-ink inline-flex items-center justify-center cursor-pointer"
              aria-label="Toggle tema gelap/terang"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-[#F2C46B]" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-expanded={isMobileMenuOpen}
              aria-controls="dashboard-mobile-drawer"
              className={`min-h-[44px] px-3 rounded-lg border text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                isMobileMenuOpen
                  ? "bg-brand text-brand-ink border-brand"
                  : "bg-surface-2 text-ink border-line"
              }`}
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" aria-hidden="true" /> : <Menu className="w-4 h-4" aria-hidden="true" />}
              <span>{isMobileMenuOpen ? "Tutup" : "Menu"}</span>
            </button>
          </div>
        </header>

        {/* Mobile Categorized Navigation Drawer */}
        {isMobileMenuOpen && (
          <>
            <div
              onClick={() => setIsMobileMenuOpen(false)}
              className="md:hidden fixed inset-0 top-14 z-30 bg-black/55"
              aria-hidden="true"
            />
            <div
              id="dashboard-mobile-drawer"
              className="md:hidden fixed top-14 left-0 right-0 z-40 max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain bg-surface border-b border-line rounded-b-2xl p-4 space-y-4 shadow-2xl"
            >
              {/* Monitoring & Lapangan */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted px-1">
                  Menu Utama
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {hasPerm("view_summary") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("ringkasan")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "ringkasan" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Ringkasan" : "Pantau Kolam"}</span>
                    </button>
                  )}
                  {hasPerm("view_charts") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("grafik")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "grafik" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <LineChart className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Grafik Riwayat" : "Grafik Air"}</span>
                    </button>
                  )}
                  {hasPerm("view_alerts") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("peringatan")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center justify-between gap-1 border text-left ${
                        activeTab === "peringatan" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">Peringatan</span>
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-brand-ink/15 font-bold tnum shrink-0">
                        {alerts.length}
                      </span>
                    </button>
                  )}
                  {hasPerm("control_aerator") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("aerator")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "aerator" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <Power className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Aerator</span>
                    </button>
                  )}
                  {hasPerm("view_predictions") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("prediksi")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "prediksi" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Prediksi ML" : "Perkiraan Air"}</span>
                    </button>
                  )}
                  {hasPerm("export_csv") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("ekspor")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "ekspor" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Ekspor CSV" : "Unduh Data"}</span>
                    </button>
                  )}
                  {hasPerm("view_tutorial") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("tutorial")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "tutorial" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <Wrench className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Tutorial SOP" : "Panduan Kolam"}</span>
                    </button>
                  )}
                  {hasPerm("view_analis_data") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("analisis-lengkap")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "analisis-lengkap" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Data Analis" : "Analisis Air"}</span>
                    </button>
                  )}
                  {hasPerm("view_owner_report") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("laporan-pemilik")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "laporan-pemilik" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <Fish className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Ringkasan Pemilik</span>
                    </button>
                  )}
                  {hasPerm("view_summary") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("evaluasi-panen")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "evaluasi-panen" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Bibit &amp; Panen</span>
                    </button>
                  )}
                  {hasPerm("update_device_firmware") && !hasPerm("manage_users") && (
                    <button
                      type="button"
                      onClick={() => selectMobileTab("ota-mandiri")}
                      className={`min-h-[44px] px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                        activeTab === "ota-mandiri" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                      }`}
                    >
                      <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{isAdmin ? "Kelola Alat IoT" : "Alat Kolam"}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Super Admin Menu */}
              {hasAnyAdminMenu && (
                <div className="space-y-1.5 pt-1 border-t border-line">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted px-1 pt-1">
                    Menu Super Admin
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {hasPerm("view_docs_api") && (
                      <button
                        onClick={() => selectMobileTab("dokumentasi")}
                        className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                          activeTab === "dokumentasi" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                        }`}
                      >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>Dokumentasi Lengkap (OTA, RF &amp; API)</span>
                      </button>
                    )}
                    {hasPerm("manage_users") && (
                      <>
                        <button
                          onClick={() => {
                            setTenantSubTab("tenants");
                            setTenantDeviceSection("crud");
                            selectMobileTab("manajemen-tenant");
                          }}
                          className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center justify-between gap-2 border text-left ${
                            activeTab === "manajemen-tenant" && tenantSubTab === "tenants"
                              ? "bg-brand text-brand-ink border-brand font-semibold"
                              : "bg-surface-2 text-ink border-line"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Building2 className="w-4 h-4 shrink-0" />
                            <span className="truncate">Mitra Multi-Tenant (Daftar)</span>
                          </div>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-ink/15 font-mono font-bold">
                            {tenants.length}
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            setTenantSubTab("devices");
                            setTenantDeviceSection("crud");
                            selectMobileTab("manajemen-tenant");
                          }}
                          className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center justify-between gap-2 border text-left ${
                            activeTab === "manajemen-tenant" && tenantSubTab === "devices"
                              ? "bg-brand text-brand-ink border-brand font-semibold"
                              : "bg-surface-2 text-ink border-line"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Cpu className="w-4 h-4 shrink-0" />
                            <span className="truncate">Kelola Alat IoT (Per Tenant)</span>
                          </div>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-ink/15 font-mono font-bold">
                            {scopedTenantDevices.length}
                          </span>
                        </button>
                      </>
                    )}
                    {hasPerm("manage_users") && (
                      <button
                        onClick={() => selectMobileTab("manajemen-akun")}
                        className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                          activeTab === "manajemen-akun" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                        }`}
                      >
                        <Users className="w-4 h-4 shrink-0" />
                        <span>Buat &amp; Kelola Akun + Hak Akses</span>
                      </button>
                    )}
                    {hasPerm("manage_landing") && (
                      <button
                        onClick={() => selectMobileTab("manajemen-konten")}
                        className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                          activeTab === "manajemen-konten" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                        }`}
                      >
                        <Globe className="w-4 h-4 shrink-0" />
                        <span>Manajemen Konten Landing</span>
                      </button>
                    )}
                    {hasPerm("manage_notifications") && (
                      <button
                        onClick={() => selectMobileTab("konfigurasi-bot")}
                        className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                          activeTab === "konfigurasi-bot" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                        }`}
                      >
                        <Bot className="w-4 h-4 shrink-0" />
                        <span>Konfigurasi Bot &amp; Notifikasi</span>
                      </button>
                    )}
                    {canSeeBackups && (
                      <button
                        onClick={() => selectMobileTab("keamanan-backup")}
                        className={`min-h-[44px] px-3 rounded-[6px] text-[12.5px] font-medium flex items-center gap-2 border text-left ${
                          activeTab === "keamanan-backup" ? "bg-brand text-brand-ink border-brand font-semibold" : "bg-surface-2 text-ink border-line"
                        }`}
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>Keamanan &amp; Backup</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Akun & Keluar */}
              <div className="pt-2 border-t border-line grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => selectMobileTab("profil")}
                  className={`min-h-[44px] px-2.5 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 border ${
                    activeTab === "profil" ? "bg-brand text-brand-ink border-brand" : "bg-surface-2 text-ink border-line"
                  }`}
                >
                  <UserCog className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Profil</span>
                </button>
                <Link
                  href="/demo"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="min-h-[44px] px-2.5 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 border border-line bg-surface-2 text-ink"
                >
                  <Play className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                  <span>Demo</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[44px] px-2.5 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 border border-bahaya/30 bg-bahaya-bg text-bahaya-text"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* Content Body */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {/* Status Bar Operasional Kolam */}
          <div className="mb-5 sm:mb-6 p-3 sm:px-4 sm:py-3 bg-surface border border-line rounded-xl flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 sm:gap-3 text-[12px]">
            <div className="flex flex-wrap items-center gap-2 shrink-0 min-w-0">
              <span
                className={`inline-block rounded-full h-2.5 w-2.5 shrink-0 ${
                  device.status === "ONLINE" ? "bg-aman" : "bg-muted"
                }`}
                aria-hidden="true"
              />
              {isAdmin ? (
                <>
                  <span className="font-semibold text-ink whitespace-nowrap">
                    {device.status === "ONLINE"
                      ? activeDeviceCode === "ALL"
                        ? "Armada Terhubung:"
                        : "ESP32 Terhubung:"
                      : "Status ESP32:"}
                  </span>
                  <span className="text-muted whitespace-nowrap">
                    {device.status === "ONLINE"
                      ? `${device.transport_protocol || "HTTP"} · Realtime`
                      : "Standby"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold whitespace-nowrap ${
                      realtimeMode === "WEBSOCKET"
                        ? "bg-aman-bg text-aman-text"
                        : realtimeMode === "HTTP_FALLBACK"
                        ? "bg-waspada-bg text-waspada-text"
                        : "bg-surface-2 text-muted"
                    }`}
                    title={transportReason || "Status kanal realtime dashboard"}
                  >
                    {realtimeMode === "WEBSOCKET"
                      ? "WS Aktif"
                      : realtimeMode === "HTTP_FALLBACK"
                      ? "HTTP Fallback"
                      : "Menghubungkan WS..."}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-semibold text-ink whitespace-nowrap">
                    {device.status === "ONLINE" ? "Alat Terhubung" : "Alat Siaga"}
                  </span>
                  <span className="text-muted truncate">
                    {device.pond_name || user.pond_name}
                  </span>
                </>
              )}
            </div>

            <div
              className={`grid grid-cols-1 ${
                isAdmin && activeTenantCode !== "ALL"
                  ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                  : "sm:grid-cols-[minmax(0,1fr)_auto]"
              } xl:flex xl:items-center gap-2 w-full xl:w-auto min-w-0 text-muted`}
            >
              {isAdmin && (
                <div className="flex items-center min-h-[44px] sm:min-h-[38px] bg-surface-2 border border-line hover:border-brand/50 focus-within:border-brand rounded-lg pl-2.5 pr-2 transition-colors min-w-0 w-full xl:w-[250px] 2xl:w-[275px]">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted shrink-0 min-w-[52px] sm:min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span>Tenant:</span>
                  </span>
                  <select
                    value={activeTenantCode}
                    onChange={(e) => handleSelectScope(e.target.value, "ALL")}
                    className="appearance-none bg-transparent border-0 py-1 pl-1.5 pr-6 w-full min-w-0 truncate font-mono text-[11.5px] font-semibold text-ink cursor-pointer focus:outline-hidden"
                    aria-label="Pilih Tenant Aktif"
                  >
                    <option value="ALL" className="bg-surface text-ink">
                      Semua Tenant ({tenants.length} Mitra · {tenantDevices.length} Alat)
                    </option>
                    {tenants.map((t) => (
                      <option key={t.id} value={t.code} className="bg-surface text-ink">
                        {t.code} · {t.name} ({t.devices_count ?? 0} alat)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0 pointer-events-none -ml-4" aria-hidden="true" />
                </div>
              )}

              {(isAdmin ? activeTenantCode !== "ALL" : scopedTenantDevices.length > 1) && (
                scopedTenantDevices.length > 0 ? (
                  <div className="flex items-center min-h-[44px] sm:min-h-[38px] bg-surface-2 border border-line hover:border-brand/50 focus-within:border-brand rounded-lg pl-2.5 pr-2 transition-colors min-w-0 w-full xl:w-[220px] 2xl:w-[245px]">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted shrink-0 min-w-[52px] sm:min-w-0">
                      <Cpu className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                      <span>{isAdmin ? "Alat:" : "Kolam:"}</span>
                    </span>
                    <select
                      value={activeDeviceCode}
                      onChange={(e) => handleSelectScope(activeTenantCode, e.target.value)}
                      className="appearance-none bg-transparent border-0 py-1 pl-1.5 pr-6 w-full min-w-0 truncate text-[12px] font-semibold text-ink cursor-pointer focus:outline-hidden"
                      aria-label={isAdmin ? "Pilih Alat IoT Tenant Ini" : "Pilih Kolam"}
                    >
                      <option value="ALL" className="bg-surface text-ink">
                        {isAdmin ? `Semua Alat Tenant (${scopedTenantDevices.length})` : `Semua Kolam (${scopedTenantDevices.length})`}
                      </option>
                      {scopedTenantDevices.map((td) => (
                        <option key={td.id} value={td.device_code} className="bg-surface text-ink">
                          {isAdmin ? `${td.device_code} · ${td.pond_name} [${td.status}]` : td.pond_name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0 pointer-events-none -ml-4" aria-hidden="true" />
                  </div>
                ) : (
                  hasPerm("manage_users") && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectScope(activeTenantCode, "ALL", "manajemen-tenant", "devices")
                      }
                      className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg border border-dashed border-brand/40 bg-brand/5 hover:bg-brand/10 text-brand text-[11.5px] font-semibold cursor-pointer inline-flex items-center justify-center whitespace-nowrap shrink-0"
                    >
                      + Alokasikan Alat ke Tenant Ini
                    </button>
                  )
                )
              )}

              <button
                type="button"
                onClick={() =>
                  router.reload({
                    only: [
                      "currentReading",
                      "prediction",
                      "allReadings",
                      "alerts",
                      "device",
                      "tenantDevices",
                      "devices",
                      "tenants",
                    ],
                  })
                }
                className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg border border-line bg-surface-2 hover:border-brand/50 text-ink text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                title={isAdmin ? "Muat ulang data telemetry terkini" : "Perbarui data kolam"}
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          {/* TAB: PENGATURAN PROFIL & 2FA (Semua Role) */}
          {activeTab === "profil" && <UserProfileSettings user={user} />}

          {/* TAB: UPDATE FIRMWARE MANDIRI (Peternak Self-OTA Terisolasi Tenant) */}
          {activeTab === "ota-mandiri" &&
            (hasPerm("update_device_firmware") || hasPerm("view_docs_api")) && (
              <SuperAdminOtaProtocolPanel
                initialOverview={otaOverview}
                realtimeConfig={realtimeConfig}
                realtimeMode={realtimeMode}
                users={users}
                activeTenantCode={activeTenantCode}
                activeDeviceCode={activeDeviceCode}
                isTenantMode={user.role !== "ADMIN" && !hasPerm("view_docs_api")}
              />
            )}

          {/* TAB: LAPORAN PEMILIK */}
          {activeTab === "laporan-pemilik" && hasPerm("view_owner_report") && (
            <PemilikProcessedData
              currentReading={currentReading}
              prediction={prediction}
              aeratorState={aeratorState}
              scopeLabel={scopeLabel}
            />
          )}

          {/* TAB: BIBIT MASUK & EVALUASI PANEN */}
          {activeTab === "evaluasi-panen" && hasPerm("view_summary") && (
            <HarvestEvaluationPanel
              initialCycles={harvestCycles}
              devices={tenantDevices}
              activeTenantCode={activeTenantCode}
              activeDeviceCode={activeDeviceCode}
              defaultPondName={device?.pond_name || user.pond_name || "Kolam Utama"}
              isAdmin={isAdmin}
            />
          )}

          {/* TAB: DOKUMENTASI LENGKAP */}
          {activeTab === "dokumentasi" && hasPerm("view_docs_api") && (
            <SuperAdminDocs
              users={users}
              devices={managedDevices}
              realtimeConfig={realtimeConfig}
              activeTransport={realtimeMode}
              transportReason={transportReason}
              otaOverview={otaOverview}
              mlOverview={mlOverview}
            />
          )}

          {/* TAB: MANAJEMEN TENANT */}
          {activeTab === "manajemen-tenant" && hasPerm("manage_users") && (
            <SuperAdminTenantManagement
              tenants={tenants}
              users={users}
              devices={managedDevices}
              activeTenantCode={activeTenantCode}
              activeDeviceCode={activeDeviceCode}
              otaOverview={otaOverview}
              realtimeConfig={realtimeConfig}
              realtimeMode={realtimeMode}
              canManageOta={hasPerm("update_device_firmware") || hasPerm("view_docs_api")}
              isTenantOtaMode={user.role !== "ADMIN" && !hasPerm("view_docs_api")}
              initialSubTab={tenantSubTab}
              initialDeviceSection={tenantDeviceSection}
              onSubTabChange={setTenantSubTab}
              onSelectTenantScope={(tenantCode, deviceCode, navigateToMonitoring) =>
                handleSelectScope(
                  tenantCode,
                  deviceCode || "ALL",
                  navigateToMonitoring ? "ringkasan" : "manajemen-tenant"
                )
              }
              onFilterUsersByTenant={(tenantCode) =>
                handleSelectScope(tenantCode, "ALL", "manajemen-akun")
              }
            />
          )}

          {/* TAB: MANAJEMEN AKUN */}
          {activeTab === "manajemen-akun" && hasPerm("manage_users") && (
            <SuperAdminUserManagement
              users={users}
              tenants={tenants}
              devices={managedDevices}
              activeTenantCode={activeTenantCode}
            />
          )}

          {/* TAB: MANAJEMEN KONTEN LANDING */}
          {activeTab === "manajemen-konten" && hasPerm("manage_landing") && (
            <SuperAdminContentManagement landingContent={landingContent} />
          )}

          {/* TAB: KONFIGURASI BOT & NOTIFIKASI */}
          {activeTab === "konfigurasi-bot" && hasPerm("manage_notifications") && (
            <SuperAdminNotificationConfig />
          )}

          {/* TAB: KEAMANAN & BACKUP BASIS DATA */}
          {activeTab === "keamanan-backup" && canSeeBackups && (
            <SuperAdminSecurityBackup
              securityStats={securityStats}
              backups={backups}
              onNavigateTab={(tab) => setActiveTab(tab as TabId)}
            />
          )}

          {/* TAB: TUTORIAL ALAT & SOP */}
          {activeTab === "tutorial" && hasPerm("view_tutorial") && <OperatorTutorial />}

          {/* TAB: PEMBACAAN DATA LENGKAP */}
          {activeTab === "analisis-lengkap" && hasPerm("view_analis_data") && (
            <AnalisDetailedData allReadings={allReadings} />
          )}

          {/* TAB: RINGKASAN / PANTAU KOLAM */}
          {activeTab === "ringkasan" && (
            <div className="space-y-6">
              {/* Header Page */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h1 className="text-[22px] sm:text-[26px] leading-tight font-display font-semibold text-ink">
                  {isAdmin ? "Ringkasan Kualitas Air Kolam" : "Kondisi Kolam Saat Ini"}
                </h1>
                <div className="text-[12px] text-muted flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${currentReading ? "bg-aman" : "bg-muted"}`}
                    aria-hidden="true"
                  />
                  <span>
                    {currentReading
                      ? `Diperbarui ${formatRelativeTime(currentReading.ts)}`
                      : isAdmin
                      ? "Menunggu Pengiriman Data Telemetri Pertama dari Node ESP32"
                      : "Alat belum mengirim data"}
                  </span>
                </div>
              </div>

              {/* Standby Banner Jika Belum Ada Data Sensor */}
              {!currentReading && (
                <div className="p-4 md:p-5 rounded-2xl bg-surface border border-line flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0 mt-0.5">
                      <Cpu className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-[15px] font-semibold text-ink">
                        {isAdmin
                          ? "Node Sensor ESP32 Dalam Status Standby"
                          : "Alat kolam belum mengirim data"}
                      </h3>
                      <p className="text-[13px] text-muted mt-0.5 leading-relaxed max-w-2xl">
                        {isAdmin
                          ? "Dashboard operasional utama saat ini belum memiliki data telemetri. Data fisik kolam dan prediksi AI akan langsung masuk dan ditampilkan secara realtime begitu node sensor ESP32 diaktifkan dan terhubung."
                          : "Data air akan tampil otomatis setelah alat dinyalakan dan tersambung ke WiFi kolam."}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                    <Link
                      href="/demo"
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-surface-2 border border-line text-[12.5px] font-semibold text-ink hover:border-brand/50 transition-colors inline-flex items-center"
                    >
                      Coba Mode Demo
                    </Link>
                  </div>
                </div>
              )}

              {/* Status Kolam Utama */}
              <StatusCard
                level={overall.level}
                title={overall.title}
                subtitle={
                  currentReading
                    ? `Diperbarui ${formatRelativeTime(currentReading.ts)}`
                    : isAdmin
                    ? "Sistem Operasional Standby · Siap Menerima Data"
                    : "Nyalakan kotak kendali di pinggir kolam agar bacaan air mulai masuk."
                }
                prediction={{
                  risk: prediction?.risk || "AMAN",
                  timeframe: prediction?.timeframe || "1–3 jam",
                }}
                isAdmin={isAdmin}
                action={
                  hasPerm("control_aerator") ? (
                    <button
                      type="button"
                      onClick={() => setIsControlModalOpen(true)}
                      className="min-h-[44px] px-4 py-2 bg-brand text-brand-ink rounded-lg text-[13px] font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Power className="w-4 h-4" aria-hidden="true" />
                      <span>Atur Aerator</span>
                    </button>
                  ) : undefined
                }
              />

              {/* Grid 4 Kartu Ukuran Air dengan Safe-Range Gauge */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-[13.5px] sm:text-[14px] font-semibold text-muted">
                    {activeDeviceCode === "ALL"
                      ? isAdmin
                        ? "Parameter Fisik Kolam (Rata-rata)"
                        : "Ukuran Air Kolam (Rata-rata)"
                      : isAdmin
                      ? "Parameter Fisik Kolam"
                      : "Ukuran Air Kolam"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("grafik")}
                    className="min-h-[44px] sm:min-h-[36px] inline-flex items-center text-[13px] text-brand hover:underline font-medium cursor-pointer"
                  >
                    Lihat grafik lengkap
                  </button>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                  <ParameterCard
                    label={activeDeviceCode === "ALL" ? "pH Air (Rata-rata)" : "pH Air"}
                    value={currentReading ? currentReading.ph : "-"}
                    unit=""
                    status={paramStatus.ph}
                    statusLabel={getStatusLabel(paramStatus.ph)}
                    sparklineData={phSparkline}
                    gauge={{ min: 5.0, max: 9.5, safeMin: 6.5, safeMax: 8.5, idealLabel: "Ideal 6,5–8,5" }}
                  />

                  <ParameterCard
                    label={activeDeviceCode === "ALL" ? "Suhu Air (Rata-rata)" : "Suhu Air"}
                    value={currentReading ? currentReading.temperature_c : "-"}
                    unit="°C"
                    status={paramStatus.temperature_c}
                    statusLabel={getStatusLabel(paramStatus.temperature_c)}
                    sparklineData={tempSparkline}
                    gauge={{ min: 20, max: 36, safeMin: 26, safeMax: 32, idealLabel: "Ideal 26–32 °C" }}
                  />

                  <ParameterCard
                    label={
                      activeDeviceCode === "ALL"
                        ? "Kepekatan Air / TDS (Rata-rata)"
                        : isAdmin
                        ? "TDS (Zat Terlarut)"
                        : "Kepekatan Air (TDS)"
                    }
                    value={currentReading ? currentReading.tds_ppm : "-"}
                    unit="ppm"
                    status={paramStatus.tds_ppm}
                    statusLabel={getStatusLabel(paramStatus.tds_ppm)}
                    sparklineData={tdsSparkline}
                    gauge={{ min: 0, max: 1000, safeMin: 0, safeMax: 600, idealLabel: "Ideal < 600 ppm" }}
                  />

                  <ParameterCard
                    label={activeDeviceCode === "ALL" ? "Kekeruhan (Rata-rata)" : "Kekeruhan Air"}
                    value={currentReading ? currentReading.turbidity_ntu : "-"}
                    unit="NTU"
                    status={paramStatus.turbidity_ntu}
                    statusLabel={getStatusLabel(paramStatus.turbidity_ntu)}
                    sparklineData={turbSparkline}
                    gauge={{ min: 0, max: 150, safeMin: 0, safeMax: 80, idealLabel: "Ideal < 80 NTU" }}
                  />
                </div>
              </div>

              {/* Baris Operasional Asimetris (Aerator 7 col + Status Pendukung 5 col) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                <div className="lg:col-span-7 bg-surface border border-line rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="text-[16px] font-semibold text-ink">Aerator Kolam</h3>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-semibold ${
                          currentReading?.aerator_on
                            ? "bg-aman-bg text-aman-text"
                            : "bg-surface-2 text-muted"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            currentReading?.aerator_on ? "bg-aman" : "bg-muted"
                          }`}
                          aria-hidden="true"
                        />
                        {currentReading
                          ? currentReading.aerator_on
                            ? "Sedang Menyala"
                            : "Mati"
                          : "Siaga"}
                      </span>
                    </div>

                    <p className="text-[13px] text-muted leading-relaxed">
                      Mode:{" "}
                      <strong className="text-ink">
                        {currentReading
                          ? currentReading.mode === "AUTO"
                            ? isAdmin
                              ? "Otomatis (Cloud & Aturan)"
                              : "Otomatis oleh alat"
                            : currentReading.mode === "MANUAL"
                            ? isAdmin
                              ? "Kendali Manual Operator"
                              : "Manual"
                            : isAdmin
                            ? "Pengaman Perangkat (Failsafe ESP32)"
                            : "Mode Darurat Alat"
                          : "Otomatis (Siaga)"}
                      </strong>
                      {" · "}
                      Lama menyala hari ini: <strong className="text-ink tnum">{aeratorState.dailyDuration}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-2 border-t border-line/60">
                    {!hasPerm("control_aerator") ? (
                      <span className="text-[12px] text-muted">
                        Mode pantau saja. Pengaturan aerator dikelola oleh operator kolam.
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsControlModalOpen(true)}
                        className="min-h-[44px] px-4 bg-brand text-brand-ink rounded-lg text-[13px] font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Power className="w-4 h-4" aria-hidden="true" />
                        <span>Atur Aerator</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Status Pendukung (Unified Hairline Ledger) */}
                <div className="lg:col-span-5 bg-surface border border-line rounded-2xl divide-y divide-line flex flex-col justify-center">
                  <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-muted">Ketinggian Air</div>
                      <div className="text-[18px] font-semibold text-ink mt-0.5">
                        {currentReading
                          ? currentReading.water_level === "NORMAL"
                            ? "Aman"
                            : "Surut"
                          : "Menunggu"}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">
                        {isAdmin ? "Float Switch · GPIO 18" : "Sensor pelampung kolam"}
                      </div>
                    </div>
                    <StatusBadge
                      level={
                        currentReading
                          ? currentReading.water_level === "NORMAL"
                            ? "aman"
                            : "bahaya"
                          : "netral"
                      }
                    >
                      {currentReading
                        ? currentReading.water_level === "NORMAL"
                          ? "Tinggi Normal"
                          : "Air Surut"
                        : "Belum Ada Data"}
                    </StatusBadge>
                  </div>

                  <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-muted">Perkiraan 1–3 Jam</div>
                      <div className="text-[18px] font-semibold text-ink mt-0.5">
                        {prediction
                          ? prediction.risk === "AMAN"
                            ? `Aman (${Math.round(prediction.p_aman * 100)}%)`
                            : prediction.risk === "WASPADA"
                            ? "Waspada"
                            : "Bahaya"
                          : "Belum tersedia"}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">
                        {isAdmin ? "Model Random Forest" : "Berdasarkan pola air kolam"}
                      </div>
                    </div>
                    {hasPerm("view_predictions") ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab("prediksi")}
                        className="min-h-[40px] px-3 rounded-lg border border-line bg-surface-2 hover:border-brand/50 text-[12.5px] font-semibold text-ink cursor-pointer shrink-0"
                      >
                        Lihat rincian
                      </button>
                    ) : (
                      <StatusBadge level="aman">Aktif</StatusBadge>
                    )}
                  </div>
                </div>
              </div>

              {/* Kartu Perangkat Teknis (Khusus Super Admin) */}
              {isAdmin && (
                <div className="bg-surface border border-line rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-ink">
                      {activeDeviceCode === "ALL" ? "Ringkasan Armada Scope" : "Status Node ESP32"}
                    </h3>
                    <p className="text-[12px] text-muted mt-0.5">
                      Firmware: <strong>{device.firmware_version || "v1.4.2-failsafe"}</strong> · Scope:{" "}
                      <strong>{device.device_code || "BANYUWENING-01"}</strong> · Protokol:{" "}
                      <strong>{device.transport_protocol || "MQTT / HTTP"}</strong>
                    </p>
                  </div>
                  <StatusBadge level={device.status === "ONLINE" ? "aman" : "netral"}>
                    {device.status === "ONLINE" ? "Online · Terhubung" : "Standby · Siap Menerima Data"}
                  </StatusBadge>
                </div>
              )}

              {/* Daftar Kolam / Log Telemetri Armada */}
              {(isAdmin || scopedTenantDevices.length > 1) && (
                <div className="bg-surface border border-line rounded-2xl overflow-hidden">
                  <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2 bg-surface-2/50">
                    <div>
                      <h3 className="text-[14px] font-semibold text-ink">
                        {isAdmin
                          ? `Log Telemetri Armada Node (${scopedTenantDevices.length} Alat)`
                          : `Daftar Kolam Anda (${scopedTenantDevices.length} Kolam)`}
                      </h3>
                      {isAdmin && (
                        <p className="text-[11.5px] text-muted">
                          Scope aktif:{" "}
                          <strong className="text-ink">
                            {activeTenantCode === "ALL" ? "Semua Tenant" : activeTenantCode}
                          </strong>
                        </p>
                      )}
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectScope(
                            activeTenantCode,
                            "ALL",
                            "manajemen-tenant",
                            "devices"
                          )
                        }
                        className="min-h-[40px] px-3 rounded-lg border border-brand/30 bg-brand/10 hover:bg-brand/15 text-brand text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Kelola Alat</span>
                      </button>
                    )}
                  </div>

                  {scopedTenantDevices.length === 0 ? (
                    <div className="p-6 text-center text-[13px] text-muted">
                      Belum ada node sensor ESP32 yang dialokasikan pada scope ini.
                    </div>
                  ) : (
                    <>
                      {/* Desktop Table (>= lg) */}
                      <div className="hidden lg:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[12.5px]">
                          <thead>
                            <tr className="border-b border-line bg-surface-2/40 text-muted text-[11px] uppercase tracking-wider">
                              <th className="py-2.5 px-4 font-semibold">{isAdmin ? "Node / Kolam" : "Kolam"}</th>
                              {isAdmin && <th className="py-2.5 px-3 font-semibold">Tenant</th>}
                              <th className="py-2.5 px-3 font-semibold">Status</th>
                              <th className="py-2.5 px-3 font-semibold">pH</th>
                              <th className="py-2.5 px-3 font-semibold">Suhu</th>
                              <th className="py-2.5 px-3 font-semibold">TDS</th>
                              <th className="py-2.5 px-3 font-semibold">Kekeruhan</th>
                              <th className="py-2.5 px-3 font-semibold">Aerator</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Pilih</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {scopedTenantDevices.map((td) => {
                              const lr = td.latest_reading;
                              const isSelected = activeDeviceCode === td.device_code;
                              return (
                                <tr
                                  key={td.id}
                                  className={`hover:bg-surface-2/50 transition-colors ${
                                    isSelected ? "bg-brand/5" : ""
                                  }`}
                                >
                                  <td className="py-2.5 px-4">
                                    {isAdmin ? (
                                      <>
                                        <div className="font-mono font-semibold text-ink">{td.device_code}</div>
                                        <div className="text-[11px] text-muted">{td.pond_name}</div>
                                      </>
                                    ) : (
                                      <div className="font-semibold text-ink">{td.pond_name}</div>
                                    )}
                                  </td>
                                  {isAdmin && (
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-muted">
                                      {td.tenant_code || "TENANT-UTAMA"}
                                    </td>
                                  )}
                                  <td className="py-2.5 px-3">
                                    <StatusBadge level={td.status === "ONLINE" ? "aman" : "netral"}>
                                      {isAdmin ? td.status : td.status === "ONLINE" ? "Terhubung" : "Siaga"}
                                    </StatusBadge>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tnum">
                                    {lr ? lr.ph ?? "-" : "-"}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tnum">
                                    {lr ? (lr.temperature_c != null ? `${lr.temperature_c}°C` : "-") : "-"}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tnum">
                                    {lr ? (lr.tds_ppm != null ? `${lr.tds_ppm} ppm` : "-") : "-"}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tnum">
                                    {lr ? (lr.turbidity_ntu != null ? `${lr.turbidity_ntu} NTU` : "-") : "-"}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                        td.aerator_on
                                          ? "bg-aman-bg text-aman-text"
                                          : "bg-surface-2 text-muted"
                                      }`}
                                    >
                                      {td.aerator_on ? "Menyala" : "Mati"}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSelectScope(
                                          td.tenant_code || activeTenantCode,
                                          td.device_code,
                                          "ringkasan"
                                        )
                                      }
                                      className="px-3 py-1.5 rounded-lg border border-brand/30 text-brand hover:bg-brand/10 text-[12px] font-semibold cursor-pointer"
                                    >
                                      {isSelected ? "Aktif" : isAdmin ? "Pantau" : "Pilih"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile & Tablet Cards (< lg) */}
                      <div className="lg:hidden divide-y divide-line">
                        {scopedTenantDevices.map((td) => {
                          const lr = td.latest_reading;
                          const isSelected = activeDeviceCode === td.device_code;
                          return (
                            <div key={td.id} className="p-4 space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[13.5px] font-semibold text-ink truncate">
                                    {isAdmin ? td.device_code : td.pond_name}
                                  </div>
                                  {isAdmin && (
                                    <div className="text-[12px] text-muted truncate">
                                      {td.pond_name} · {td.tenant_code || "TENANT-UTAMA"}
                                    </div>
                                  )}
                                </div>
                                <StatusBadge level={td.status === "ONLINE" ? "aman" : "netral"}>
                                  {isAdmin ? td.status : td.status === "ONLINE" ? "Terhubung" : "Siaga"}
                                </StatusBadge>
                              </div>
                              <div className="grid grid-cols-4 gap-1.5 text-center bg-surface-2 rounded-lg p-2 text-[11px]">
                                <div>
                                  <div className="text-muted text-[10px]">pH</div>
                                  <div className="font-mono font-semibold tnum">{lr?.ph ?? "-"}</div>
                                </div>
                                <div>
                                  <div className="text-muted text-[10px]">Suhu</div>
                                  <div className="font-mono font-semibold tnum">
                                    {lr?.temperature_c != null ? `${lr.temperature_c}°` : "-"}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-muted text-[10px]">TDS</div>
                                  <div className="font-mono font-semibold tnum">{lr?.tds_ppm ?? "-"}</div>
                                </div>
                                <div>
                                  <div className="text-muted text-[10px]">NTU</div>
                                  <div className="font-mono font-semibold tnum">{lr?.turbidity_ntu ?? "-"}</div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectScope(
                                    td.tenant_code || activeTenantCode,
                                    td.device_code,
                                    "ringkasan"
                                  )
                                }
                                className="w-full min-h-[44px] rounded-lg border border-brand/30 bg-brand/10 text-brand text-[12.5px] font-semibold flex items-center justify-center cursor-pointer"
                              >
                                {isSelected ? "Sedang Dipantau" : isAdmin ? "Pantau Node Ini" : "Lihat Kolam Ini"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB: GRAFIK SENSOR */}
          {activeTab === "grafik" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] sm:text-[26px] leading-tight font-display font-semibold text-ink mb-1">
                  {isAdmin ? "Grafik Riwayat Kualitas Air" : "Grafik Air Kolam"}
                </h1>
                <p className="text-[13.5px] text-muted">
                  {isAdmin
                    ? "Empat parameter air tersinkronisasi pada sumbu waktu yang sama dengan pita batas aman SNI lele."
                    : "Perubahan pH, suhu, kepekatan air, dan kekeruhan kolam dari waktu ke waktu."}
                </p>
              </div>

              <ChartsSection allReadings={allReadings} />
            </div>
          )}

          {/* TAB: PERINGATAN */}
          {activeTab === "peringatan" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] sm:text-[26px] leading-tight font-display font-semibold text-ink mb-1">
                  {isAdmin ? "Daftar Peringatan & Notifikasi" : "Peringatan Kolam"}
                </h1>
                <p className="text-[13.5px] text-muted">
                  {isAdmin
                    ? "Log anomali kualitas air, trigger aturan deterministik, dan riwayat notifikasi bot Telegram."
                    : "Catatan saat air mendekati batas bahaya dan pemberitahuan yang terkirim ke HP Anda."}
                </p>
              </div>

              {hasPerm("manage_notifications") && (
                <div className="p-3.5 bg-surface border border-line rounded-xl flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <div className="flex items-center gap-2 text-ink">
                    <Bot className="w-4 h-4 text-aman shrink-0" aria-hidden="true" />
                    <span>Konfigurasi bot pengirim notifikasi (Telegram, WhatsApp, Email) dapat disesuaikan di menu Konfigurasi Bot.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("konfigurasi-bot")}
                    className="min-h-[36px] px-3 bg-brand/10 hover:bg-brand/20 text-brand rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span>Buka Konfigurasi Bot</span>
                  </button>
                </div>
              )}

              <AlertsSection
                initialAlerts={alerts}
                currentUserName={`${user.name} (${user.role})`}
                canAcknowledge={hasPerm("ack_alerts")}
              />
            </div>
          )}

          {/* TAB: KONTROL AERATOR */}
          {activeTab === "aerator" && hasPerm("control_aerator") && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] sm:text-[26px] leading-tight font-display font-semibold text-ink mb-1">
                  Kendali &amp; Riwayat Aerator
                </h1>
                <p className="text-[13.5px] text-muted">
                  {isAdmin
                    ? "Pengoperasian relay aerator DC 12V dan catatan durasi nyala harian."
                    : "Nyalakan, matikan, atau kembalikan aerator ke mode otomatis sesuai kebutuhan kolam."}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-surface border border-line rounded-2xl p-5 sm:p-6">
                  <h3 className="text-[16px] font-semibold text-ink mb-2">
                    Atur Aerator Sekarang
                  </h3>
                  <p className="text-[13px] text-muted mb-4">
                    Status saat ini:{" "}
                    <strong className="text-ink">{currentReading?.aerator_on ? "MENYALA" : "MATI"}</strong> dalam mode{" "}
                    <strong className="text-ink">
                      {currentReading
                        ? currentReading.mode === "AUTO"
                          ? "Otomatis"
                          : currentReading.mode === "MANUAL"
                          ? "Manual"
                          : isAdmin
                          ? "Pengaman (Failsafe)"
                          : "Mode Darurat Alat"
                        : "Otomatis (Siaga)"}
                    </strong>
                    .
                  </p>

                  {activeDeviceCode === "ALL" && scopedTenantDevices.length > 0 && (
                    <div className="mb-4 space-y-1.5">
                      <label className="block text-[11.5px] font-semibold text-muted uppercase tracking-wider">
                        {isAdmin ? "Target Node Kendali Aerator" : "Pilih Kolam"}
                      </label>
                      <select
                        value={aeratorTargetCode}
                        onChange={(e) => setAeratorTargetCode(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-lg border border-line bg-surface-2 text-[12.5px] font-semibold text-ink"
                      >
                        {scopedTenantDevices.map((td) => (
                          <option key={td.id} value={td.device_code}>
                            {isAdmin ? `${td.device_code} · ${td.pond_name}` : td.pond_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsControlModalOpen(true)}
                    className="min-h-[44px] px-5 bg-brand text-brand-ink rounded-lg text-[14px] font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Power className="w-4 h-4" aria-hidden="true" />
                    <span>Atur Aerator</span>
                  </button>
                </div>

                <div className="bg-surface border border-line rounded-2xl p-5 sm:p-6">
                  <h3 className="text-[16px] font-semibold text-ink mb-2">
                    Aturan Keselamatan Ikan
                  </h3>
                  <div className="space-y-2 text-[13px] text-muted leading-[20px]">
                    {isAdmin ? (
                      <>
                        <p>
                          <strong>1. Failsafe Lokal ESP32</strong> memiliki wewenang tertinggi. Bila pH &lt; 6,0 atau suhu &gt; 33 °C, aerator dinyalakan langsung oleh mikrokontroler.
                        </p>
                        <p>
                          <strong>2. Perintah Cloud Ditolak</strong> bila operator mencoba mematikan aerator saat aturan darurat lokal sedang aktif.
                        </p>
                        <p>
                          <strong>3. Batas Waktu Otomatis (TTL)</strong> memastikan aerator tidak menyala tanpa henti jika koneksi putus.
                        </p>
                      </>
                    ) : (
                      <>
                        <p>
                          <strong>1. Pengaman Otomatis:</strong> Bila pH turun di bawah 6,0 atau suhu di atas 33 °C, alat langsung menyalakan aerator tanpa menunggu perintah.
                        </p>
                        <p>
                          <strong>2. Anti Salah Matikan:</strong> Saat kondisi air berbahaya, aerator tidak bisa dimatikan paksa agar ikan tetap selamat.
                        </p>
                        <p>
                          <strong>3. Kembali Otomatis:</strong> Setelah waktu kendali manual habis, alat otomatis kembali menjaga kolam.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PREDIKSI ML */}
          {activeTab === "prediksi" && hasPerm("view_predictions") && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] sm:text-[26px] leading-tight font-display font-semibold text-ink mb-1">
                  {isAdmin ? "Model Prediksi Risiko Kualitas Air" : "Perkiraan Kondisi Air"}
                </h1>
                <p className="text-[13.5px] text-muted">
                  {isAdmin
                    ? "Model klasifikasi Random Forest yang memprediksi tren penurunan kualitas air 1–3 jam sebelum ikan mengalami stres."
                    : "Perkiraan kondisi air 1–3 jam ke depan agar Anda bisa bertindak sebelum ikan stres."}
                </p>
              </div>

              <div className="max-w-2xl">
                <PredictionPanel prediction={prediction} isDetailed={true} isAdmin={isAdmin} />
              </div>
            </div>
          )}

          {/* TAB: EKSPOR CSV */}
          {activeTab === "ekspor" && hasPerm("export_csv") && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] sm:text-[26px] leading-tight font-display font-semibold text-ink mb-1">
                  {isAdmin ? "Ekspor Data Sensor Historis" : "Unduh Data Kolam"}
                </h1>
                <p className="text-[13.5px] text-muted">
                  {isAdmin
                    ? "Unduh data pembacaan sensor dalam format CSV dengan separator titik koma (;) untuk Microsoft Excel Indonesia."
                    : "Simpan catatan pembacaan air kolam dalam format file yang bisa langsung dibuka di Microsoft Excel."}
                </p>
              </div>

              <ExportSection readings={allReadings} userRole={role} />
            </div>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation Bar */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface border-t border-line px-1.5 pt-1.5 safe-bottom grid grid-cols-5 gap-1"
      >
        <button
          type="button"
          onClick={() =>
            selectMobileTab(
              hasPerm("view_summary")
                ? "ringkasan"
                : hasPerm("view_owner_report")
                ? "laporan-pemilik"
                : "profil"
            )
          }
          className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center text-[10.5px] font-medium cursor-pointer ${
            activeTab === "ringkasan" || activeTab === "laporan-pemilik"
              ? "bg-brand text-brand-ink font-semibold"
              : "text-muted hover:text-ink"
          }`}
        >
          <LayoutDashboard className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span className="truncate max-w-full px-0.5">
            {hasPerm("view_summary") ? "Ringkasan" : "Laporan"}
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            selectMobileTab(
              hasPerm("view_charts")
                ? "grafik"
                : hasPerm("view_docs_api")
                ? "dokumentasi"
                : "profil"
            )
          }
          className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center text-[10.5px] font-medium cursor-pointer ${
            activeTab === "grafik" || activeTab === "dokumentasi"
              ? "bg-brand text-brand-ink font-semibold"
              : "text-muted hover:text-ink"
          }`}
        >
          {hasPerm("view_charts") ? (
            <LineChart className="w-4 h-4 mb-0.5" aria-hidden="true" />
          ) : (
            <BookOpen className="w-4 h-4 mb-0.5" aria-hidden="true" />
          )}
          <span>{hasPerm("view_charts") ? "Grafik" : "Panduan"}</span>
        </button>

        <button
          type="button"
          onClick={() => selectMobileTab(hasPerm("view_alerts") ? "peringatan" : "profil")}
          className={`relative min-h-[48px] rounded-lg flex flex-col items-center justify-center text-[10.5px] font-medium cursor-pointer ${
            activeTab === "peringatan"
              ? "bg-brand text-brand-ink font-semibold"
              : "text-muted hover:text-ink"
          }`}
        >
          <Bell className="w-4 h-4 mb-0.5" aria-hidden="true" />
          <span>Peringatan</span>
          {alerts.length > 0 && (
            <span className="absolute top-1 right-2 px-1 rounded-full bg-bahaya text-white text-[9px] font-bold leading-tight tnum">
              {alerts.length > 99 ? "99+" : alerts.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            selectMobileTab(
              hasPerm("manage_users")
                ? "manajemen-tenant"
                : hasPerm("control_aerator")
                ? "aerator"
                : hasPerm("view_predictions")
                ? "prediksi"
                : "profil"
            )
          }
          className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center text-[10.5px] font-medium cursor-pointer ${
            activeTab === "manajemen-tenant" || activeTab === "aerator" || activeTab === "prediksi"
              ? "bg-brand text-brand-ink font-semibold"
              : "text-muted hover:text-ink"
          }`}
        >
          {hasPerm("manage_users") ? (
            <Building2 className="w-4 h-4 mb-0.5" aria-hidden="true" />
          ) : hasPerm("control_aerator") ? (
            <Power className="w-4 h-4 mb-0.5" aria-hidden="true" />
          ) : (
            <Cpu className="w-4 h-4 mb-0.5" aria-hidden="true" />
          )}
          <span>
            {hasPerm("manage_users")
              ? "Tenant"
              : hasPerm("control_aerator")
              ? "Aerator"
              : hasPerm("view_predictions")
              ? isAdmin
                ? "Prediksi"
                : "Perkiraan"
              : "Profil"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center text-[10.5px] font-medium cursor-pointer ${
            isMobileMenuOpen
              ? "bg-brand text-brand-ink font-semibold"
              : "text-muted hover:text-ink"
          }`}
        >
          {isMobileMenuOpen ? (
            <X className="w-4 h-4 mb-0.5" aria-hidden="true" />
          ) : (
            <Menu className="w-4 h-4 mb-0.5" aria-hidden="true" />
          )}
          <span>Menu</span>
        </button>
      </nav>

      {/* Aerator Control Modal Dialog */}
      <AeratorControlDialog
        isOpen={isControlModalOpen}
        onClose={() => setIsControlModalOpen(false)}
        currentState={aeratorState}
        isWaterCritical={overall.level === "BAHAYA"}
        criticalReason={
          overall.level === "BAHAYA"
            ? "pH kolam berada di bawah ambang batas aman 6,0"
            : undefined
        }
        targetDeviceLabel={
          activeDeviceCode !== "ALL"
            ? isAdmin
              ? `${activeDeviceCode} (${device.pond_name})`
              : device.pond_name
            : aeratorTargetCode
            ? isAdmin
              ? `${aeratorTargetCode} (${
                  scopedTenantDevices.find((d) => d.device_code === aeratorTargetCode)?.pond_name ||
                  ""
                })`
              : scopedTenantDevices.find((d) => d.device_code === aeratorTargetCode)?.pond_name ||
                ""
            : undefined
        }
        scopedDevices={scopedTenantDevices}
        selectedTargetCode={activeDeviceCode !== "ALL" ? activeDeviceCode : aeratorTargetCode}
        onChangeTargetCode={setAeratorTargetCode}
        onApplyControl={handleApplyControl}
        isAdmin={isAdmin}
      />
    </div>
  );
}
