"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Link2,
  Navigation,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import toast from "react-hot-toast";
import InDriveIcon from "./icons/InDriveIcon";
import { useLanguage } from "@/context/LanguageContext";
import { normalizeExecLang } from "@/lib/executive-i18n";
import {
  INDRIVE_PERF_I18N,
  formatInDriveDate,
  formatInDriveDecimal,
  formatInDriveMoney,
  formatInDriveShortDate,
  formatInDriveSupply,
  getInDriveLocale,
} from "@/lib/indrive-perf-i18n";

interface DailyBreakdownItem {
  dateKey: string;
  trips: number;
  orders: number;
  tenders: number;
  gmvMad: number;
  netGmvMad: number;
  supplyMinutes: number;
  supplyHoursFormatted: string;
  distanceKm: number;
  plateNumber: string | null;
}

interface DriverPerfRow {
  key: string;
  driverName: string;
  phone: string;
  inFleetPhoneAliases?: string[];
  plateNumber: string;
  vehicleModel: string;
  fleetManager: string;
  gocabStatus: string;
  isInactive: boolean;
  trips: number;
  orders: number;
  tenders: number;
  completionRatePct: number;
  tenderConversionPct: number;
  gmvMad: number;
  netGmvMad: number;
  supplyMinutes: number;
  supplyHours: number;
  supplyHoursFormatted: string;
  distanceKm: number;
  activeDays: number;
  avgNetGmvPerTrip: number;
  avgNetGmvPerHour: number;
  avgNetGmvPerKm: number;
  dailyBreakdown: DailyBreakdownItem[];
}

interface DailySeriesPoint {
  dateKey: string;
  trips: number;
  orders: number;
  tenders: number;
  gmvMad: number;
  netGmvMad: number;
  supplyMinutes: number;
  supplyHours: number;
  supplyHoursFormatted: string;
  distanceKm: number;
  activeDrivers: number;
}

interface PerfResponse {
  success: boolean;
  summary: {
    totalTrips: number;
    totalOrders: number;
    totalTenders: number;
    completionRatePct: number;
    tenderConversionPct: number;
    totalGmvMad: number;
    totalNetGmvMad: number;
    totalSupplyMinutes: number;
    totalSupplyHours: number;
    totalSupplyHoursFormatted: string;
    totalDistanceKm: number;
    activeDriversCount: number;
    inactiveDriversCount: number;
    avgNetGmvPerTrip: number;
    avgNetGmvPerHour: number;
    avgNetGmvPerKm: number;
  };
  dailySeries: DailySeriesPoint[];
  drivers: DriverPerfRow[];
  meta: {
    from: string;
    to: string;
    availableDateMin: string | null;
    availableDateMax: string | null;
    totalStoredRows: number;
    lastSyncedAt: string | null;
    m2mConfigured?: boolean;
    scopedManager: string | null;
    managersList: string[];
  };
}

type AuditStatus =
  | "SYNCED_OK"
  | "WRONG_BINDING"
  | "UNBOUND"
  | "MISSING_VEHICLE"
  | "MISSING_DRIVER"
  | "MISSING_BOTH";

interface AuditRow {
  vehicleId: string;
  crmPlate: string;
  crmVin: string | null;
  makeModel: string;
  fleetManager: string;
  crmDriverName: string;
  crmDriverPhone: string;
  status: AuditStatus;
  plateMismatch: boolean;
  vehicleMatchType: "VIN" | "PLATE" | "OLD_PLATE" | null;
  driverMatchType: "PHONE" | "ALIAS" | "NAME" | null;
  matchedVehicleCount?: number;
  inDriveVehicle: { vehicle_id: string; license_plate: string; vin: string | null } | null;
  inDriveDriver: {
    driver_id: string;
    name: string;
    phone_number: string;
    bound_vehicles: { vehicle_id: string; license_plate: string; binding_end_date: string | null }[];
  } | null;
  suggestedInDriveDriver?: {
    driver_id: string;
    name: string;
    phone_number: string;
    bound_plate: string;
  } | null;
}

interface AuditResponse {
  success: boolean;
  fleet: { fleet_id: string; name: string; timezone: string };
  fetchedAt: string;
  stats: {
    totalActiveCrm: number;
    syncedOk: number;
    wrongBinding: number;
    unbound: number;
    missingVehicle: number;
    missingDriver: number;
    missingBoth: number;
    plateMismatches: number;
    inDriveTotalVehicles: number;
    inDriveTotalDrivers: number;
  };
  rows: AuditRow[];
}

type DatePreset = "YESTERDAY" | "7D" | "THIS_WEEK" | "THIS_MONTH" | "30D" | "CUSTOM";
type ChartMetric = "netGmvMad" | "trips" | "tenders" | "supplyHours" | "distanceKm";
type SortField =
  | "driverName"
  | "fleetManager"
  | "trips"
  | "tenders"
  | "netGmvMad"
  | "supplyMinutes"
  | "distanceKm"
  | "avgNetGmvPerHour"
  | "activeDays";

