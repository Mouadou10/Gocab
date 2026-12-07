"use client";

import React, { useEffect, useState, useRef } from "react";
import toast from "react-hot-toast";
import {
  X,
  Upload,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  XCircle,
  Car,
  Search,
  Eye,
  Plus,
  Trash2,
} from "lucide-react";
import {
  INVOICE_CATEGORIES,
  INVOICE_CATEGORY_MAP,
  INVOICE_PAYMENT_METHODS,
  isInvoiceValidator,
  type InvoiceCategoryKey,
  type InvoicePaymentMethod,
} from "@/lib/invoice-constants";

export interface InvoiceRecord {
  id: string;
  invoice_number: string;
  vehicle_id: string | null;
  plate_number: string;
  driver_name: string | null;
  category: string;
  supplier_name: string | null;
  description: string | null;
  amount_mad: number;
  invoice_date: string;
  due_date: string | null;
  payment_status: "UNPAID" | "PAID" | "REJECTED";
  payment_method: string | null;
  paid_at: string | null;
  validated_by: string | null;
  validated_at: string | null;
  rejection_reason: string | null;
  uploaded_by: string | null;
  uploaded_by_role: string | null;
  file_name: string | null;
  file_type: string | null;
  file_size: number | null;
  has_file: boolean;
  file_url: string | null;
  source_type: string;
  is_bon_de_commande?: boolean;
  vehicle?: {
    id: string;
    plate_number: string;
    make_model: string;
    status: string;
    hub_city: string;
    assigned_driver_name: string | null;
    assigned_collector?: string | null;
  } | null;
}

export interface VehicleInvoiceSummary {
  id: string;
  plate_number: string;
  make_model: string;
  status: string;
  hub_city: string;
  assigned_driver_name: string | null;
  assigned_collector: string | null;
  invoice_count: number;
  paid_count: number;
  unpaid_count: number;
  total_mad: number;
  paid_mad: number;
  unpaid_mad: number;
  paid_pct: number;
}

interface VehicleInvoiceDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedVehicle: VehicleInvoiceSummary | null;
  allVehicles: VehicleInvoiceSummary[];
  vehicleInvoices: InvoiceRecord[];
  userRole: string;
  onSuccess: (createdInvoice?: InvoiceRecord) => void;
  onPreviewFile: (inv: InvoiceRecord) => void;
  onQuickValidate?: (inv: InvoiceRecord, nextStatus: "PAID" | "UNPAID", method?: InvoicePaymentMethod) => Promise<void>;
}

function formatMad(val: number): string {
  return new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 2 }).format(val || 0) + " MAD";
}

