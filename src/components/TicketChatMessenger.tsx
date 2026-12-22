"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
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
  Plus,
  UserPlus,
  Paperclip,
  PanelRight,
  ChevronDown,
  ChevronRight,
  Car,
  Phone,
  ShieldCheck,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";
import { useLiveSync } from "@/context/LiveSyncContext";
import NewTicketChatModal from "./NewTicketChatModal";
import BonDeCommandeModal from "./BonDeCommandeModal";
import GarageIcon from "./icons/GarageIcon";
import AgentAvatarBadge from "./AgentAvatarBadge";
import type { AgentAvatarConfig } from "@/lib/agent-avatar";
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
import {
  type ChatAttachment,
  CHAT_FILE_ACCEPT,
  MAX_CHAT_FILES_PER_BATCH,
  isChatImage,
  isChatPdf,
  formatFileSize,
  prepareChatAttachment,
  downloadChatAttachment,
  openChatAttachmentInNewTab,
} from "@/lib/chat-attachments";
import type { ServiceGarageItem } from "./GarageDirectoryView";

export interface TicketChatMessageItem {
  id: string;
  ticket_id: string;
  sender_email: string;
  sender_name: string;
  sender_role: string;
  message_type: "TEXT" | "SYSTEM" | "BC_CARD" | "DRIVER_TEMPLATE" | "ATTACHMENT" | string;
  body: string;
  metadata?: any;
  created_at: string;
}

export interface VehicleInspectorInfo {
  year: number;
  vin: string;
  status: string;
  hub_city: string;
  fleet_manager_name: string;
  insurance_expiry_date: string | null;
  vignette_expiry_date: string | null;
  technical_inspection_expiry: string | null;
  documents: {
    id?: string;
    name: string;
    fileUrl?: string;
    fileType?: string;
    category?: string;
  }[];
}

export interface TicketChatThread {
  id: string;
  vehicle_id: string;
  plate_number: string;
  make_model: string;
  vehicle_info?: VehicleInspectorInfo | null;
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
  thread: Pick<
    TicketChatThread,
    "driver_name" | "initiated_by_email" | "initiated_by_name" | "assigned_coordinator_email"
  >,
  viewerEmail: string
): string {
  const me = (viewerEmail || "").toLowerCase();
  const recipient = (thread.assigned_coordinator_email || "").toLowerCase();
  if (me && recipient && me === recipient) {
    return thread.initiated_by_name || "Direction";
  }
  return thread.driver_name || "Équipe";
}

