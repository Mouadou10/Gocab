"use client";

/**
 * LeadDrawer Component
 * 
 * A sliding sidebar drawer (slides in from the right) that displays lead details
 * and handles status updates, city selection, KYC document checklists, preorder amounts,
 * and WhatsApp invitation/thank-you redirects.
 */

import React, { useState, useEffect, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useLiveSync } from "@/context/LiveSyncContext";
import toast from "react-hot-toast";
import { matchNationalBlacklist } from "@/lib/services/nationalBlacklistMatcher";
import NationalBlacklistBadge from "./NationalBlacklistBadge";
import NationalBlacklistAlertBanner from "./NationalBlacklistAlertBanner";
import { formatDisplayPhone, isRabatOrKenitraCity } from "@/lib/whatsapp";

const BRAND_STATUS_OPTIONS = [
  "Not interested",
  "No response 1",
  "Training fixed",
  "To Recall",
  "Wrong number",
  "No response 2",
  "Hors zone",
  "Already a client",
] as const;

const TRAINING_STATUS_OPTIONS = [
  "Scheduled",
  "Attended",
  "Attended and not interested",
  "Pending",
  "Refused the offer",
  "Assign vehicle",
  "Not attended",
  "No response",
  "Preorder",
] as const;

const MOROCCAN_CITIES = [
  "Casablanca",
  "Rabat",
  "Marrakech",
  "Tangier",
  "Fez",
  "Agadir",
  "Meknes",
  "Oujda",
  "Kenitra",
  "Tetouan",
  "Safi",
  "Mohammedia",
  "El Jadida",
  "Other",
] as const;

function getTodayDateStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface Lead {
  id: string;
  raw_name: string;
  sanitized_phone: string;
  board_column: string;
  brand_status: string | null;
  training_status: string | null;
  reminder_date: string | null;
  preorder_amount: number | null;
  city: string | null;
  has_cin: boolean;
  has_fiche_anthropometrique: boolean;
  has_confirmation_adresse: boolean;
  has_permis: boolean;
  campaign_source: string;
  created_at: string;
  updated_at?: string;
  status_changed_at?: string | null;
  handled_by?: string | null;
  referrer_name?: string | null;
  referrer_phone?: string | null;
  notes?: string | null;
  presence_confirmed?: boolean;
  presence_confirmed_at?: string | null;
  whatsapp_invite_sent?: boolean;
  whatsapp_invite_sent_at?: string | null;
  national_blacklist_match?: any | null;
}

interface LeadDrawerProps {
  lead: Lead;
  boardType: "leads" | "training";
  onClose: () => void;
  onUpdate: (updatedLead: Lead) => void;
  onDelete?: (leadId: string) => void;
  whatsappTemplate?: string;
  whatsappMissingDocsTemplate?: string;
  onOpenWhatsAppChat?: (phone: string, name: string) => void;
}