export default function VehicleInvoiceDrawer({
  isOpen,
  onClose,
  selectedVehicle,
  allVehicles,
  vehicleInvoices,
  userRole,
  onSuccess,
  onPreviewFile,
  onQuickValidate,
}: VehicleInvoiceDrawerProps) {
  const canValidate = isInvoiceValidator(userRole);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [vehicleId, setVehicleId] = useState<string>(selectedVehicle?.id || "");
  const [vehicleSearch, setVehicleSearch] = useState("");
  const [category, setCategory] = useState<InvoiceCategoryKey>("REPARATION");
  const [amountMad, setAmountMad] = useState<string>("");
  const [supplierName, setSupplierName] = useState<string>("");
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");
  const [invoiceDate, setInvoiceDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState<string>("");
  const [markAsPaidImmediately, setMarkAsPaidImmediately] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<InvoicePaymentMethod>("VIREMENT");

  const [fileData, setFileData] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileType, setFileType] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setVehicleId(selectedVehicle?.id || "");
      setVehicleSearch("");
    }
  }, [isOpen, selectedVehicle]);

  if (!isOpen) return null;

  const activeVehicleObj =
    allVehicles.find((v) => v.id === vehicleId) || selectedVehicle || null;

  const historyForVehicle = activeVehicleObj
    ? vehicleInvoices.filter(
        (inv) =>
          inv.vehicle_id === activeVehicleObj.id ||
          inv.plate_number === activeVehicleObj.plate_number
      )
    : [];

  const filteredDropdownVehicles = !vehicleSearch.trim()
    ? allVehicles
    : allVehicles.filter((v) =>
        `${v.plate_number} ${v.make_model} ${v.assigned_driver_name || ""} ${v.hub_city}`
          .toLowerCase()
          .includes(vehicleSearch.toLowerCase())
      );

  const processFile = (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Le fichier dépasse la taille maximale de 8 Mo.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === "string") {
        setFileData(result);
        setFileName(file.name);
        setFileType(file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"));
        setFileSize(file.size);
      }
    };
    reader.onerror = () => toast.error("Impossible de lire ce fichier.");
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicleObj) {
      toast.error("Veuillez sélectionner un véhicule.");
      return;
    }
    const parsedPrice = parseFloat(amountMad || "0");
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      toast.error("Veuillez saisir un prix TTC valide (≥ 0 MAD).");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          vehicle_id: activeVehicleObj.id,
          plate_number: activeVehicleObj.plate_number,
          category,
          amount_mad: parsedPrice,
          supplier_name: supplierName.trim() || null,
          invoice_number: invoiceNumber.trim() || null,
          invoice_date: invoiceDate,
          description: description.trim() || null,
          payment_status: canValidate && markAsPaidImmediately ? "PAID" : "UNPAID",
          payment_method: canValidate && markAsPaidImmediately ? paymentMethod : null,
          file_data: fileData,
          file_name: fileName,
          file_type: fileType,
          file_size: fileSize,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Échec lors de l'upload de la facture.");
        return;
      }

      toast.success(
        `Facture ${data.invoice?.invoice_number || ""} enregistrée pour ${activeVehicleObj.plate_number} (${formatMad(parsedPrice)})`
      );

      // Reset form inputs while keeping drawer ready or closing cleanly
      setAmountMad("");
      setSupplierName("");
      setInvoiceNumber("");
      setDescription("");
      setFileData(null);
      setFileName(null);
      setFileType(null);
      setFileSize(null);
      setMarkAsPaidImmediately(false);

      onSuccess(data.invoice);
    } catch (err: any) {
      toast.error(err?.message || "Erreur réseau lors de l'envoi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="dark fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="w-full max-w-2xl h-full bg-[#0F1115] text-white border-l border-white/10 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Header */}
        <div className="px-6 py-5 border-b border-white/10 bg-[#151820] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#A3F024]/15 border border-[#A3F024]/30 flex items-center justify-center shrink-0">
              <Car className="w-5 h-5 text-[#A3F024]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight truncate">
                {activeVehicleObj
                  ? `Facturation · ${activeVehicleObj.plate_number}`
                  : "Nouvelle Facture Véhicule"}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {activeVehicleObj
                  ? `${activeVehicleObj.make_model} · ${activeVehicleObj.hub_city}${
                      activeVehicleObj.assigned_driver_name
                        ? ` · Chauffeur : ${activeVehicleObj.assigned_driver_name}`
                        : " · Sans chauffeur assigné"
                    }`
                  : "Sélectionnez un véhicule du parc pour joindre une facture et saisir son montant"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Vehicle Selector (if opened without preselected vehicle or want to switch) */}
          {!selectedVehicle && (
            <div className="bg-[#181C24] border border-white/10 rounded-2xl p-4 space-y-2.5">
              <label className="text-xs font-semibold text-slate-300">
                Choisir un véhicule ({allVehicles.length} actifs)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={vehicleSearch}
                  onChange={(e) => setVehicleSearch(e.target.value)}
                  placeholder="Filtrer par immatriculation, modèle ou chauffeur..."
                  className="w-full pl-10 pr-4 py-2 bg-[#0F1115] border border-white/10 rounded-xl text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]/60"
                  style={{ color: "#FFFFFF" }}
                />
              </div>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0F1115] border border-white/15 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-[#A3F024]/60"
              >
                <option value="">-- Sélectionner un véhicule --</option>
                {filteredDropdownVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate_number} · {v.make_model} ({v.status})
                    {v.assigned_driver_name ? ` — ${v.assigned_driver_name}` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Selected Vehicle KPI Bar */}
          {activeVehicleObj && (
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#181C24] border border-white/10 rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-400">Total facturé</div>
                <div className="text-base font-bold text-white tabular-nums mt-0.5">
                  {formatMad(activeVehicleObj.total_mad)}
                </div>
              </div>
              <div className="bg-[#181C24] border border-white/10 rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-400">Factures payées</div>
                <div className="text-base font-bold text-[#A3F024] tabular-nums mt-0.5">
                  {activeVehicleObj.paid_count} / {activeVehicleObj.invoice_count}
                </div>
              </div>
              <div className="bg-[#181C24] border border-white/10 rounded-2xl p-3.5">
                <div className="text-[11px] text-slate-400">À valider / payer</div>
                <div className="text-base font-bold text-amber-300 tabular-nums mt-0.5">
                  {formatMad(activeVehicleObj.unpaid_mad)}
                </div>
              </div>
            </div>
          )}

          {/* Upload Facture Form */}
          <form
            onSubmit={handleSubmit}
            className="bg-[#181C24] border border-white/10 rounded-3xl p-5 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#A3F024]" />
                Ajouter une facture et son prix
              </h3>
              <span className="text-[11px] text-slate-400">PDF / JPG / PNG (max 8 Mo)</span>
            </div>

            {/* Type de Facturation Visual Pills */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                Type de facturation
              </label>
              <div className="grid grid-cols-3 gap-2">
                {INVOICE_CATEGORIES.map((cat) => {
                  const active = category === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setCategory(cat.key)}
                      className={`px-3 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2 border cursor-pointer ${
                        active
                          ? "bg-[#A3F024] text-[#0F1115] border-[#A3F024] shadow-lg shadow-[#A3F024]/15"
                          : "bg-[#0F1115] text-slate-300 border-white/10 hover:border-white/25"
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span className="truncate">{cat.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* File Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) processFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-4 transition cursor-pointer flex items-center justify-between gap-3 ${
                isDragging
                  ? "border-[#A3F024] bg-[#A3F024]/10"
                  : fileData
                  ? "border-[#A3F024]/50 bg-[#A3F024]/5"
                  : "border-white/15 bg-[#0F1115] hover:border-white/30"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) processFile(f);
                }}
              />
              {fileData ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#A3F024]/20 text-[#A3F024] flex items-center justify-center shrink-0">
                      {fileType?.includes("pdf") ? (
                        <FileText className="w-5 h-5" />
                      ) : (
                        <ImageIcon className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{fileName}</div>
                      <div className="text-[11px] text-slate-400">
                        {fileSize ? `${Math.round(fileSize / 1024)} Ko` : "Prêt pour envoi"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFileData(null);
                      setFileName(null);
                      setFileType(null);
                      setFileSize(null);
                    }}
                    className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer"
                    title="Retirer le fichier"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/5 text-[#A3F024] flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Glisser-déposer la facture PDF ou Photo ici, ou cliquer
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Justificatif conservé et visualisable à tout moment par la Direction
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Price & Supplier Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Prix TTC (MAD) *
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={amountMad}
                    onChange={(e) => setAmountMad(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 pr-14 bg-[#0F1115] border border-white/15 rounded-xl text-base font-bold !text-white tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-[#A3F024]"
                    style={{ color: "#FFFFFF" }}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    MAD
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Garage / Fournisseur / Prestataire
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Ex: Garage Emergence, Wash Pro, Sanlam..."
                  className="w-full px-3.5 py-2.5 bg-[#0F1115] border border-white/15 rounded-xl text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
                  style={{ color: "#FFFFFF" }}
                />
              </div>
            </div>

            {/* Invoice Number & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  N° Facture (optionnel — auto-généré sinon)
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Ex: FAC-2026-0412"
                  className="w-full px-3.5 py-2 bg-[#0F1115] border border-white/15 rounded-xl text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
                  style={{ color: "#FFFFFF" }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Date de facture
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#0F1115] border border-white/15 rounded-xl text-xs !text-white focus:outline-none focus:border-[#A3F024]"
                  style={{ color: "#FFFFFF", colorScheme: "dark" }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Détails / Observations
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Changement plaquettes + lavage complet + vidange 10 000 km..."
                className="w-full px-3.5 py-2 bg-[#0F1115] border border-white/15 rounded-xl text-xs !text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A3F024]"
                style={{ color: "#FFFFFF" }}
              />
            </div>

            {canValidate && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markAsPaidImmediately}
                    onChange={(e) => setMarkAsPaidImmediately(e.target.checked)}
                    className="rounded border-white/20 bg-[#0F1115] text-[#A3F024] focus:ring-[#A3F024]"
                  />
                  <span>Valider immédiatement comme Payée</span>
                </label>
                {markAsPaidImmediately && (
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as InvoicePaymentMethod)}
                    className="px-3 py-1.5 bg-[#0F1115] border border-white/15 rounded-xl text-xs text-white focus:outline-none focus:border-[#A3F024]"
                  >
                    {INVOICE_PAYMENT_METHODS.map((pm) => (
                      <option key={pm.key} value={pm.key}>
                        {pm.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !activeVehicleObj}
              className="w-full py-3 rounded-2xl bg-[#A3F024] hover:bg-[#b2f73b] disabled:opacity-45 text-[#0F1115] font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#A3F024]/20"
            >
              {isSubmitting ? "Enregistrement en cours..." : "Enregistrer la facture"}
            </button>
          </form>

          {/* Vehicle Existing Invoices History */}
          {activeVehicleObj && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-300">
                  Historique des factures · {activeVehicleObj.plate_number} ({historyForVehicle.length})
                </h3>
              </div>

              {historyForVehicle.length === 0 ? (
                <div className="bg-[#181C24] border border-white/10 rounded-2xl p-6 text-center text-xs text-slate-400">
                  Aucune facture enregistrée pour ce véhicule pour le moment. Utilisez le formulaire ci-dessus pour ajouter la première.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {historyForVehicle.map((inv) => {
                    const cat = INVOICE_CATEGORY_MAP[inv.category];
                    return (
                      <div
                        key={inv.id}
                        className="bg-[#181C24] border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center text-base shrink-0">
                            {cat?.icon || "🧾"}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-white">
                                #{inv.invoice_number}
                              </span>
                              <span className="text-[11px] text-slate-400 truncate">
                                {cat?.shortLabel || inv.category}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {new Date(inv.invoice_date).toLocaleDateString("fr-FR")}
                              {inv.supplier_name ? ` · ${inv.supplier_name}` : ""}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs font-bold text-white tabular-nums">
                            {formatMad(inv.amount_mad)}
                          </span>

                          {inv.payment_status === "PAID" ? (
                            <span className="px-2 py-1 rounded-full bg-[#A3F024]/15 text-[#A3F024] text-[10px] font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Payée
                            </span>
                          ) : inv.payment_status === "REJECTED" ? (
                            <span className="px-2 py-1 rounded-full bg-rose-500/15 text-rose-300 text-[10px] font-bold flex items-center gap-1">
                              <XCircle className="w-3 h-3" />
                              Rejetée
                            </span>
                          ) : (
                            <span className="px-2 py-1 rounded-full bg-amber-400/15 text-amber-300 text-[10px] font-bold flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Non payée
                            </span>
                          )}

                          {inv.file_url && (
                            <button
                              type="button"
                              onClick={() => onPreviewFile(inv)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 transition cursor-pointer"
                              title="Voir la facture"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canValidate && inv.payment_status !== "PAID" && onQuickValidate && (
                            <button
                              type="button"
                              onClick={() => onQuickValidate(inv, "PAID", "VIREMENT")}
                              className="px-2.5 py-1 rounded-lg bg-[#A3F024] hover:bg-[#b5f83f] text-[#0F1115] text-[11px] font-bold transition cursor-pointer"
                            >
                              Valider
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