function addDaysUtc(dateKey: string, delta: number): string {
  const dt = new Date(`${dateKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function getPresetRange(preset: Exclude<DatePreset, "CUSTOM">, anchorMax?: string | null): { from: string; to: string } {
  const fallbackYesterday = addDaysUtc(new Date().toISOString().slice(0, 10), -1);
  const to = anchorMax || fallbackYesterday;
  if (preset === "YESTERDAY") {
    return { from: to, to };
  }
  if (preset === "7D") {
    return { from: addDaysUtc(to, -6), to };
  }
  if (preset === "30D") {
    return { from: addDaysUtc(to, -29), to };
  }
  if (preset === "THIS_WEEK") {
    const dt = new Date(`${to}T00:00:00.000Z`);
    const day = dt.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = day === 0 ? 6 : day - 1;
    return { from: addDaysUtc(to, -diffToMon), to };
  }
  // THIS_MONTH
  return { from: `${to.slice(0, 7)}-01`, to };
}

function formatShortDate(dateKey: string): string {
  const [, m, d] = dateKey.split("-");
  return `${d}/${m}`;
}

function formatFrDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-");
  return `${d}/${m}/${y}`;
}

function fmtMoney(val: number): string {
  return Math.round(val).toLocaleString("fr-FR");
}

function getManagerBadgeClass(mgr: string): string {
  const lower = (mgr || "").toLowerCase();
  if (lower.includes("mehdi")) return "bg-amber-50 text-amber-800 border-amber-200";
  if (lower.includes("aziz")) return "bg-blue-50 text-blue-800 border-blue-200";
  if (lower.includes("elkabba") || lower.includes("kabba")) return "bg-purple-50 text-purple-800 border-purple-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export default function InDrivePerfView() {
  const { language, setLanguage } = useLanguage();
  const lang = normalizeExecLang(language);
  const copy = INDRIVE_PERF_I18N[lang];
  const locale = getInDriveLocale(lang);

  const [data, setData] = useState<PerfResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [preset, setPreset] = useState<DatePreset>("7D");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [savedRangeBeforeZoom, setSavedRangeBeforeZoom] = useState<{ from: string; to: string; preset: DatePreset } | null>(null);

  const [selectedManager, setSelectedManager] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ZERO">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("netGmvMad");
  const [sortField, setSortField] = useState<SortField>("netGmvMad");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const [isImporting, setIsImporting] = useState(false);
  const [isSyncingApi, setIsSyncingApi] = useState(false);
  const [activeTab, setActiveTab] = useState<"performance" | "audit">("performance");

  // Live CRM <-> inDrive Audit state
  const [auditData, setAuditData] = useState<AuditResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditFilter, setAuditFilter] = useState<"ALL" | "SYNCED_OK" | "BINDING" | "MISSING_CAR" | "MISSING_DRIVER">("ALL");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditBusyKey, setAuditBusyKey] = useState<string | null>(null);
  const [isBulkSyncing, setIsBulkSyncing] = useState(false);
  const [addDriverModal, setAddDriverModal] = useState<{
    row: AuditRow;
    license: string;
    bindAfter: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const initializedDatesRef = useRef(false);

  const fetchPerf = useCallback(
    async (opts?: { from?: string; to?: string; manager?: string; status?: string; search?: string }) => {
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        const f = opts?.from ?? fromDate;
        const t = opts?.to ?? toDate;
        const mgr = opts?.manager ?? selectedManager;
        const st = opts?.status ?? statusFilter;
        const q = opts?.search ?? searchQuery;
        if (f) params.set("from", f);
        if (t) params.set("to", t);
        if (mgr && mgr !== "ALL") params.set("manager", mgr);
        if (st && st !== "ALL") params.set("status", st);
        if (q.trim()) params.set("search", q.trim());

        const res = await fetch(`/api/indrive-perf?${params.toString()}`, {
          cache: "no-store",
          signal: ctrl.signal,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || copy.loadError);
        setData(json);

        if (!initializedDatesRef.current && json?.meta?.from && json?.meta?.to) {
          initializedDatesRef.current = true;
          setFromDate(json.meta.from);
          setToDate(json.meta.to);
        }
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        setError(err?.message || copy.networkError);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    },
    [fromDate, toDate, selectedManager, statusFilter, searchQuery, copy.loadError, copy.networkError]
  );

  // Initial load & reactive reload when filters change
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPerf();
    }, searchQuery ? 200 : 0);
    return () => clearTimeout(timer);
  }, [fetchPerf, searchQuery]);

  const applyPreset = (nextPreset: Exclude<DatePreset, "CUSTOM">) => {
    const range = getPresetRange(nextPreset, data?.meta?.availableDateMax);
    setSavedRangeBeforeZoom(null);
    setPreset(nextPreset);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const handleBarClick = (dateKey: string) => {
    if (fromDate === dateKey && toDate === dateKey && savedRangeBeforeZoom) {
      setFromDate(savedRangeBeforeZoom.from);
      setToDate(savedRangeBeforeZoom.to);
      setPreset(savedRangeBeforeZoom.preset);
      setSavedRangeBeforeZoom(null);
      return;
    }
    if (!savedRangeBeforeZoom && fromDate !== toDate) {
      setSavedRangeBeforeZoom({ from: fromDate, to: toDate, preset });
    }
    setPreset("CUSTOM");
    setFromDate(dateKey);
    setToDate(dateKey);
  };

  const handleResetZoom = () => {
    if (!savedRangeBeforeZoom) return;
    setFromDate(savedRangeBeforeZoom.from);
    setToDate(savedRangeBeforeZoom.to);
    setPreset(savedRangeBeforeZoom.preset);
    setSavedRangeBeforeZoom(null);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/indrive-perf/import", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.importFailed);
      toast.success(
        copy.importSuccess(json.syncedRecords, json.uniqueDrivers, json.dateMin, json.dateMax)
      );
      await fetchPerf();
    } catch (err: any) {
      toast.error(err?.message || copy.importError);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const fetchAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await fetch("/api/indrive-perf/audit", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.loadError);
      setAuditData(json);
    } catch (err: any) {
      setAuditError(err?.message || copy.networkError);
    } finally {
      setAuditLoading(false);
    }
  }, [copy.loadError, copy.networkError]);

  useEffect(() => {
    if (activeTab === "audit" && !auditData && !auditLoading) {
      fetchAudit();
    }
  }, [activeTab, auditData, auditLoading, fetchAudit]);

  const handleSyncApi = async () => {
    setIsSyncingApi(true);
    try {
      const res = await fetch("/api/indrive-perf/sync-api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: 7 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.syncApiError);
      toast.success(
        copy.syncApiSuccess(
          json.syncedRecords ?? 0,
          json.uniqueDrivers ?? 0,
          json.totalTenders ?? 0,
          json.dateMin || "",
          json.dateMax || ""
        )
      );
      await fetchPerf();
      if (activeTab === "audit") await fetchAudit();
    } catch (err: any) {
      toast.error(err?.message || copy.syncApiError);
    } finally {
      setIsSyncingApi(false);
    }
  };

  const handleAuditPushCar = async (row: AuditRow) => {
    if (!row.crmVin) {
      toast.error(copy.auditMissingVin(row.crmPlate));
      return;
    }
    setAuditBusyKey(row.vehicleId);
    try {
      const res = await fetch("/api/indrive-perf/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_vehicle",
          vehicleId: row.vehicleId,
          license_plate: row.crmPlate,
          vin: row.crmVin,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.auditErrCreateCar);
      toast.success(`${row.crmPlate} → inDrive OK`);
      await fetchAudit();
    } catch (err: any) {
      toast.error(err?.message || copy.auditErrCreateCar);
    } finally {
      setAuditBusyKey(null);
    }
  };

  const handleAuditBind = async (row: AuditRow) => {
    if (!row.inDriveDriver || !row.inDriveVehicle) return;
    setAuditBusyKey(row.vehicleId);
    try {
      const res = await fetch("/api/indrive-perf/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bind",
          driver_id: row.inDriveDriver.driver_id,
          vehicle_id: row.inDriveVehicle.vehicle_id,
          unbindOtherActive: row.status === "WRONG_BINDING",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.auditErrBind);
      toast.success(`${row.crmDriverName} ↔ ${row.inDriveVehicle.license_plate} OK`);
      await fetchAudit();
    } catch (err: any) {
      toast.error(err?.message || copy.auditErrBind);
    } finally {
      setAuditBusyKey(null);
    }
  };

  const handleSubmitAddDriver = async () => {
    if (!addDriverModal) return;
    const lic = addDriverModal.license.trim();
    if (!lic) {
      toast.error(copy.auditModalLicense);
      return;
    }
    setAuditBusyKey(addDriverModal.row.vehicleId);
    try {
      const res = await fetch("/api/indrive-perf/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_driver",
          driverName: addDriverModal.row.crmDriverName,
          phone_number: addDriverModal.row.crmDriverPhone,
          driver_license: lic,
          vehicleIdToBind:
            addDriverModal.bindAfter && addDriverModal.row.inDriveVehicle
              ? addDriverModal.row.inDriveVehicle.vehicle_id
              : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.auditErrAddDriver);
      toast.success(`${addDriverModal.row.crmDriverName} → inDrive OK`);
      setAddDriverModal(null);
      await fetchAudit();
    } catch (err: any) {
      toast.error(err?.message || copy.auditErrAddDriver);
    } finally {
      setAuditBusyKey(null);
    }
  };

  const handleBulkSync = async () => {
    if (!auditData) return;
    const carCandidates = auditData.rows.filter(
      (r) => (r.status === "MISSING_VEHICLE" || r.status === "MISSING_BOTH") && Boolean(r.crmVin)
    );
    const bindCandidates = auditData.rows.filter(
      (r) => r.status === "UNBOUND" || r.status === "WRONG_BINDING"
    );
    if (!carCandidates.length && !bindCandidates.length) return;
    if (!window.confirm(copy.auditBulkConfirm(carCandidates.length, bindCandidates.length))) {
      return;
    }
    setIsBulkSyncing(true);
    try {
      const items = [...carCandidates, ...bindCandidates].map((r) => ({
        plate: r.crmPlate,
        vin: r.crmVin,
        inDriveVehicleId: r.inDriveVehicle?.vehicle_id || null,
        inDriveDriverId: r.inDriveDriver?.driver_id || null,
        status: r.status,
      }));
      const res = await fetch("/api/indrive-perf/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_sync",
          createMissingVehicles: carCandidates.length > 0,
          fixBindings: bindCandidates.length > 0,
          items,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || copy.auditErrBulk);
      const s = json.summary || { ok: 0, skipped: 0, errors: 0 };
      toast.success(copy.auditBulkDone(s.ok, s.skipped, s.errors));
      await fetchAudit();
    } catch (err: any) {
      toast.error(err?.message || copy.auditErrBulk);
    } finally {
      setIsBulkSyncing(false);
    }
  };

  const filteredAuditRows = useMemo(() => {
    const rows = auditData?.rows || [];
    const q = auditSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (auditFilter === "SYNCED_OK" && r.status !== "SYNCED_OK") return false;
      if (auditFilter === "BINDING" && r.status !== "WRONG_BINDING" && r.status !== "UNBOUND") return false;
      if (auditFilter === "MISSING_CAR" && r.status !== "MISSING_VEHICLE" && r.status !== "MISSING_BOTH") return false;
      if (auditFilter === "MISSING_DRIVER" && r.status !== "MISSING_DRIVER" && r.status !== "MISSING_BOTH") return false;
      if (q) {
        const hay = `${r.crmPlate} ${r.crmVin || ""} ${r.crmDriverName} ${r.crmDriverPhone} ${r.fleetManager} ${r.inDriveVehicle?.license_plate || ""} ${r.inDriveDriver?.name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditData?.rows, auditFilter, auditSearch]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      setSortDir(field === "driverName" || field === "fleetManager" ? "asc" : "desc");
    }
  };

  const sortedDrivers = useMemo(() => {
    const list = [...(data?.drivers || [])];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === "driverName") cmp = a.driverName.localeCompare(b.driverName);
      else if (sortField === "fleetManager") cmp = a.fleetManager.localeCompare(b.fleetManager);
      else cmp = (a[sortField] as number) - (b[sortField] as number);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [data?.drivers, sortField, sortDir]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleExportCsv = () => {
    if (!sortedDrivers.length) return;
    const header = copy.csvHeaders;
    const rows = sortedDrivers.map((d) => [
      `"${d.driverName.replace(/"/g, '""')}"`,
      d.phone,
      d.plateNumber,
      `"${d.vehicleModel.replace(/"/g, '""')}"`,
      `"${(d.fleetManager === "Non assigné" ? copy.unassignedManager : d.fleetManager).replace(/"/g, '""')}"`,
      d.gocabStatus,
      d.trips,
      d.orders,
      d.tenders ?? 0,
      d.completionRatePct,
      d.tenderConversionPct ?? 0,
      d.netGmvMad,
      d.gmvMad,
      formatInDriveSupply(d.supplyMinutes, lang),
      d.supplyMinutes,
      d.distanceKm,
      d.avgNetGmvPerHour,
      d.avgNetGmvPerKm,
      d.activeDays,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `indrive-perf_${fromDate}_to_${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const dailySeries = data?.dailySeries || [];
  const maxChartVal = useMemo(() => {
    let m = 0;
    for (const p of dailySeries) {
      if (p[chartMetric] > m) m = p[chartMetric];
    }
    return m || 1;
  }, [dailySeries, chartMetric]);

  const summary = data?.summary;
  const meta = data?.meta;

  const metricConfig: Record<ChartMetric, { label: string; unit: string; color: string; bgActive: string }> = {
    netGmvMad: { label: copy.metrics.netGmvMad, unit: "MAD", color: "bg-emerald-500 hover:bg-emerald-600", bgActive: "bg-emerald-600 text-white" },
    trips: { label: copy.metrics.trips, unit: copy.tripsUnit, color: "bg-indigo-500 hover:bg-indigo-600", bgActive: "bg-indigo-600 text-white" },
    tenders: { label: copy.metrics.tenders, unit: copy.tendersUnit, color: "bg-violet-500 hover:bg-violet-600", bgActive: "bg-violet-600 text-white" },
    supplyHours: { label: copy.metrics.supplyHours, unit: copy.hourUnit, color: "bg-sky-500 hover:bg-sky-600", bgActive: "bg-sky-600 text-white" },
    distanceKm: { label: copy.metrics.distanceKm, unit: copy.kmUnit, color: "bg-amber-500 hover:bg-amber-600", bgActive: "bg-amber-600 text-white" },
  };

  const SortHeader = ({ field, label, align = "right" }: { field: SortField; label: string; align?: "left" | "right" }) => {
    const active = sortField === field;
    return (
      <th
        onClick={() => handleSort(field)}
        className={`px-3.5 py-3 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer select-none whitespace-nowrap transition-colors ${
          align === "left" ? "text-left" : "text-right"
        } ${active ? "text-slate-900 bg-slate-100/80" : "text-slate-500 hover:text-slate-800"}`}
      >
        <span className={`inline-flex items-center gap-1 ${align === "right" ? "justify-end" : ""}`}>
          {label}
          {active ? (
            sortDir === "desc" ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />
          ) : null}
        </span>
      </th>
    );
  };

  return (
    <div className="space-y-5 pb-12">
      {/* === HEADER & INTERACTIVE DATE RANGE CONTROLS === */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <InDriveIcon className="w-10 h-10 shrink-0 rounded-2xl shadow-sm" />
              <div>
                <h1 className="text-xl font-black text-slate-900 tracking-tight">
                  {copy.title}
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  {copy.subtitle}
                </p>
              </div>
            </div>
            {meta && (
              <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200">
                  <Calendar className="w-3 h-3 text-slate-500" />
                  {meta.availableDateMin && meta.availableDateMax
                    ? copy.availableData(
                        formatInDriveDate(meta.availableDateMin, lang),
                        formatInDriveDate(meta.availableDateMax, lang)
                      )
                    : copy.noDataImported}
                </span>
                {meta.lastSyncedAt && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {copy.synced(
                      new Date(meta.lastSyncedAt).toLocaleString(locale, {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    )}
                  </span>
                )}
                {meta.scopedManager && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    {copy.portfolio(meta.scopedManager)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div
              className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5"
              role="group"
              aria-label={copy.languageAria}
            >
              {(["fr", "en", "ru"] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLanguage(lng)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase transition-all cursor-pointer ${
                    lang === lng
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {lng.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSyncApi}
              disabled={isSyncingApi || meta?.m2mConfigured === false}
              title={meta?.m2mConfigured === false ? copy.syncApiNotConfigured : copy.syncApi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Zap className={`w-3.5 h-3.5 ${isSyncingApi ? "animate-pulse" : ""}`} />
              {isSyncingApi ? copy.syncingApi : copy.syncApi}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {isImporting ? copy.importing : copy.importInFleet}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!sortedDrivers.length}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold disabled:opacity-50 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {copy.csv}
            </button>
            <button
              type="button"
              onClick={() => fetchPerf()}
              disabled={loading}
              className="p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 transition cursor-pointer"
              title={copy.refresh}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-emerald-600" : ""}`} />
            </button>
          </div>
        </div>

        {/* Tab Switcher: Performance vs Live Audit */}
        <div className="flex items-center gap-2 pt-3 border-t border-slate-100 flex-wrap">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveTab("performance")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === "performance"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              {copy.tabPerformance}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("audit")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === "audit"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {copy.tabAudit}
              {auditData && auditData.stats.totalActiveCrm - auditData.stats.syncedOk > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    activeTab === "audit"
                      ? "bg-white/20 text-white"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {auditData.stats.totalActiveCrm - auditData.stats.syncedOk}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Date Range Picker & Quick Presets */}
        {activeTab === "performance" && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: "YESTERDAY", label: copy.presets.YESTERDAY },
                { id: "7D", label: copy.presets["7D"] },
                { id: "THIS_WEEK", label: copy.presets.THIS_WEEK },
                { id: "THIS_MONTH", label: copy.presets.THIS_MONTH },
                { id: "30D", label: copy.presets["30D"] },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  preset === p.id
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <span>{copy.from}</span>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  setPreset("CUSTOM");
                  setSavedRangeBeforeZoom(null);
                  setFromDate(e.target.value);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <span>{copy.to}</span>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setPreset("CUSTOM");
                  setSavedRangeBeforeZoom(null);
                  setToDate(e.target.value);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            {savedRangeBeforeZoom && (
              <button
                type="button"
                onClick={handleResetZoom}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
              >
                <X className="w-3 h-3" />
                {copy.resetZoom}
              </button>
            )}
          </div>
        </div>
        )}
      </div>

      {activeTab === "audit" ? (
        <div className="space-y-4">
          {auditError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs font-semibold">
              {auditError}
            </div>
          )}

          {/* Audit Summary Filter Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { id: "ALL" as const, label: copy.auditTotal, value: auditData?.stats.totalActiveCrm ?? 0, tone: "text-slate-900 bg-white border-slate-200" },
              { id: "SYNCED_OK" as const, label: copy.auditSynced, value: auditData?.stats.syncedOk ?? 0, tone: "text-emerald-700 bg-emerald-50/70 border-emerald-200" },
              { id: "BINDING" as const, label: copy.auditBindingIssues, value: (auditData?.stats.wrongBinding ?? 0) + (auditData?.stats.unbound ?? 0), tone: "text-amber-800 bg-amber-50/70 border-amber-200" },
              { id: "MISSING_CAR" as const, label: copy.auditMissingCars, value: (auditData?.stats.missingVehicle ?? 0) + (auditData?.stats.missingBoth ?? 0), tone: "text-rose-700 bg-rose-50/70 border-rose-200" },
              { id: "MISSING_DRIVER" as const, label: copy.auditMissingDrivers, value: (auditData?.stats.missingDriver ?? 0) + (auditData?.stats.missingBoth ?? 0), tone: "text-violet-700 bg-violet-50/70 border-violet-200" },
            ].map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setAuditFilter(card.id)}
                className={`text-left rounded-2xl border p-4 transition cursor-pointer ${card.tone} ${
                  auditFilter === card.id ? "ring-2 ring-slate-900/80 shadow-sm" : "hover:shadow-xs"
                }`}
              >
                <div className="text-[11px] font-bold opacity-80">{card.label}</div>
                <div className="text-2xl font-black tabular-nums mt-1">{card.value}</div>
              </button>
            ))}
          </div>

          {/* Audit Toolbar */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-black text-slate-900">{copy.auditTitle}</div>
              <div className="text-[11px] text-slate-500 font-medium">
                {copy.auditSubtitle}
                {auditData && (
                  <span className="ml-2 font-mono text-slate-600">
                    ({auditData.fleet.name} · {auditData.stats.inDriveTotalVehicles} cars / {auditData.stats.inDriveTotalDrivers} drivers)
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleBulkSync}
                disabled={
                  isBulkSyncing ||
                  !auditData ||
                  !auditData.rows.some(
                    (r) =>
                      r.status === "UNBOUND" ||
                      r.status === "WRONG_BINDING" ||
                      ((r.status === "MISSING_VEHICLE" || r.status === "MISSING_BOTH") && Boolean(r.crmVin))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                {isBulkSyncing ? copy.auditBulkRunning : copy.auditBulkBtn}
              </button>
              <button
                type="button"
                onClick={fetchAudit}
                disabled={auditLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? "animate-spin text-emerald-600" : ""}`} />
                {copy.auditRefresh}
              </button>
            </div>
          </div>

          {/* Audit Table */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">{copy.auditColCrm}</th>
                    <th className="px-4 py-3 text-left">{copy.colManager}</th>
                    <th className="px-4 py-3 text-left">{copy.auditColInDriveCar}</th>
                    <th className="px-4 py-3 text-left">{copy.auditColInDriveDriver}</th>
                    <th className="px-4 py-3 text-left">{copy.auditColStatus}</th>
                    <th className="px-4 py-3 text-right">{copy.auditColAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLoading && !auditData ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-slate-500 font-semibold">
                        {copy.auditLoading}
                      </td>
                    </tr>
                  ) : filteredAuditRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-slate-400 font-semibold">
                        {copy.auditNoRows}
                      </td>
                    </tr>
                  ) : (
                    filteredAuditRows.map((row) => {
                      const busy = auditBusyKey === row.vehicleId;
                      const badgeCls =
                        row.status === "SYNCED_OK"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : row.status === "WRONG_BINDING" || row.status === "UNBOUND"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : row.status === "MISSING_DRIVER"
                          ? "bg-violet-50 text-violet-700 border-violet-200"
                          : "bg-rose-50 text-rose-700 border-rose-200";
                      return (
                        <tr key={row.vehicleId} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-black text-slate-900">{row.crmDriverName}</div>
                            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 mt-0.5 flex-wrap">
                              <span>{row.crmDriverPhone || "—"}</span>
                              <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                                {row.crmPlate}
                              </span>
                              {row.crmVin && <span className="text-slate-400">VIN: {row.crmVin}</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${getManagerBadgeClass(row.fleetManager)}`}>
                              {row.fleetManager}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px]">
                            {row.inDriveVehicle ? (
                              <div className="space-y-0.5">
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>{row.inDriveVehicle.license_plate}</span>
                                  {row.vehicleMatchType && (
                                    <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">
                                      {row.vehicleMatchType}
                                    </span>
                                  )}
                                </div>
                                {row.plateMismatch && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
                                    <AlertTriangle className="w-2.5 h-2.5" />
                                    {copy.auditPlateMismatch}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-rose-500 font-semibold">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[11px]">
                            {row.inDriveDriver ? (
                              <div className="space-y-0.5">
                                <div className="font-bold text-slate-900">{row.inDriveDriver.name}</div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  {row.inDriveDriver.phone_number}
                                  {row.driverMatchType === "ALIAS" && (
                                    <span className="ml-1 px-1 rounded bg-lime-100 text-slate-800 font-bold">alias</span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-600 font-mono">
                                  {row.inDriveDriver.bound_vehicles.length > 0
                                    ? copy.auditBoundTo(row.inDriveDriver.bound_vehicles.map((b) => b.license_plate).join(", "))
                                    : copy.auditNoBinding}
                                </div>
                              </div>
                            ) : row.suggestedInDriveDriver ? (
                              <div className="space-y-0.5">
                                <span className="text-violet-600 font-semibold">—</span>
                                <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 inline-block">
                                  {copy.auditSuggestedLabel}: {row.suggestedInDriveDriver.name} ({row.suggestedInDriveDriver.phone_number})
                                </div>
                              </div>
                            ) : (
                              <span className="text-violet-500 font-semibold">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${badgeCls}`}>
                              {row.status === "SYNCED_OK" && <CheckCircle2 className="w-3 h-3" />}
                              {copy.auditStatusLabels[row.status]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {row.status === "SYNCED_OK" ? (
                              <span className="text-[11px] font-bold text-emerald-600">{copy.auditAllGood}</span>
                            ) : row.status === "MISSING_VEHICLE" ? (
                              <button
                                type="button"
                                disabled={busy || !row.crmVin}
                                onClick={() => handleAuditPushCar(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Car className="w-3 h-3" />
                                {copy.auditPushCar}
                              </button>
                            ) : row.status === "UNBOUND" || row.status === "WRONG_BINDING" ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAuditBind(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Link2 className="w-3 h-3" />
                                {row.status === "WRONG_BINDING" ? copy.auditRebind : copy.auditBind}
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                {row.status === "MISSING_BOTH" && row.crmVin && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleAuditPushCar(row)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    <Car className="w-3 h-3" />
                                    {copy.auditPushCar}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy || !row.crmDriverPhone}
                                  title={!row.crmDriverPhone ? copy.auditNoPhoneTitle : copy.auditAddDriver}
                                  onClick={() =>
                                    setAddDriverModal({
                                      row,
                                      license: "",
                                      bindAfter: Boolean(row.inDriveVehicle),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  <UserPlus className="w-3 h-3" />
                                  {copy.auditAddDriver}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Driver License Modal */}
          {addDriverModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-slate-900">{copy.auditModalTitle}</h3>
                  <button
                    type="button"
                    onClick={() => setAddDriverModal(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <div><span className="font-bold text-slate-500">{copy.auditModalName} :</span> <span className="font-black text-slate-900">{addDriverModal.row.crmDriverName}</span></div>
                    <div><span className="font-bold text-slate-500">{copy.auditModalPhone} :</span> <span className="font-mono font-bold text-slate-900">{addDriverModal.row.crmDriverPhone}</span></div>
                    <div><span className="font-bold text-slate-500">{copy.auditPlateLabel} :</span> <span className="font-mono font-bold text-amber-800">{addDriverModal.row.crmPlate}</span></div>
                  </div>
                  <label className="block space-y-1">
                    <span className="font-bold text-slate-700">{copy.auditModalLicense}</span>
                    <input
                      type="text"
                      value={addDriverModal.license}
                      onChange={(e) => setAddDriverModal({ ...addDriverModal, license: e.target.value })}
                      placeholder={copy.auditModalLicensePlaceholder}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                  {addDriverModal.row.inDriveVehicle && (
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addDriverModal.bindAfter}
                        onChange={(e) => setAddDriverModal({ ...addDriverModal, bindAfter: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      <span>{copy.auditModalBindCheck} ({addDriverModal.row.inDriveVehicle.license_plate})</span>
                    </label>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAddDriverModal(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    {copy.auditModalCancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitAddDriver}
                    disabled={auditBusyKey === addDriverModal.row.vehicleId || !addDriverModal.license.trim()}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                  >
                    {auditBusyKey === addDriverModal.row.vehicleId ? copy.auditModalSubmitting : copy.auditModalSubmit}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
      <>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* === 4 PRIMARY KPI BENTO CARDS === */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              {copy.tripsTitle}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums">
            {(summary?.totalTrips ?? 0).toLocaleString(locale)}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold flex-wrap gap-1">
            <span>
              {(summary?.totalOrders ?? 0).toLocaleString(locale)} {copy.orders}
              {(summary?.totalTenders ?? 0) > 0 && (
                <> · {(summary?.totalTenders ?? 0).toLocaleString(locale)} {copy.tendersUnit}</>
              )}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
              {formatInDriveDecimal(summary?.completionRatePct ?? 0, 1, lang)}% {copy.completed}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              {copy.netGmvTitle}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-emerald-700 tabular-nums">
            {formatInDriveMoney(summary?.totalNetGmvMad ?? 0, lang)}{" "}
            <span className="text-base font-extrabold text-emerald-600">MAD</span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{copy.gross} {formatInDriveMoney(summary?.totalGmvMad ?? 0, lang)} MAD</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">
              {formatInDriveDecimal(summary?.avgNetGmvPerTrip ?? 0, 1, lang)} {copy.madPerTrip}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              {copy.supplyHoursTitle}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums">
            {formatInDriveSupply(summary?.totalSupplyMinutes ?? 0, lang)}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{summary?.activeDriversCount ?? 0} {copy.active}</span>
            <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 font-bold">
              {formatInDriveDecimal(summary?.avgNetGmvPerHour ?? 0, 1, lang)} {copy.madPerHour}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              {copy.distanceTitle}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Navigation className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums">
            {formatInDriveDecimal(summary?.totalDistanceKm ?? 0, 1, lang)}{" "}
            <span className="text-base font-extrabold text-slate-500">{copy.kmUnit}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{summary?.inactiveDriversCount ?? 0} {copy.zeroActivity}</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold">
              {formatInDriveDecimal(summary?.avgNetGmvPerKm ?? 0, 2, lang)} {copy.madPerKm}
            </span>
          </div>
        </div>
      </div>

      {/* === INTERACTIVE DAILY TREND CHART === */}
      {dailySeries.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                {copy.dailyTrendPrefix} {metricConfig[chartMetric].label}
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">
                {copy.dailyTrendHint}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(Object.keys(metricConfig) as ChartMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMetric(m)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                    chartMetric === m
                      ? metricConfig[m].bgActive
                      : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                  }`}
                >
                  {metricConfig[m].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end gap-1.5 h-44 pt-4 overflow-x-auto pb-1">
            {dailySeries.map((pt) => {
              const rawVal = pt[chartMetric];
              const pct = maxChartVal > 0 ? Math.max(rawVal > 0 ? 4 : 1, (rawVal / maxChartVal) * 100) : 1;
              const isSelectedSingleDay = fromDate === pt.dateKey && toDate === pt.dateKey;
              return (
                <button
                  key={pt.dateKey}
                  type="button"
                  onClick={() => handleBarClick(pt.dateKey)}
                  title={`${formatInDriveDate(pt.dateKey, lang)} · ${pt.trips} ${copy.tripsUnit} · ${pt.tenders ?? 0} ${copy.tendersUnit} · ${formatInDriveMoney(pt.netGmvMad, lang)} MAD · ${formatInDriveSupply(pt.supplyMinutes, lang)} · ${formatInDriveDecimal(pt.distanceKm, 1, lang)} ${copy.kmUnit} · ${pt.activeDrivers} ${copy.driversUnit}`}
                  className="flex-1 min-w-[26px] h-full flex flex-col items-center justify-end gap-1 group cursor-pointer"
                >
                  <span className="text-[9px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums whitespace-nowrap">
                    {chartMetric === "netGmvMad"
                      ? formatInDriveMoney(rawVal, lang)
                      : chartMetric === "supplyHours"
                      ? `${formatInDriveDecimal(rawVal, 1, lang)}${copy.hourUnit}`
                      : chartMetric === "distanceKm"
                      ? Math.round(rawVal).toLocaleString(locale)
                      : rawVal.toLocaleString(locale)}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-t-lg transition-all ${
                        rawVal === 0
                          ? "bg-slate-100"
                          : isSelectedSingleDay
                          ? "bg-slate-900 ring-2 ring-emerald-400"
                          : metricConfig[chartMetric].color
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[9px] font-bold tabular-nums ${
                      isSelectedSingleDay ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    {formatInDriveShortDate(pt.dateKey, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* === FILTER BAR === */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                statusFilter === "ALL" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {copy.all} ({(summary?.activeDriversCount ?? 0) + (summary?.inactiveDriversCount ?? 0)})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("ACTIVE")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                statusFilter === "ACTIVE" ? "bg-emerald-600 text-white shadow-2xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {copy.activeFilter} ({summary?.activeDriversCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("ZERO")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                statusFilter === "ZERO" ? "bg-rose-600 text-white shadow-2xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {copy.zeroFilter} ({summary?.inactiveDriversCount ?? 0})
            </button>
          </div>
        </div>

        {!meta?.scopedManager && (meta?.managersList?.length || 0) > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <button
              type="button"
              onClick={() => setSelectedManager("ALL")}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                selectedManager === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white hover:bg-slate-50 text-slate-600 border-slate-200"
              }`}
            >
              {copy.allManagers}
            </button>
            {meta!.managersList.map((mgr) => (
              <button
                key={mgr}
                type="button"
                onClick={() => setSelectedManager(mgr)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                  selectedManager === mgr
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white hover:bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                {mgr}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* === SORTABLE DRIVER PERFORMANCE TABLE === */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="w-8 px-2" />
                <SortHeader field="driverName" label={copy.colDriverVehicle} align="left" />
                <SortHeader field="fleetManager" label={copy.colManager} align="left" />
                <SortHeader field="trips" label={copy.colTrips} />
                <SortHeader field="tenders" label={copy.colTenders} />
                <SortHeader field="netGmvMad" label={copy.colNetGmv} />
                <SortHeader field="supplyMinutes" label={copy.colSupplyHours} />
                <SortHeader field="distanceKm" label={copy.colDistance} />
                <SortHeader field="avgNetGmvPerHour" label={copy.colMadPerHour} />
                <SortHeader field="activeDays" label={copy.colActiveDays} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={10} className="px-4 py-4">
                      <div className="h-4 bg-slate-100 rounded-lg w-full" />
                    </td>
                  </tr>
                ))
              ) : sortedDrivers.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center text-slate-400 font-semibold">
                    {meta?.totalStoredRows === 0 ? copy.emptyNoData : copy.emptyFiltered}
                  </td>
                </tr>
              ) : (
                sortedDrivers.map((d) => {
                  const isExpanded = expandedKeys.has(d.key);
                  return (
                    <React.Fragment key={d.key}>
                      <tr
                        onClick={() => toggleExpand(d.key)}
                        className={`cursor-pointer transition-colors ${
                          d.isInactive
                            ? "bg-rose-50/30 hover:bg-rose-50/60"
                            : "hover:bg-slate-50/90"
                        }`}
                      >
                        <td className="px-2 py-3 text-center text-slate-400">
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 mx-auto" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 mx-auto" />
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                d.isInactive ? "bg-rose-500" : "bg-emerald-500"
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="font-black text-slate-900 truncate">
                                {d.driverName}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono mt-0.5 flex-wrap">
                                <span>{d.phone || "—"}</span>
                                {d.inFleetPhoneAliases && d.inFleetPhoneAliases.length > 0 && (
                                  <span
                                    title={copy.inFleetAliasTitle}
                                    className="inline-flex items-center px-1.5 py-0.2 rounded bg-lime-100 text-slate-900 border border-lime-300 font-bold"
                                  >
                                    inFleet: {d.inFleetPhoneAliases.join(", ")}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                                  <Car className="w-2.5 h-2.5" />
                                  {d.plateNumber}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${getManagerBadgeClass(
                              d.fleetManager
                            )}`}
                          >
                            {d.fleetManager === "Non assigné" ? copy.unassignedManager : d.fleetManager}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-right tabular-nums">
                          <div className={`font-black ${d.trips === 0 ? "text-rose-600" : "text-slate-900"}`}>
                            {d.trips.toLocaleString(locale)}
                          </div>
                          {d.orders > 0 && (
                            <div className="text-[10px] text-slate-400">
                              {d.orders.toLocaleString(locale)} {copy.ordersShort} · {formatInDriveDecimal(d.completionRatePct, 1, lang)}%
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right tabular-nums">
                          <div className="font-bold text-violet-700">
                            {(d.tenders ?? 0).toLocaleString(locale)}
                          </div>
                          {(d.tenders ?? 0) > 0 && (
                            <div className="text-[10px] text-slate-400">
                              {formatInDriveDecimal(d.tenderConversionPct ?? 0, 1, lang)}%
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right tabular-nums">
                          <span className={`font-black ${d.netGmvMad === 0 ? "text-slate-400" : "text-emerald-700"}`}>
                            {formatInDriveMoney(d.netGmvMad, lang)}
                          </span>
                          {d.gmvMad > 0 && (
                            <div className="text-[10px] text-slate-400">
                              {copy.grossShort} {formatInDriveMoney(d.gmvMad, lang)}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatInDriveSupply(d.supplyMinutes, lang)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatInDriveDecimal(d.distanceKm, 1, lang)} {copy.kmUnit}
                        </td>
                        <td className="px-3.5 py-3 text-right tabular-nums font-bold text-sky-700 whitespace-nowrap">
                          {d.avgNetGmvPerHour > 0 ? formatInDriveDecimal(d.avgNetGmvPerHour, 1, lang) : "—"}
                        </td>
                        <td className="px-3.5 py-3 text-right tabular-nums">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              d.activeDays === 0
                                ? "bg-rose-100 text-rose-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {d.activeDays} {copy.dayUnit}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={10} className="px-6 py-3">
                            {d.dailyBreakdown.length === 0 ? (
                              <div className="text-xs text-rose-600 font-semibold py-2">
                                {copy.noActivityRange(
                                  formatInDriveDate(fromDate, lang),
                                  formatInDriveDate(toDate, lang)
                                )}
                              </div>
                            ) : (
                              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                                <table className="w-full text-[11px]">
                                  <thead className="bg-slate-100/80 text-slate-500 uppercase text-[10px] font-bold">
                                    <tr>
                                      <th className="px-3 py-2 text-left">{copy.subDate}</th>
                                      <th className="px-3 py-2 text-left">{copy.subInDrivePlate}</th>
                                      <th className="px-3 py-2 text-right">{copy.subTrips}</th>
                                      <th className="px-3 py-2 text-right">{copy.subOrders}</th>
                                      <th className="px-3 py-2 text-right">{copy.subTenders}</th>
                                      <th className="px-3 py-2 text-right">{copy.subNetGmv}</th>
                                      <th className="px-3 py-2 text-right">{copy.subGrossGmv}</th>
                                      <th className="px-3 py-2 text-right">{copy.subSupplyHours}</th>
                                      <th className="px-3 py-2 text-right">{copy.subDistance}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {d.dailyBreakdown.map((day) => (
                                      <tr key={`${d.key}-${day.dateKey}`}>
                                        <td className="px-3 py-1.5 font-mono font-bold text-slate-700">
                                          {formatInDriveDate(day.dateKey, lang)}
                                        </td>
                                        <td className="px-3 py-1.5 font-mono text-slate-500">
                                          {day.plateNumber || "—"}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-bold tabular-nums">
                                          {day.trips.toLocaleString(locale)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right text-slate-500 tabular-nums">
                                          {day.orders.toLocaleString(locale)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right text-violet-700 font-semibold tabular-nums">
                                          {(day.tenders ?? 0).toLocaleString(locale)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-bold text-emerald-700 tabular-nums">
                                          {formatInDriveMoney(day.netGmvMad, lang)} MAD
                                        </td>
                                        <td className="px-3 py-1.5 text-right text-slate-500 tabular-nums">
                                          {formatInDriveMoney(day.gmvMad, lang)} MAD
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                                          {formatInDriveSupply(day.supplyMinutes, lang)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                                          {formatInDriveDecimal(day.distanceKm, 1, lang)} {copy.kmUnit}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
