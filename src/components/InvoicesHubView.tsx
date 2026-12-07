"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import {
  Receipt,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  Download,
  Upload,
  Car,
  X,
  Pencil,
  Trash2,
  ArrowUpRight,
  RefreshCw,
  Printer,
  Check,
} from "lucide-react";
import { useLiveSync } from "@/context/LiveSyncContext";
import { downloadBonDeCommandePdf } from "@/lib/bonDeCommandeCatalog";
import {
  INVOICE_CATEGORIES,
  INVOICE_CATEGORY_MAP,
  INVOICE_PAYMENT_METHODS,
  INVOICE_SOURCE_LABELS,
  isInvoiceValidator,
  type InvoicePaymentMethod,
} from "@/lib/invoice-constants";
import VehicleInvoiceDrawer, {
  type InvoiceRecord,
  type VehicleInvoiceSummary,
} from "./VehicleInvoiceDrawer";

interface CategoryStat {
  key: string;
  label: string;
  shortLabel: string;
  icon: string;
  accentHex: string;
  count: number;
  total_mad: number;
  paid_mad: number;
  unpaid_mad: number;
  share_pct: number;
}

interface MonthlyPoint {
  month: string;
  label: string;
  total_mad: number;
  paid_mad: number;
  unpaid_mad: number;
  count: number;
  uploaders: string[];
}

interface DashboardSummary {
  total_count: number;
  paid_count: number;
  unpaid_count: number;
  rejected_count: number;
  overdue_count: number;
  total_mad: number;
  paid_mad: number;
  unpaid_mad: number;
  overdue_mad: number;
  avg_validation_days: number;
  by_category: CategoryStat[];
  monthly_trend: MonthlyPoint[];
}

type WorkspaceTab = "ALL" | "UNPAID" | "PAID" | "VEHICLES";

function formatMad(val: number): string {
  return new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 2 }).format(val || 0) + " MAD";
}

function formatCompactMad(val: number): string {
  if (val >= 1000) {
    return `${(val / 1000).toFixed(1).replace(".0", "")}k DH`;
  }
  return `${Math.round(val)} DH`;
}

