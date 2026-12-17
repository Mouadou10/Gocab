"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Send,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  Printer,
  Download,
  RefreshCw,
  Wrench,
  AlertTriangle,
  Search,
  X,
  Bell,
  Volume2,
  VolumeX,
  Plus,
  UserPlus,
} from "lucide-react";
import { useLiveSync } from "@/context/LiveSyncContext";
import NewTicketChatModal from "./NewTicketChatModal";
import {
  initChatAudioUnlock,
  isChatSoundMuted,
  setChatSoundMuted,
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
  playMessageNotificationSound,
  getChatReadMap,
  markThreadRead,
  getUnreadCountForThread,
} from "@/lib/chat-notifications";
import {
  downloadBonDeCommandePdf,
  printBonDeCommande,
  BonDeCommandeData,
} from "@/lib/bonDeCommandeCatalog";
import type { ServiceGarageItem } from "./GarageDirectoryView";

export interface TicketChatMessageItem {
  id: string;
  ticket_id: string;
  sender_email: string;
  sender_name: string;
  sender_role: string;
  message_type: "TEXT" | "SYSTEM" | "BC_CARD" | "DRIVER_TEMPLATE" | string;
  body: string;
  metadata?: any;
  created_at: string;
}

export interface TicketChatThread {
  id: string;
  vehicle_id: string;
  plate_number: string;
  make_model: string;
  driver_name: string;
  driver_phone: string;
  ticket_type: string;
  service_label: string;
  description: string;
  status: string;
  chat_status: "START" | "PENDING" | "VALIDATE" | "COMPLETE" | string;
  initiated_by_email: string;
  initiated_by_name: string;
  assigned_coordinator_email: string;
  participants?: { email: string; name: string; role: string }[];
  garage_id: string | null;
  garage_name: string | null;
  rdv_datetime: string | null;
  repair_cost: number | null;
  bon_de_commande: BonDeCommandeData | null;
  current_mileage: number;
  last_vidange_km: number;
  recent_tickets_30d: { id: string; ticket_type: string; status: string; created_at: string }[];
  message_count: number;
  last_message: {
    id: string;
    message_type: string;
    sender_name: string;
    body: string;
    created_at: string;
  } | null;
  messages: TicketChatMessageItem[];
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

interface TicketChatMessengerProps {
  currentUserEmail?: string;
  currentUserName?: string;
  currentUserRole?: string;
  initialThreadId?: string | null;
  onOpenGaragesTab?: () => void;
  compactModal?: boolean;
  onCloseModal?: () => void;
}

const STATUS_STEPS = ["START", "PENDING", "VALIDATE", "COMPLETE"] as const;

function getTeamChatPeerName(
  thread: Pick<TicketChatThread, "driver_name" | "initiated_by_email" | "initiated_by_name" | "assigned_coordinator_email">,
  viewerEmail: string
): string {
  const me = (viewerEmail || "").toLowerCase();
  const recipient = (thread.assigned_coordinator_email || "").toLowerCase();
  if (me && recipient && me === recipient) {
    return thread.initiated_by_name || "Direction";
  }
  return thread.driver_name || "Équipe";
}

function statusPillClasses(status: string) {
  switch (status) {
    case "START":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "PENDING":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "VALIDATE":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "COMPLETE":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

export default function TicketChatMessenger({
  currentUserEmail = "",
  currentUserName = "",
  currentUserRole = "",
  initialThreadId = null,
  onOpenGaragesTab,
  compactModal = false,
  onCloseModal,
}: TicketChatMessengerProps) {
  const [threads, setThreads] = useState<TicketChatThread[]>([]);
  const [garages, setGarages] = useState<ServiceGarageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(initialThreadId);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [sending, setSending] = useState(false);

  // Salma Garage + BC Controls
  const [selectedGarageId, setSelectedGarageId] = useState<string>("");
  const [rdvInput, setRdvInput] = useState("Demain à 10h00");
  const [priceInput, setPriceInput] = useState("450");
  const [submittingBc, setSubmittingBc] = useState(false);

  // Complete Modal / Odometer optional
  const [closingKm, setClosingKm] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [waSendingId, setWaSendingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Admin-only Direct Team Chat picker + Universal New Ticket Chat + Add Colleague
  const [teamMembers, setTeamMembers] = useState<{ id: string; name: string; email: string; role: string }[]>([]);
  const [showNewTeamChat, setShowNewTeamChat] = useState(false);
  const [creatingTeamChat, setCreatingTeamChat] = useState(false);
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);
  const [showAddColleague, setShowAddColleague] = useState(false);
  const [addingColleague, setAddingColleague] = useState(false);

  // Sound & desktop notification controls
  const [soundMuted, setSoundMuted] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("default");
  const [readMap, setReadMap] = useState<Record<string, string>>({});

  useEffect(() => {
    initChatAudioUnlock();
    setSoundMuted(isChatSoundMuted());
    setNotifPermission(getDesktopNotificationPermission());
    setReadMap(getChatReadMap());
    const onReadUpdate = () => setReadMap(getChatReadMap());
    window.addEventListener("gocab_chat_read_updated", onReadUpdate);
    return () => window.removeEventListener("gocab_chat_read_updated", onReadUpdate);
  }, []);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastSeenLatestMsgIdRef = useRef<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3500);
  };

  const fetchThreads = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/ticket-chats", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: TicketChatThread[] = data.threads || [];
      let newestId: string | null = null;
      let newestTs = 0;
      for (const t of list) {
        const lm = t.messages?.[t.messages.length - 1];
        if (lm) {
          const ts = new Date(lm.created_at).getTime();
          if (ts > newestTs) {
            newestTs = ts;
            newestId = lm.id;
          }
        }
      }
      if (newestId) lastSeenLatestMsgIdRef.current = newestId;
      setThreads(list);
      setActiveId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (e) {
      console.error("Failed to fetch ticket chats:", e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const fetchGarages = useCallback(async () => {
    try {
      const res = await fetch("/api/garages?active=true", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setGarages(data.garages || []);
    } catch {}
  }, []);

  const handleLiveRefresh = useCallback(() => {
    fetchThreads(true);
    fetchGarages();
  }, [fetchThreads, fetchGarages]);

  const { notifyMutation } = useLiveSync("tickets", handleLiveRefresh);

  useEffect(() => {
    fetchThreads();
    fetchGarages();
  }, [fetchThreads, fetchGarages]);

  useEffect(() => {
    if (initialThreadId) setActiveId(initialThreadId);
  }, [initialThreadId]);

  // Real-time Server-Sent Events (SSE) push stream -> sub-1-second live delivery
  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    const es = new EventSource("/api/ticket-chats/stream");

    es.addEventListener("message", (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data);
        const ticketId: string = payload.ticketId;
        const msg: TicketChatMessageItem = payload.message;
        if (!ticketId || !msg?.id) return;

        lastSeenLatestMsgIdRef.current = msg.id;
        const myEmail = (currentUserEmail || "").toLowerCase();
        const isFromMe = myEmail && (msg.sender_email || "").toLowerCase() === myEmail;

        let existed = false;
        setThreads((prev) => {
          const found = prev.find((t) => t.id === ticketId);
          if (!found) return prev;
          existed = true;
          if (found.messages.some((m) => m.id === msg.id)) return prev;

          const cleaned = isFromMe
            ? found.messages.filter(
                (m) => !(m.id.startsWith("opt-") && m.body === msg.body)
              )
            : found.messages;

          const updated: TicketChatThread = {
            ...found,
            chat_status: payload.chatStatus || found.chat_status,
            messages: [...cleaned, msg],
            message_count: cleaned.length + 1,
            last_message: {
              id: msg.id,
              message_type: msg.message_type,
              sender_name: msg.sender_name,
              body: msg.body,
              created_at: msg.created_at,
            },
            updated_at: msg.created_at,
          };
          return [updated, ...prev.filter((t) => t.id !== ticketId)];
        });

        if (!existed) {
          fetchThreads(true);
        }
      } catch {}
    });

    return () => {
      es.close();
    };
  }, [currentUserEmail, fetchThreads]);