function initialsOf(name: string): string {
  const parts = (name || "GC").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function avatarColorFor(seed: string): string {
  const colors = [
    "bg-[#4F46E5] text-white",
    "bg-[#EA6A2B] text-white",
    "bg-[#0D9488] text-white",
    "bg-[#2563EB] text-white",
    "bg-[#7C3AED] text-white",
    "bg-[#D97706] text-white",
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return colors[Math.abs(hash) % colors.length];
}

function serviceBadgeMonogram(ticketType: string): { code: string; bg: string } {
  switch (ticketType) {
    case "Vidange":
      return { code: "VD", bg: "bg-[#4F46E5] text-white" };
    case "AdBleu":
      return { code: "AB", bg: "bg-[#0284C7] text-white" };
    case "Repair":
      return { code: "RP", bg: "bg-[#EA6A2B] text-white" };
    case "Accident":
      return { code: "AC", bg: "bg-[#DC2626] text-white" };
    case "VEHICLE_RECOVERY":
      return { code: "RC", bg: "bg-[#D97706] text-white" };
    case "GARAGE_RECOVERY":
      return { code: "RG", bg: "bg-[#0D9488] text-white" };
    default:
      return { code: "TC", bg: "bg-slate-700 text-white" };
  }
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

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

function isImageMimeOrUrl(type?: string, url?: string): boolean {
  if (type && type.toLowerCase().startsWith("image/")) return true;
  if (url && /^data:image\//i.test(url)) return true;
  if (url && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) return true;
  return false;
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
  const [statusFilter, setStatusFilter] = useState<string>("ACTIVE");
  const [closingThreadId, setClosingThreadId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  // Left sidebar collapsible groups
  const [fleetGroupOpen, setFleetGroupOpen] = useState(true);
  const [directGroupOpen, setDirectGroupOpen] = useState(true);

  // Right inspector panel state
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightMediaTab, setRightMediaTab] = useState<"MEDIA" | "DOCS">("MEDIA");
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);

  // Salma Garage Location + Separate Full BC Modal Controls
  const [selectedGarageId, setSelectedGarageId] = useState<string>("");
  const [rdvInput, setRdvInput] = useState("Demain à 10h00");
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [showBcModal, setShowBcModal] = useState(false);
  const [submittingBc, setSubmittingBc] = useState(false);

  // Complete & feedback state
  const [closingKm, setClosingKm] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [waSendingId, setWaSendingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Team picker, New Ticket modal & Add Colleague
  const [teamMembers, setTeamMembers] = useState<
    {
      id: string;
      name: string;
      email: string;
      role: string;
      avatarConfig?: AgentAvatarConfig | null;
      signatureColor?: string;
    }[]
  >([]);
  const [showNewTeamChat, setShowNewTeamChat] = useState(false);
  const [creatingTeamChat, setCreatingTeamChat] = useState(false);
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);
  const [showAddColleague, setShowAddColleague] = useState(false);
  const [addingColleague, setAddingColleague] = useState(false);

  // Sound & desktop notification controls
  const [soundMuted, setSoundMuted] = useState(false);
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [readMap, setReadMap] = useState<Record<string, string>>({});

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSeenLatestMsgIdRef = useRef<string | null>(null);
  const threadsRef = useRef<TicketChatThread[]>([]);
  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  const hydrateSingleThread = useCallback(async (ticketId: string) => {
    try {
      const res = await fetch(`/api/ticket-chats?ticketId=${encodeURIComponent(ticketId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const hydrated: TicketChatThread | undefined = data.threads?.[0];
      if (!hydrated) return;
      setThreads((prev) =>
        prev.some((t) => t.id === ticketId)
          ? prev.map((t) => (t.id === ticketId ? hydrated : t))
          : [hydrated, ...prev]
      );
    } catch {}
  }, []);

  useEffect(() => {
    initChatAudioUnlock();
    setSoundMuted(isChatSoundMuted());
    setNotifPermission(getDesktopNotificationPermission());
    setReadMap(getChatReadMap());
    const onReadUpdate = () => setReadMap(getChatReadMap());
    window.addEventListener("gocab_chat_read_updated", onReadUpdate);
    return () => window.removeEventListener("gocab_chat_read_updated", onReadUpdate);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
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
        const firstActive = list.find((t) => t.chat_status !== "COMPLETE");
        return firstActive?.id || null;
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
        const existedInRef = threadsRef.current.some((t) => t.id === ticketId);

        setThreads((prev) => {
          const found = prev.find((t) => t.id === ticketId);
          if (!found) {
            const provisional: TicketChatThread = {
              id: ticketId,
              vehicle_id: payload.vehicleId || "UNASSIGNED",
              plate_number: payload.plateNumber || "Équipe",
              make_model: "Dacia Logan",
              vehicle_info: null,
              driver_name: payload.driverName || "Équipe",
              driver_phone: "",
              ticket_type: payload.ticketType || "Repair",
              service_label: payload.serviceLabel || payload.ticketType || "Ticket",
              description: msg.body || "",
              status: payload.chatStatus === "COMPLETE" ? "RESOLVED" : "OPEN",
              chat_status: payload.chatStatus || "START",
              initiated_by_email: payload.initiatedByEmail || msg.sender_email || "",
              initiated_by_name: payload.initiatedByName || msg.sender_name || "Équipe",
              assigned_coordinator_email: payload.assignedCoordinatorEmail || "",
              participants: Array.isArray(payload.participants) ? payload.participants : [],
              garage_id: null,
              garage_name: null,
              rdv_datetime: null,
              repair_cost: null,
              bon_de_commande: null,
              current_mileage: 0,
              last_vidange_km: 0,
              recent_tickets_30d: [],
              message_count: 1,
              last_message: {
                id: msg.id,
                message_type: msg.message_type,
                sender_name: msg.sender_name,
                body: msg.body,
                created_at: msg.created_at,
              },
              messages: [msg],
              created_at: msg.created_at,
              updated_at: msg.created_at,
              resolved_at: null,
            };
            return [provisional, ...prev];
          }
          if (found.messages.some((m) => m.id === msg.id)) {
            if (payload.chatStatus && found.chat_status !== payload.chatStatus) {
              return prev.map((t) =>
                t.id === ticketId ? { ...t, chat_status: payload.chatStatus } : t
              );
            }
            return prev;
          }

          const cleaned = isFromMe
            ? found.messages.filter(
                (m) => !(m.id.startsWith("opt-") && m.body === msg.body)
              )
            : found.messages;

          const updated: TicketChatThread = {
            ...found,
            chat_status: payload.chatStatus || found.chat_status,
            status: payload.chatStatus === "COMPLETE" ? "RESOLVED" : found.status,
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

        if (!existedInRef) hydrateSingleThread(ticketId);
      } catch {}
    });

    return () => es.close();
  }, [currentUserEmail, hydrateSingleThread]);

  const filteredThreads = threads.filter((t) => {
    if (statusFilter === "ACTIVE") {
      if (t.chat_status === "COMPLETE") return false;
    } else if (statusFilter !== "ALL" && t.chat_status !== statusFilter) {
      return false;
    }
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

  const activeThread = filteredThreads.find((t) => t.id === activeId) || null;

  useEffect(() => {
    if (!activeThread || garages.length === 0) return;
    const match =
      garages.find((g) => g.service_types.includes(activeThread.ticket_type)) || garages[0];
    if (match) {
      setSelectedGarageId(match.id);
    }
  }, [activeThread?.id, garages]);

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
  // Garage location confirmation & BC creation in Ticket Chat enabled for Salma and Mouad
  const isSalma =
    userEmailLower === "salma.abouri@gocab.io" ||
    userEmailLower === "mouad.koudia@gocab.io";
  const isInitiator =
    !!activeThread &&
    (userEmailLower === (activeThread.initiated_by_email || "").toLowerCase() || isAdmin);

  useEffect(() => {
    fetch("/api/ticket-chats/team?includeSelf=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.members) setTeamMembers(d.members);
      })
      .catch(() => {});
  }, []);

  const findMemberProfile = useCallback(
    (emailOrName?: string | null) => {
      const key = (emailOrName || "").trim().toLowerCase();
      if (!key) return undefined;
      return teamMembers.find(
        (m) =>
          m.email.toLowerCase() === key ||
          m.name.toLowerCase() === key ||
          m.name.toLowerCase().includes(key) ||
          key.includes(m.name.toLowerCase())
      );
    },
    [teamMembers]
  );

  // Aggregate photos & documents for the Right Inspector Panel
  const { mediaItems, docItems } = useMemo(() => {
    const media: { id: string; name: string; url: string; source: string }[] = [];
    const docs: { id: string; name: string; url: string; source: string; size?: number }[] = [];
    if (!activeThread) return { mediaItems: media, docItems: docs };

    // 1. Attachments from chat messages
    for (const m of activeThread.messages || []) {
      const att = m.metadata?.attachment;
      if (att?.dataUrl) {
        if (isImageMimeOrUrl(att.type, att.dataUrl)) {
          media.push({
            id: m.id,
            name: att.name || "Photo",
            url: att.dataUrl,
            source: m.sender_name,
          });
        } else {
          docs.push({
            id: m.id,
            name: att.name || "Fichier",
            url: att.dataUrl,
            source: m.sender_name,
            size: att.size,
          });
        }
      }
    }

    // 2. Vehicle documents stored on the car profile
    for (const vd of activeThread.vehicle_info?.documents || []) {
      if (!vd.fileUrl) continue;
      if (isImageMimeOrUrl(vd.fileType, vd.fileUrl)) {
        media.push({
          id: vd.id || vd.name,
          name: vd.name,
          url: vd.fileUrl,
          source: vd.category || "Véhicule",
        });
      } else {
        docs.push({
          id: vd.id || vd.name,
          name: vd.name,
          url: vd.fileUrl,
          source: vd.category || "Véhicule",
        });
      }
    }

    return { mediaItems: media, docItems: docs };
  }, [activeThread]);

  const handleFilesSelected = async (files: FileList | File[]) => {
    const list = Array.from(files || []);
    if (list.length === 0) return;
    const allowedSlots = Math.max(0, MAX_CHAT_FILES_PER_BATCH - pendingAttachments.length);
    if (allowedSlots === 0) {
      showToast(`Maximum ${MAX_CHAT_FILES_PER_BATCH} fichiers par envoi.`);
      return;
    }
    const slice = list.slice(0, allowedSlots);
    if (list.length > allowedSlots) {
      showToast(`Limite de ${MAX_CHAT_FILES_PER_BATCH} fichiers par envoi atteinte.`);
    }
    setUploadingFiles(true);
    const prepared: ChatAttachment[] = [];
    for (const file of slice) {
      try {
        prepared.push(await prepareChatAttachment(file));
      } catch (err: any) {
        showToast(err?.message || `Fichier refusé : ${file.name}`);
      }
    }
    if (prepared.length > 0) {
      setPendingAttachments((prev) => [...prev, ...prepared]);
    }
    setUploadingFiles(false);
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesSelected(e.target.files);
    }
    e.target.value = "";
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || (!messageInput.trim() && pendingAttachments.length === 0)) return;
    const text = messageInput.trim();
    const atts = [...pendingAttachments];
    const targetId = activeThread.id;

    const sendBatch: { text: string; attachment: ChatAttachment | null }[] =
      atts.length > 0
        ? atts.map((att, idx) => ({
            text: idx === 0 ? text : "",
            attachment: att,
          }))
        : [{ text, attachment: null }];

    const baseNow = Date.now();
    const optimisticItems = sendBatch.map((item, idx) => {
      const tempId = `opt-${baseNow}-${idx}`;
      const displayBody = item.text || (item.attachment ? `📎 ${item.attachment.name}` : "");
      const msg: TicketChatMessageItem = {
        id: tempId,
        ticket_id: targetId,
        sender_email: currentUserEmail || "me@gocab.io",
        sender_name: currentUserName || "Vous",
        sender_role: currentUserRole || "FLEET_PERF_MANAGER",
        message_type: item.attachment ? "ATTACHMENT" : "TEXT",
        body: displayBody,
        metadata: item.attachment ? { attachment: item.attachment } : null,
        created_at: new Date(baseNow + idx).toISOString(),
      };
      return { tempId, msg, item };
    });

    const lastOpt = optimisticItems[optimisticItems.length - 1].msg;
    setMessageInput("");
    setPendingAttachments([]);
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? {
              ...t,
              messages: [...t.messages, ...optimisticItems.map((o) => o.msg)],
              message_count: t.message_count + optimisticItems.length,
              last_message: {
                id: lastOpt.id,
                message_type: lastOpt.message_type,
                sender_name: lastOpt.sender_name,
                body: lastOpt.body,
                created_at: lastOpt.created_at,
              },
            }
          : t
      )
    );

    setUploadingFiles(true);
    const failedAtts: ChatAttachment[] = [];
    let failedText = "";
    let anySuccess = false;

    for (const { tempId, item } of optimisticItems) {
      try {
        const res = await fetch(`/api/ticket-chats/${targetId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: item.text,
            attachment: item.attachment || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Erreur envoi message");

        anySuccess = true;
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== targetId) return t;
            const nextMsgs = t.messages.map((m) =>
              m.id === tempId && data.message ? data.message : m
            );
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
      } catch (err: any) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? { ...t, messages: t.messages.filter((m) => m.id !== tempId) }
              : t
          )
        );
        if (item.attachment) failedAtts.push(item.attachment);
        if (item.text && !failedText) failedText = item.text;
        showToast(err?.message || "Erreur lors de l'envoi.");
      }
    }

    if (failedText) setMessageInput(failedText);
    if (failedAtts.length > 0) setPendingAttachments((prev) => [...failedAtts, ...prev]);
    if (anySuccess) notifyMutation("tickets");
    setUploadingFiles(false);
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
      showToast(`Discussion ouverte avec ${member.name}`);
    } catch (err: any) {
      showToast(err?.message || "Impossible d'ouvrir le chat.");
    } finally {
      setCreatingTeamChat(false);
    }
  };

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
      showToast(`${member.name} ajouté(e) à la discussion`);
    } catch (err: any) {
      showToast(err?.message || "Impossible d'ajouter ce collègue.");
    } finally {
      setAddingColleague(false);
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
      showToast("Statut passé à PENDING");
    } catch (err: any) {
      showToast(err?.message || "Erreur");
    }
  };

  const handleConfirmGarageLocation = async () => {
    if (!activeThread || !selectedGarageId || confirmingLocation) return;
    setConfirmingLocation(true);
    try {
      const res = await fetch(`/api/ticket-chats/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONFIRM_GARAGE_LOCATION",
          garage_id: selectedGarageId,
          rdv_datetime: rdvInput.trim() || "Aujourd'hui",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur confirmation localisation");
      await fetchThreads(true);
      notifyMutation("tickets");
      showToast(`Localisation RDV envoyée (${data.garage_name})`);
    } catch (err: any) {
      showToast(err?.message || "Erreur confirmation garage");
    } finally {
      setConfirmingLocation(false);
    }
  };

  const handleConfirmBcAndValidate = async (savedBc: BonDeCommandeData) => {
    if (!activeThread || submittingBc) return;
    setSubmittingBc(true);
    try {
      const res = await fetch(`/api/ticket-chats/${activeThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONFIRM_BC_VALIDATE",
          garage_id: selectedGarageId || activeThread.garage_id || "",
          rdv_datetime: rdvInput.trim() || savedBc.execution_delay || "Aujourd'hui",
          price_ttc: Number(savedBc.total_ttc) || 0,
          bon_de_commande: savedBc,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur confirmation BC");
      setShowBcModal(false);
      await fetchThreads(true);
      notifyMutation("all");
      showToast(`BC ${data.bc_number} créé et sauvegardé`);
    } catch (err: any) {
      showToast(err?.message || "Erreur création BC");
    } finally {
      setSubmittingBc(false);
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast("Copié dans le presse-papiers");
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const handleSendWhatsApp = async (thread: TicketChatThread, text: string, lang: string) => {
    if (!thread.driver_phone) {
      showToast("Téléphone chauffeur manquant.");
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
      if (!res.ok) throw new Error(data.error || "Erreur WhatsApp");
      await fetch(`/api/ticket-chats/${thread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOG_WHATSAPP_SENT", lang }),
      });
      await fetchThreads(true);
      notifyMutation("tickets");
      showToast(`WhatsApp envoyé à ${thread.driver_name}`);
    } catch (err: any) {
      showToast(err?.message || "Échec WhatsApp");
    } finally {
      setWaSendingId(null);
    }
  };

  const handleCompleteThread = async () => {
    if (!activeThread || closingThreadId === activeThread.id) return;
    const targetId = activeThread.id;
    const targetPlate = activeThread.plate_number;
    const kmVal = closingKm ? Number(closingKm) : undefined;

    setClosingThreadId(targetId);

    // 0ms instant optimistic archive: mark COMPLETE, jump to next active chat
    setThreads((prev) => {
      const next = prev.map((t) =>
        t.id === targetId
          ? { ...t, chat_status: "COMPLETE", status: "RESOLVED", resolved_at: new Date().toISOString() }
          : t
      );
      if (statusFilter !== "COMPLETE") {
        const nextOpen = next.find((t) => t.id !== targetId && t.chat_status !== "COMPLETE");
        setActiveId(nextOpen?.id || null);
      }
      return next;
    });
    setClosingKm("");
    showToast(`Discussion ${targetPlate} clôturée et archivée`);

    try {
      const res = await fetch(`/api/ticket-chats/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE",
          new_mileage: kmVal,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Impossible de clôturer");
      notifyMutation("tickets");
    } catch (err: any) {
      // Rollback on failure
      await fetchThreads(true);
      showToast(err?.message || "Erreur lors de la clôture");
    } finally {
      setClosingThreadId(null);
    }
  };

  const fleetThreads = filteredThreads.filter((t) => t.ticket_type !== "TEAM_CHAT");
  const directThreads = filteredThreads.filter((t) => t.ticket_type === "TEAM_CHAT");
  const selectedGarage = garages.find((g) => g.id === selectedGarageId) || null;
  const isTeamChatActive = activeThread?.ticket_type === "TEAM_CHAT";

  const renderThreadRow = (t: TicketChatThread) => {
    const selected = t.id === activeId;
    const unread = getUnreadCountForThread(t, userEmailLower, readMap);
    const isTeam = t.ticket_type === "TEAM_CHAT";
    const peerName = isTeam ? getTeamChatPeerName(t, userEmailLower) : t.plate_number;
    const badge = serviceBadgeMonogram(t.ticket_type);
    const timeLabel = t.last_message?.created_at
      ? new Date(t.last_message.created_at).toLocaleTimeString("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

    return (
      <button
        key={t.id}
        type="button"
        onClick={() => {
          setActiveId(t.id);
          markThreadRead(t.id, t.messages?.[t.messages.length - 1]?.created_at);
          setReadMap(getChatReadMap());
        }}
        className={`w-full text-left px-3 py-2.5 flex items-center gap-3 rounded-xl transition ${
          unread > 0
            ? "bg-blue-600 text-white shadow-sm"
            : selected
            ? "bg-[#F3F5F9] text-slate-900"
            : "bg-white hover:bg-[#F8F9FB] text-slate-800"
        }`}
      >
        {isTeam ? (
          <AgentAvatarBadge
            name={peerName}
            email={findMemberProfile(peerName)?.email}
            avatarConfig={findMemberProfile(peerName)?.avatarConfig}
            signatureColor={findMemberProfile(peerName)?.signatureColor}
            size={36}
          />
        ) : (
          <div
            className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center font-bold text-xs ${
              unread > 0 ? "bg-white/20 text-white" : badge.bg
            }`}
          >
            {badge.code}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={`text-xs font-bold truncate ${
                unread > 0 ? "text-white" : "text-slate-900"
              }`}
            >
              {isTeam ? peerName : `${t.plate_number} · ${t.service_label}`}
            </span>
            <span
              className={`text-[10px] shrink-0 ${
                unread > 0 ? "text-blue-100" : "text-slate-400"
              }`}
            >
              {timeLabel}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <span
              className={`text-[11px] truncate ${
                unread > 0 ? "text-blue-50 font-medium" : "text-slate-500"
              }`}
            >
              {t.last_message?.body || t.driver_name}
            </span>
            {unread > 0 ? (
              <span className="px-1.5 py-0.5 rounded-full bg-white text-blue-700 text-[10px] font-black leading-none shrink-0">
                {unread}
              </span>
            ) : (
              !isTeam && (
                <span className="text-[9px] font-semibold text-slate-400 shrink-0">
                  {t.chat_status}
                </span>
              )
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      className={`bg-white border border-[#E6EAF0] rounded-2xl shadow-sm overflow-hidden flex flex-col ${
        compactModal ? "h-full" : "h-[calc(100vh-7.5rem)] min-h-[640px]"
      }`}
    >
      {toast && (
        <div className="fixed bottom-5 right-5 z-[110] bg-[#1C2536] text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl">
          {toast}
        </div>
      )}

      {/* Fullscreen Photo Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6"
        >
          <div className="max-w-4xl w-full flex items-center justify-between text-white mb-3">
            <span className="text-sm font-semibold truncate">{lightboxImage.name}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  downloadChatAttachment({
                    name: lightboxImage.name,
                    dataUrl: lightboxImage.url,
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Télécharger
              </button>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}

      {/* Top Studio Action Bar */}
      <div className="px-4 py-2.5 border-b border-[#ECEFF4] flex flex-wrap items-center justify-between gap-2 bg-white shrink-0">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-bold text-slate-900">Messages</h2>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            {threads.filter((t) => t.chat_status !== "COMPLETE").length} actifs
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenGaragesTab && (
            <button
              type="button"
              onClick={onOpenGaragesTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <GarageIcon className="w-3.5 h-3.5 text-slate-500" />
              Garages
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewTicketModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EA6A2B] hover:bg-[#D95B1E] text-white text-xs font-bold shadow-xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau Ticket
          </button>
          {isStrictAdmin && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNewTeamChat((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1C2536] hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat Équipe
              </button>
              {showNewTeamChat && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#1C2536] text-white text-xs font-bold flex items-center justify-between">
                    <span>Démarrer un chat direct</span>
                    <button
                      type="button"
                      onClick={() => setShowNewTeamChat(false)}
                      className="p-0.5 rounded hover:bg-white/20"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {teamMembers
                      .filter((m) => m.email.toLowerCase() !== userEmailLower)
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={creatingTeamChat}
                          onClick={() => handleStartDirectTeamChat(m)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AgentAvatarBadge
                              name={m.name}
                              email={m.email}
                              avatarConfig={m.avatarConfig}
                              signatureColor={m.signatureColor}
                              size={30}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{m.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">{m.email}</div>
                            </div>
                          </div>
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                            {m.role}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => fetchThreads()}
            title="Actualiser"
            className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          {compactModal && onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT COLUMN — Grouped Conversations */}
        <aside className="w-[270px] xl:w-[300px] border-r border-[#ECEFF4] flex flex-col bg-white shrink-0">
          <div className="p-3 space-y-2.5 border-b border-[#ECEFF4]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher message, immat..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F4F6F9] border border-transparent focus:border-slate-300 focus:bg-white text-xs text-slate-800 focus:outline-none"
              />
            </div>
            <div className="flex gap-1 overflow-x-auto text-[10px]">
              {[
                { key: "ACTIVE", label: "Actifs" },
                { key: "START", label: "Start" },
                { key: "PENDING", label: "Pending" },
                { key: "VALIDATE", label: "Validate" },
                { key: "COMPLETE", label: "Archivés" },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={`px-2 py-1 rounded-lg font-semibold whitespace-nowrap transition ${
                    statusFilter === st.key
                      ? "bg-[#1C2536] text-white"
                      : "bg-[#F4F6F9] text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-3">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Chargement...</div>
            ) : (
              <>
                {/* Group 1: Fleet Ticket Chats */}
                <div>
                  <button
                    type="button"
                    onClick={() => setFleetGroupOpen((v) => !v)}
                    className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                  >
                    <span>Tickets Flotte ({fleetThreads.length})</span>
                    {fleetGroupOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {fleetGroupOpen && (
                    <div className="space-y-1 mt-1">
                      {fleetThreads.length === 0 ? (
                        <div className="px-2 py-3 text-[11px] text-slate-400">
                          Aucun ticket actif.
                        </div>
                      ) : (
                        fleetThreads.map(renderThreadRow)
                      )}
                    </div>
                  )}
                </div>

                {/* Group 2: Direct Team Chats */}
                {directThreads.length > 0 && (
                  <div className="pt-2 border-t border-[#ECEFF4]">
                    <button
                      type="button"
                      onClick={() => setDirectGroupOpen((v) => !v)}
                      className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      <span>Messages Directs ({directThreads.length})</span>
                      {directGroupOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {directGroupOpen && (
                      <div className="space-y-1 mt-1">{directThreads.map(renderThreadRow)}</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* CENTER COLUMN — Conversation Stream */}
        <main
          onDragOver={(e) => {
            if (!activeThread || activeThread.chat_status === "COMPLETE") return;
            if (Array.from(e.dataTransfer.types || []).includes("Files")) {
              e.preventDefault();
              if (!isDraggingFiles) setIsDraggingFiles(true);
            }
          }}
          onDragLeave={(e) => {
            if (isDraggingFiles && !e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingFiles(false);
            }
          }}
          onDrop={(e) => {
            if (!activeThread || activeThread.chat_status === "COMPLETE") return;
            e.preventDefault();
            setIsDraggingFiles(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              handleFilesSelected(e.dataTransfer.files);
            }
          }}
          className={`relative flex-1 min-w-0 flex flex-col bg-[#F8F9FB] ${
            isDraggingFiles ? "ring-2 ring-inset ring-[#EA6A2B]" : ""
          }`}
        >
          {isDraggingFiles && (
            <div className="absolute inset-0 z-30 bg-[#EA6A2B]/10 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
              <div className="px-4 py-2.5 rounded-2xl bg-[#EA6A2B] text-white text-xs font-bold shadow-xl flex items-center gap-2">
                <Paperclip className="w-4 h-4" /> Déposez vos images ou fichiers ici
              </div>
            </div>
          )}
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300" />
              <p className="text-xs font-medium text-slate-500">
                Sélectionnez une discussion ou créez un nouveau ticket.
              </p>
            </div>
          ) : (
            <>
              {/* Center Conversation Header */}
              <div className="px-4 py-3 bg-white border-b border-[#ECEFF4] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {isTeamChatActive ? (
                    <AgentAvatarBadge
                      name={getTeamChatPeerName(activeThread, userEmailLower)}
                      email={findMemberProfile(getTeamChatPeerName(activeThread, userEmailLower))?.email}
                      avatarConfig={
                        findMemberProfile(getTeamChatPeerName(activeThread, userEmailLower))
                          ?.avatarConfig
                      }
                      signatureColor={
                        findMemberProfile(getTeamChatPeerName(activeThread, userEmailLower))
                          ?.signatureColor
                      }
                      size={36}
                    />
                  ) : (
                    <div
                      className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center font-bold text-xs ${
                        serviceBadgeMonogram(activeThread.ticket_type).bg
                      }`}
                    >
                      {serviceBadgeMonogram(activeThread.ticket_type).code}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {isTeamChatActive
                          ? getTeamChatPeerName(activeThread, userEmailLower)
                          : `${activeThread.plate_number} · ${activeThread.service_label}`}
                      </span>
                      {!isTeamChatActive && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusPillClasses(
                            activeThread.chat_status
                          )}`}
                        >
                          {activeThread.chat_status}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {isTeamChatActive
                        ? "Discussion directe équipe"
                        : `${activeThread.driver_name} · ${activeThread.make_model}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {activeThread.chat_status !== "COMPLETE" && isInitiator && (
                    <div className="flex items-center gap-1.5">
                      {!isTeamChatActive &&
                        activeThread.ticket_type === "Vidange" &&
                        activeThread.chat_status === "VALIDATE" && (
                          <input
                            type="number"
                            value={closingKm}
                            onChange={(e) => setClosingKm(e.target.value)}
                            placeholder="KM (opt.)"
                            className="w-24 px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-mono bg-white"
                          />
                        )}
                      <button
                        type="button"
                        disabled={closingThreadId === activeThread.id}
                        onClick={handleCompleteThread}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
                        title="Terminer la discussion et archiver le ticket"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {closingThreadId === activeThread.id ? "Archivage..." : "Terminer"}
                      </button>
                    </div>
                  )}

                  {activeThread.chat_status !== "COMPLETE" && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowAddColleague((v) => !v)}
                        title="Ajouter un collègue"
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
                      >
                        <UserPlus className="w-4 h-4" />
                      </button>
                      {showAddColleague && (
                        <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden">
                          <div className="px-3 py-2 bg-[#1C2536] text-white text-[11px] font-bold flex items-center justify-between">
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
                                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs"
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

                  <button
                    type="button"
                    onClick={() => setRightPanelOpen((v) => !v)}
                    title={rightPanelOpen ? "Masquer infos & fichiers" : "Afficher infos & fichiers"}
                    className={`p-2 rounded-xl border transition ${
                      rightPanelOpen
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <PanelRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Compact 4-Step Workflow Bar for Fleet Tickets */}
              {!isTeamChatActive && (
                <div className="px-4 py-2 bg-white border-b border-[#ECEFF4] grid grid-cols-4 gap-1.5 text-[10px] shrink-0">
                  {STATUS_STEPS.map((step, idx) => {
                    const currentIdx = STATUS_STEPS.indexOf(activeThread.chat_status as any);
                    const reached = idx <= currentIdx;
                    return (
                      <div
                        key={step}
                        className={`py-1 rounded-lg text-center font-bold border ${
                          reached
                            ? "bg-[#1C2536] text-white border-[#1C2536]"
                            : "bg-[#F8F9FB] text-slate-400 border-slate-200"
                        }`}
                      >
                        {idx + 1}. {step}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
                {activeThread.messages.map((m) => {
                  const timeStr = new Date(m.created_at).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  if (m.message_type === "SYSTEM") {
                    return (
                      <div
                        key={m.id}
                        className="mx-auto w-fit max-w-full text-center text-[11px] text-slate-500 bg-white border border-[#E6EAF0] rounded-full px-3.5 py-1 shadow-2xs"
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
                        className="bg-white border border-indigo-200 rounded-2xl p-3.5 space-y-2 text-xs shadow-2xs max-w-xl"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-indigo-600" />
                            Bon de Commande N° {m.metadata?.bc_number || bc?.bc_number}
                          </span>
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-lg">
                            {m.metadata?.price_ttc ?? bc?.total_ttc ?? 0} MAD TTC
                          </span>
                        </div>
                        <div className="text-slate-600 text-[11px]">
                          Garage : <strong className="text-slate-900">{m.metadata?.garage_name}</strong> · RDV :{" "}
                          <strong className="text-slate-900">{m.metadata?.rdv_datetime}</strong>
                        </div>
                        {bc && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => printBonDeCommande(bc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Printer className="w-3.5 h-3.5" /> Imprimer
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadBonDeCommandePdf(bc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1C2536] text-white text-[11px] font-semibold hover:bg-slate-800"
                            >
                              <Download className="w-3.5 h-3.5" /> PDF BC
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
                        className="bg-white border border-purple-200 rounded-2xl p-3.5 space-y-2.5 text-xs shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            Message Chauffeur (RDV Confirmé)
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyText(frText, `${m.id}-fr`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700"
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
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700"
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
                                handleSendWhatsApp(
                                  activeThread,
                                  arText || frText,
                                  arText ? "AR" : "FR"
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                            >
                              <Send className="w-3 h-3" /> WhatsApp
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <pre className="whitespace-pre-wrap font-sans bg-[#F8F9FB] border border-[#ECEFF4] rounded-xl p-2.5 text-[11px] text-slate-800">
                            {frText}
                          </pre>
                          {arText && (
                            <pre
                              dir="rtl"
                              className="whitespace-pre-wrap font-sans bg-[#F8F9FB] border border-[#ECEFF4] rounded-xl p-2.5 text-[11px] text-slate-800 text-right"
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
                  const att: ChatAttachment | undefined = m.metadata?.attachment;
                  const attIsImage = Boolean(att?.dataUrl && isChatImage(att.type, att.dataUrl));
                  const attIsPdf = Boolean(
                    att?.dataUrl && isChatPdf(att.type, att.name, att.dataUrl)
                  );

                  return (
                    <div
                      key={m.id}
                      className={`flex items-end gap-2.5 ${isMine ? "justify-end" : "justify-start"}`}
                    >
                      {!isMine && (
                        <AgentAvatarBadge
                          name={m.sender_name}
                          email={m.sender_email}
                          avatarConfig={findMemberProfile(m.sender_email || m.sender_name)?.avatarConfig}
                          signatureColor={findMemberProfile(m.sender_email || m.sender_name)?.signatureColor}
                          size={28}
                        />
                      )}

                      <div className={`max-w-[76%] flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                        <div className="flex items-center gap-1.5 px-1 mb-1 text-[10px]">
                          <span className="font-semibold text-slate-700">
                            {isMine ? "Vous" : m.sender_name}
                          </span>
                          <span className="text-slate-400">{timeStr}</span>
                        </div>

                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2 ${
                            isMine
                              ? "bg-[#1C2536] text-white rounded-br-sm shadow-xs"
                              : "bg-white border border-[#E5E9F0] text-slate-800 rounded-bl-sm shadow-2xs"
                          }`}
                        >
                          {attIsImage && att && (
                            <div className="space-y-1.5">
                              <img
                                src={att.dataUrl}
                                alt={att.name}
                                onClick={() =>
                                  setLightboxImage({ url: att.dataUrl, name: att.name })
                                }
                                className="max-h-60 rounded-xl cursor-pointer object-cover border border-white/10 hover:opacity-95 transition"
                              />
                              <div
                                className={`flex items-center justify-between gap-2 text-[10px] ${
                                  isMine ? "text-slate-300" : "text-slate-500"
                                }`}
                              >
                                <span className="truncate font-medium">{att.name}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadChatAttachment(att);
                                  }}
                                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-semibold cursor-pointer ${
                                    isMine
                                      ? "bg-white/10 hover:bg-white/20 text-white"
                                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                                  }`}
                                  title="Télécharger l'image"
                                >
                                  <Download className="w-3 h-3" /> Télécharger
                                </button>
                              </div>
                            </div>
                          )}
                          {att?.dataUrl && !attIsImage && (
                            <div
                              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
                                isMine
                                  ? "bg-white/10 border-white/20 text-white"
                                  : "bg-slate-50 border-slate-200 text-slate-800"
                              }`}
                            >
                              <FileText className="w-4 h-4 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="truncate">{att.name}</div>
                                {formatFileSize(att.size) && (
                                  <div
                                    className={`text-[10px] font-normal ${
                                      isMine ? "text-slate-300" : "text-slate-400"
                                    }`}
                                  >
                                    {formatFileSize(att.size)}
                                  </div>
                                )}
                              </div>
                              {attIsPdf && (
                                <button
                                  type="button"
                                  onClick={() => openChatAttachmentInNewTab(att)}
                                  className={`p-1.5 rounded-lg shrink-0 cursor-pointer ${
                                    isMine
                                      ? "hover:bg-white/15 text-white"
                                      : "hover:bg-slate-200 text-slate-600"
                                  }`}
                                  title="Ouvrir le PDF"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => downloadChatAttachment(att)}
                                className={`p-1.5 rounded-lg shrink-0 cursor-pointer ${
                                  isMine
                                    ? "hover:bg-white/15 text-white"
                                    : "hover:bg-slate-200 text-slate-700"
                                }`}
                                title="Télécharger le fichier"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                          {m.body && (!att || m.body !== `📎 ${att.name}`) && (
                            <div className="whitespace-pre-wrap">{m.body}</div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Salma Coordination Bar: Step 1 (Confirm Garage & Send Location) & Step 2 (Create BC) separated */}
              {isSalma &&
                !isTeamChatActive &&
                activeThread.chat_status !== "COMPLETE" && (
                  <div className="border-t border-[#ECEFF4] bg-white px-4 py-3 space-y-2 shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        Coordination Salma — 1. Localisation Garage · 2. Bon de Commande
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeThread.chat_status === "START" && (
                          <button
                            type="button"
                            onClick={handleMarkPending}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold"
                          >
                            <Clock className="w-3 h-3" /> Pending
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={submittingBc}
                          onClick={() => setShowBcModal(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1C2536] hover:bg-slate-800 text-white font-bold text-[11px]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {activeThread.bon_de_commande
                            ? `Nouveau BC (existant: ${activeThread.bon_de_commande.bc_number})`
                            : "Créer BC"}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <select
                        value={selectedGarageId}
                        onChange={(e) => setSelectedGarageId(e.target.value)}
                        className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs"
                      >
                        {garages.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.city})
                          </option>
                        ))}
                      </select>
                      <input
                        value={rdvInput}
                        onChange={(e) => setRdvInput(e.target.value)}
                        placeholder="Demain 10h"
                        className="rounded-xl border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    {selectedGarage && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span className="truncate">
                          📍 {selectedGarage.address} ·{" "}
                          {selectedGarage.contacts?.length ? (
                            selectedGarage.contacts.map((c, idx) => (
                              <React.Fragment key={`${c.phone}-${idx}`}>
                                {idx > 0 ? " · " : ""}
                                <strong>{c.name}</strong> ({c.phone})
                              </React.Fragment>
                            ))
                          ) : (
                            <>
                              <strong>{selectedGarage.contact_name}</strong> ({selectedGarage.contact_phone})
                            </>
                          )}
                        </span>
                        <button
                          type="button"
                          disabled={confirmingLocation}
                          onClick={handleConfirmGarageLocation}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EA6A2B] hover:bg-[#D95B1E] disabled:opacity-50 text-white font-bold text-xs shrink-0"
                        >
                          {confirmingLocation
                            ? "Envoi..."
                            : "📍 Confirmer Garage & Envoyer Localisation"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* Studio Composer with Multi Photo/Doc Attachment */}
              {activeThread.chat_status !== "COMPLETE" ? (
                <div className="p-3 bg-white border-t border-[#ECEFF4] shrink-0 space-y-2">
                  {pendingAttachments.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                      {pendingAttachments.map((att, idx) => (
                        <div
                          key={`${att.name}-${idx}`}
                          className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#F4F6F9] border border-slate-200 text-xs max-w-[210px]"
                        >
                          {isChatImage(att.type, att.dataUrl) ? (
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              className="w-8 h-8 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <FileText className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800 text-[11px]">
                              {att.name}
                            </div>
                            {formatFileSize(att.size) && (
                              <div className="text-[9px] text-slate-400">
                                {formatFileSize(att.size)}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={CHAT_FILE_ACCEPT}
                      onChange={handleFilePicked}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingFiles}
                      onClick={() => fileInputRef.current?.click()}
                      title="Joindre photos ou documents (max 3 Mo)"
                      className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-45 shrink-0 cursor-pointer"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <input
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      onPaste={(e) => {
                        const items = Array.from(e.clipboardData?.items || []);
                        const files = items
                          .filter((it) => it.kind === "file")
                          .map((it) => it.getAsFile())
                          .filter((f): f is File => Boolean(f));
                        if (files.length > 0) {
                          e.preventDefault();
                          handleFilesSelected(files);
                        }
                      }}
                      placeholder="Écrire un message..."
                      className="flex-1 rounded-xl bg-[#F4F6F9] border border-transparent focus:border-slate-300 focus:bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={uploadingFiles || (!messageInput.trim() && pendingAttachments.length === 0)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EA6A2B] hover:bg-[#D95B1E] disabled:opacity-45 text-white text-xs font-bold shrink-0 transition cursor-pointer"
                    >
                      <span>Envoyer</span>
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-3 border-t border-[#ECEFF4] bg-emerald-50 text-center text-xs font-semibold text-emerald-700">
                  Discussion clôturée (COMPLETE) — Ticket résolu.
                </div>
              )}
            </>
          )}
        </main>

        {/* RIGHT COLUMN — Vehicle Info, Media, Documents, Members & Notifications Inspector */}
        {rightPanelOpen && activeThread && (
          <aside className="hidden lg:flex w-[300px] xl:w-[325px] border-l border-[#ECEFF4] bg-white flex-col overflow-y-auto shrink-0">
            {/* Inspector Header */}
            <div className="px-4 py-3.5 border-b border-[#ECEFF4] flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {isTeamChatActive
                    ? getTeamChatPeerName(activeThread, userEmailLower)
                    : activeThread.plate_number}
                </div>
                <div className="text-[11px] text-slate-500">
                  {isTeamChatActive
                    ? "Conversation directe"
                    : `${activeThread.make_model}${
                        activeThread.vehicle_info?.year ? ` (${activeThread.vehicle_info.year})` : ""
                      } · ${(activeThread.participants || []).length || 2} membres`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRightPanelOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-5 text-xs">
              {/* Section 1: Vehicle & Driver Information */}
              {!isTeamChatActive && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-slate-500" />
                      Fiche Véhicule
                    </span>
                    {activeThread.vehicle_info?.status && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {activeThread.vehicle_info.status}
                      </span>
                    )}
                  </div>

                  <div className="bg-[#F8F9FB] border border-[#ECEFF4] rounded-xl p-3 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Chauffeur</span>
                      <span className="font-semibold text-slate-900 truncate">
                        {activeThread.driver_name}
                      </span>
                    </div>
                    {activeThread.driver_phone && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Téléphone</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(activeThread.driver_phone, "inspector-phone")
                          }
                          className="font-mono font-semibold text-slate-900 hover:text-[#EA6A2B] inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          {activeThread.driver_phone}
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Fleet Manager</span>
                      <span className="font-semibold text-slate-900">
                        {activeThread.vehicle_info?.fleet_manager_name || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Kilométrage</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {activeThread.current_mileage.toLocaleString("fr-FR")} km
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Dern. Vidange</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {activeThread.last_vidange_km.toLocaleString("fr-FR")} km
                      </span>
                    </div>
                    {activeThread.vehicle_info?.vin && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">VIN</span>
                        <span className="font-mono text-[10px] text-slate-700 truncate">
                          {activeThread.vehicle_info.vin}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Compliance Expirations */}
                  {activeThread.vehicle_info && (
                    <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                      <div className="bg-[#F8F9FB] border border-[#ECEFF4] rounded-lg p-2">
                        <div className="text-slate-400">Assurance</div>
                        <div className="font-semibold text-slate-800 mt-0.5 truncate">
                          {formatShortDate(activeThread.vehicle_info.insurance_expiry_date)}
                        </div>
                      </div>
                      <div className="bg-[#F8F9FB] border border-[#ECEFF4] rounded-lg p-2">
                        <div className="text-slate-400">Vignette</div>
                        <div className="font-semibold text-slate-800 mt-0.5 truncate">
                          {formatShortDate(activeThread.vehicle_info.vignette_expiry_date)}
                        </div>
                      </div>
                      <div className="bg-[#F8F9FB] border border-[#ECEFF4] rounded-lg p-2">
                        <div className="text-slate-400">Visite Tech.</div>
                        <div className="font-semibold text-slate-800 mt-0.5 truncate">
                          {formatShortDate(
                            activeThread.vehicle_info.technical_inspection_expiry
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 30d History Alert */}
                  {activeThread.recent_tickets_30d.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>{activeThread.recent_tickets_30d.length} ticket(s)</strong> sur 30j :{" "}
                        {activeThread.recent_tickets_30d.map((r) => r.ticket_type).join(", ")}
                      </span>
                    </div>
                  )}

                  {/* Active BC Quick Download */}
                  {activeThread.bon_de_commande && (
                    <div className="bg-[#F8F9FB] border border-[#ECEFF4] rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          BC {activeThread.bon_de_commande.bc_number}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {activeThread.bon_de_commande.total_ttc} MAD TTC ·{" "}
                          {activeThread.garage_name}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadBonDeCommandePdf(activeThread.bon_de_commande!)}
                        className="p-2 rounded-lg bg-[#1C2536] text-white hover:bg-slate-800 shrink-0"
                        title="Télécharger PDF BC"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Section 2: Media & Documents (Inspired by Reference Media | Link Switcher) */}
              <div className="space-y-2.5 pt-2 border-t border-[#ECEFF4]">
                <div className="grid grid-cols-2 bg-[#F4F6F9] p-1 rounded-xl text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setRightMediaTab("MEDIA")}
                    className={`py-1.5 rounded-lg transition ${
                      rightMediaTab === "MEDIA"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Photos ({mediaItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightMediaTab("DOCS")}
                    className={`py-1.5 rounded-lg transition ${
                      rightMediaTab === "DOCS"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Docs ({docItems.length})
                  </button>
                </div>

                {rightMediaTab === "MEDIA" ? (
                  mediaItems.length === 0 ? (
                    <div className="bg-[#F8F9FB] border border-dashed border-slate-200 rounded-xl p-4 text-center space-y-1.5">
                      <ImageIcon className="w-5 h-5 text-slate-300 mx-auto" />
                      <p className="text-[11px] text-slate-400">
                        Aucune photo partagée pour ce véhicule.
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[11px] font-bold text-[#EA6A2B] hover:underline"
                      >
                        + Ajouter une photo
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      {mediaItems.slice(0, 9).map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setLightboxImage({ url: img.url, name: img.name })}
                          className="aspect-square rounded-xl overflow-hidden border border-[#ECEFF4] hover:opacity-90 transition relative group"
                        >
                          <img
                            src={img.url}
                            alt={img.name}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )
                ) : docItems.length === 0 ? (
                  <div className="bg-[#F8F9FB] border border-dashed border-slate-200 rounded-xl p-4 text-center space-y-1.5">
                    <FileText className="w-5 h-5 text-slate-300 mx-auto" />
                    <p className="text-[11px] text-slate-400">
                      Aucun document PDF / fichier attaché.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-bold text-[#EA6A2B] hover:underline"
                    >
                      + Joindre un fichier
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {docItems.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center gap-2 p-2 rounded-xl bg-[#F8F9FB] hover:bg-slate-100 border border-[#ECEFF4] transition"
                      >
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-[#EA6A2B]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold text-slate-900 truncate">
                            {doc.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {doc.source}
                            {doc.size && formatFileSize(doc.size) ? ` · ${formatFileSize(doc.size)}` : ""}
                          </div>
                        </div>
                        {isChatPdf(undefined, doc.name, doc.url) && (
                          <button
                            type="button"
                            onClick={() =>
                              openChatAttachmentInNewTab({ name: doc.name, dataUrl: doc.url })
                            }
                            title="Ouvrir"
                            className="p-1 rounded-lg hover:bg-white text-slate-500 cursor-pointer shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadChatAttachment({ name: doc.name, dataUrl: doc.url })
                          }
                          title="Télécharger"
                          className="p-1 rounded-lg hover:bg-white text-slate-600 cursor-pointer shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 3: Members List */}
              <div className="space-y-2.5 pt-2 border-t border-[#ECEFF4]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    {(activeThread.participants || []).length || 2} Membres
                  </span>
                  {activeThread.chat_status !== "COMPLETE" && (
                    <button
                      type="button"
                      onClick={() => setShowAddColleague(true)}
                      className="text-[11px] font-bold text-[#EA6A2B] hover:underline"
                    >
                      + Ajouter
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {(activeThread.participants && activeThread.participants.length > 0
                    ? activeThread.participants
                    : [
                        {
                          email: activeThread.initiated_by_email,
                          name: activeThread.initiated_by_name,
                          role: "Initiateur",
                        },
                      ]
                  ).map((p) => (
                    <div key={p.email} className="flex items-center gap-2.5">
                      <AgentAvatarBadge
                        name={p.name}
                        email={p.email}
                        avatarConfig={findMemberProfile(p.email || p.name)?.avatarConfig}
                        signatureColor={findMemberProfile(p.email || p.name)?.signatureColor}
                        size={28}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-emerald-600 font-medium">Actif</div>
                      </div>
                      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-[#EA6A2B] shrink-0">
                        {p.role === "ADMIN" || p.role === "OPS_MANAGER"
                          ? "Direction"
                          : p.role === "FIELD_SUPERVISOR"
                          ? "Terrain"
                          : "Flotte"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 4: Notifications Toggle (Inspired by Reference Bottom Switch) */}
              <div className="pt-3 border-t border-[#ECEFF4] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">Son des messages</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundMuted;
                      setSoundMuted(next);
                      setChatSoundMuted(next);
                      if (!next) playMessageNotificationSound();
                    }}
                    className={`w-10 h-5 rounded-full transition relative ${
                      !soundMuted ? "bg-[#EA6A2B]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-white shadow-xs absolute top-0.5 transition-all ${
                        !soundMuted ? "left-5" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                {notifPermission !== "granted" && notifPermission !== "unsupported" && (
                  <button
                    type="button"
                    onClick={async () => {
                      const perm = await requestDesktopNotificationPermission();
                      setNotifPermission(perm);
                      if (perm === "granted") {
                        playMessageNotificationSound();
                        showToast("Notifications PC activées");
                      }
                    }}
                    className="w-full py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Bell className="w-3.5 h-3.5" /> Activer Notifs Ordinateur
                  </button>
                )}

                {notifPermission === "granted" && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Notifications PC activées
                  </div>
                )}

                {activeThread.chat_status !== "COMPLETE" && isInitiator && (
                  <button
                    type="button"
                    disabled={closingThreadId === activeThread.id}
                    onClick={handleCompleteThread}
                    className="w-full py-2 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {closingThreadId === activeThread.id ? "Archivage..." : "Terminer & Archiver"}
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {isSalma && showBcModal && activeThread && (
        <BonDeCommandeModal
          key={activeThread.id}
          isOpen={showBcModal}
          onClose={() => setShowBcModal(false)}
          initialData={{
            supplier_name: selectedGarage?.name || "Hard Auto Services",
            vehicle_make_model: activeThread.make_model || "Dacia Logan",
            vehicle_plate: activeThread.plate_number,
            vehicle_mileage:
              activeThread.current_mileage > 0
                ? `${activeThread.current_mileage.toLocaleString("fr-FR")} Km`
                : "",
            vehicle_vin: activeThread.vehicle_info?.vin || "",
            execution_delay: rdvInput || "Aujourd'hui",
            observations: selectedGarage
              ? `RDV: ${rdvInput} · Contact: ${selectedGarage.contact_name} (${selectedGarage.contact_phone})`
              : "",
          }}
          onSave={(savedBc) => handleConfirmBcAndValidate(savedBc)}
        />
      )}

      <NewTicketChatModal
        isOpen={showNewTicketModal}
        onClose={() => setShowNewTicketModal(false)}
        onCreated={async (ticketId, duplicateReused, createdThread) => {
          if (createdThread) {
            setThreads((prev) =>
              prev.some((t) => t.id === ticketId) ? prev : [createdThread, ...prev]
            );
            setStatusFilter("ACTIVE");
            setActiveId(ticketId);
          } else {
            await fetchThreads(true);
            setActiveId(ticketId);
          }
          notifyMutation("tickets");
          showToast(
            duplicateReused
              ? "Ticket déjà actif — discussion ouverte"
              : "Nouveau Ticket Chat créé"
          );
        }}
      />
    </div>
  );
}