export default function LeadDrawer({
  lead,
  boardType,
  onClose,
  onUpdate,
  onDelete,
  whatsappTemplate,
  whatsappMissingDocsTemplate,
  onOpenWhatsAppChat,
}: LeadDrawerProps) {
  const { data: session } = useSession() || {};
  const { notifyMutation } = useLiveSync("leads");
  const [rawName, setRawName] = useState(lead.raw_name || "");
  const [phone, setPhone] = useState(lead.sanitized_phone || "");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const nationalMatch = useMemo(
    () => lead.national_blacklist_match || matchNationalBlacklist(rawName || lead.raw_name),
    [rawName, lead.raw_name, lead.national_blacklist_match]
  );

  const resolveBrandStatusFromLead = (l: Lead): string => {
    if (l.brand_status) return l.brand_status;
    if (l.board_column === "TRAINING_PIPELINE" || l.board_column === "VEHICLE_ASSIGNMENT") {
      return "Training fixed";
    }
    return l.board_column === "NEW_LEADS" ? "NEW_LEADS" : "";
  };

  const [brandStatus, setBrandStatus] = useState(() => resolveBrandStatusFromLead(lead));
  const [trainingStatus, setTrainingStatus] = useState(lead.training_status || "");

  useEffect(() => {
    setRawName(lead.raw_name || "");
    setPhone(lead.sanitized_phone || "");
    setBrandStatus(resolveBrandStatusFromLead(lead));
    setTrainingStatus(lead.training_status || "");
  }, [lead.id, lead.brand_status, lead.board_column, lead.training_status, lead.raw_name, lead.sanitized_phone]);
  const [city, setCity] = useState(lead.city || "");
  const [presenceConfirmed, setPresenceConfirmed] = useState(Boolean(lead.presence_confirmed));
  
  // KYC Checklist State
  const [hasCin, setHasCin] = useState(lead.has_cin);
  const [hasFiche, setHasFiche] = useState(lead.has_fiche_anthropometrique);
  const [hasConfirmation, setHasConfirmation] = useState(lead.has_confirmation_adresse);
  const [hasPermis, setHasPermis] = useState(lead.has_permis);

  const [trainingDate, setTrainingDate] = useState(
    lead.reminder_date ? new Date(lead.reminder_date).toISOString().split("T")[0] : ""
  );
  const [reminderDate, setReminderDate] = useState(
    lead.reminder_date ? lead.reminder_date.split("T")[0] : ""
  );
  const [preorderAmount, setPreorderAmount] = useState<string>(
    lead.preorder_amount !== null ? String(lead.preorder_amount) : ""
  );
  const [referrerName, setReferrerName] = useState<string>(
    lead.referrer_name || (lead.campaign_source && lead.campaign_source.toLowerCase().includes("zakaria") ? "Zakaria" : "")
  );

  const [recallDate, setRecallDate] = useState(() => {
    if (lead.brand_status === "To Recall") {
      if (lead.reminder_date) {
        return new Date(lead.reminder_date).toISOString().split("T")[0];
      }
      return getTodayDateStr();
    }
    return "";
  });
  const [recallTime, setRecallTime] = useState(
    lead.brand_status === "To Recall" && lead.reminder_date
      ? new Date(lead.reminder_date).toTimeString().slice(0, 5)
      : ""
  );

  // Auto-default recallDate to today whenever Brand Status is set to "To Recall"
  useEffect(() => {
    if (boardType === "leads" && brandStatus === "To Recall" && !recallDate) {
      setRecallDate(getTodayDateStr());
    }
  }, [boardType, brandStatus, recallDate]);

  const isCalledToday = useMemo(() => {
    if (!lead.status_changed_at) return false;
    const callDate = new Date(lead.status_changed_at).toISOString().split("T")[0];
    return callDate === getTodayDateStr();
  }, [lead.status_changed_at]);

  const [notes, setNotes] = useState<string>(lead.notes || "");
  const [isRecalled, setIsRecalled] = useState<boolean>(() => {
    if (lead.status_changed_at) {
      const callDate = new Date(lead.status_changed_at).toISOString().split("T")[0];
      if (callDate === getTodayDateStr()) return true;
    }
    return boardType === "leads" && lead.board_column !== "NEW_LEADS";
  });

  const [validationError, setValidationError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  // Available vehicles state for Assign vehicle status
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [vehicleSearch, setVehicleSearch] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(false);

  // Fetch available vehicles when Assign vehicle is selected
  useEffect(() => {
    if (trainingStatus === "Assign vehicle" || trainingStatus === "Accept offer") {
      setIsLoadingVehicles(true);
      fetch("/api/vehicles")
        .then((res) => res.json())
        .then((data) => {
          if (data.vehicles) {
            setVehicles(data.vehicles);
          }
        })
        .catch(console.error)
        .finally(() => setIsLoadingVehicles(false));
    }
  }, [trainingStatus]);

  // Trigger immediate slide-in animation on mount (0ms artificial delay)
  useEffect(() => {
    const id = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // ── Activity Log ──────────────────────────────────────────────────────────
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);
  const [showActivityLog, setShowActivityLog] = useState(false);
  const [newLogText, setNewLogText] = useState("");
  const [isSubmittingLog, setIsSubmittingLog] = useState(false);

  const fetchActivityLog = React.useCallback(() => {
    setIsLoadingActivity(true);
    fetch(`/api/leads/${lead.id}/activity`)
      .then((r) => r.json())
      .then((d) => setActivityLogs(d.logs || []))
      .catch(() => setActivityLogs([]))
      .finally(() => setIsLoadingActivity(false));
  }, [lead.id]);

  useEffect(() => {
    if (showActivityLog) {
      fetchActivityLog();
    }
  }, [showActivityLog, fetchActivityLog]);

  const handleAddActivityLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogText.trim() || isSubmittingLog) return;
    setIsSubmittingLog(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/activity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "NOTE_ADDED",
          detail: newLogText.trim(),
          agent: session?.user?.name || session?.user?.email || "Agent",
        }),
      });
      if (res.ok) {
        setNewLogText("");
        fetchActivityLog();
        toast.success("Événement consigné au journal");
      }
    } catch {
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setIsSubmittingLog(false);
    }
  };
  // ──────────────────────────────────────────────────────────────────────────

  // Missing documents list for KYC template
  const missingDocsList: string[] = [];
  if (!hasCin) missingDocsList.push("Carte Nationale d'Identité (CIN)");
  if (!hasFiche) missingDocsList.push("Fiche anthropométrique (Casier judiciaire)");
  if (!hasConfirmation) missingDocsList.push("Confirmation / Justificatif d'adresse");
  if (!hasPermis) missingDocsList.push("Permis de conduire (2+ ans)");

  // Jump to full WhatsApp CRM tab
  const handleJumpToWhatsAppCrm = () => {
    if (onOpenWhatsAppChat) {
      onOpenWhatsAppChat(lead.sanitized_phone, lead.raw_name);
    } else {
      try {
        localStorage.setItem("gocab_target_whatsapp_phone", lead.sanitized_phone);
      } catch (e) {}
      onClose();
    }
  };

  const showDatePicker =
    (boardType === "leads" && brandStatus === "Training fixed") ||
    (boardType === "training" && (trainingStatus === "Scheduled" || !trainingStatus));
  const showRecallPicker = boardType === "leads" && brandStatus === "To Recall";
  const showReminderPicker = boardType === "training" && trainingStatus === "Pending";
  const showPreorderInput = boardType === "training" && trainingStatus === "Preorder";

  async function handleSave() {
    setValidationError("");

    if (!rawName.trim()) {
      setValidationError("Le nom complet du prospect est obligatoire.");
      return;
    }
    if (!phone.trim()) {
      setValidationError("Le numéro de téléphone est obligatoire.");
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const payload: Record<string, any> = {
        raw_name: rawName.trim(),
        sanitized_phone: phone.trim(),
        city: city || null,
        notes: notes || null,
        referrer_name: referrerName ? referrerName.trim() : null,
      };

      if (
        isRecalled ||
        (boardType === "leads" && brandStatus && brandStatus !== "NEW_LEADS") ||
        (boardType === "training" && trainingStatus)
      ) {
        payload.is_recalled = true;
        payload.mark_as_called = true;
      }

      if (boardType === "leads") {
        if (brandStatus === "NEW_LEADS" || !brandStatus) {
          payload.board_column = "NEW_LEADS";
          payload.brand_status = null;
          payload.training_status = null;
          payload.reminder_date = null;
        } else if (brandStatus === "Training fixed") {
          // Move from leads page to training page (preserve existing training status if already progressed)
          payload.board_column = lead.board_column === "VEHICLE_ASSIGNMENT" ? "VEHICLE_ASSIGNMENT" : "TRAINING_PIPELINE";
          payload.training_status = lead.training_status || "Scheduled";
          payload.brand_status = "Training fixed";

          const effectiveTrainingDate = trainingDate || getTodayDateStr();
          const date = new Date(effectiveTrainingDate);
          payload.reminder_date = isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
        } else if (brandStatus === "To Recall") {
          // Move to To Recall with scheduled recall datetime
          payload.board_column = "BRAND_PRE_FILTER";
          payload.brand_status = "To Recall";
          payload.training_status = null;

          const effectiveRecallDate = recallDate || getTodayDateStr();
          if (effectiveRecallDate) {
            if (recallTime) {
              // Specific time: YYYY-MM-DDTHH:MM:00
              payload.reminder_date = new Date(`${effectiveRecallDate}T${recallTime}:00`).toISOString();
            } else {
              // Only date: scheduled for midnight (end of day)
              payload.reminder_date = new Date(`${effectiveRecallDate}T23:59:59.999`).toISOString();
            }
          }
        } else {
          // Any other brand status means it's no longer a new lead
          payload.board_column = "BRAND_PRE_FILTER";
          payload.brand_status = brandStatus;
          payload.training_status = null;
          payload.reminder_date = null;
        }
      } else {
        payload.training_status = trainingStatus;
        
        // Save checklist state
        payload.has_cin = hasCin;
        payload.has_fiche_anthropometrique = hasFiche;
        payload.has_confirmation_adresse = hasConfirmation;
        payload.has_permis = hasPermis;

        if (trainingStatus === "Scheduled" || !trainingStatus) {
          payload.board_column = "TRAINING_PIPELINE";
          payload.training_status = "Scheduled";
          payload.brand_status = "Training fixed";
          if (trainingDate) {
            payload.reminder_date = new Date(trainingDate).toISOString();
          }
        } else if (trainingStatus === "Assign vehicle" || trainingStatus === "Accept offer") {
          // Validation checklist check: All 4 documents must be checked
          const isKycComplete = hasCin && hasFiche && hasConfirmation && hasPermis;
          if (!isKycComplete) {
            setValidationError(
              "⚠️ KYC Checklist Incomplete! Please verify CIN, Fiche anthropométrique, Confirmation d'adresse, and Permis to proceed to Assign vehicle."
            );
            setIsSubmitting(false);
            return;
          }

          // Move to vehicle assignment
          payload.board_column = "VEHICLE_ASSIGNMENT";
          payload.training_status = "Assign vehicle";
          payload.reminder_date = null;
          if (selectedVehicleId) {
            payload.assigned_vehicle_id = selectedVehicleId;
          }

          // Fire unlock alert
          setTimeout(() => {
            alert("🚗 Assign Vehicle Module Unlocked");
          }, 300);
        } else if (trainingStatus === "Pending") {
          payload.board_column = "TRAINING_PIPELINE";
          if (reminderDate) {
            payload.reminder_date = new Date(reminderDate).toISOString();
          }
        } else if (trainingStatus === "Preorder") {
          payload.board_column = "TRAINING_PIPELINE";
          payload.preorder_amount = preorderAmount ? parseFloat(preorderAmount) : null;
        } else {
          payload.board_column = "TRAINING_PIPELINE";
          payload.reminder_date = null;
        }
      }

      // Record agent attribution (never overwrite with literal "Agent")
      const resolvedAgent =
        session?.user?.name ||
        (lead.handled_by && lead.handled_by.toLowerCase() !== "agent" ? lead.handled_by : undefined) ||
        session?.user?.email;
      if (resolvedAgent) {
        payload.handled_by = resolvedAgent;
      }
      payload.presence_confirmed = presenceConfirmed;

      const nowIso = new Date().toISOString();
      const isStatusChanged =
        payload.brand_status !== lead.brand_status ||
        payload.board_column !== lead.board_column ||
        payload.training_status !== lead.training_status ||
        Boolean(payload.mark_as_called);

      const optimisticLead: Lead = {
        ...lead,
        ...payload,
        status_changed_at:
          payload.board_column === "NEW_LEADS" && !payload.brand_status
            ? null
            : isStatusChanged
            ? nowIso
            : lead.status_changed_at || nowIso,
        updated_at: nowIso,
      };

      // ⚡ INSTANT OPTIMISTIC UI:
      // Update Kanban board immediately and close drawer with 0ms perceived delay
      onUpdate(optimisticLead);
      handleClose();

      if (payload.brand_status === "Training fixed") {
        toast.success(
          `⚡ Formation Fixée ! Convocation WhatsApp en cours d'envoi automatique...`,
          { duration: 4000 }
        );
      } else {
        toast.success("Lead mis à jour avec succès", { duration: 2500 });
      }

      // Background asynchronous server persistence with automatic transient retry
      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), 60000);

      const sendPatch = async (attempt = 1): Promise<Response> => {
        try {
          const res = await fetch(`/api/leads/${lead.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: abortController.signal,
          });
          if (res.status >= 500 && attempt < 2) {
            await new Promise((r) => setTimeout(r, 250));
            return sendPatch(attempt + 1);
          }
          return res;
        } catch (err: any) {
          if (err?.name !== "AbortError" && attempt < 2) {
            await new Promise((r) => setTimeout(r, 250));
            return sendPatch(attempt + 1);
          }
          throw err;
        }
      };

      sendPatch()
        .then(async (res) => {
          clearTimeout(timeoutId);
          if (res.ok) {
            const data = await res.json().catch(() => ({}));
            const confirmedLead: Lead = {
              ...optimisticLead,
              ...(data.lead || {}),
              status_changed_at:
                payload.board_column === "NEW_LEADS" && !payload.brand_status
                  ? null
                  : data.lead?.status_changed_at || optimisticLead.status_changed_at,
              updated_at: data.lead?.updated_at || nowIso,
            };
            onUpdate(confirmedLead);
            if (payload.brand_status === "Training fixed" && data.whatsappSent?.success) {
              toast.success("✉️ Convocation WhatsApp transmise avec succès via 360dialog.", {
                duration: 3500,
              });
            }
          } else {
            const errorData = await res.json().catch(() => ({}));
            toast.error(
              errorData.error || "Échec de l'enregistrement sur le serveur. Rétablissement de l'état précédent."
            );
            onUpdate(lead);
          }
        })
        .catch((fetchErr: any) => {
          clearTimeout(timeoutId);
          if (fetchErr.name === "AbortError") {
            toast.error("Délai d'attente serveur dépassé. Rétablissement de l'état précédent.");
          } else {
            toast.error("Erreur de connexion. Rétablissement de l'état précédent.");
          }
          onUpdate(lead);
        })
        .finally(() => {
          setIsSubmitting(false);
        });
    } catch (err: any) {
      toast.error(err.message || "Failed to save updates");
      console.error("Failed to save updates:", err);
      setIsSubmitting(false);
    }
  }

  async function handleDeleteLead() {
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Prospect supprimé avec succès");
        notifyMutation("leads");
        onDelete?.(lead.id);
        handleClose();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Impossible de supprimer le prospect");
      }
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de la suppression");
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  }

  function handleClose() {
    setIsVisible(false);
    setTimeout(onClose, 300); // Wait for transition animation to complete
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className={`fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-200 ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Drawer Panel */}
      <div
        className={`relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between z-10 transition-transform duration-200 ease-out transform ${
          isVisible ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="bg-navy px-6 py-4 flex items-center justify-between text-white">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold tracking-tight">{rawName || lead.raw_name}</h3>
              {lead.handled_by && lead.handled_by.toLowerCase() !== "agent" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-amber-300 border border-white/20">
                  <span>👤</span>
                  <span>{lead.handled_by}</span>
                </span>
              )}
              {nationalMatch.isBlacklisted && (
                <NationalBlacklistBadge match={nationalMatch} size="sm" />
              )}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <a
                href={`tel:${phone || lead.sanitized_phone}`}
                onClick={() => {
                  setIsRecalled(true);
                  fetch(`/api/leads/${lead.id}/activity`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "CALL_INITIATED",
                      detail: `Appel téléphonique lancé vers ${formatDisplayPhone(phone || lead.sanitized_phone)}`,
                      agent: session?.user?.name || session?.user?.email || "Agent",
                    }),
                  }).then(() => fetchActivityLog()).catch(() => {});
                }}
                className="text-xs text-white/90 hover:text-white font-mono flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                title="Cliquer pour lancer l'appel"
              >
                <span>📞</span>
                <span>{formatDisplayPhone(phone || lead.sanitized_phone)}</span>
              </a>
              <button
                type="button"
                onClick={handleJumpToWhatsAppCrm}
                title="Accéder au CRM WhatsApp"
                className="px-2 py-0.5 bg-emerald-500 hover:bg-emerald-400 text-white rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs"
              >
                <span>💬 CRM Chat</span>
              </button>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* National Blacklist Alert Banner (If Matched) */}
          {nationalMatch.isBlacklisted && (
            <NationalBlacklistAlertBanner
              match={nationalMatch}
              candidateName={rawName || lead.raw_name}
            />
          )}

          {/* Contact Information (Editable Name & Phone) */}
          <div className="bg-slate-50/90 rounded-2xl p-4 border border-slate-200 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <span>👤</span>
                <span>Informations du Contact</span>
              </h4>
              <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                ✏️ Modifiable
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom & Prénom *
                </label>
                <input
                  type="text"
                  value={rawName}
                  onChange={(e) => setRawName(e.target.value)}
                  placeholder="Ex: Mohammed Alami"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy transition-all font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Numéro de Téléphone *</span>
                  <span className="text-[10px] text-slate-400 font-mono">Format: +212 ou 06/07</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400">📞</span>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ex: 06 12 34 56 78 ou +212612345678"
                    className="w-full border border-slate-300 rounded-xl pl-8 pr-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy transition-all font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Metadata Card */}
          <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-xs text-gray-600 space-y-2">
            <p><span className="font-semibold text-gray-800">Source:</span> {lead.campaign_source}</p>
            <p><span className="font-semibold text-gray-800">Created At:</span> {new Date(lead.created_at).toLocaleString()}</p>
          </div>

          {/* Third-Party Partner / Apporteur Card (e.g. Zakaria) */}
          <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                <span>🤝</span>
                <span>Apporteur d&apos;Affaires / Tiers</span>
              </label>
              <span className="text-[10px] font-extrabold px-2 py-0.5 bg-purple-200 text-purple-900 rounded-full">
                150 DH / Véhicule ou Précommande
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Nom de l'apporteur (ex: Zakaria)..."
                value={referrerName}
                onChange={(e) => setReferrerName(e.target.value)}
                className="flex-1 px-3 py-1.5 bg-white border border-purple-200 rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
              {referrerName && (
                <button
                  type="button"
                  onClick={() => setReferrerName("")}
                  className="text-xs text-purple-500 hover:text-red-600 font-bold px-2 py-1 cursor-pointer"
                  title="Supprimer l'apporteur"
                >
                  ✕
                </button>
              )}
            </div>
            {referrerName && (
              <div className="pt-1">
                {(() => {
                  const isConverted =
                    boardType === "training"
                      ? trainingStatus === "Assign vehicle" ||
                        trainingStatus === "Accept offer" ||
                        trainingStatus === "Preorder" ||
                        (preorderAmount && parseFloat(preorderAmount) > 0)
                      : lead.board_column === "VEHICLE_ASSIGNMENT" ||
                        (lead.training_status || "").toLowerCase() === "assign vehicle" ||
                        (lead.training_status || "").toLowerCase() === "accept offer" ||
                        (lead.training_status || "").toLowerCase() === "preorder" ||
                        (typeof lead.preorder_amount === "number" && lead.preorder_amount > 0);
                  return (
                    <div className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      isConverted
                        ? "bg-emerald-100/90 text-emerald-900 border border-emerald-300"
                        : "bg-amber-100/80 text-amber-900 border border-amber-200"
                    }`}>
                      <span>{isConverted ? "🎉" : "⏳"}</span>
                      <span>
                        {isConverted
                          ? `Commission de 150 DH VALIDÉE pour ${referrerName} ! (Véhicule assigné ou précommande versée).`
                          : `En cours. Dès validation de prise de voiture ou précommande, 150 DH seront crédités pour ${referrerName}.`}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* City Selector */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5 flex items-center gap-1">
              <span>📍</span> Choose City
            </label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy"
            >
              <option value="">Select City...</option>
              {MOROCCAN_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdowns & Board Specific Flow */}
          {boardType === "leads" ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Brand Status
                </label>
                <select
                  value={brandStatus}
                  onChange={(e) => {
                    const newStatus = e.target.value;
                    setBrandStatus(newStatus);
                    setTrainingDate("");
                    if (newStatus !== "NEW_LEADS") {
                      setIsRecalled(true);
                    }
                    if (newStatus === "To Recall" && !recallDate) {
                      setRecallDate(getTodayDateStr());
                    }
                  }}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy"
                >
                  <option value="">Select Brand Status...</option>
                  <option value="NEW_LEADS">✨ New Leads (Return to Intake)</option>
                  {BRAND_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {brandStatus === "No response 1" && (
                  <p className="mt-1.5 text-2xs text-amber-700 bg-amber-50 border border-amber-200/60 px-2.5 py-1 rounded-lg flex items-center gap-1.5 font-medium">
                    <span>⏱️</span>
                    <span>Ce prospect retournera automatiquement dans <strong>New Leads</strong> après 24 heures.</span>
                  </p>
                )}
              </div>

              {/* Display current training status if lead progressed into training */}
              {(lead.training_status || lead.board_column === "TRAINING_PIPELINE" || lead.board_column === "VEHICLE_ASSIGNMENT") && (
                <div className="p-3 bg-teal-50/70 border border-teal-200/80 rounded-2xl flex items-center justify-between">
                  <div className="text-xs">
                    <span className="text-slate-500 font-medium">Statut actuel en formation :</span>
                    <span className="ml-1.5 font-bold text-teal-900">
                      {lead.training_status || "Scheduled"}
                    </span>
                  </div>
                  <span className="text-3xs font-bold uppercase tracking-wider px-2 py-0.5 bg-teal-200/80 text-teal-900 rounded-full">
                    Étape Formation
                  </span>
                </div>
              )}

              {/* Conditional Date Picker for Training fixed */}
              {showDatePicker && (
                <div className="animate-slide-down space-y-2">
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Date de formation fixée <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={trainingDate}
                    onChange={(e) => setTrainingDate(e.target.value)}
                    min={getTodayDateStr()}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy"
                  />

                  {/* Quick City Selector for Training Center */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-2xs font-bold text-gray-500 uppercase tracking-wide">Ville :</span>
                    <button
                      type="button"
                      onClick={() => setCity("Casablanca")}
                      className={`px-2.5 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer ${
                        city === "Casablanca"
                          ? "bg-navy text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      Casablanca
                    </button>
                    <button
                      type="button"
                      onClick={() => setCity("Rabat")}
                      className={`px-2.5 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer ${
                        city === "Rabat"
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      Rabat
                    </button>
                    <button
                      type="button"
                      onClick={() => setCity("Kenitra")}
                      className={`px-2.5 py-1 rounded-lg text-2xs font-bold transition-all cursor-pointer ${
                        city === "Kenitra"
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                      title="Les candidats de Kénitra sont formés au Hub de Rabat (modèle Rabat 15h30)"
                    >
                      Kénitra (Hub Rabat)
                    </button>
                    {city && city !== "Casablanca" && city !== "Rabat" && city !== "Kenitra" && (
                      <span className="px-2.5 py-1 rounded-lg text-2xs font-bold bg-navy text-white">
                        {city}
                      </span>
                    )}
                  </div>
                  {trainingDate ? (
                    <div className="p-3 bg-emerald-50/90 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-950">
                      <div className="flex items-center gap-2">
                        <span className="text-base">⚡</span>
                        <div>
                          <div className="font-bold">Convocation WhatsApp Automatique via API 360dialog</div>
                          <div className="text-[11px] text-emerald-700">
                            Modèle sélectionné : <strong>{isRabatOrKenitraCity(city) ? "rabat (Session 15h30 Rabat)" : new Date(trainingDate).getDay() === 5 ? "vendredi (Session 11h00)" : "formation (Session 15h00 Maârif)"}</strong>
                          </div>
                          {isRabatOrKenitraCity(city) && (
                            <div className="text-[10px] text-emerald-800 font-semibold mt-0.5">
                              📍 Centre Rabat (حي المحيط) inclus avec carte GPS pour {city || "Rabat / Kénitra"}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded font-bold text-[10px]">
                        Envoi Auto
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500 mt-2 leading-normal">
                      📌 Dès l&apos;enregistrement, la convocation officielle WhatsApp 360dialog adaptée à la ville ({city || "Casablanca"}) et au jour de la session sera envoyée automatiquement via l&apos;API sans quitter la page.
                    </p>
                  )}
                </div>
              )}

              {/* Conditional Recall Date & Time Picker for "To Recall" */}
              {showRecallPicker && (
                <div className="animate-slide-down p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                      <span>📅</span>
                      <span>Programmer la Date & Heure du Rappel</span>
                    </label>
                    <span className="text-3xs font-semibold bg-amber-200/70 text-amber-900 px-2 py-0.5 rounded-full">
                      Auto-Retour New Leads
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-3xs font-bold text-amber-900 mb-1">
                        Date du Rappel *
                      </label>
                      <input
                        type="date"
                        value={recallDate}
                        onChange={(e) => setRecallDate(e.target.value)}
                        min={getTodayDateStr()}
                        className="w-full border border-amber-300 bg-white rounded-xl px-3 py-2 text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-3xs font-bold text-amber-900 mb-1">
                        Heure du Rappel (Optionnel)
                      </label>
                      <input
                        type="time"
                        value={recallTime}
                        onChange={(e) => setRecallTime(e.target.value)}
                        className="w-full border border-amber-300 bg-white rounded-xl px-3 py-2 text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  </div>

                  {/* Quick shortcuts */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-3xs text-amber-800 font-semibold">Raccourcis :</span>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setMinutes(d.getMinutes() + 15);
                        setRecallDate(d.toISOString().split("T")[0]);
                        setRecallTime(d.toTimeString().slice(0, 5));
                      }}
                      className="px-2 py-0.5 bg-amber-100/90 hover:bg-amber-200 text-amber-900 rounded-lg text-3xs font-bold transition-colors cursor-pointer"
                    >
                      +15 min
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setMinutes(d.getMinutes() + 30);
                        setRecallDate(d.toISOString().split("T")[0]);
                        setRecallTime(d.toTimeString().slice(0, 5));
                      }}
                      className="px-2 py-0.5 bg-amber-100/90 hover:bg-amber-200 text-amber-900 rounded-lg text-3xs font-bold transition-colors cursor-pointer"
                    >
                      +30 min
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setHours(d.getHours() + 2);
                        setRecallDate(d.toISOString().split("T")[0]);
                        setRecallTime(d.toTimeString().slice(0, 5));
                      }}
                      className="px-2 py-0.5 bg-amber-100/90 hover:bg-amber-200 text-amber-900 rounded-lg text-3xs font-bold transition-colors cursor-pointer"
                    >
                      +2h
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tomorrow = new Date();
                        tomorrow.setDate(tomorrow.getDate() + 1);
                        setRecallDate(tomorrow.toISOString().split("T")[0]);
                        setRecallTime("11:00");
                      }}
                      className="px-2 py-0.5 bg-amber-100/90 hover:bg-amber-200 text-amber-900 rounded-lg text-3xs font-bold transition-colors cursor-pointer"
                    >
                      Demain à 11h
                    </button>
                  </div>

                  <p className="text-2xs text-amber-800/80 leading-tight">
                    ℹ️ <strong>Règle automatique :</strong> Ce prospect retournera automatiquement dans la colonne <strong>New Leads</strong> le jour prévu pour le rappel.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Training Status Selector */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Training Status
                </label>
                <select
                  value={trainingStatus || "Scheduled"}
                  onChange={(e) => {
                    setTrainingStatus(e.target.value);
                    setReminderDate("");
                    setPreorderAmount("");
                  }}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy"
                >
                  <option value="">Select Training Status...</option>
                  {TRAINING_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Conditional Date Picker for Scheduled in Training Tab */}
              {(trainingStatus === "Scheduled" || !trainingStatus) && (
                <div className="animate-slide-down p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-2xl space-y-1.5">
                  <label className="block text-xs font-bold text-navy flex items-center gap-1.5">
                    <span>📅</span> Date de Formation Prévue
                  </label>
                  <input
                    type="date"
                    value={trainingDate}
                    onChange={(e) => setTrainingDate(e.target.value)}
                    min={new Date().toISOString().split("T")[0]}
                    className="w-full border border-blue-300 bg-white rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy"
                  />
                  <p className="text-2xs text-blue-900/70 leading-tight">
                    📌 La modification de la date est synchronisée instantanément sur la colonne <strong>Training Fixed</strong> (Prospects) et sur le tableau de Formation.
                  </p>
                </div>
              )}

              {/* Call to Confirm Presence Checkbox */}
              <div className="p-3.5 bg-gray-50 border border-gray-200/80 rounded-2xl flex items-center gap-3 hover:bg-emerald-50/50 hover:border-emerald-200 transition-colors">
                <input
                  type="checkbox"
                  id="drawer-presence-confirmed"
                  checked={presenceConfirmed}
                  onChange={(e) => setPresenceConfirmed(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <label
                  htmlFor="drawer-presence-confirmed"
                  className="text-xs font-semibold text-gray-800 cursor-pointer flex-1 flex items-center justify-between"
                >
                  <span>📞 Appel de confirmation de présence effectué</span>
                  {presenceConfirmed && (
                    <span className="text-2xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                      ✓ Confirmé
                    </span>
                  )}
                </label>
              </div>

              {/* Conditional Date Picker for Pending */}
              {showReminderPicker && (
                <div className="animate-slide-down">
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Set Reminder Date
                  </label>
                  <input
                    type="date"
                    value={reminderDate}
                    onChange={(e) => setReminderDate(e.target.value)}
                    min={new Date().toISOString().split("T")[0]}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy"
                  />
                </div>
              )}

              {/* Conditional Input for Preorder Vehicle Amount */}
              {showPreorderInput && (
                <div className="animate-slide-down">
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Preorder Amount Given (MAD)
                  </label>
                  <input
                    type="number"
                    value={preorderAmount}
                    onChange={(e) => setPreorderAmount(e.target.value)}
                    min="0"
                    placeholder="Enter amount given"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy font-mono"
                  />
                </div>
              )}

              {/* Conditional Vehicle Selection for Assign vehicle */}
              {(trainingStatus === "Assign vehicle" || trainingStatus === "Accept offer") && (
                <div className="animate-slide-down p-4 bg-emerald-50/80 border border-emerald-300 rounded-2xl space-y-3">
                  {(() => {
                    const availableList = vehicles.filter((v) => {
                      const isAvail = v.status === "Available" || v.status === "DISPONIBLE";
                      if (!isAvail && v.id !== selectedVehicleId) return false;
                      if (!vehicleSearch.trim()) return true;
                      const q = vehicleSearch.toLowerCase();
                      return (
                        v.plate_number.toLowerCase().includes(q) ||
                        v.make_model.toLowerCase().includes(q) ||
                        (v.hub_city && v.hub_city.toLowerCase().includes(q))
                      );
                    });

                    return (
                      <>
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-black text-emerald-950 flex items-center gap-1.5">
                            <span>🚗</span>
                            <span>Affecter un Véhicule Disponible</span>
                          </label>
                          <span className="text-3xs font-bold bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-full">
                            {availableList.length} Disponible(s)
                          </span>
                        </div>

                        <input
                          type="text"
                          placeholder="🔍 Rechercher immatriculation, modèle, ville..."
                          value={vehicleSearch}
                          onChange={(e) => setVehicleSearch(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-400 outline-none"
                        />

                        {isLoadingVehicles ? (
                          <div className="py-3 text-center text-xs text-gray-500">Chargement des véhicules...</div>
                        ) : availableList.length === 0 ? (
                          <div className="py-3 text-center text-xs text-gray-500 bg-white rounded-xl border border-dashed border-gray-300">
                            Aucun véhicule disponible trouvé.
                          </div>
                        ) : (
                          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
                            {availableList.map((v) => {
                              const isSelected = selectedVehicleId === v.id;
                              return (
                                <div
                                  key={v.id}
                                  onClick={() => setSelectedVehicleId(isSelected ? "" : v.id)}
                                  className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                                    isSelected
                                      ? "bg-emerald-600 text-white border-emerald-700 shadow-sm font-bold"
                                      : "bg-white text-gray-800 border-emerald-200 hover:bg-emerald-100/60"
                                  }`}
                                >
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono font-bold tracking-tight">{v.plate_number}</span>
                                      <span className={`text-3xs px-1.5 py-0.2 rounded font-medium ${
                                        isSelected ? "bg-white/20 text-white" : "bg-gray-100 text-gray-700"
                                      }`}>
                                        {v.hub_city}
                                      </span>
                                    </div>
                                    <p className={`text-2xs mt-0.5 ${isSelected ? "text-emerald-100" : "text-gray-500"}`}>
                                      {v.make_model} {v.year ? `(${v.year})` : ""} {v.current_mileage ? `• ${v.current_mileage.toLocaleString()} KM` : ""}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {isSelected ? (
                                      <span className="text-xs bg-white text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                                        ✓ Sélectionné
                                      </span>
                                    ) : (
                                      <span className="text-3xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                                        Choisir
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {selectedVehicleId && (
                          <p className="text-3xs text-emerald-800 font-medium">
                            ✓ Ce véhicule sera automatiquement affecté au chauffeur et passera au statut <strong>ACTIF</strong>.
                          </p>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* KYC Checklist Section */}
              <div className="bg-gray-50 border border-gray-200/60 rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold text-navy uppercase tracking-wider flex items-center gap-1.5">
                  📁 Required KYC Documents Checklist
                </h4>
                
                <div className="space-y-2.5 pt-1">
                  <label className="flex items-center gap-3 text-sm text-gray-700 hover:text-gray-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasCin}
                      onChange={(e) => setHasCin(e.target.checked)}
                      className="w-4.5 h-4.5 rounded border-gray-300 text-navy focus:ring-navy cursor-pointer accent-navy"
                    />
                    <span>CIN (National ID Card)</span>
                  </label>

                  <label className="flex items-center gap-3 text-sm text-gray-700 hover:text-gray-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasFiche}
                      onChange={(e) => setHasFiche(e.target.checked)}
                      className="w-4.5 h-4.5 rounded border-gray-300 text-navy focus:ring-navy cursor-pointer accent-navy"
                    />
                    <span>Fiche anthropométrique (Criminal Record)</span>
                  </label>

                  <label className="flex items-center gap-3 text-sm text-gray-700 hover:text-gray-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasConfirmation}
                      onChange={(e) => setHasConfirmation(e.target.checked)}
                      className="w-4.5 h-4.5 rounded border-gray-300 text-navy focus:ring-navy cursor-pointer accent-navy"
                    />
                    <span>Confirmation d'adresse (Proof of Address)</span>
                  </label>

                  <label className="flex items-center gap-3 text-sm text-gray-700 hover:text-gray-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasPermis}
                      onChange={(e) => setHasPermis(e.target.checked)}
                      className="w-4.5 h-4.5 rounded border-gray-300 text-navy focus:ring-navy cursor-pointer accent-navy"
                    />
                    <span>Permis (Driver's License)</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Recalled Status Checkbox (For Leads prospection & Onboarding follow-up) */}
          {(boardType === "training" || (boardType === "leads" && (lead.board_column !== "NEW_LEADS" || (brandStatus && brandStatus !== "NEW_LEADS")))) && (
            <div className="p-3.5 bg-blue-50/80 border border-blue-200 rounded-2xl space-y-2">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRecalled}
                  onChange={(e) => setIsRecalled(e.target.checked)}
                  className="mt-0.5 w-4.5 h-4.5 rounded text-navy border-gray-300 focus:ring-navy cursor-pointer accent-navy"
                />
                <div className="space-y-0.5 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                      <span>📞</span>
                      <span>
                        {isCalledToday
                          ? "Appel déjà comptabilisé aujourd'hui"
                          : "Marquer comme Rappelé (+1 Appel Comptabilisé)"}
                      </span>
                    </span>
                    {isRecalled && (
                      <span className="text-3xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                        {isCalledToday ? "✓ Comptabilisé aujourd'hui" : "+1 Appel à enregistrer"}
                      </span>
                    )}
                  </div>
                  <p className="text-2xs text-gray-500">
                    {isCalledToday
                      ? "Cet appel a déjà été comptabilisé dans vos objectifs journaliers aujourd'hui."
                      : "Cochez cette case ou modifiez le statut pour comptabiliser cet appel dans vos objectifs journaliers dès l'enregistrement."}
                  </p>
                </div>
              </label>
              {lead.status_changed_at && (
                <div className="pt-2 border-t border-blue-200/50 text-3xs text-gray-400 font-mono flex items-center justify-between">
                  <span>Dernier appel / statut :</span>
                  <span className="font-semibold text-gray-600">
                    {new Date(lead.status_changed_at).toLocaleString("fr-FR", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Notes Section */}
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
            <label className="block text-xs font-bold text-gray-700 mb-1.5 flex items-center gap-1.5">
              📝 Notes
              <span className="text-[10px] font-normal text-gray-500">(Optional context or history)</span>
            </label>
            <textarea
              rows={4}
              placeholder="Add notes about this prospect..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy/40 focus:border-navy resize-none"
            />
          </div>

          {/* ── Activity Log (Embedded in scrollable body) ────────────────────── */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
            <button
              type="button"
              onClick={() => setShowActivityLog((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100/80 transition-colors text-xs font-bold text-slate-700"
            >
              <span className="flex items-center gap-2">
                <span>📋</span>
                Journal d&apos;activité
                {activityLogs.length > 0 && (
                  <span className="bg-navy/10 text-navy text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {activityLogs.length}
                  </span>
                )}
              </span>
              <span className="text-slate-400 text-xs">{showActivityLog ? "▲" : "▼"}</span>
            </button>

            {showActivityLog && (
              <div>
                {/* Quick Add Log Entry */}
                <form onSubmit={handleAddActivityLog} className="p-2.5 bg-slate-50/70 border-b border-slate-100 flex gap-2">
                  <input
                    type="text"
                    value={newLogText}
                    onChange={(e) => setNewLogText(e.target.value)}
                    placeholder="Consigner un événement (ex: Candidat injoignable, rappel demandé)..."
                    className="flex-1 text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy/30"
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingLog || !newLogText.trim()}
                    className="px-3 py-1.5 bg-navy text-white rounded-lg text-xs font-semibold disabled:opacity-40 hover:bg-navy/90 transition-colors shrink-0 cursor-pointer"
                  >
                    {isSubmittingLog ? "..." : "+ Ajouter"}
                  </button>
                </form>

                {isLoadingActivity ? (
                  <div className="flex items-center justify-center py-6 text-xs text-slate-400">
                    <span className="animate-spin mr-2">⏳</span> Chargement...
                  </div>
                ) : activityLogs.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    Aucune activité enregistrée pour ce candidat.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {activityLogs.map((log: any, idx: number) => {
                      const actionIcons: Record<string, string> = {
                        STATUS_CHANGED: "🔄",
                        TRAINING_STATUS_CHANGED: "🎓",
                        RECALL_SET: "⏰",
                        PRESENCE_CONFIRMED: "✅",
                        NOTE_ADDED: "📝",
                        KYC_UPDATED: "📄",
                        COLUMN_MOVED: "➡️",
                        CITY_SET: "📍",
                        PREORDER_SET: "💰",
                        WHATSAPP_SENT: "💬",
                        WHATSAPP_OPENED: "📱",
                      };
                      const icon = actionIcons[log.action] || "🔹";
                      const when = new Date(log.created_at);
                      const timeLabel =
                        when.toLocaleDateString("fr-FR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        }) +
                        " " +
                        when.toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        });
                      return (
                        <div key={log.id || idx} className="flex items-start gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors">
                          <span className="text-base mt-0.5 shrink-0">{icon}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-slate-800 leading-snug">{log.detail || log.action}</p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-slate-500 font-semibold truncate max-w-[120px]">{log.agent}</span>
                              <span className="text-[10px] text-slate-300">•</span>
                              <span className="text-[10px] text-slate-400">{timeLabel}</span>
                            </div>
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

        {/* Validation Errors & Footer Actions */}
        <div className="border-t border-gray-100 bg-gray-50 px-6 py-4 flex flex-col gap-3">
          {validationError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-xl leading-normal">
              {validationError}
            </div>
          )}
          
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="px-3.5 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 hover:border-rose-300 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="Supprimer définitivement ce prospect"
            >
              <span>🗑️</span>
              <span>Supprimer</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 transition-colors font-medium cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={
                  isSubmitting ||
                  (boardType === "leads" && !brandStatus) ||
                  (boardType === "training" && !trainingStatus) ||
                  (showDatePicker && !trainingDate)
                }
                className="px-5 py-2 bg-navy hover:bg-navy/90 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors shadow-xs cursor-pointer flex items-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    <span>Enregistrement...</span>
                  </>
                ) : (
                  <span>Enregistrer</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-rose-100 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center text-2xl mx-auto">
              🗑️
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Supprimer ce prospect ?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Êtes-vous sûr de vouloir supprimer définitivement le prospect{" "}
                <span className="font-bold text-slate-800">{rawName || lead.raw_name}</span>{" "}
                (<span className="font-mono">{formatDisplayPhone(phone || lead.sanitized_phone)}</span>) ?
              </p>
              <p className="text-2xs text-rose-600 font-medium">
                ⚠️ Cette action est irréversible et supprimera également tout l&apos;historique associé.
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteLead}
                className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    <span>Suppression...</span>
                  </>
                ) : (
                  <span>Oui, Supprimer</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