export default function InvoicesHubView() {
  const { data: session } = useSession() || {};
  const userRole = (session?.user as any)?.role || "";
  const canValidate = isInvoiceValidator(userRole);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [vehiclesSummary, setVehiclesSummary] = useState<VehicleInvoiceSummary[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters & Workspace State
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("UNPAID");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [vehicleFilter, setVehicleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Master-Detail Selected Invoice & Multi-Select State
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [paymentMethodChoice, setPaymentMethodChoice] = useState<InvoicePaymentMethod>("VIREMENT");
  const [isMutating, setIsMutating] = useState(false);

  // Inline Price Editor
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [editPriceValue, setEditPriceValue] = useState("");
  const [editSupplierValue, setEditSupplierValue] = useState("");
  const [editCategoryValue, setEditCategoryValue] = useState("");

  // Inline Late File Attachment & Lightbox Refs
  const lateFileInputRef = useRef<HTMLInputElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const [downloadingBcPdf, setDownloadingBcPdf] = useState(false);

  // Fleet Upload Grid Filters (Tab 4)
  const [fleetSearch, setFleetSearch] = useState("");
  const [fleetStatusChip, setFleetStatusChip] = useState<"ALL" | "ACTIVE" | "GARAGE" | "WITH_UNPAID">("ALL");

  // Drawer & Lightbox State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerVehicle, setDrawerVehicle] = useState<VehicleInvoiceSummary | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(null);

  const fetchInvoices = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/invoices?${params.toString()}`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (!silent) toast.error(err.error || "Erreur chargement facturation");
        return;
      }
      const data = await res.json();
      setInvoices(data.invoices || []);
      setVehiclesSummary(data.by_vehicle_summary || []);
      setDashboard(data.dashboard || null);
    } catch (e) {
      if (!silent) toast.error("Erreur réseau lors du chargement des factures");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    fetchInvoices(false);
  }, [fetchInvoices]);

  const { notifyMutation } = useLiveSync("collections", () => {
    fetchInvoices(true);
  });

  // Filtered invoices for Tabs 1-3
  const filteredQueue = useMemo(() => {
    return invoices.filter((inv) => {
      if (activeTab === "UNPAID" && inv.payment_status !== "UNPAID") return false;
      if (activeTab === "PAID" && inv.payment_status !== "PAID") return false;
      if (categoryFilter !== "ALL" && inv.category !== categoryFilter) return false;
      if (vehicleFilter !== "ALL" && inv.vehicle_id !== vehicleFilter && inv.plate_number !== vehicleFilter) return false;
      if (statusFilter !== "ALL" && inv.payment_status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          inv.invoice_number,
          inv.plate_number,
          inv.driver_name || "",
          inv.supplier_name || "",
          inv.description || "",
          inv.uploaded_by || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, activeTab, categoryFilter, vehicleFilter, statusFilter, searchQuery]);

  // Keep valid selection in Master-Detail view
  const selectedInvoice = useMemo(() => {
    if (filteredQueue.length === 0) return null;
    return filteredQueue.find((i) => i.id === selectedInvoiceId) || filteredQueue[0];
  }, [filteredQueue, selectedInvoiceId]);

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => invoices.some((inv) => inv.id === id)));
  }, [invoices]);

  const selectedInvoices = useMemo(
    () => invoices.filter((inv) => selectedIds.includes(inv.id)),
    [invoices, selectedIds]
  );

  const selectedTotalMad = useMemo(
    () => selectedInvoices.reduce((sum, inv) => sum + (Number(inv.amount_mad) || 0), 0),
    [selectedInvoices]
  );

  const selectedUnpaidIds = useMemo(
    () => selectedInvoices.filter((inv) => inv.payment_status !== "PAID").map((inv) => inv.id),
    [selectedInvoices]
  );

  const allVisibleSelected =
    filteredQueue.length > 0 && filteredQueue.every((inv) => selectedIds.includes(inv.id));
  const someVisibleSelected = filteredQueue.some((inv) => selectedIds.includes(inv.id));

  const toggleSelectInvoice = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredQueue.map((inv) => inv.id);
    setSelectedIds((prev) => {
      if (allVisibleSelected) {
        return prev.filter((id) => !visibleIds.includes(id));
      }
      return Array.from(new Set([...prev, ...visibleIds]));
    });
  };

  useEffect(() => {
    setIsEditingPrice(false);
    if (selectedInvoice) {
      setEditPriceValue(String(selectedInvoice.amount_mad ?? 0));
      setEditSupplierValue(selectedInvoice.supplier_name || "");
      setEditCategoryValue(selectedInvoice.category);
    }
  }, [selectedInvoice?.id]);

  // Filtered vehicles for Tab 4 (Agent Fleet Upload Deck)
  const filteredVehiclesDeck = useMemo(() => {
    return vehiclesSummary.filter((v) => {
      if (fleetStatusChip === "ACTIVE" && v.status !== "Actif") return false;
      if (
        fleetStatusChip === "GARAGE" &&
        !["In garage", "Accident", "impounded", "police_immobilization"].includes(v.status)
      ) {
        return false;
      }
      if (fleetStatusChip === "WITH_UNPAID" && v.unpaid_count === 0) return false;

      if (fleetSearch.trim()) {
        const q = fleetSearch.trim().toLowerCase();
        const hay = `${v.plate_number} ${v.make_model} ${v.assigned_driver_name || ""} ${v.hub_city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vehiclesSummary, fleetStatusChip, fleetSearch]);

  const activeFiltersCount = [
    categoryFilter !== "ALL",
    vehicleFilter !== "ALL",
    statusFilter !== "ALL",
    Boolean(dateFrom),
    Boolean(dateTo),
    Boolean(searchQuery.trim()),
  ].filter(Boolean).length;

  const resetFilters = () => {
    setCategoryFilter("ALL");
    setVehicleFilter("ALL");
    setStatusFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setSearchQuery("");
  };

  // Validate / Update Status
  const handleValidateStatus = async (
    inv: InvoiceRecord,
    nextStatus: "PAID" | "UNPAID" | "REJECTED",
    method: InvoicePaymentMethod = paymentMethodChoice
  ) => {
    let rejection_reason: string | undefined;
    if (nextStatus === "REJECTED") {
      const promptReason = window.prompt("Motif du rejet de la facture :", "Pièce justificative incomplète ou doublon");
      if (promptReason === null) return;
      rejection_reason = promptReason.trim() || "Rejetée";
    }

    setIsMutating(true);
    try {
      const res = await fetch(`/api/invoices/${inv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          payment_status: nextStatus,
          payment_method: nextStatus === "PAID" ? method : inv.payment_method,
          rejection_reason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Erreur lors de la validation");
        return;
      }
      toast.success(
        nextStatus === "PAID"
          ? `Facture #${inv.invoice_number} validée comme Payée`
          : nextStatus === "REJECTED"
          ? `Facture #${inv.invoice_number} rejetée`
          : `Facture #${inv.invoice_number} repassée en Non payée`
      );
      notifyMutation("collections");
      await fetchInvoices(true);
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setIsMutating(false);
    }
  };

  // Bulk Mark Selected Invoices as Paid
  const handleBulkMarkPaid = async () => {
    if (selectedUnpaidIds.length === 0) return;
    setIsMutating(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ids: selectedUnpaidIds,
          payment_status: "PAID",
          payment_method: paymentMethodChoice,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Erreur lors de la validation groupée");
        return;
      }
      toast.success(
        `${data.updated_count} facture(s) marquée(s) payée(s) (${formatMad(data.total_mad)})`
      );
      setSelectedIds([]);
      notifyMutation("collections");
      await fetchInvoices(true);
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setIsMutating(false);
    }
  };

  // Save inline price / supplier / category edit
  const handleSaveDetails = async () => {
    if (!selectedInvoice) return;
    const price = parseFloat(editPriceValue || "0");
    if (Number.isNaN(price) || price < 0) {
      toast.error("Prix invalide");
      return;
    }
    setIsMutating(true);
    try {
      const res = await fetch(`/api/invoices/${selectedInvoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          amount_mad: price,
          supplier_name: editSupplierValue.trim() || null,
          category: editCategoryValue,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Erreur mise à jour");
        return;
      }
      toast.success("Montant et détails mis à jour");
      setIsEditingPrice(false);
      notifyMutation("collections");
      await fetchInvoices(true);
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setIsMutating(false);
    }
  };

  // Attach file directly on an existing invoice (e.g., VehicleExpense rows missing scan)
  const handleLateFileUpload = (file: File) => {
    if (!selectedInvoice) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Fichier trop volumineux (max 8 Mo)");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      setIsMutating(true);
      try {
        const res = await fetch(`/api/invoices/${selectedInvoice.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            file_data: reader.result,
            file_name: file.name,
            file_type: file.type || "application/pdf",
            file_size: file.size,
          }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          toast.error(d.error || "Erreur ajout justificatif");
          return;
        }
        toast.success("Justificatif attaché à la facture");
        notifyMutation("collections");
        await fetchInvoices(true);
      } finally {
        setIsMutating(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleArchiveInvoice = async (inv: InvoiceRecord) => {
    if (!window.confirm(`Archiver la facture #${inv.invoice_number} (${inv.plate_number}) ?`)) return;
    setIsMutating(true);
    try {
      const res = await fetch(`/api/invoices/${inv.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Suppression refusée");
        return;
      }
      toast.success("Facture archivée");
      notifyMutation("collections");
      await fetchInvoices(true);
    } finally {
      setIsMutating(false);
    }
  };

  const handleDownloadBcPdf = async (inv: InvoiceRecord) => {
    setDownloadingBcPdf(true);
    try {
      const res = await fetch(`/api/invoices/${inv.id}/file?format=json`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.bon_de_commande) {
        toast.error(data?.error || "Impossible de générer le PDF du Bon de Commande");
        return;
      }
      await downloadBonDeCommandePdf(data.bon_de_commande);
      toast.success("PDF du Bon de Commande téléchargé !");
    } catch {
      toast.error("Erreur lors du téléchargement du Bon de Commande");
    } finally {
      setDownloadingBcPdf(false);
    }
  };

  // Top 3 categories for Image 2 segmented 3-tone pill
  const topThreeCats = useMemo(() => {
    const list = (dashboard?.by_category || []).filter((c) => c.count > 0 || c.total_mad > 0);
    return list.slice(0, 3);
  }, [dashboard]);

  // Stepped cards (Image 1 motif)
  const steppedCategories = useMemo(() => {
    return (dashboard?.by_category || []).slice(0, 5);
  }, [dashboard]);

  // Monthly Sparkline SVG coordinates (Image 2 motif)
  const sparklineCoords = useMemo(() => {
    const pts = dashboard?.monthly_trend || [];
    if (pts.length === 0) return { path: "", peakIndex: -1, coords: [] as { x: number; y: number; pt: MonthlyPoint }[] };
    const maxVal = Math.max(...pts.map((p) => p.total_mad), 1);
    const width = 320;
    const height = 74;
    const coords = pts.map((pt, idx) => {
      const x = pts.length === 1 ? width / 2 : 16 + (idx / (pts.length - 1)) * (width - 32);
      const y = height - 14 - (pt.total_mad / maxVal) * (height - 26);
      return { x, y, pt };
    });
    const path = coords.map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
    let peakIndex = 0;
    pts.forEach((p, idx) => {
      if (p.total_mad >= pts[peakIndex].total_mad) peakIndex = idx;
    });
    return { path, peakIndex, coords };
  }, [dashboard]);

  return (
    <div className="min-h-[82vh] bg-[#0F1115] text-white rounded-[30px] p-5 md:p-7 shadow-2xl border border-white/10 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#A3F024] text-[#0F1115] flex items-center justify-center shadow-lg shadow-[#A3F024]/25">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
              Facturation & Dépenses Flotte
            </h1>
            <p className="text-xs text-slate-400">
              Centralisation des factures uploadées, sinistres Assurance, garage, lavage & validation des paiements
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchInvoices(true)}
            className="p-2.5 rounded-full bg-[#181C24] hover:bg-[#232936] border border-white/10 text-slate-300 transition cursor-pointer"
            title="Actualiser"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#A3F024]" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerVehicle(null);
              setDrawerOpen(true);
            }}
            className="px-4 py-2.5 rounded-full bg-[#A3F024] hover:bg-[#b5f83f] text-[#0F1115] text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-lg shadow-[#A3F024]/20"
          >
            <Plus className="w-4 h-4" />
            <span>Uploader une facture</span>
          </button>
        </div>
      </div>

      {/* HERO BENTO ROW (Image 1 + Image 2 inspired) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT HERO PANEL (7 cols): Overdue/Unpaid, Total Billed, Avg Validation Days + Monthly Progress Timeline */}
        <div className="xl:col-span-7 bg-[#181C24] border border-white/10 rounded-[26px] p-5 md:p-6 flex flex-col justify-between gap-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <div className="text-xs text-slate-400">Non payées / À valider</div>
              <div className="text-2xl md:text-3xl font-semibold text-white tabular-nums mt-1">
                {formatMad(dashboard?.unpaid_mad || 0)}
              </div>
              <div className="text-[11px] text-amber-300 mt-1 tabular-nums">
                {dashboard?.unpaid_count || 0} facture{(dashboard?.unpaid_count || 0) > 1 ? "s" : ""} en attente
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400">Total facturé (global)</div>
              <div className="text-2xl md:text-3xl font-semibold text-white tabular-nums mt-1">
                {formatMad(dashboard?.total_mad || 0)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                {dashboard?.total_count || 0} documents indexés
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400">Délai moyen validation</div>
              <div className="text-2xl md:text-3xl font-semibold text-[#A3F024] tabular-nums mt-1">
                {dashboard?.avg_validation_days ?? 0} <span className="text-base font-normal text-slate-300">jours</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                {dashboard?.overdue_count || 0} échues (&gt; 30j)
              </div>
            </div>
          </div>

          {/* Monthly Spend Timeline (Image 1 progress bars + uploader initials chips) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-2 border-t border-white/10">
            {(dashboard?.monthly_trend || []).slice(-4).map((m) => {
              const paidRatio = m.total_mad > 0 ? Math.round((m.paid_mad / m.total_mad) * 100) : m.count > 0 ? 100 : 0;
              return (
                <div key={m.month} className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-200 capitalize">{m.label}</span>
                    <span className="text-slate-400 tabular-nums">{formatCompactMad(m.total_mad)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#A3F024] transition-all duration-500"
                      style={{ width: `${Math.max(paidRatio, m.count > 0 ? 12 : 0)}%` }}
                    />
                  </div>
                  <div className="flex items-center -space-x-1.5">
                    {m.uploaders.slice(0, 4).map((u) => (
                      <div
                        key={u}
                        title={u}
                        className="w-6 h-6 rounded-full bg-[#242B38] border border-[#0F1115] text-[9px] font-bold text-slate-200 flex items-center justify-center"
                      >
                        {u.slice(0, 2).toUpperCase()}
                      </div>
                    ))}
                    <span className="pl-2.5 text-[10px] text-slate-400 tabular-nums">
                      {m.count} fac.
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT HERO PANEL (5 cols): Paid Total + 3-Tone Share Bar + Stepped Category Cards */}
        <div className="xl:col-span-5 bg-[#181C24] border border-white/10 rounded-[26px] p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Total payé & validé</span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-[#A3F024]">
                  {dashboard?.paid_count || 0} validées
                </span>
              </div>
              <div className="text-2xl md:text-3xl font-semibold text-white tabular-nums mt-1">
                {formatMad(dashboard?.paid_mad || 0)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("VEHICLES")}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#A3F024] hover:text-[#0F1115] text-white flex items-center justify-center transition cursor-pointer shrink-0"
              title="Ouvrir le Parc Véhicules pour uploader"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Tone Top Categories Split Pill (Image 2 motif: Obsidian | White | Acid-Lime) */}
          {topThreeCats.length > 0 && (
            <div className="grid grid-cols-3 gap-1.5 bg-[#0F1115] p-1 rounded-full border border-white/10">
              {topThreeCats.map((cat, idx) => {
                const pillStyle =
                  idx === 2
                    ? "bg-[#A3F024] text-[#0F1115]"
                    : idx === 1
                    ? "bg-white text-[#0F1115]"
                    : "bg-[#222834] text-white";
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) => (prev === cat.key ? "ALL" : cat.key))
                    }
                    className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center justify-between gap-1 transition cursor-pointer ${pillStyle}`}
                  >
                    <span className="truncate">{cat.shortLabel}</span>
                    <sup className="text-[9px] font-extrabold opacity-80">{cat.share_pct}%</sup>
                  </button>
                );
              })}
            </div>
          )}

          {/* Stepped Category Cards (Image 1 Visa/Stripe/PayPal motif) */}
          <div className="grid grid-cols-5 gap-2 items-end pt-1 min-h-[108px]">
            {steppedCategories.map((cat, idx) => {
              const isSelected =
                categoryFilter === cat.key || (categoryFilter === "ALL" && idx === 1);
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === cat.key ? "ALL" : cat.key))
                  }
                  className={`rounded-2xl p-2.5 text-left transition-all flex flex-col justify-between cursor-pointer border ${
                    isSelected
                      ? "h-[104px] bg-[#A3F024] text-[#0F1115] border-[#A3F024] shadow-lg shadow-[#A3F024]/20"
                      : "h-[86px] bg-[#222733] hover:bg-[#2A303E] text-white border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold opacity-80">
                    <span>{cat.icon}</span>
                    <span className="tabular-nums">{cat.count}</span>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold truncate tabular-nums">
                      {formatCompactMad(cat.total_mad)}
                    </div>
                    <div className="text-[10px] opacity-80 truncate">{cat.shortLabel}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECONDARY TELEMETRY ROW (Image 2: Hatched Sparkline + All 9 Billing Category Bars) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Hatched Cost Trend Sparkline */}
        <div className="lg:col-span-5 bg-white/[0.04] backdrop-blur-md border border-white/10 rounded-[22px] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-slate-300">Évolution mensuelle des factures</span>
            {sparklineCoords.peakIndex >= 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#A3F024] text-[#0F1115] text-[10px] font-bold tabular-nums">
                Pic: {formatCompactMad(sparklineCoords.coords[sparklineCoords.peakIndex].pt.total_mad)}
              </span>
            )}
          </div>
          <svg viewBox="0 0 320 82" className="w-full h-20 overflow-visible">
            <defs>
              <pattern id="gocabHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
              </pattern>
            </defs>
            {sparklineCoords.coords.length > 1 && (
              <path
                d={`${sparklineCoords.path} L ${sparklineCoords.coords[sparklineCoords.coords.length - 1].x} 72 L ${sparklineCoords.coords[0].x} 72 Z`}
                fill="url(#gocabHatch)"
              />
            )}
            {sparklineCoords.path && (
              <path
                d={sparklineCoords.path}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            )}
            {sparklineCoords.coords.map((c, idx) => (
              <g key={c.pt.month}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={idx === sparklineCoords.peakIndex ? 4.5 : 3}
                  fill={idx === sparklineCoords.peakIndex ? "#A3F024" : "#FFFFFF"}
                />
                <text x={c.x} y={80} textAnchor="middle" fill="#94A3B8" fontSize="9">
                  {c.pt.label}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* All 9 Categories Breakdown Chips & Equalizer */}
        <div className="lg:col-span-7 bg-white/[0.04] backdrop-blur-md border border-white/10 rounded-[22px] p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              Répartition complète par type de facturation (cliquez pour filtrer)
            </span>
            {categoryFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className="text-[11px] font-semibold text-[#A3F024] hover:underline cursor-pointer"
              >
                Tout afficher
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
            {INVOICE_CATEGORIES.map((def) => {
              const stat = dashboard?.by_category.find((c) => c.key === def.key);
              const isSelected = categoryFilter === def.key;
              return (
                <button
                  key={def.key}
                  type="button"
                  onClick={() => setCategoryFilter((prev) => (prev === def.key ? "ALL" : def.key))}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    isSelected
                      ? "bg-[#A3F024] text-[#0F1115] border-[#A3F024]"
                      : "bg-[#181C24] hover:bg-[#222834] text-white border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span>{def.icon}</span>
                    <span className="text-[10px] font-bold tabular-nums opacity-75">
                      {stat?.count || 0}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold tabular-nums mt-1 truncate">
                    {formatCompactMad(stat?.total_mad || 0)}
                  </div>
                  <div className="text-[10px] opacity-75 truncate">{def.shortLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* DARK PILL FILTER BAR (Image 1 motif) */}
      <div className="dark flex flex-wrap items-center gap-2.5">
        <div className="px-3.5 py-2 rounded-full bg-[#181C24] border border-white/10 text-xs font-semibold text-slate-300 flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#A3F024]" />
          <span>Filtres actifs</span>
          <span className="w-5 h-5 rounded-full bg-white text-[#0F1115] text-[10px] font-extrabold flex items-center justify-center">
            {activeFiltersCount}
          </span>
        </div>

        <select
          value={vehicleFilter}
          onChange={(e) => setVehicleFilter(e.target.value)}
          className="px-3.5 py-2 rounded-full bg-[#181C24] border border-white/10 text-xs !text-white focus:outline-none focus:border-[#A3F024]"
          style={{ color: "#FFFFFF" }}
        >
          <option value="ALL">Tous les véhicules ({vehiclesSummary.length})</option>
          {vehiclesSummary.map((v) => (
            <option key={v.id} value={v.id}>
              {v.plate_number} · {v.make_model}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 rounded-full bg-[#181C24] border border-white/10 text-xs !text-white focus:outline-none focus:border-[#A3F024]"
          style={{ color: "#FFFFFF" }}
        >
          <option value="ALL">Tous les types</option>
          {INVOICE_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.icon} {c.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-full bg-[#181C24] border border-white/10 text-xs !text-white focus:outline-none focus:border-[#A3F024]"
          style={{ color: "#FFFFFF" }}
        >
          <option value="ALL">Tous les statuts</option>
          <option value="UNPAID">Non payées</option>
          <option value="PAID">Payées & Validées</option>
          <option value="REJECTED">Rejetées</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-1.5 rounded-full bg-[#181C24] border border-white/10 text-xs !text-white focus:outline-none focus:border-[#A3F024]"
          style={{ color: "#FFFFFF", colorScheme: "dark" }}
          title="Date début"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-3 py-1.5 rounded-full bg-[#181C24] border border-white/10 text-xs !text-white focus:outline-none focus:border-[#A3F024]"
          style={{ color: "#FFFFFF", colorScheme: "dark" }}
          title="Date fin"
        />

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher N° facture, matricule, garage, chauffeur..."
            className="w-full pl-9 pr-4 py-2 rounded-full bg-[#181C24] border border-white/10 text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
            style={{ color: "#FFFFFF" }}
          />
        </div>

        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
          >
            Réinitialiser
          </button>
        )}
      </div>

      {/* FLOATING SEGMENTED TABS (Image 1 motif overlapping the lower workspace) */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-full bg-[#181C24] border border-white/15 shadow-xl">
          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              activeTab === "ALL"
                ? "bg-[#A3F024] text-[#0F1115]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Toutes les factures ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("UNPAID")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "UNPAID"
                ? "bg-[#A3F024] text-[#0F1115]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <span>Non payées</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                activeTab === "UNPAID"
                  ? "bg-[#0F1115] text-[#A3F024]"
                  : "bg-white/10 text-white"
              }`}
            >
              {dashboard?.unpaid_count ?? invoices.filter((i) => i.payment_status === "UNPAID").length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("PAID")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              activeTab === "PAID"
                ? "bg-[#A3F024] text-[#0F1115]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Payées & Validées ({dashboard?.paid_count ?? invoices.filter((i) => i.payment_status === "PAID").length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("VEHICLES")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "VEHICLES"
                ? "bg-[#A3F024] text-[#0F1115]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>Parc Véhicules — Uploader ({vehiclesSummary.length})</span>
          </button>
        </div>
      </div>

      {/* LOWER WORKSPACE CONTENT */}
      {isLoading ? (
        <div className="bg-white/5 border border-white/10 rounded-[26px] p-12 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#A3F024]/30 border-t-[#A3F024] animate-spin" />
          <p className="text-xs text-slate-400">Chargement de la facturation GoCab...</p>
        </div>
      ) : activeTab === "VEHICLES" ? (
        /* TAB 4: AGENT FLEET UPLOAD GRID (Image 2 Dark Card Deck with Acid-Lime Radial Rings) */
        <div className="dark bg-[#151821] border border-white/10 rounded-[28px] p-5 md:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">
                Cliquez sur un véhicule pour uploader une facture et saisir le prix
              </h2>
              <p className="text-xs text-slate-400">
                Vue complète des {vehiclesSummary.length} véhicules du parc — ajout direct de justificatif & montant
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "ALL", label: "Tous" },
                  { id: "ACTIVE", label: "Actifs" },
                  { id: "GARAGE", label: "Garage / Accident" },
                  { id: "WITH_UNPAID", label: "Avec impayées" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFleetStatusChip(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    fleetStatusChip === chip.id
                      ? "bg-[#A3F024] text-[#0F1115]"
                      : "bg-[#0F1115] text-slate-300 border border-white/10 hover:border-white/25"
                  }`}
                >
                  {chip.label}
                </button>
              ))}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fleetSearch}
                  onChange={(e) => setFleetSearch(e.target.value)}
                  placeholder="Immatriculation / chauffeur..."
                  className="pl-8 pr-3 py-1.5 rounded-full bg-[#0F1115] border border-white/10 text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
                  style={{ color: "#FFFFFF" }}
                />
              </div>

              <span className="text-xs font-bold text-slate-400 tabular-nums ml-1">
                {String(filteredVehiclesDeck.length).padStart(2, "0")} / {vehiclesSummary.length}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredVehiclesDeck.map((v) => {
              const r = 22;
              const circ = 2 * Math.PI * r;
              const pct = v.invoice_count === 0 ? 0 : v.paid_pct;
              const dashOffset = circ - (pct / 100) * circ;

              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setDrawerVehicle(v);
                    setDrawerOpen(true);
                  }}
                  className="group text-left bg-[#0F1115] hover:bg-[#181D27] border border-white/10 hover:border-[#A3F024]/60 rounded-[24px] p-4.5 transition flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="min-w-0 space-y-2.5 flex-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-white/5 group-hover:bg-[#A3F024]/15 text-slate-200 group-hover:text-[#A3F024] flex items-center justify-center shrink-0 transition">
                        <Car className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{v.plate_number}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {v.make_model} · {v.hub_city}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold text-slate-300">
                        {v.status}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold text-slate-200 tabular-nums">
                        {formatMad(v.total_mad)}
                      </span>
                      {v.unpaid_count > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-400/15 text-amber-300 text-[10px] font-bold tabular-nums">
                          {v.unpaid_count} à payer
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-400 truncate">
                      {v.assigned_driver_name
                        ? `Chauffeur : ${v.assigned_driver_name}`
                        : "Aucun chauffeur assigné"}{" "}
                      · <span className="text-[#A3F024] font-semibold">Cliquer pour uploader +</span>
                    </div>
                  </div>

                  {/* Acid-Lime Radial Ring (Image 2 motif) */}
                  <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                    <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4.5" />
                      <circle
                        cx="28"
                        cy="28"
                        r={r}
                        fill="none"
                        stroke={v.invoice_count === 0 ? "rgba(255,255,255,0.18)" : "#A3F024"}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={dashOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
                      <span className="text-xs font-extrabold text-white tabular-nums">
                        {v.invoice_count > 0 ? `${pct}%` : "0"}
                      </span>
                      <span className="text-[8px] text-slate-400">
                        {v.invoice_count > 0 ? "payées" : "fac."}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* TABS 1–3: CRISP WHITE MASTER-DETAIL SHEET + EMBEDDED OBSIDIAN INSPECTOR CARD (Image 1) */
        <div className="bg-white text-[#0F1115] rounded-[28px] p-4 md:p-6 shadow-xl space-y-4">
          {selectedInvoices.length > 0 && (
            <div className="dark bg-[#14171D] text-white rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-white/10 shadow-lg">
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-bold text-white tabular-nums">
                  {selectedInvoices.length} facture{selectedInvoices.length > 1 ? "s" : ""} sélectionnée{selectedInvoices.length > 1 ? "s" : ""}
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs text-slate-400">Total sélectionné :</span>
                  <span className="text-base md:text-lg font-extrabold text-[#A3F024] tabular-nums">
                    {formatMad(selectedTotalMad)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Tout désélectionner
                </button>
              </div>

              {canValidate && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={paymentMethodChoice}
                    onChange={(e) => setPaymentMethodChoice(e.target.value as InvoicePaymentMethod)}
                    className="px-3 py-1.5 rounded-full bg-[#1D222C] !text-white border border-white/15 text-xs focus:outline-none focus:border-[#A3F024]"
                  >
                    {INVOICE_PAYMENT_METHODS.map((pm) => (
                      <option key={pm.key} value={pm.key}>
                        {pm.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isMutating || selectedUnpaidIds.length === 0}
                    onClick={handleBulkMarkPaid}
                    className="px-4 py-1.5 rounded-full bg-[#A3F024] hover:bg-[#b5f83f] text-[#0F1115] text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {selectedUnpaidIds.length > 0
                      ? `Marquer payées (${selectedUnpaidIds.length})`
                      : "Déjà payées"}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left White Queue (5 cols) */}
          <div className="lg:col-span-5 flex flex-col max-h-[600px]">
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {filteredQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
                    title={allVisibleSelected ? "Tout désélectionner" : "Tout sélectionner"}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border transition ${
                        allVisibleSelected
                          ? "bg-[#A3F024] border-[#8AD613] text-[#0F1115]"
                          : someVisibleSelected
                          ? "bg-[#A3F024]/30 border-[#8AD613] text-[#0F1115]"
                          : "bg-white border-slate-300"
                      }`}
                    >
                      {(allVisibleSelected || someVisibleSelected) && (
                        <Check className="w-3 h-3 stroke-[3]" />
                      )}
                    </span>
                    <span>Tout</span>
                  </button>
                )}
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {activeTab === "UNPAID"
                    ? "Factures à valider / non payées"
                    : activeTab === "PAID"
                    ? "Factures payées & validées"
                    : "Toutes les factures CRM"}
                </h2>
              </div>
              <span className="text-xs font-semibold text-slate-400 tabular-nums shrink-0">
                {filteredQueue.length} résultat{filteredQueue.length > 1 ? "s" : ""}
              </span>
            </div>

            {filteredQueue.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center gap-3">
                <Receipt className="w-8 h-8 text-slate-300" />
                <p className="text-xs text-slate-500">Aucune facture ne correspond à ces filtres.</p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerVehicle(null);
                    setDrawerOpen(true);
                  }}
                  className="px-4 py-2 rounded-full bg-[#0F1115] text-[#A3F024] text-xs font-bold cursor-pointer"
                >
                  + Uploader une facture
                </button>
              </div>
            ) : (
              <div className="overflow-y-auto pr-1 space-y-1.5">
                {filteredQueue.map((inv) => {
                  const isActive = selectedInvoice?.id === inv.id;
                  const isChecked = selectedIds.includes(inv.id);
                  const cat = INVOICE_CATEGORY_MAP[inv.category];
                  return (
                    <div
                      key={inv.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedInvoiceId(inv.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedInvoiceId(inv.id);
                        }
                      }}
                      className={`w-full px-3.5 py-3 rounded-2xl transition flex items-center justify-between gap-2.5 text-left cursor-pointer ${
                        isActive
                          ? "bg-[#14171D] text-white shadow-lg"
                          : "bg-transparent hover:bg-slate-100 text-slate-900"
                      } ${isChecked ? "ring-1 ring-[#A3F024]" : ""}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          aria-label={`Sélectionner facture ${inv.invoice_number}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectInvoice(inv.id);
                          }}
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition cursor-pointer ${
                            isChecked
                              ? "bg-[#A3F024] border-[#8AD613] text-[#0F1115]"
                              : isActive
                              ? "bg-white/5 border-white/30 hover:border-[#A3F024]"
                              : "bg-white border-slate-300 hover:border-slate-500"
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-sm shrink-0 ${
                            isActive ? "bg-white/10" : "bg-slate-100"
                          }`}
                        >
                          {cat?.icon || "🧾"}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            #{inv.invoice_number} · {inv.plate_number}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              isActive ? "text-slate-400" : "text-slate-500"
                            }`}
                          >
                            {new Date(inv.invoice_date).toLocaleDateString("fr-FR")} · {cat?.shortLabel || inv.category}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            inv.payment_status === "PAID"
                              ? isActive
                                ? "bg-[#A3F024] text-[#0F1115]"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : inv.payment_status === "REJECTED"
                              ? "bg-rose-100 text-rose-700"
                              : isActive
                              ? "bg-white text-[#0F1115]"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {inv.payment_status === "PAID"
                            ? "Payée"
                            : inv.payment_status === "REJECTED"
                            ? "Rejetée"
                            : "Non payée"}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums">
                          {formatMad(inv.amount_mad)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Embedded Obsidian Invoice Detail & Validation Card (7 cols) */}
          <div className="dark lg:col-span-7 bg-[#14171D] text-white rounded-[24px] p-5 md:p-6 flex flex-col justify-between gap-5">
            {!selectedInvoice ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center gap-2 text-slate-400 text-xs">
                Sélectionnez une facture à gauche pour consulter la pièce justificative, ajuster son montant ou valider son paiement.
              </div>
            ) : (
              <>
                {/* Top Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] text-slate-400">Détails Facture</div>
                    <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                      <span className="text-xl md:text-2xl font-bold tracking-tight">
                        #{selectedInvoice.invoice_number}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          selectedInvoice.payment_status === "PAID"
                            ? "bg-[#A3F024] text-[#0F1115]"
                            : selectedInvoice.payment_status === "REJECTED"
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-white/15 text-amber-300"
                        }`}
                      >
                        {selectedInvoice.payment_status === "PAID"
                          ? "Payée & Validée"
                          : selectedInvoice.payment_status === "REJECTED"
                          ? "Rejetée"
                          : "Non payée"}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] text-slate-300">
                        {INVOICE_SOURCE_LABELS[selectedInvoice.source_type] || selectedInvoice.source_type}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-400">Véhicule</div>
                      <div className="font-bold text-white mt-0.5">
                        {selectedInvoice.plate_number}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {selectedInvoice.vehicle?.make_model || "Flotte GoCab"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Fournisseur / Upload</div>
                      <div className="font-bold text-white mt-0.5">
                        {selectedInvoice.supplier_name || "Prestataire Flotte"}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Par {selectedInvoice.uploaded_by || "Agent GoCab"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 Modular Tiles (Image 1 motif: Category | Price | Attachment) + optional Inline Edit */}
                {isEditingPrice ? (
                  <div className="bg-[#1D222C] border border-[#A3F024]/40 rounded-2xl p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">Montant TTC (MAD)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={editPriceValue}
                          onChange={(e) => setEditPriceValue(e.target.value)}
                          className="w-full px-3 py-2 bg-[#0F1115] border border-white/15 rounded-xl text-sm font-bold !text-white tabular-nums placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
                          style={{ color: "#FFFFFF" }}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">Type</label>
                        <select
                          value={editCategoryValue}
                          onChange={(e) => setEditCategoryValue(e.target.value)}
                          className="w-full px-3 py-2 bg-[#0F1115] border border-white/15 rounded-xl text-xs !text-white focus:outline-none focus:border-[#A3F024]"
                          style={{ color: "#FFFFFF" }}
                        >
                          {INVOICE_CATEGORIES.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.icon} {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-300 mb-1">Fournisseur / Garage</label>
                        <input
                          type="text"
                          value={editSupplierValue}
                          onChange={(e) => setEditSupplierValue(e.target.value)}
                          placeholder="Nom du garage ou fournisseur..."
                          className="w-full px-3 py-2 bg-[#0F1115] border border-white/15 rounded-xl text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
                          style={{ color: "#FFFFFF" }}
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingPrice(false)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 text-xs text-slate-300 cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={handleSaveDetails}
                        className="px-4 py-1.5 rounded-xl bg-[#A3F024] text-[#0F1115] text-xs font-bold cursor-pointer"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Tile 1: Category */}
                    <div className="bg-[#1C2029] border border-white/10 rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Type facturation</span>
                        <span>{INVOICE_CATEGORY_MAP[selectedInvoice.category]?.icon || "🧾"}</span>
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {INVOICE_CATEGORY_MAP[selectedInvoice.category]?.label || selectedInvoice.category}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {selectedInvoice.driver_name || selectedInvoice.vehicle?.assigned_driver_name || "Parc GoCab"}
                        </div>
                      </div>
                    </div>

                    {/* Tile 2: Amount + Edit Button */}
                    <div className="bg-[#1C2029] border border-white/10 rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Montant TTC</span>
                        <button
                          type="button"
                          onClick={() => setIsEditingPrice(true)}
                          className="p-1 rounded-lg bg-white/5 hover:bg-[#A3F024]/20 text-slate-300 hover:text-[#A3F024] transition cursor-pointer"
                          title="Modifier prix / fournisseur"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div>
                        <div className="text-lg font-extrabold text-[#A3F024] tabular-nums">
                          {formatMad(selectedInvoice.amount_mad)}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {selectedInvoice.description || "Facture opérationnelle"}
                        </div>
                      </div>
                    </div>

                    {/* Tile 3: File Attachment Preview / Upload */}
                    <div className="bg-[#1C2029] border border-white/10 rounded-2xl p-4 flex flex-col justify-between min-h-[104px]">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Pièce justificative</span>
                        <input
                          ref={lateFileInputRef}
                          type="file"
                          accept="application/pdf,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleLateFileUpload(f);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => lateFileInputRef.current?.click()}
                          className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 transition cursor-pointer"
                          title={selectedInvoice.file_url ? "Remplacer le fichier" : "Joindre un fichier"}
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {selectedInvoice.file_url ? (
                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                            {selectedInvoice.file_type?.includes("html") && (
                              <span
                                className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold shrink-0"
                                title="Bon de Commande officiel"
                              >
                                BC
                              </span>
                            )}
                            <span className="truncate">
                              {selectedInvoice.file_name || "facture.pdf"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewInvoice(selectedInvoice)}
                              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#A3F024] hover:text-[#0F1115] text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Voir
                            </button>
                            {selectedInvoice.file_type?.includes("html") ? (
                              <button
                                type="button"
                                disabled={downloadingBcPdf}
                                onClick={() => handleDownloadBcPdf(selectedInvoice)}
                                className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer disabled:opacity-50"
                                title="Télécharger en PDF"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <a
                                href={selectedInvoice.file_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                                title="Télécharger"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => lateFileInputRef.current?.click()}
                          className="py-1.5 px-3 rounded-xl border border-dashed border-white/20 hover:border-[#A3F024] text-[11px] font-semibold text-slate-300 hover:text-[#A3F024] transition cursor-pointer"
                        >
                          + Joindre PDF / Photo
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Validation Metadata + Footer Action Bar */}
                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-5">
                    <div>
                      <div className="text-[11px] text-slate-400">Total TTC</div>
                      <div className="text-base font-bold text-white tabular-nums">
                        {formatMad(selectedInvoice.amount_mad)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Statut Validation</div>
                      <div className="text-xs font-semibold text-slate-200 mt-0.5">
                        {selectedInvoice.payment_status === "PAID"
                          ? `Validée par ${selectedInvoice.validated_by || "Finance"} (${
                              selectedInvoice.payment_method || "VIREMENT"
                            })`
                          : selectedInvoice.payment_status === "REJECTED"
                          ? `Rejetée : ${selectedInvoice.rejection_reason || "-"}`
                          : "En attente de validation"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => handleArchiveInvoice(selectedInvoice)}
                      className="p-2.5 rounded-full bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer"
                      title="Archiver cette facture"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {canValidate ? (
                      <>
                        {selectedInvoice.payment_status !== "PAID" && (
                          <>
                            <select
                              value={paymentMethodChoice}
                              onChange={(e) =>
                                setPaymentMethodChoice(e.target.value as InvoicePaymentMethod)
                              }
                              className="px-3 py-2 rounded-full bg-[#1D222C] border border-white/15 text-xs text-white focus:outline-none focus:border-[#A3F024]"
                            >
                              {INVOICE_PAYMENT_METHODS.map((pm) => (
                                <option key={pm.key} value={pm.key}>
                                  {pm.label}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleValidateStatus(selectedInvoice, "REJECTED")}
                              className="px-3.5 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold transition cursor-pointer"
                            >
                              Rejeter
                            </button>

                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleValidateStatus(selectedInvoice, "PAID")}
                              className="px-5 py-2.5 rounded-full bg-[#A3F024] hover:bg-[#b5f83f] text-[#0F1115] text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer shadow-lg shadow-[#A3F024]/25"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Valider comme Payée</span>
                            </button>
                          </>
                        )}

                        {selectedInvoice.payment_status === "PAID" && (
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => handleValidateStatus(selectedInvoice, "UNPAID")}
                            className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
                          >
                            Repasser en Non payée
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="px-3.5 py-2 rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-slate-300">
                        Validation réservée Direction / Finance
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          </div>
        </div>
      )}

      {/* Vehicle Invoice Upload Drawer */}
      <VehicleInvoiceDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        selectedVehicle={drawerVehicle}
        allVehicles={vehiclesSummary}
        vehicleInvoices={invoices}
        userRole={userRole}
        onSuccess={() => {
          notifyMutation("collections");
          fetchInvoices(true);
        }}
        onPreviewFile={(inv) => setPreviewInvoice(inv)}
        onQuickValidate={async (inv, nextStatus, method) => {
          await handleValidateStatus(inv, nextStatus, method);
        }}
      />

      {/* Document Lightbox Preview Modal */}
      {previewInvoice && previewInvoice.file_url && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewInvoice(null)}
        >
          <div
            className="w-full max-w-4xl h-[85vh] bg-[#14171D] border border-white/15 rounded-3xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white">
                  #{previewInvoice.invoice_number} · {previewInvoice.plate_number}
                </div>
                <div className="text-[11px] text-slate-400">
                  {previewInvoice.file_name} · {formatMad(previewInvoice.amount_mad)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewInvoice.file_type?.includes("html") ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          previewIframeRef.current?.contentWindow?.focus();
                          previewIframeRef.current?.contentWindow?.print();
                        } catch {
                          window.open(previewInvoice.file_url || "", "_blank", "noopener,noreferrer");
                        }
                      }}
                      className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Imprimer
                    </button>
                    <button
                      type="button"
                      disabled={downloadingBcPdf}
                      onClick={() => handleDownloadBcPdf(previewInvoice)}
                      className="px-3 py-1.5 rounded-full bg-[#A3F024] text-[#0F1115] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingBcPdf ? "Génération..." : "Télécharger PDF"}
                    </button>
                  </>
                ) : (
                  <a
                    href={previewInvoice.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-full bg-[#A3F024] text-[#0F1115] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Télécharger
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#0F1115] flex items-center justify-center overflow-auto p-3">
              {previewInvoice.file_type?.includes("pdf") ||
              previewInvoice.file_type?.includes("html") ||
              previewInvoice.file_name?.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  ref={previewIframeRef}
                  src={previewInvoice.file_url}
                  title={previewInvoice.file_name || "Facture PDF"}
                  className="w-full h-full rounded-xl bg-white"
                />
              ) : (
                <img
                  src={previewInvoice.file_url}
                  alt={previewInvoice.file_name || "Facture"}
                  className="max-w-full max-h-full object-contain rounded-xl"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
