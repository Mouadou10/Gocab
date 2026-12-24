"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  MessageCircle,
  Send,
  Minus,
  X,
  Maximize2,
  Copy,
  Check,
  CheckCircle2,
  FileText,
  Printer,
  Download,
  ChevronDown,
  ChevronUp,
  Bell,
  Volume2,
  VolumeX,
  Plus,
  UserPlus,
  MapPin,
  Paperclip,
  ExternalLink,
} from "lucide-react";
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
import { useLiveSync } from "@/context/LiveSyncContext";
import NewTicketChatModal from "./NewTicketChatModal";
import BonDeCommandeModal from "./BonDeCommandeModal";
import AgentAvatarBadge from "./AgentAvatarBadge";
import type { AgentAvatarConfig } from "@/lib/agent-avatar";
import {
  initChatAudioUnlock,
  isChatSoundMuted,
  setChatSoundMuted,
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
  notifyIncomingChatMessage,
  markMessageAlreadySeen,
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
import type { TicketChatThread, TicketChatMessageItem } from "./TicketChatMessenger";
import type { ServiceGarageItem } from "./GarageDirectoryView";

interface FloatingTicketChatDockProps {
  currentUserEmail: string;
  currentUserName: string;
  currentUserRole: string;
  openRequest?: { ticketId: string; nonce: number } | null;
  onExpandToFullPage: (ticketId: string) => void;
  onOpenCountChange?: (count: number) => void;
  hideLauncherWhenOnFullPage?: boolean;
}

interface OpenDockTab {
  id: string;
  minimized: boolean;
}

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

function statusDotColor(st: string) {
  switch (st) {
    case "START":
      return "bg-blue-500";
    case "PENDING":
      return "bg-amber-500";
    case "VALIDATE":
      return "bg-purple-500";
    case "COMPLETE":
      return "bg-emerald-500";
    default:
      return "bg-slate-400";
  }
}

function statusBadgeStyle(st: string) {
  switch (st) {
    case "START":
      return "bg-blue-500/20 text-blue-100 border-blue-300/40";
    case "PENDING":
      return "bg-amber-500/20 text-amber-100 border-amber-300/40";
    case "VALIDATE":
      return "bg-purple-500/20 text-purple-100 border-purple-300/40";
    case "COMPLETE":
      return "bg-emerald-500/20 text-emerald-100 border-emerald-300/40";
    default:
      return "bg-white/15 text-white border-white/25";
  }
}

export default function FloatingTicketChatDock({
  currentUserEmail,
  currentUserName,
  currentUserRole,
  openRequest,
  onExpandToFullPage,
  onOpenCountChange,
  hideLauncherWhenOnFullPage = false,
}: FloatingTicketChatDockProps) {
  const userEmailLower = (currentUserEmail || "").trim().toLowerCase();
  // Only Salma regroups active conversations under the blue "Ticket Chat" icon.
  // All other agents keep every active conversation visibly displayed on the bottom bar.
  const groupChatsUnderBlueIcon = userEmailLower === "salma.abouri@gocab.io";

  const [threads, setThreads] = useState<TicketChatThread[]>([]);
  const [garages, setGarages] = useState<ServiceGarageItem[]>([]);
  const [isTrayOpen, setIsTrayOpen] = useState(false);
  const [openTabs, setOpenTabs] = useState<OpenDockTab[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pendingAttachmentsByThread, setPendingAttachmentsByThread] = useState<
    Record<string, ChatAttachment[]>
  >({});
  const [uploadingThreadId, setUploadingThreadId] = useState<string | null>(null);
  const [dragOverThreadId, setDragOverThreadId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [salmaPanelOpen, setSalmaPanelOpen] = useState<Record<string, boolean>>({});
  const [bcFormByThread, setBcFormByThread] = useState<
    Record<string, { garageId: string; rdv: string }>
  >({});
  const [confirmingLocationId, setConfirmingLocationId] = useState<string | null>(null);
  const [bcModalThreadId, setBcModalThreadId] = useState<string | null>(null);
  const [submittingBcId, setSubmittingBcId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [waSendingKey, setWaSendingKey] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Admin-only Direct Team Chat picker + Universal New Ticket Chat + Add Colleague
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
  const [showTeamPicker, setShowTeamPicker] = useState(false);
  const [creatingTeamChat, setCreatingTeamChat] = useState(false);
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);
  const [addColleagueTabId, setAddColleagueTabId] = useState<string | null>(null);
  const [addingColleague, setAddingColleague] = useState(false);

  // Notification sound & laptop desktop alert state
  const [soundMuted, setSoundMuted] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("default");
  const [readMap, setReadMap] = useState<Record<string, string>>({});
  const initialSeedDoneRef = useRef(false);
  const lastSeenLatestMsgIdRef = useRef<string | null>(null);
  const threadsRef = useRef<TicketChatThread[]>([]);
  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  const buildProvisionalThread = useCallback((payload: any, msg: TicketChatMessageItem): TicketChatThread => ({
    id: payload.ticketId,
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
  }), []);

  const hydrateSingleThread = useCallback(async (ticketId: string) => {
    try {
      const res = await fetch(`/api/ticket-chats?ticketId=${encodeURIComponent(ticketId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const hydrated: TicketChatThread | undefined = data.threads?.[0];
      if (!hydrated) return;
      setThreads((prev) => {
        const exists = prev.some((t) => t.id === ticketId);
        if (exists) {
          return prev.map((t) => (t.id === ticketId ? hydrated : t));
        }
        return [hydrated, ...prev];
      });
      if (hydrated.chat_status === "COMPLETE") {
        setOpenTabs((prev) => prev.filter((tab) => tab.id !== ticketId));
      }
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

  const scrollTabToBottom = useCallback((ticketId: string) => {
    const doScroll = () => {
      const el = scrollRefs.current[ticketId];
      if (el) el.scrollTop = el.scrollHeight;
    };
    requestAnimationFrame(doScroll);
    setTimeout(doScroll, 60);
  }, []);

  const scrollRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2800);
  };

  const expandTabInList = useCallback(
    (prev: OpenDockTab[], ticketId: string): OpenDockTab[] => {
      if (groupChatsUnderBlueIcon) {
        const exists = prev.find((t) => t.id === ticketId);
        if (exists) {
          return prev.map((t) => (t.id === ticketId ? { ...t, minimized: false } : t));
        }
        return [{ id: ticketId, minimized: false }, ...prev].slice(0, 3);
      }
      const exists = prev.some((t) => t.id === ticketId);
      const next: OpenDockTab[] = exists
        ? prev.map((t) => (t.id === ticketId ? { ...t, minimized: false } : t))
        : [{ id: ticketId, minimized: false }, ...prev];
      // Cap simultaneously expanded windows to 2; minimize older extras so every active chat stays visible as a pill
      let expandedCount = 1;
      return next.map((t) => {
        if (t.id === ticketId) return t;
        if (!t.minimized) {
          if (expandedCount < 2) {
            expandedCount += 1;
            return t;
          }
          return { ...t, minimized: true };
        }
        return t;
      });
    },
    [groupChatsUnderBlueIcon]
  );

  // Restore open floating tabs from sessionStorage
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("gocab_floating_chat_tabs");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setOpenTabs(groupChatsUnderBlueIcon ? parsed.slice(0, 3) : parsed);
        }
      }
    } catch {}
  }, [groupChatsUnderBlueIcon]);

  // For all agents except Salma, keep every active conversation visibly displayed on the bottom bar
  useEffect(() => {
    if (groupChatsUnderBlueIcon) return;
    const activeIds = threads
      .filter((t) => t.chat_status !== "COMPLETE")
      .map((t) => t.id);
    setOpenTabs((prev) => {
      const activeSet = new Set(activeIds);
      const kept = prev.filter((tab) => activeSet.has(tab.id));
      const keptIds = new Set(kept.map((tab) => tab.id));
      const missing = activeIds
        .filter((id) => !keptIds.has(id))
        .map((id) => ({ id, minimized: true }));
      if (missing.length === 0 && kept.length === prev.length) return prev;
      return [...kept, ...missing];
    });
  }, [threads, groupChatsUnderBlueIcon]);

  useEffect(() => {
    try {
      sessionStorage.setItem("gocab_floating_chat_tabs", JSON.stringify(openTabs));
    } catch {}
  }, [openTabs]);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/ticket-chats", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: TicketChatThread[] = data.threads || [];

      const myEmail = (currentUserEmail || "").toLowerCase();

      if (!initialSeedDoneRef.current) {
        // Seed existing messages on first load so we never alert for historical messages
        const existingRead = getChatReadMap();
        for (const t of list) {
          for (const m of t.messages || []) {
            markMessageAlreadySeen(m.id);
          }
          // Initialize read marker for threads never seen before so existing threads start white (read)
          if (!existingRead[t.id] && t.messages && t.messages.length > 0) {
            markThreadRead(t.id, t.messages[t.messages.length - 1].created_at);
          }
        }
        setReadMap(getChatReadMap());
        initialSeedDoneRef.current = true;
      } else {
        // Detect brand-new incoming messages from other users and trigger chime + laptop notification
        for (const t of list) {
          for (const m of t.messages || []) {
            const isFromMe = myEmail && (m.sender_email || "").toLowerCase() === myEmail;
            if (isFromMe || m.message_type === "SYSTEM") {
              markMessageAlreadySeen(m.id);
              continue;
            }
            const title =
              t.ticket_type === "TEAM_CHAT"
                ? `💬 ${m.sender_name}`
                : `💬 ${t.plate_number} (${t.service_label}) — ${m.sender_name}`;
            notifyIncomingChatMessage({
              messageId: m.id,
              title,
              body: m.body,
              tag: `gocab-chat-${t.id}`,
              onClick: () => openChatTab(t.id),
            });
            // Surface incoming conversation as a blue minimized tab if not already in the dock
            setOpenTabs((prev) => {
              if (prev.some((tab) => tab.id === t.id)) return prev;
              const next = [{ id: t.id, minimized: true }, ...prev];
              return groupChatsUnderBlueIcon ? next.slice(0, 3) : next;
            });
          }
        }
      }

      // Sync latest message pointer so heartbeat doesn't double-fetch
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
      // Keep only active (non-COMPLETE) threads in the floating chat bar
      const activeIds = new Set(
        list.filter((t) => t.chat_status !== "COMPLETE").map((t) => t.id)
      );
      setOpenTabs((prev) => {
        const next = prev.filter((tab) => activeIds.has(tab.id));
        return next.length === prev.length ? prev : next;
      });
      if (onOpenCountChange) onOpenCountChange(data.openCount || 0);
    } catch {}
  }, [onOpenCountChange, currentUserEmail, groupChatsUnderBlueIcon]);

  const fetchGarages = useCallback(async () => {
    try {
      const res = await fetch("/api/garages?active=true", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setGarages(data.garages || []);
    } catch {}
  }, []);

  const handleLiveRefresh = useCallback(() => {
    fetchThreads();
    fetchGarages();
  }, [fetchThreads, fetchGarages]);

  const { notifyMutation } = useLiveSync("tickets", handleLiveRefresh);

  useEffect(() => {
    fetchThreads();
    fetchGarages();
  }, [fetchThreads, fetchGarages]);

  // Real-time Server-Sent Events (SSE) push stream -> sub-1-second delivery even in background tabs!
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
        const isClosed = payload.chatStatus === "COMPLETE";
        const existedInRef = threadsRef.current.some((t) => t.id === ticketId);

        setThreads((prev) => {
          const found = prev.find((t) => t.id === ticketId);
          if (!found) {
            const provisional = buildProvisionalThread(payload, msg);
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

          // Replace matching optimistic message if sent by me, otherwise append instantly
          const cleaned = isFromMe
            ? found.messages.filter(
                (m) => !(m.id.startsWith("opt-") && m.body === msg.body)
              )
            : found.messages;

          const updatedThread: TicketChatThread = {
            ...found,
            chat_status: payload.chatStatus || found.chat_status,
            status: isClosed ? "RESOLVED" : found.status,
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

          // Move active thread to top
          return [updatedThread, ...prev.filter((t) => t.id !== ticketId)];
        });

        // If brand-new conversation, hydrate full vehicle/participant metadata immediately
        if (!existedInRef) {
          hydrateSingleThread(ticketId);
        }

        // Remove closed conversations from the floating chat bar immediately
        if (isClosed) {
          setOpenTabs((prev) => prev.filter((tab) => tab.id !== ticketId));
          markMessageAlreadySeen(msg.id);
          return;
        }

        const isNewInitiation =
          !existedInRef &&
          msg.message_type === "SYSTEM" &&
          myEmail !== (payload.initiatedByEmail || "").toLowerCase();

        if ((!isFromMe && msg.message_type !== "SYSTEM") || isNewInitiation) {
          const title =
            payload.ticketType === "TEAM_CHAT"
              ? `💬 ${payload.initiatedByName || msg.sender_name}`
              : `💬 ${payload.plateNumber || "Flotte"} (${payload.serviceLabel || "Ticket"})`;
          notifyIncomingChatMessage({
            messageId: msg.id,
            title,
            body: msg.body,
            tag: `gocab-chat-${ticketId}`,
            onClick: () => openChatTab(ticketId),
          });
          setOpenTabs((prev) => {
            if (prev.some((tab) => tab.id === ticketId)) return prev;
            const next = [{ id: ticketId, minimized: true }, ...prev];
            return groupChatsUnderBlueIcon ? next.slice(0, 3) : next;
          });
        } else {
          markMessageAlreadySeen(msg.id);
        }
      } catch {}
    });

    return () => {
      es.close();
    };
  }, [currentUserEmail, buildProvisionalThread, hydrateSingleThread, groupChatsUnderBlueIcon]);

  // Safety fallback sync on window focus / visibility return
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchThreads();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [fetchThreads]);

  // External open request (e.g. from Encaissement quick-trigger buttons)
  useEffect(() => {
    if (!openRequest?.ticketId) return;
    const tid = openRequest.ticketId;
    fetchThreads();
    setOpenTabs((prev) => expandTabInList(prev, tid));
    setIsTrayOpen(false);
  }, [openRequest, fetchThreads, expandTabInList]);

  const openChatTab = (ticketId: string) => {
    const found = threads.find((t) => t.id === ticketId);
    const latestIso = found?.messages?.[found.messages.length - 1]?.created_at;
    markThreadRead(ticketId, latestIso);
    setReadMap(getChatReadMap());
    setOpenTabs((prev) => expandTabInList(prev, ticketId));
    setIsTrayOpen(false);
    scrollTabToBottom(ticketId);
  };

  const toggleMinimizeTab = (ticketId: string) => {
    const current = openTabs.find((t) => t.id === ticketId);
    if (!current) return;
    if (current.minimized) {
      const found = threads.find((x) => x.id === ticketId);
      markThreadRead(ticketId, found?.messages?.[found.messages.length - 1]?.created_at);
      setReadMap(getChatReadMap());
      scrollTabToBottom(ticketId);
      setOpenTabs((prev) => expandTabInList(prev, ticketId));
    } else {
      setOpenTabs((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, minimized: true } : t))
      );
    }
  };

  // Auto-scroll all expanded floating chat tabs to the latest message whenever messages update
  useEffect(() => {
    for (const tab of openTabs) {
      if (!tab.minimized) {
        scrollTabToBottom(tab.id);
      }
    }
  }, [threads, openTabs, scrollTabToBottom]);

  const closeTab = (ticketId: string) => {
    if (!groupChatsUnderBlueIcon) {
      setOpenTabs((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, minimized: true } : t))
      );
      return;
    }
    setOpenTabs((prev) => prev.filter((t) => t.id !== ticketId));
  };

  const getBcForm = (thread: TicketChatThread) => {
    const existing = bcFormByThread[thread.id];
    if (existing) return existing;
    const match =
      garages.find((g) => g.service_types.includes(thread.ticket_type)) || garages[0];
    return {
      garageId: thread.garage_id || match?.id || "",
      rdv: thread.rdv_datetime || "Demain à 10h00",
    };
  };

  const handleFilesSelected = useCallback(
    async (threadId: string, files: FileList | File[]) => {
      const list = Array.from(files || []);
      if (list.length === 0) return;
      const existingCount = (pendingAttachmentsByThread[threadId] || []).length;
      const allowedSlots = Math.max(0, MAX_CHAT_FILES_PER_BATCH - existingCount);
      if (allowedSlots === 0) {
        showToast(`Maximum ${MAX_CHAT_FILES_PER_BATCH} fichiers par envoi.`);
        return;
      }
      const slice = list.slice(0, allowedSlots);
      if (list.length > allowedSlots) {
        showToast(`Limite de ${MAX_CHAT_FILES_PER_BATCH} fichiers par envoi atteinte.`);
      }
      setUploadingThreadId(threadId);
      const prepared: ChatAttachment[] = [];
      for (const file of slice) {
        try {
          const att = await prepareChatAttachment(file);
          prepared.push(att);
        } catch (err: any) {
          showToast(err?.message || `Fichier refusé : ${file.name}`);
        }
      }
      if (prepared.length > 0) {
        setPendingAttachmentsByThread((prev) => ({
          ...prev,
          [threadId]: [...(prev[threadId] || []), ...prepared],
        }));
      }
      setUploadingThreadId((prev) => (prev === threadId ? null : prev));
    },
    [pendingAttachmentsByThread]
  );

  const removePendingAttachment = useCallback((threadId: string, idx: number) => {
    setPendingAttachmentsByThread((prev) => ({
      ...prev,
      [threadId]: (prev[threadId] || []).filter((_, i) => i !== idx),
    }));
  }, []);

  const handleSendMessage = async (e: React.FormEvent, thread: TicketChatThread) => {
    e.preventDefault();
    const text = (drafts[thread.id] || "").trim();
    const pendingAtts = pendingAttachmentsByThread[thread.id] || [];
    if (!text && pendingAtts.length === 0) return;

    const sendBatch: { text: string; attachment: ChatAttachment | null }[] =
      pendingAtts.length > 0
        ? pendingAtts.map((att, idx) => ({
            text: idx === 0 ? text : "",
            attachment: att,
          }))
        : [{ text, attachment: null }];

    // 0ms instant optimistic clear
    setDrafts((prev) => ({ ...prev, [thread.id]: "" }));
    setPendingAttachmentsByThread((prev) => ({ ...prev, [thread.id]: [] }));

    const baseNow = Date.now();
    const optimisticItems = sendBatch.map((item, idx) => {
      const tempId = `opt-${baseNow}-${idx}`;
      const displayBody = item.text || (item.attachment ? `📎 ${item.attachment.name}` : "");
      const msg: TicketChatMessageItem = {
        id: tempId,
        ticket_id: thread.id,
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

    setThreads((prev) =>
      prev.map((t) =>
        t.id === thread.id
          ? {
              ...t,
              messages: [...t.messages, ...optimisticItems.map((o) => o.msg)],
              message_count: t.message_count + optimisticItems.length,
            }
          : t
      )
    );
    setTimeout(() => {
      const el = scrollRefs.current[thread.id];
      if (el) el.scrollTop = el.scrollHeight;
    }, 10);

    setUploadingThreadId(thread.id);
    const failedAtts: ChatAttachment[] = [];
    let failedText = "";
    let anySuccess = false;

    for (const { tempId, item } of optimisticItems) {
      try {
        const res = await fetch(`/api/ticket-chats/${thread.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: item.text,
            attachment: item.attachment || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Erreur d'envoi");

        anySuccess = true;
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== thread.id) return t;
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
            };
          })
        );
      } catch (err: any) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === thread.id
              ? { ...t, messages: t.messages.filter((m) => m.id !== tempId) }
              : t
          )
        );
        if (item.attachment) failedAtts.push(item.attachment);
        if (item.text && !failedText) failedText = item.text;
        showToast(err?.message || "Erreur d'envoi");
      }
    }

    if (failedText) {
      setDrafts((prev) => ({ ...prev, [thread.id]: failedText }));
    }
    if (failedAtts.length > 0) {
      setPendingAttachmentsByThread((prev) => ({
        ...prev,
        [thread.id]: [...failedAtts, ...(prev[thread.id] || [])],
      }));
    }
    if (anySuccess) {
      notifyMutation("tickets");
    }
    setUploadingThreadId((prev) => (prev === thread.id ? null : prev));
  };

  const handleConfirmLocation = async (thread: TicketChatThread) => {
    const form = getBcForm(thread);
    if (!form.garageId || confirmingLocationId === thread.id) return;
    setConfirmingLocationId(thread.id);
    try {
      const res = await fetch(`/api/ticket-chats/${thread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONFIRM_GARAGE_LOCATION",
          garage_id: form.garageId,
          rdv_datetime: form.rdv || "Aujourd'hui",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur confirmation localisation");
      setSalmaPanelOpen((prev) => ({ ...prev, [thread.id]: false }));
      await fetchThreads();
      notifyMutation("tickets");
      showToast(`Localisation RDV envoyée (${data.garage_name})`);
    } catch (err: any) {
      showToast(err?.message || "Erreur localisation");
    } finally {
      setConfirmingLocationId(null);
    }
  };

  const handleSaveBcFromModal = async (
    thread: TicketChatThread,
    savedBc: BonDeCommandeData
  ) => {
    if (submittingBcId === thread.id) return;
    const form = getBcForm(thread);
    setSubmittingBcId(thread.id);
    try {
      const res = await fetch(`/api/ticket-chats/${thread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONFIRM_BC_VALIDATE",
          garage_id: form.garageId || thread.garage_id || "",
          rdv_datetime: form.rdv || savedBc.execution_delay || "Aujourd'hui",
          price_ttc: Number(savedBc.total_ttc) || 0,
          bon_de_commande: savedBc,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur création BC");
      setBcModalThreadId(null);
      await fetchThreads();
      notifyMutation("all");
      showToast(`BC ${data.bc_number} créé !`);
    } catch (err: any) {
      showToast(err?.message || "Erreur BC");
    } finally {
      setSubmittingBcId(null);
    }
  };

  const handleComplete = async (thread: TicketChatThread) => {
    const targetId = thread.id;
    // 0ms instant optimistic archive: remove from floating tabs & mark COMPLETE
    setOpenTabs((prev) => prev.filter((t) => t.id !== targetId));
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId ? { ...t, chat_status: "COMPLETE", status: "RESOLVED" } : t
      )
    );
    showToast(`Discussion archivée`);

    try {
      const res = await fetch(`/api/ticket-chats/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "COMPLETE" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Impossible de clôturer");
      notifyMutation("tickets");
    } catch (err: any) {
      await fetchThreads();
      showToast(err?.message || "Erreur clôture");
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast("Message copié !");
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const handleSendWa = async (thread: TicketChatThread, text: string, lang: string) => {
    if (!thread.driver_phone) {
      showToast("Téléphone chauffeur manquant.");
      return;
    }
    const key = `${thread.id}-${lang}`;
    setWaSendingKey(key);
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
      await fetchThreads();
      notifyMutation("tickets");
      showToast(`WhatsApp envoyé à ${thread.driver_name} !`);
    } catch (err: any) {
      showToast(err?.message || "Échec WhatsApp");
    } finally {
      setWaSendingKey(null);
    }
  };

  const isStrictAdmin =
    userEmailLower === "mouad.koudia@gocab.io" ||
    currentUserRole.toUpperCase() === "ADMIN";
  const isAdmin =
    isStrictAdmin || currentUserRole.toUpperCase() === "OPS_MANAGER";
  // Enabled for Salma and Mouad
  const isSalma =
    userEmailLower === "salma.abouri@gocab.io" ||
    userEmailLower === "mouad.koudia@gocab.io";
  const isFleetRole = [
    "ADMIN",
    "OPS_MANAGER",
    "FLEET_PERF_MANAGER",
    "FIELD_SUPERVISOR",
  ].includes(currentUserRole.toUpperCase());

  useEffect(() => {
    fetch("/api/ticket-chats/team?includeSelf=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.members) setTeamMembers(d.members);
      })
      .catch(() => {});
  }, []);

  const handleAddColleagueToTab = async (
    ticketId: string,
    member: { name: string; email: string; role: string }
  ) => {
    if (addingColleague) return;
    setAddingColleague(true);
    try {
      const res = await fetch(`/api/ticket-chats/${ticketId}`, {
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
      setAddColleagueTabId(null);
      await fetchThreads();
      notifyMutation("tickets");
      showToast(`${member.name} ajouté(e) !`);
    } catch (err: any) {
      showToast(err?.message || "Erreur");
    } finally {
      setAddingColleague(false);
    }
  };

  const handleStartTeamChat = async (member: { name: string; email: string }) => {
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
      await fetchThreads();
      setShowTeamPicker(false);
      openChatTab(data.ticketId);
      notifyMutation("tickets");
    } catch (err: any) {
      showToast(err?.message || "Impossible d'ouvrir le chat");
    } finally {
      setCreatingTeamChat(false);
    }
  };

  const activeThreads = threads.filter((t) => t.chat_status !== "COMPLETE");
  const openCount = activeThreads.length;
  const bcModalThread = bcModalThreadId
    ? threads.find((t) => t.id === bcModalThreadId) || null
    : null;
  const bcModalForm = bcModalThread ? getBcForm(bcModalThread) : null;
  const bcModalGarage = bcModalForm?.garageId
    ? garages.find((g) => g.id === bcModalForm.garageId) || null
    : null;

  // For non-fleet roles, only show the dock when Admin has started a direct chat with them
  if (!isFleetRole && threads.length === 0 && openTabs.length === 0) return null;
  if (hideLauncherWhenOnFullPage && (!groupChatsUnderBlueIcon || openTabs.length === 0)) return null;

  const resolvedOpenTabs = openTabs
    .map((tab) => {
      const thread = threads.find((t) => t.id === tab.id);
      if (!thread || thread.chat_status === "COMPLETE") return null;
      return { tab, thread };
    })
    .filter((x): x is { tab: OpenDockTab; thread: TicketChatThread } => x !== null);
  const minimizedTabs = resolvedOpenTabs.filter((x) => x.tab.minimized);
  const expandedTabs = resolvedOpenTabs.filter((x) => !x.tab.minimized);

  return (
    <>
    <div className="fixed bottom-0 right-4 left-4 z-[70] flex items-end justify-end gap-2 pointer-events-none">
      {toastMsg && (
        <div className="fixed bottom-16 right-5 z-[95] bg-slate-900 text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-xl border border-slate-700 pointer-events-auto">
          {toastMsg}
        </div>
      )}

      {/* Minimized Conversation Pills (always visible for all agents except Salma) */}
      {minimizedTabs.length > 0 && (
        <div className="flex flex-wrap-reverse items-end justify-end gap-1.5 min-w-0 pointer-events-none">
          {minimizedTabs.map(({ tab, thread }) => {
            const unreadCount = getUnreadCountForThread(thread, userEmailLower, readMap);
            const hasUnread = unreadCount > 0;

            return (
              <div
                key={tab.id}
                className={`pointer-events-auto shrink-0 flex items-center gap-2 rounded-t-xl px-3 py-2 shadow-lg border border-b-0 cursor-pointer transition ${
                  hasUnread
                    ? "bg-blue-600 hover:bg-blue-700 text-white border-blue-500 ring-2 ring-blue-300"
                    : "bg-white hover:bg-slate-50 text-slate-900 border-slate-300"
                }`}
                onClick={() => toggleMinimizeTab(tab.id)}
              >
                {thread.ticket_type === "TEAM_CHAT" ? (
                  (() => {
                    const peer = getTeamChatPeerName(thread, userEmailLower);
                    const prof = teamMembers.find(
                      (m) =>
                        m.name.toLowerCase() === peer.toLowerCase() ||
                        m.name.toLowerCase().includes(peer.toLowerCase())
                    );
                    return (
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-xs">
                        <AgentAvatarBadge
                          name={peer}
                          email={prof?.email}
                          avatarConfig={prof?.avatarConfig}
                          signatureColor={prof?.signatureColor}
                          size={20}
                        />
                        <span>{peer}</span>
                      </span>
                    );
                  })()
                ) : (
                  <>
                    <span className={`w-2 h-2 rounded-full ${statusDotColor(thread.chat_status)}`} />
                    <span className="font-mono font-bold text-xs">{thread.plate_number}</span>
                  </>
                )}
                {thread.ticket_type !== "TEAM_CHAT" && (
                  <span
                    className={`text-[11px] truncate max-w-[90px] ${
                      hasUnread ? "text-blue-100" : "text-slate-500"
                    }`}
                  >
                    {thread.service_label}
                  </span>
                )}
                {hasUnread && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-blue-700 text-[10px] font-black leading-none">
                    {unreadCount}
                  </span>
                )}
                {groupChatsUnderBlueIcon && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.id);
                    }}
                    className={`p-0.5 rounded ${hasUnread ? "hover:bg-white/20" : "hover:bg-slate-200 text-slate-500"}`}
                    title="Fermer l'onglet"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Expanded Floating Messenger Chat Windows (up to 2 side-by-side for non-Salma, 3 max tabs for Salma) */}
      <div className="flex items-end gap-2 shrink-0 pointer-events-none">
      {expandedTabs.map(({ tab, thread }) => {
        const isInitiator =
          userEmailLower === (thread.initiated_by_email || "").toLowerCase() || isAdmin;
        const unreadCount = getUnreadCountForThread(thread, userEmailLower, readMap);
        const hasUnread = unreadCount > 0;

        const bcForm = getBcForm(thread);
        const isTeamChat = thread.ticket_type === "TEAM_CHAT";
        const showSalmaAccordion =
          !isTeamChat && isSalma && thread.chat_status !== "COMPLETE";

        const pendingAtts = pendingAttachmentsByThread[thread.id] || [];
        const isDragOver = dragOverThreadId === thread.id && thread.chat_status !== "COMPLETE";

        return (
          <div
            key={tab.id}
            onClick={() => {
              if (hasUnread) {
                markThreadRead(thread.id, thread.messages?.[thread.messages.length - 1]?.created_at);
                setReadMap(getChatReadMap());
              }
            }}
            onDragOver={(e) => {
              if (thread.chat_status === "COMPLETE") return;
              if (Array.from(e.dataTransfer.types || []).includes("Files")) {
                e.preventDefault();
                if (dragOverThreadId !== thread.id) setDragOverThreadId(thread.id);
              }
            }}
            onDragLeave={(e) => {
              if (dragOverThreadId === thread.id && !e.currentTarget.contains(e.relatedTarget as Node)) {
                setDragOverThreadId(null);
              }
            }}
            onDrop={(e) => {
              if (thread.chat_status === "COMPLETE") return;
              e.preventDefault();
              setDragOverThreadId(null);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                handleFilesSelected(thread.id, e.dataTransfer.files);
              }
            }}
            className={`pointer-events-auto relative w-[340px] h-[460px] bg-white rounded-t-2xl shadow-2xl border border-b-0 flex flex-col overflow-hidden transition ${
              isDragOver
                ? "border-indigo-500 ring-2 ring-indigo-400 border-dashed"
                : hasUnread
                ? "border-blue-500 ring-2 ring-blue-300"
                : "border-slate-300"
            }`}
          >
            {isDragOver && (
              <div className="absolute inset-0 z-30 bg-indigo-600/15 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
                <div className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-lg flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" /> Déposer pour joindre
                </div>
              </div>
            )}
            {/* Messenger Header: White when read, Blue when unread */}
            <div
              onClick={() => toggleMinimizeTab(tab.id)}
              className={`px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none border-b ${
                hasUnread
                  ? "bg-blue-600 text-white border-blue-500"
                  : "bg-white text-slate-900 border-slate-200"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-xs truncate">
                    {isTeamChat
                      ? `💬 ${getTeamChatPeerName(thread, userEmailLower)}`
                      : `${thread.plate_number} · ${thread.service_label}`}
                  </span>
                  {hasUnread && (
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-blue-700 text-[9px] font-black">
                      {unreadCount} nouveau
                    </span>
                  )}
                  {!isTeamChat && (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${
                        hasUnread
                          ? statusBadgeStyle(thread.chat_status)
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {thread.chat_status}
                    </span>
                  )}
                </div>
                <div className={`text-[10px] truncate ${hasUnread ? "text-blue-100" : "text-slate-500"}`}>
                  {isTeamChat
                    ? `Direct · ${thread.initiated_by_name.split(" ")[0]} ↔ ${thread.driver_name}`
                    : `${thread.driver_name} (${thread.initiated_by_name.split(" ")[0]} ↔ Salma)`}
                </div>
              </div>
              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                {thread.chat_status !== "COMPLETE" && (
                  <button
                    type="button"
                    onClick={() =>
                      setAddColleagueTabId((prev) => (prev === thread.id ? null : thread.id))
                    }
                    title="Ajouter un collègue"
                    className={`p-1 rounded-lg ${hasUnread ? "hover:bg-white/20" : "hover:bg-slate-100 text-indigo-600"}`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onExpandToFullPage(thread.id)}
                  title="Ouvrir en plein écran"
                  className={`p-1 rounded-lg ${hasUnread ? "hover:bg-white/20" : "hover:bg-slate-100 text-slate-600"}`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleMinimizeTab(tab.id)}
                  title="Réduire"
                  className={`p-1 rounded-lg ${hasUnread ? "hover:bg-white/20" : "hover:bg-slate-100 text-slate-600"}`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                {groupChatsUnderBlueIcon && (
                  <button
                    type="button"
                    onClick={() => closeTab(tab.id)}
                    title="Fermer"
                    className={`p-1 rounded-lg ${hasUnread ? "hover:bg-white/20" : "hover:bg-slate-100 text-slate-600"}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Inline Add Colleague Picker inside Floating Window */}
            {addColleagueTabId === thread.id && (
              <div className="bg-indigo-50 border-b border-indigo-200 px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-indigo-900">
                  <span>Ajouter un collègue à cette discussion :</span>
                  <button
                    type="button"
                    onClick={() => setAddColleagueTabId(null)}
                    className="p-0.5 rounded hover:bg-indigo-100"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1">
                  {teamMembers
                    .filter(
                      (m) =>
                        !(thread.participants || []).some(
                          (p) => p.email.toLowerCase() === m.email.toLowerCase()
                        )
                    )
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={addingColleague}
                        onClick={() => handleAddColleagueToTab(thread.id, m)}
                        className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 hover:bg-indigo-600 hover:text-white text-[10px] font-semibold transition"
                      >
                        + {m.name}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Initiator Terminate / Complete Bar (available for any open chat) */}
            {thread.chat_status !== "COMPLETE" && isInitiator && (
              <div className="bg-slate-50 border-b border-slate-200 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-600">
                  {thread.chat_status === "VALIDATE"
                    ? "RDV & BC validés"
                    : "Discussion ouverte"}
                </span>
                <button
                  type="button"
                  onClick={() => handleComplete(thread)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  <CheckCircle2 className="w-3 h-3" /> Terminer
                </button>
              </div>
            )}

            {/* Messages Stream */}
            <div
              ref={(el) => {
                scrollRefs.current[thread.id] = el;
              }}
              className="flex-1 overflow-y-auto p-2.5 space-y-2 bg-slate-50/70"
            >
              {thread.messages.map((m) => {
                const timeStr = new Date(m.created_at).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                });

                if (m.message_type === "SYSTEM") {
                  return (
                    <div
                      key={m.id}
                      className="text-center text-[10px] text-slate-500 bg-slate-200/60 rounded-full px-2.5 py-0.5 mx-auto w-fit max-w-full"
                    >
                      {m.body}
                    </div>
                  );
                }

                if (m.message_type === "BC_CARD") {
                  const bc: BonDeCommandeData | null =
                    m.metadata?.bon_de_commande || thread.bon_de_commande;
                  return (
                    <div
                      key={m.id}
                      className="bg-indigo-50 border border-indigo-200 rounded-xl p-2 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between font-bold text-indigo-900">
                        <span className="flex items-center gap-1">
                          <FileText className="w-3 h-3" /> BC {m.metadata?.bc_number}
                        </span>
                        <span className="font-mono">{m.metadata?.price_ttc} MAD</span>
                      </div>
                      <div className="text-slate-600 text-[10px]">
                        {m.metadata?.garage_name} · {m.metadata?.rdv_datetime}
                      </div>
                      {bc && (
                        <div className="flex gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => printBonDeCommande(bc)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold"
                          >
                            <Printer className="w-3 h-3" /> Impr.
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadBonDeCommandePdf(bc)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-semibold"
                          >
                            <Download className="w-3 h-3" /> PDF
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
                      className="bg-purple-50 border border-purple-200 rounded-xl p-2 text-[10px] space-y-1.5"
                    >
                      <div className="font-bold text-purple-900">📋 Message Chauffeur prêt</div>
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(frText, `${m.id}-fr`)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200 font-semibold"
                        >
                          {copiedKey === `${m.id}-fr` ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          Copier FR
                        </button>
                        {arText && (
                          <button
                            type="button"
                            onClick={() => handleCopy(arText, `${m.id}-ar`)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200 font-semibold"
                          >
                            {copiedKey === `${m.id}-ar` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Copier AR
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={waSendingKey === `${thread.id}-AR`}
                          onClick={() =>
                            handleSendWa(thread, arText || frText, arText ? "AR" : "FR")
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-semibold disabled:opacity-60"
                        >
                          <Send className="w-2.5 h-2.5" /> WhatsApp
                        </button>
                      </div>
                    </div>
                  );
                }

                const mine =
                  userEmailLower && m.sender_email.toLowerCase() === userEmailLower;
                const att: ChatAttachment | undefined = m.metadata?.attachment;
                const attIsImage = Boolean(att?.dataUrl && isChatImage(att.type, att.dataUrl));
                const attIsPdf = Boolean(
                  att?.dataUrl && isChatPdf(att.type, att.name, att.dataUrl)
                );
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                  >
                    <span className="text-[9px] text-slate-400 px-1">
                      {m.sender_name.split(" ")[0]} · {timeStr}
                    </span>
                    <div
                      className={`max-w-[88%] rounded-2xl px-2.5 py-1.5 text-xs leading-snug space-y-1.5 ${
                        mine
                          ? "bg-indigo-600 text-white rounded-br-sm"
                          : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                      }`}
                    >
                      {attIsImage && att && (
                        <div className="space-y-1">
                          <img
                            src={att.dataUrl}
                            alt={att.name}
                            onClick={() =>
                              setLightboxImage({ url: att.dataUrl, name: att.name })
                            }
                            className="max-h-44 w-full rounded-xl cursor-pointer object-cover border border-black/10 hover:opacity-95 transition"
                          />
                          <div
                            className={`flex items-center justify-between gap-2 text-[10px] ${
                              mine ? "text-indigo-100" : "text-slate-500"
                            }`}
                          >
                            <span className="truncate font-medium">{att.name}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadChatAttachment(att);
                              }}
                              className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                                mine
                                  ? "bg-white/15 hover:bg-white/25 text-white"
                                  : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                              }`}
                              title="Télécharger l'image"
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                      {att?.dataUrl && !attIsImage && (
                        <div
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-xl border text-[11px] ${
                            mine
                              ? "bg-white/10 border-white/20 text-white"
                              : "bg-slate-50 border-slate-200 text-slate-800"
                          }`}
                        >
                          <FileText className="w-4 h-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold truncate">{att.name}</div>
                            {formatFileSize(att.size) && (
                              <div
                                className={`text-[9px] ${
                                  mine ? "text-indigo-200" : "text-slate-400"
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
                              className={`p-1 rounded-lg shrink-0 cursor-pointer ${
                                mine
                                  ? "hover:bg-white/20 text-white"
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
                            className={`p-1 rounded-lg shrink-0 cursor-pointer ${
                              mine
                                ? "hover:bg-white/20 text-white"
                                : "hover:bg-slate-200 text-slate-700"
                            }`}
                            title="Télécharger le fichier"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {m.body && (!att || m.body !== `📎 ${att.name}`) && (
                        <div className="whitespace-pre-wrap px-0.5">{m.body}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Salma / Mouad Separated Actions: 1. Localisation · 2. Créer BC */}
            {showSalmaAccordion && (
              <div className="border-t border-slate-200 bg-slate-50">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSalmaPanelOpen((prev) => ({ ...prev, [thread.id]: !prev[thread.id] }))
                    }
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      salmaPanelOpen[thread.id]
                        ? "bg-[#EA6A2B] text-white border-[#EA6A2B]"
                        : "bg-orange-50 hover:bg-[#EA6A2B] hover:text-white text-[#EA6A2B] border-orange-200"
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>Localisation</span>
                    {salmaPanelOpen[thread.id] ? (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronUp className="w-3 h-3 shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={submittingBcId === thread.id}
                    onClick={() => setBcModalThreadId(thread.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#1C2536] hover:bg-slate-800 disabled:opacity-60 text-white text-[11px] font-bold transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>{thread.bon_de_commande ? "Nouveau BC" : "Créer BC"}</span>
                  </button>
                </div>
                {salmaPanelOpen[thread.id] && (
                  <div className="px-2.5 pb-2.5 pt-1 space-y-1.5 text-[11px] bg-orange-50/50 border-t border-orange-100">
                    <select
                      value={bcForm.garageId}
                      onChange={(e) => {
                        const gId = e.target.value;
                        setBcFormByThread((prev) => ({
                          ...prev,
                          [thread.id]: {
                            ...bcForm,
                            garageId: gId,
                          },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1"
                    >
                      {garages.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.city})
                        </option>
                      ))}
                    </select>
                    <input
                      value={bcForm.rdv}
                      onChange={(e) =>
                        setBcFormByThread((prev) => ({
                          ...prev,
                          [thread.id]: { ...bcForm, rdv: e.target.value },
                        }))
                      }
                      placeholder="Demain 10h"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1"
                    />
                    <button
                      type="button"
                      disabled={confirmingLocationId === thread.id || !bcForm.garageId}
                      onClick={() => handleConfirmLocation(thread)}
                      className="w-full py-1.5 rounded-lg bg-[#EA6A2B] hover:bg-[#D95B1E] disabled:opacity-60 text-white font-bold cursor-pointer"
                    >
                      {confirmingLocationId === thread.id
                        ? "Envoi..."
                        : "📍 Envoyer Localisation Garage"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Instant Optimistic Composer with File & Image Upload */}
            {thread.chat_status !== "COMPLETE" ? (
              <div className="border-t border-slate-200 bg-white">
                {pendingAtts.length > 0 && (
                  <div className="px-2 pt-2 flex items-center gap-1.5 overflow-x-auto">
                    {pendingAtts.map((att, idx) => {
                      const imgPreview = isChatImage(att.type, att.dataUrl);
                      return (
                        <div
                          key={`${att.name}-${idx}`}
                          className="relative shrink-0 flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-lg px-1.5 py-1 max-w-[150px]"
                        >
                          {imgPreview ? (
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              className="w-7 h-7 rounded object-cover shrink-0"
                            />
                          ) : (
                            <FileText className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-slate-800 truncate">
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
                            onClick={() => removePendingAttachment(thread.id, idx)}
                            className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer shrink-0"
                            title="Retirer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <form
                  onSubmit={(e) => handleSendMessage(e, thread)}
                  className="p-2 flex items-center gap-1.5"
                >
                  <input
                    ref={(el) => {
                      fileInputRefs.current[thread.id] = el;
                    }}
                    type="file"
                    multiple
                    accept={CHAT_FILE_ACCEPT}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFilesSelected(thread.id, e.target.files);
                      }
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingThreadId === thread.id}
                    onClick={() => fileInputRefs.current[thread.id]?.click()}
                    title="Joindre images ou fichiers (max 3 Mo)"
                    className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>
                  <input
                    value={drafts[thread.id] || ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                    }
                    onPaste={(e) => {
                      const items = Array.from(e.clipboardData?.items || []);
                      const files = items
                        .filter((it) => it.kind === "file")
                        .map((it) => it.getAsFile())
                        .filter((f): f is File => Boolean(f));
                      if (files.length > 0) {
                        e.preventDefault();
                        handleFilesSelected(thread.id, files);
                      }
                    }}
                    placeholder="Message rapide..."
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={
                      uploadingThreadId === thread.id ||
                      (!(drafts[thread.id] || "").trim() && pendingAtts.length === 0)
                    }
                    className="p-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white cursor-pointer shrink-0"
                    title="Envoyer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-2 border-t border-slate-200 bg-emerald-50 text-center text-[11px] font-semibold text-emerald-700">
                ✅ Clôturé (COMPLETE)
              </div>
            )}
          </div>
        );
      })}
      </div>

      {/* Rightmost Controls: Salma keeps the grouped blue "Ticket Chat" icon; all other agents get compact quick actions */}
      {!hideLauncherWhenOnFullPage && (
        groupChatsUnderBlueIcon ? (
          <div className="pointer-events-auto relative flex flex-col items-end shrink-0">
            {isTrayOpen && (
              <div className="mb-2 w-[300px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">Messenger ({openCount} actif)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !soundMuted;
                        setSoundMuted(next);
                        setChatSoundMuted(next);
                        if (!next) playMessageNotificationSound();
                      }}
                      title={soundMuted ? "Activer le son des messages" : "Couper le son"}
                      className="p-1 rounded hover:bg-white/15"
                    >
                      {soundMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
                    </button>
                    {notifPermission !== "granted" && notifPermission !== "unsupported" && (
                      <button
                        type="button"
                        onClick={async () => {
                          const perm = await requestDesktopNotificationPermission();
                          setNotifPermission(perm);
                          if (perm === "granted") {
                            playMessageNotificationSound();
                            showToast("Notifications bureau activées !");
                          }
                        }}
                        title="Activer les notifications sur l'ordinateur"
                        className="px-1.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <Bell className="w-3 h-3" /> Notifs
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsTrayOpen(false);
                        setShowNewTicketModal(true);
                      }}
                      className="px-2 py-0.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-white text-[10px] font-bold inline-flex items-center gap-0.5"
                      title="Créer un nouveau Ticket Chat"
                    >
                      <Plus className="w-3 h-3" /> Ticket
                    </button>
                    {isStrictAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowTeamPicker((prev) => !prev)}
                        className="px-2 py-0.5 rounded-md bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-bold"
                      >
                        {showTeamPicker ? "Retour" : "+ Équipe"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsTrayOpen(false)}
                      className="p-0.5 rounded hover:bg-white/15"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {isStrictAdmin && showTeamPicker ? (
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
                    <div className="px-3 py-2 bg-indigo-50 text-[11px] font-bold text-indigo-900">
                      Choisir un membre de l&apos;équipe
                    </div>
                    {teamMembers.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">Chargement de l&apos;équipe...</div>
                    ) : (
                      teamMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={creatingTeamChat}
                          onClick={() => handleStartTeamChat(m)}
                          className="w-full text-left px-3 py-2.5 hover:bg-indigo-50 transition flex items-center justify-between gap-2 disabled:opacity-50"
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
                ) : (
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
                    {activeThreads.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-400">
                        Aucune discussion active.
                      </div>
                    ) : (
                      activeThreads.slice(0, 15).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => openChatTab(t.id)}
                          className="w-full text-left px-3 py-2.5 hover:bg-indigo-50/60 transition flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${statusDotColor(
                                  t.chat_status
                                )}`}
                              />
                              <span className="font-mono font-bold text-xs text-slate-900 truncate">
                                {t.ticket_type === "TEAM_CHAT"
                                  ? `💬 ${getTeamChatPeerName(t, userEmailLower)}`
                                  : `${t.plate_number} · ${t.service_label}`}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {t.ticket_type === "TEAM_CHAT" ? "Discussion directe" : t.driver_name}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 shrink-0">
                            {t.chat_status}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsTrayOpen((prev) => !prev)}
              className="mb-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-xl border border-indigo-400/40 text-xs font-bold transition cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Ticket Chat</span>
              {openCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-indigo-700 text-[10px] font-black">
                  {openCount}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto relative flex flex-col items-end shrink-0">
            {isStrictAdmin && showTeamPicker && (
              <div className="mb-2 w-[300px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-indigo-50 text-[11px] font-bold text-indigo-900 flex items-center justify-between gap-2 border-b border-indigo-100">
                  <span>Choisir un membre de l&apos;équipe</span>
                  <button
                    type="button"
                    onClick={() => setShowTeamPicker(false)}
                    className="p-0.5 rounded hover:bg-indigo-100 text-indigo-700"
                    title="Fermer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
                  {teamMembers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">Chargement de l&apos;équipe...</div>
                  ) : (
                    teamMembers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={creatingTeamChat}
                        onClick={() => handleStartTeamChat(m)}
                        className="w-full text-left px-3 py-2.5 hover:bg-indigo-50 transition flex items-center justify-between gap-2 disabled:opacity-50"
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

            <div className="mb-3 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full bg-slate-900/95 text-white shadow-xl border border-slate-700/80">
              <button
                type="button"
                onClick={() => {
                  const next = !soundMuted;
                  setSoundMuted(next);
                  setChatSoundMuted(next);
                  if (!next) playMessageNotificationSound();
                }}
                title={soundMuted ? "Activer le son des messages" : "Couper le son"}
                className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer transition"
              >
                {soundMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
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
                      showToast("Notifications bureau activées !");
                    }
                  }}
                  title="Activer les notifications sur l'ordinateur"
                  className="px-2 py-1 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <Bell className="w-3 h-3" /> Notifs
                </button>
              )}
              {isFleetRole && (
                <button
                  type="button"
                  onClick={() => setShowNewTicketModal(true)}
                  className="px-2.5 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer transition"
                  title="Créer un nouveau Ticket Chat"
                >
                  <Plus className="w-3 h-3" /> Ticket
                </button>
              )}
              {isStrictAdmin && (
                <button
                  type="button"
                  onClick={() => setShowTeamPicker((prev) => !prev)}
                  className="px-2.5 py-1 rounded-full bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-bold cursor-pointer transition"
                >
                  {showTeamPicker ? "Fermer" : "+ Équipe"}
                </button>
              )}
            </div>
          </div>
        )
      )}
      <NewTicketChatModal
        isOpen={showNewTicketModal}
        onClose={() => setShowNewTicketModal(false)}
        onCreated={async (ticketId, duplicateReused, createdThread) => {
          if (createdThread) {
            setThreads((prev) =>
              prev.some((t) => t.id === ticketId) ? prev : [createdThread, ...prev]
            );
          } else {
            await fetchThreads();
          }
          openChatTab(ticketId);
          notifyMutation("tickets");
          showToast(
            duplicateReused ? "Ticket déjà actif ouvert !" : "Ticket Chat créé !"
          );
        }}
      />
    </div>
    {lightboxImage && (
      <div
        onClick={() => setLightboxImage(null)}
        className="fixed inset-0 z-[120] pointer-events-auto bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6"
      >
        <div className="max-w-4xl w-full flex items-center justify-between text-white mb-3 gap-3">
          <span className="text-sm font-semibold truncate">{lightboxImage.name}</span>
          <div className="flex items-center gap-2 shrink-0">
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
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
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
    {isSalma && bcModalThread && (
      <BonDeCommandeModal
        key={bcModalThread.id}
        isOpen={Boolean(bcModalThread)}
        onClose={() => setBcModalThreadId(null)}
        initialData={{
          supplier_name: bcModalGarage?.name || bcModalThread.garage_name || "Hard Auto Services",
          vehicle_make_model: bcModalThread.make_model || "Dacia Logan",
          vehicle_plate: bcModalThread.plate_number,
          vehicle_mileage:
            bcModalThread.current_mileage > 0
              ? `${bcModalThread.current_mileage.toLocaleString("fr-FR")} Km`
              : "",
          vehicle_vin: bcModalThread.vehicle_info?.vin || "",
          execution_delay: bcModalForm?.rdv || "Aujourd'hui",
          observations: bcModalGarage
            ? `RDV: ${bcModalForm?.rdv || "Aujourd'hui"} · Contact: ${bcModalGarage.contact_name} (${bcModalGarage.contact_phone})`
            : "",
        }}
        onSave={(savedBc) => handleSaveBcFromModal(bcModalThread, savedBc)}
      />
    )}
    </>
  );
}