  const activeThread = threads.find((t) => t.id === activeId) || null;

  // Auto-select matching garage & default price when switching active thread
  useEffect(() => {
    if (!activeThread || garages.length === 0) return;
    const match =
      garages.find((g) => g.service_types.includes(activeThread.ticket_type)) || garages[0];
    if (match) {
      setSelectedGarageId(match.id);
      const defPrice = match.default_prices?.[activeThread.ticket_type];
      setPriceInput(defPrice !== undefined ? String(defPrice) : "450");
    }
  }, [activeThread?.id, garages]);

  // Jump directly to last message whenever active thread or messages change, and mark thread read
  useEffect(() => {
    if (!activeThread) return;
    const latestIso = activeThread.messages?.[activeThread.messages.length - 1]?.created_at;
    markThreadRead(activeThread.id, latestIso);
    setReadMap(getChatReadMap());
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
    });
  }, [activeThread?.id, activeThread?.messages?.length]);

  const userEmailLower = currentUserEmail.toLowerCase();
  const isStrictAdmin =
    userEmailLower === "mouad.koudia@gocab.io" ||
    currentUserRole.toUpperCase() === "ADMIN";
  const isAdmin =
    isStrictAdmin || currentUserRole.toUpperCase() === "OPS_MANAGER";
  const isSalma = userEmailLower.includes("salma") || isAdmin;
  const isInitiator =
    !!activeThread &&
    (userEmailLower === (activeThread.initiated_by_email || "").toLowerCase() || isAdmin);

  useEffect(() => {
    if ((!showNewTeamChat && !showAddColleague) || teamMembers.length > 0) return;
    fetch("/api/ticket-chats/team?includeSelf=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.members) setTeamMembers(d.members);
      })
      .catch(() => {});
  }, [showNewTeamChat, showAddColleague, teamMembers.length]);

  const handleAddColleague = async (member: { name: string; email: string; role: string }) => {
    if (!activeThread || addingColleague) return;
    setAddingColleague(true);
    try {
      const res = await fetch(`/api/ticket-chats/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_PARTICIPANT",
          email: member.email,
          name: member.name,
          role: member.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur ajout collègue");
      setShowAddColleague(false);
      await fetchThreads(true);
      notifyMutation("tickets");
      showToast(`${member.name} ajouté(e) à la discussion !`);
    } catch (err: any) {
      showToast(err?.message || "Impossible d'ajouter ce collègue.");
    } finally {
      setAddingColleague(false);
    }
  };

  const handleStartDirectTeamChat = async (member: { name: string; email: string }) => {
    if (creatingTeamChat) return;
    setCreatingTeamChat(true);
    try {
      const res = await fetch("/api/ticket-chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "DIRECT_TEAM",
          recipient_email: member.email,
          recipient_name: member.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur ouverture chat");
      await fetchThreads(true);
      setActiveId(data.ticketId);
      setShowNewTeamChat(false);
      notifyMutation("tickets");
      showToast(`Discussion ouverte avec ${member.name} !`);
    } catch (err: any) {
      showToast(err?.message || "Impossible d'ouvrir le chat.");
    } finally {
      setCreatingTeamChat(false);
    }
  };

  const filteredThreads = threads.filter((t) => {
    if (statusFilter !== "ALL" && t.chat_status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        t.plate_number.toLowerCase().includes(q) ||
        t.driver_name.toLowerCase().includes(q) ||
        t.service_label.toLowerCase().includes(q) ||
        (t.garage_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageInput.trim()) return;
    const text = messageInput.trim();
    const targetId = activeThread.id;
    const tempId = `opt-${Date.now()}`;
    const optimisticMsg: TicketChatMessageItem = {
      id: tempId,
      ticket_id: targetId,
      sender_email: currentUserEmail || "me@gocab.io",
      sender_name: currentUserName || "Vous",
      sender_role: currentUserRole || "FLEET_PERF_MANAGER",
      message_type: "TEXT",
      body: text,
      metadata: null,
      created_at: new Date().toISOString(),
    };

    // 0ms instant optimistic UI update
    setMessageInput("");
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? {
              ...t,
              messages: [...t.messages, optimisticMsg],
              message_count: t.message_count + 1,
              last_message: {
                id: tempId,
                message_type: "TEXT",
                sender_name: optimisticMsg.sender_name,
                body: text,
                created_at: optimisticMsg.created_at,
              },
            }
          : t
      )
    );

    try {
      const res = await fetch(`/api/ticket-chats/${targetId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Erreur envoi message");
      }
      // Replace optimistic message with confirmed server message (no full thread reload!)
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== targetId) return t;
          const nextMsgs = t.messages.map((m) => (m.id === tempId && data.message ? data.message : m));
          if (data.systemMessage && !nextMsgs.some((m) => m.id === data.systemMessage.id)) {
            nextMsgs.push(data.systemMessage);
          }
          return {
            ...t,
            chat_status: data.chat_status || t.chat_status,
            messages: nextMsgs,
            last_message: data.message
              ? {
                  id: data.message.id,
                  message_type: data.message.message_type,
                  sender_name: data.message.sender_name,
                  body: data.message.body,
                  created_at: data.message.created_at,
                }
              : t.last_message,
          };
        })
      );
      notifyMutation("tickets");
    } catch (err: any) {
      // Rollback optimistic message on error
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? { ...t, messages: t.messages.filter((m) => m.id !== tempId) }
            : t
        )
      );
      setMessageInput(text);
      showToast(err?.message || "Erreur lors de l'envoi.");
    }
  };

  const handleMarkPending = async () => {
    if (!activeThread) return;
    try {
      const res = await fetch(`/api/ticket-chats/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SET_PENDING" }),
      });
      if (!res.ok) throw new Error("Impossible de passer en Pending");
      await fetchThreads(true);
      notifyMutation("tickets");
      showToast("Statut passé à PENDING.");
    } catch (err: any) {
      showToast(err?.message || "Erreur");
    }
  };

  const handleConfirmBcAndValidate = async () => {
    if (!activeThread || !selectedGarageId || submittingBc) return;
    setSubmittingBc(true);
    try {
      const res = await fetch(`/api/ticket-chats/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONFIRM_BC_VALIDATE",
          garage_id: selectedGarageId,
          rdv_datetime: rdvInput.trim() || "Aujourd'hui",
          price_ttc: Number(priceInput) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur confirmation BC");
      await fetchThreads(true);
      notifyMutation("all");
      showToast(`BC ${data.bc_number} confirmé et sauvegardé ! Message chauffeur prêt.`);
    } catch (err: any) {
      showToast(err?.message || "Erreur lors de la création du BC.");
    } finally {
      setSubmittingBc(false);
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast("Message copié dans le presse-papiers !");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast("Copie impossible — sélectionnez le texte manuellement.");
    }
  };

  const handleSendWhatsApp = async (thread: TicketChatThread, text: string, lang: string) => {
    if (!thread.driver_phone) {
      showToast("Aucun numéro de téléphone enregistré pour ce chauffeur.");
      return;
    }
    setWaSendingId(`${thread.id}-${lang}`);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneNumber: thread.driver_phone,
          text,
          contactName: thread.driver_name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur d'envoi WhatsApp");

      await fetch(`/api/ticket-chats/${thread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOG_WHATSAPP_SENT", lang }),
      });
      await fetchThreads(true);
      notifyMutation("tickets");
      showToast(`Message RDV (${lang}) envoyé sur WhatsApp à ${thread.driver_name} !`);
    } catch (err: any) {
      showToast(err?.message || "Échec WhatsApp — utilisez le bouton Copier.");
    } finally {
      setWaSendingId(null);
    }
  };

  const handleCompleteThread = async () => {
    if (!activeThread) return;
    try {
      const res = await fetch(`/api/ticket-chats/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE",
          new_mileage: closingKm ? Number(closingKm) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Impossible de clôturer");
      setClosingKm("");
      await fetchThreads(true);
      notifyMutation("tickets");
      showToast(`Discussion ${activeThread.plate_number} clôturée (Ticket RESOLVED).`);
    } catch (err: any) {
      showToast(err?.message || "Erreur lors de la clôture.");
    }
  };

  const selectedGarage = garages.find((g) => g.id === selectedGarageId) || null;
  const openCount = threads.filter((t) => t.chat_status !== "COMPLETE").length;

  return (
    <div className={`space-y-4 ${compactModal ? "h-full flex flex-col" : ""}`}>
      {toast && (
        <div className="fixed bottom-5 right-5 z-[90] bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl border border-slate-700">
          {toast}
        </div>
      )}

      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">Ticket Messenger Flotte</h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {openCount} actif(s)
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Discussions par Immatriculation (Aziz / Mehdi ↔ Salma) · Ticket, BC &amp; Dépenses sauvegardés automatiquement
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => {
              const next = !soundMuted;
              setSoundMuted(next);
              setChatSoundMuted(next);
              if (!next) playMessageNotificationSound();
            }}
            title={soundMuted ? "Activer le son des messages" : "Couper le son"}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
          >
            {soundMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-500" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
            )}
          </button>
          {notifPermission !== "granted" && notifPermission !== "unsupported" && (
            <button
              type="button"
              onClick={async () => {
                const perm = await requestDesktopNotificationPermission();
                setNotifPermission(perm);
                if (perm === "granted") {
                  playMessageNotificationSound();
                  showToast("Notifications sur l'ordinateur activées !");
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold"
            >
              <Bell className="w-3.5 h-3.5" />
              Activer Notifs PC
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewTicketModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau Ticket
          </button>
          {isStrictAdmin && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNewTeamChat((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                + Nouveau Chat Équipe
              </button>
              {showNewTeamChat && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-2xl z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-900 text-white text-xs font-bold flex items-center justify-between">
                    <span>Démarrer un chat équipe</span>
                    <button
                      type="button"
                      onClick={() => setShowNewTeamChat(false)}
                      className="p-0.5 rounded hover:bg-white/20"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {teamMembers.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Chargement de l&apos;équipe...
                      </div>
                    ) : (
                      teamMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={creatingTeamChat}
                          onClick={() => handleStartDirectTeamChat(m)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50 transition flex items-center justify-between gap-2 disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">{m.name}</div>
                            <div className="text-[10px] text-slate-500 truncate">{m.email}</div>
                          </div>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                            {m.role}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {onOpenGaragesTab && (
            <button
              onClick={onOpenGaragesTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-700"
            >
              <Wrench className="w-3.5 h-3.5" />
              Annuaire Garages
            </button>
          )}
          <button
            onClick={() => fetchThreads()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
          {compactModal && onCloseModal && (
            <button
              onClick={onCloseModal}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messenger Split Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-[600px]">
        {/* Left Sidebar — Threads labeled by Immatriculation */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par immat, chauffeur, garage..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex gap-1 overflow-x-auto pb-0.5 text-[11px]">
              {["ALL", ...STATUS_STEPS].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap border transition ${
                    statusFilter === st
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {st === "ALL" ? "Tous" : st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[560px]">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Chargement...</div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aucune discussion trouvée. Initiez une demande Vidange / AdBlue / Réparation depuis <strong>Encaissement</strong>.
              </div>
            ) : (
              filteredThreads.map((t) => {
                const selected = t.id === activeId;
                const unread = getUnreadCountForThread(t, userEmailLower, readMap);
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setActiveId(t.id);
                      markThreadRead(t.id, t.messages?.[t.messages.length - 1]?.created_at);
                      setReadMap(getChatReadMap());
                    }}
                    className={`w-full text-left p-3.5 transition ${
                      unread > 0
                        ? "bg-blue-600 text-white border-l-4 border-blue-800"
                        : selected
                        ? "bg-slate-50 border-l-4 border-indigo-600"
                        : "bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`font-mono font-bold text-xs ${
                          unread > 0 ? "text-white" : "text-slate-900"
                        }`}
                      >
                        {t.ticket_type === "TEAM_CHAT"
                          ? `💬 ${getTeamChatPeerName(t, userEmailLower)}`
                          : `${t.plate_number} · ${t.service_label}`}
                      </span>
                      {unread > 0 ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white text-blue-700">
                          {unread} nouveau
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClasses(
                            t.chat_status
                          )}`}
                        >
                          {t.chat_status}
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs font-medium truncate ${
                        unread > 0 ? "text-blue-100" : "text-slate-700"
                      }`}
                    >
                      {t.driver_name}{" "}
                      <span className={unread > 0 ? "text-blue-200 font-normal" : "text-slate-400 font-normal"}>
                        ({t.initiated_by_name.split(" ")[0]} ↔ {t.ticket_type === "TEAM_CHAT" ? t.driver_name.split(" ")[0] : "Salma"})
                      </span>
                    </div>
                    <div
                      className={`text-[11px] truncate mt-0.5 ${
                        unread > 0 ? "text-white font-semibold" : "text-slate-500"
                      }`}
                    >
                      {t.last_message?.body || t.description}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane — Active Messenger Conversation */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden">
          {!activeThread ? (
            <div className="flex-1 flex items-center justify-center p-10 text-center text-xs text-slate-400">
              Sélectionnez une discussion par immatriculation à gauche.
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-indigo-600 text-white">
                      {activeThread.ticket_type === "TEAM_CHAT"
                        ? `💬 ${getTeamChatPeerName(activeThread, userEmailLower)}`
                        : activeThread.plate_number}
                    </span>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800">
                      {activeThread.service_label}
                    </span>
                    {activeThread.ticket_type !== "TEAM_CHAT" && (
                      <span className="text-xs text-slate-600 font-medium">
                        {activeThread.driver_name} ·{" "}
                        <span className="font-mono">{activeThread.driver_phone || "Sans tél"}</span>
                      </span>
                    )}
                  </div>

                  {/* Add Colleague + Initiator-only Complete action */}
                  <div className="flex items-center gap-2 relative">
                    {activeThread.chat_status !== "COMPLETE" && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowAddColleague((prev) => !prev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-700 text-xs font-bold"
                          title="Ajouter un collègue à cette discussion"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
                          + Collègue
                        </button>
                        {showAddColleague && (
                          <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl z-40 overflow-hidden">
                            <div className="px-3 py-2 bg-slate-900 text-white text-[11px] font-bold flex items-center justify-between">
                              <span>Ajouter un collègue</span>
                              <button
                                type="button"
                                onClick={() => setShowAddColleague(false)}
                                className="p-0.5 rounded hover:bg-white/20"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                              {teamMembers
                                .filter(
                                  (m) =>
                                    !(activeThread.participants || []).some(
                                      (p) => p.email.toLowerCase() === m.email.toLowerCase()
                                    )
                                )
                                .map((m) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    disabled={addingColleague}
                                    onClick={() => handleAddColleague(m)}
                                    className="w-full text-left px-3 py-2 hover:bg-indigo-50 flex items-center justify-between gap-2 text-xs disabled:opacity-50"
                                  >
                                    <span className="font-semibold text-slate-900 truncate">
                                      {m.name}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                                      {m.role}
                                    </span>
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {activeThread.chat_status === "VALIDATE" && isInitiator && (
                      <div className="flex items-center gap-1.5">
                        {activeThread.ticket_type === "Vidange" && (
                          <input
                            type="number"
                            value={closingKm}
                            onChange={(e) => setClosingKm(e.target.value)}
                            placeholder="KM actuel (opt.)"
                            className="w-28 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                          />
                        )}
                        <button
                          onClick={handleCompleteThread}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Clôturer (Complete)
                        </button>
                      </div>
                    )}
                    {activeThread.chat_status === "VALIDATE" && !isInitiator && (
                      <span className="text-[11px] text-slate-500">
                        En attente clôture par {activeThread.initiated_by_name}
                      </span>
                    )}
                  </div>
                </div>

                {/* Participants Chips Strip */}
                {activeThread.participants && activeThread.participants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="text-slate-500 font-semibold">👥 Participants :</span>
                    {activeThread.participants.map((p) => (
                      <span
                        key={p.email}
                        className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold"
                      >
                        {p.name}
                      </span>
                    ))}
                  </div>
                )}

                {/* 4-Stage Status Stepper + Anti-Abuse Strip (Fleet Tickets only) */}
                {activeThread.ticket_type !== "TEAM_CHAT" && (
                  <>
                    <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                      {STATUS_STEPS.map((step, idx) => {
                        const currentIdx = STATUS_STEPS.indexOf(activeThread.chat_status as any);
                        const reached = idx <= currentIdx;
                        return (
                          <div
                            key={step}
                            className={`py-1 px-2 rounded-lg text-center font-bold border ${
                              reached
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white text-slate-400 border-slate-200"
                            }`}
                          >
                            {idx + 1}. {step}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-slate-600">
                      <span>
                        KM véhicule :{" "}
                        <strong className="font-mono text-slate-900">
                          {activeThread.current_mileage.toLocaleString("fr-FR")} km
                        </strong>{" "}
                        · Dern. Vidange :{" "}
                        <strong className="font-mono text-slate-900">
                          {activeThread.last_vidange_km.toLocaleString("fr-FR")} km
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {activeThread.recent_tickets_30d.length > 0 && (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        Historique 30j :{" "}
                        <strong className="text-slate-900">
                          {activeThread.recent_tickets_30d.length === 0
                            ? "Aucun ticket récent"
                            : `${activeThread.recent_tickets_30d.length} ticket(s) (${activeThread.recent_tickets_30d
                                .map((r) => r.ticket_type)
                                .join(", ")})`}
                        </strong>
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Messages Stream */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[360px] bg-slate-50/30">
                {activeThread.messages.map((m) => {
                  const timeStr = new Date(m.created_at).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  if (m.message_type === "SYSTEM") {
                    return (
                      <div
                        key={m.id}
                        className="mx-auto w-fit max-w-full text-center text-[11px] text-slate-500 bg-slate-100 border border-slate-200 rounded-full px-3 py-1"
                      >
                        {m.body} · {timeStr}
                      </div>
                    );
                  }

                  if (m.message_type === "BC_CARD") {
                    const bc: BonDeCommandeData | null =
                      m.metadata?.bon_de_commande || activeThread.bon_de_commande;
                    return (
                      <div
                        key={m.id}
                        className="border border-indigo-200 bg-indigo-50/60 rounded-2xl p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-indigo-900 flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-indigo-600" />
                            Bon de Commande N° {m.metadata?.bc_number || bc?.bc_number}
                          </div>
                          <span className="font-mono font-bold text-indigo-900 bg-white px-2.5 py-0.5 rounded-lg border border-indigo-200">
                            {m.metadata?.price_ttc ?? bc?.total_ttc ?? 0} MAD TTC
                          </span>
                        </div>
                        <div className="text-slate-700">
                          Garage : <strong>{m.metadata?.garage_name}</strong> · RDV :{" "}
                          <strong>{m.metadata?.rdv_datetime}</strong>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Sauvegardé automatiquement dans Tickets, Dépenses Flotte &amp; Factures.
                          </div>
                        </div>
                        {bc && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => printBonDeCommande(bc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="w-3.5 h-3.5" /> Imprimer BC
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadBonDeCommandePdf(bc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700"
                            >
                              <Download className="w-3.5 h-3.5" /> Télécharger PDF
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (m.message_type === "DRIVER_TEMPLATE") {
                    const frText = m.metadata?.fr || m.body;
                    const arText = m.metadata?.ar || "";
                    return (
                      <div
                        key={m.id}
                        className="border border-purple-200 bg-purple-50/50 rounded-2xl p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-purple-900">
                            📋 Message Chauffeur (Prêt à copier / envoyer)
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyText(frText, `${m.id}-fr`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:border-purple-400"
                            >
                              {copiedKey === `${m.id}-fr` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              Copier FR
                            </button>
                            {arText && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(arText, `${m.id}-ar`)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700 hover:border-purple-400"
                              >
                                {copiedKey === `${m.id}-ar` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                Copier AR
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={waSendingId === `${activeThread.id}-AR`}
                              onClick={() =>
                                handleSendWhatsApp(activeThread, arText || frText, arText ? "AR" : "FR")
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold"
                            >
                              <Send className="w-3 h-3" />
                              {waSendingId === `${activeThread.id}-AR`
                                ? "Envoi..."
                                : "Envoyer WhatsApp"}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <pre className="whitespace-pre-wrap font-sans bg-white border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-800">
                            {frText}
                          </pre>
                          {arText && (
                            <pre
                              dir="rtl"
                              className="whitespace-pre-wrap font-sans bg-white border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-800 text-right"
                            >
                              {arText}
                            </pre>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const isMine =
                    userEmailLower && m.sender_email.toLowerCase() === userEmailLower;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      <span className="text-[10px] text-slate-400 mb-0.5 px-1">
                        {m.sender_name} · {timeStr}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          isMine
                            ? "bg-indigo-600 text-white rounded-br-sm"
                            : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Salma Action Bar: Select Garage + RDV + Auto-BC -> VALIDATE (Fleet Tickets only) */}
              {isSalma &&
                activeThread.ticket_type !== "TEAM_CHAT" &&
                (activeThread.chat_status === "START" ||
                  activeThread.chat_status === "PENDING") && (
                  <div className="border-t border-slate-200 bg-indigo-50/40 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-900">
                        Coordination Salma — Fixer RDV &amp; Confirmer le Bon de Commande (BC)
                      </span>
                      {activeThread.chat_status === "START" && (
                        <button
                          type="button"
                          onClick={handleMarkPending}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-[11px] font-bold"
                        >
                          <Clock className="w-3 h-3" /> Passer en Pending
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Garage partenaire
                        </label>
                        <select
                          value={selectedGarageId}
                          onChange={(e) => {
                            const gId = e.target.value;
                            setSelectedGarageId(gId);
                            const g = garages.find((x) => x.id === gId);
                            if (g) {
                              const p = g.default_prices?.[activeThread.ticket_type];
                              if (p !== undefined) setPriceInput(String(p));
                            }
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {garages.length === 0 && <option value="">Aucun garage actif</option>}
                          {garages.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.city})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Date &amp; Heure RDV
                        </label>
                        <input
                          value={rdvInput}
                          onChange={(e) => setRdvInput(e.target.value)}
                          placeholder="Demain à 10h00"
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Prix BC (MAD TTC)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={priceInput}
                          onChange={(e) => setPriceInput(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    {selectedGarage && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-[11px] text-slate-600">
                        <span>
                          📍 <strong>{selectedGarage.address}</strong> · 👤{" "}
                          <strong>{selectedGarage.contact_name}</strong> ({selectedGarage.contact_phone})
                        </span>
                        <button
                          type="button"
                          disabled={submittingBc}
                          onClick={handleConfirmBcAndValidate}
                          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs shadow-sm"
                        >
                          {submittingBc
                            ? "Création BC..."
                            : "Confirmer RDV + Créer BC & Valider"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* Message Composer */}
              {activeThread.chat_status !== "COMPLETE" ? (
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
                >
                  <input
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder={`Écrire dans ${activeThread.plate_number} (${currentUserName || "Vous"})...`}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Envoyer
                  </button>
                </form>
              ) : (
                <div className="p-3 border-t border-slate-200 bg-emerald-50 text-center text-xs font-semibold text-emerald-700">
                  ✅ Discussion clôturée (COMPLETE) — Ticket résolu et archivé dans l'historique.
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <NewTicketChatModal
        isOpen={showNewTicketModal}
        onClose={() => setShowNewTicketModal(false)}
        onCreated={async (ticketId, duplicateReused) => {
          await fetchThreads(true);
          setActiveId(ticketId);
          notifyMutation("tickets");
          showToast(
            duplicateReused
              ? "Ticket déjà actif — discussion ouverte !"
              : "Nouveau Ticket Chat créé avec les collègues concernés !"
          );
        }}
      />
    </div>
  );
}
