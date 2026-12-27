"use client";

/**
 * KanbanBoard — Main Component (Tabs + Full Status columns + Sidebar Drawer + Settings Version)
 *
 * Toggles between:
 * 1. Leads Page (Columns for all Brand pre-filter statuses)
 * 2. Training Page (Columns for all Training statuses)
 * 3. Settings (Custom WhatsApp invite configuration)
 *
 * Implements @dnd-kit drag-and-drop and sliding sidebar drawer detail views.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSession, signOut } from "next-auth/react";
import { useLiveSync } from "@/context/LiveSyncContext";
import { matchesNewLeadsZoneFilter, type ZoneFilterValue } from "@/lib/morocco-zones";
import toast from "react-hot-toast";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
} from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import dynamic from "next/dynamic";
import KanbanColumn from "./KanbanColumn";
import CSVUploader from "./CSVUploader";
import ReminderAlert from "./ReminderAlert";
import LeadsScorecard from "./LeadsScorecard";
import TrainingScorecard from "./TrainingScorecard";
import AgentPersonalPageView from "./AgentPersonalPageView";
import GoCabLogo from "./GoCabLogo";
import GlassySidebar from "./GlassySidebar";
import { Menu } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { generateThankYouURL } from "@/lib/whatsapp";
import { parseTargetHistory, getTargetForDate } from "@/lib/target-history";
import { isChunkLoadError, triggerSafeChunkReload } from "@/lib/dom-patch";

function ViewLoadingSkeleton() {
  return (
    <div className="w-full py-16 flex flex-col items-center justify-center gap-3">
      <div className="w-9 h-9 border-3 border-[#35588F]/20 border-t-[#35588F] rounded-full animate-spin" />
      <p className="text-xs font-semibold text-slate-400">Chargement du module…</p>
    </div>
  );
}

function retryDynamicImport<T>(importer: () => Promise<T>): () => Promise<T> {
  return () =>
    importer().catch(async (err) => {
      if (isChunkLoadError(err)) {
        // Retry once after 300ms for transient network hiccups
        await new Promise((r) => setTimeout(r, 300));
        try {
          return await importer();
        } catch (retryErr) {
          // Stale deployment chunk hash -> reload page cleanly while keeping loading skeleton visible
          if (triggerSafeChunkReload()) {
            return new Promise<T>(() => {});
          }
          throw retryErr;
        }
      }
      throw err;
    });
}

const FleetView = dynamic(retryDynamicImport(() => import("./FleetView")), { loading: ViewLoadingSkeleton });
const SupportTicketsView = dynamic(retryDynamicImport(() => import("./SupportTicketsView")), { loading: ViewLoadingSkeleton });
const TicketChatMessenger = dynamic(retryDynamicImport(() => import("./TicketChatMessenger")), { loading: ViewLoadingSkeleton });
const GarageDirectoryView = dynamic(retryDynamicImport(() => import("./GarageDirectoryView")), { loading: ViewLoadingSkeleton });
const FloatingTicketChatDock = dynamic(retryDynamicImport(() => import("./FloatingTicketChatDock")));
const FleetPerformanceView = dynamic(retryDynamicImport(() => import("./FleetPerformanceView")), { loading: ViewLoadingSkeleton });
const InDrivePerfView = dynamic(retryDynamicImport(() => import("./InDrivePerfView")), { loading: ViewLoadingSkeleton });
const InvoicesHubView = dynamic(retryDynamicImport(() => import("./InvoicesHubView")), { loading: ViewLoadingSkeleton });
const FieldSupervisorView = dynamic(retryDynamicImport(() => import("./FieldSupervisorView")), { loading: ViewLoadingSkeleton });
const FieldMissionsView = dynamic(retryDynamicImport(() => import("./FieldMissionsView")), { loading: ViewLoadingSkeleton });
const SharedVehicleHubView = dynamic(retryDynamicImport(() => import("./SharedVehicleHubView")), { loading: ViewLoadingSkeleton });
const LeadDrawer = dynamic(retryDynamicImport(() => import("./LeadDrawer")));
const SettingsView = dynamic(retryDynamicImport(() => import("./SettingsView")), { loading: ViewLoadingSkeleton });
const InsuranceView = dynamic(retryDynamicImport(() => import("./InsuranceView")), { loading: ViewLoadingSkeleton });
const DashboardView = dynamic(retryDynamicImport(() => import("./DashboardView")), { loading: ViewLoadingSkeleton });
const DriversView = dynamic(retryDynamicImport(() => import("./DriversView")), { loading: ViewLoadingSkeleton });
const FlaggedDriversView = dynamic(retryDynamicImport(() => import("./FlaggedDriversView")), { loading: ViewLoadingSkeleton });
const PasswordChangeModal = dynamic(retryDynamicImport(() => import("./PasswordChangeModal")));
const UserProfileModal = dynamic(retryDynamicImport(() => import("./UserProfileModal")));
const AddLeadModal = dynamic(retryDynamicImport(() => import("./AddLeadModal")));
const PowerBiDashboardView = dynamic(retryDynamicImport(() => import("./PowerBiDashboardView")), { loading: ViewLoadingSkeleton });
const WhatsAppCrmView = dynamic(retryDynamicImport(() => import("./WhatsAppCrmView")), { loading: ViewLoadingSkeleton });
const AgentActivityModal = dynamic(retryDynamicImport(() => import("./AgentActivityModal")));
const ZakariaOnboardingView = dynamic(retryDynamicImport(() => import("./ZakariaOnboardingView")), { loading: ViewLoadingSkeleton });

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
  age?: number | null;
  permis_seniority_years?: number | null;
  is_resident?: boolean | null;
  status_changed_at?: string | null;
  presence_confirmed?: boolean;
  presence_confirmed_at?: string | null;
  whatsapp_invite_sent?: boolean;
  whatsapp_invite_sent_at?: string | null;
  referrer_name?: string | null;
  referrer_phone?: string | null;
  notes?: string | null;
}

// Default Role → tabs fallback
const DEFAULT_ROLE_PERMISSIONS: Record<string, TabType[]> = {
  LEAD_ACQUISITION_JR:   ["my-space", "dashboard", "kpi-dashboard", "leads", "zakaria-onboarding", "drivers", "flagged-drivers", "whatsapp"],
  BRAND_MANAGER:         ["my-space", "dashboard", "kpi-dashboard", "leads", "zakaria-onboarding", "drivers", "flagged-drivers", "whatsapp"],
  ONBOARDING_SPECIALIST: ["my-space", "dashboard", "kpi-dashboard", "training", "zakaria-onboarding", "drivers", "flagged-drivers", "whatsapp"],
  FLEET_PERF_MANAGER:    ["my-space", "dashboard", "kpi-dashboard", "leads", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "tickets", "ticket-chats", "garages", "performance", "invoices", "whatsapp"],
  FIELD_SUPERVISOR:      ["my-space", "dashboard", "kpi-dashboard", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "field", "field-missions", "tickets", "ticket-chats", "invoices", "whatsapp"],
  FINANCE_OFFICER:       ["my-space", "dashboard", "kpi-dashboard", "drivers", "flagged-drivers", "vehicle-ops", "performance", "invoices", "insurance", "whatsapp"],
  ASSURANCE:             ["insurance"],
  OPS_MANAGER:           ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "zakaria-onboarding", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "tickets", "ticket-chats", "garages", "performance", "invoices", "field", "field-missions", "insurance", "whatsapp", "settings"],
  ADMIN:                 ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "zakaria-onboarding", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "tickets", "ticket-chats", "garages", "performance", "invoices", "field", "field-missions", "insurance", "whatsapp", "settings"],
};

const DEFAULT_ROLE_LABELS: Record<string, string> = {
  LEAD_ACQUISITION_JR:   "Lead Acquisition Jr",
  BRAND_MANAGER:         "Brand Manager",
  ONBOARDING_SPECIALIST: "Onboarding Specialist",
  FLEET_PERF_MANAGER:    "Fleet Performance",
  FIELD_SUPERVISOR:      "Field Supervisor",
  FINANCE_OFFICER:       "Finance Officer",
  ASSURANCE:             "Agent Assurance",
  OPS_MANAGER:           "Ops Manager",
  ADMIN:                 "Admin",
};

const ROLE_COLORS: Record<string, string> = {
  LEAD_ACQUISITION_JR:   "bg-blue-100 text-blue-700",
  BRAND_MANAGER:         "bg-indigo-100 text-indigo-700",
  ONBOARDING_SPECIALIST: "bg-emerald-100 text-emerald-800",
  FLEET_PERF_MANAGER:    "bg-amber-100 text-amber-700",
  FIELD_SUPERVISOR:      "bg-green-100 text-green-700",
  FINANCE_OFFICER:       "bg-purple-100 text-purple-700",
  ASSURANCE:             "bg-teal-100 text-teal-800",
  OPS_MANAGER:           "bg-navy/10 text-navy",
  ADMIN:                 "bg-red-100 text-red-700",
};

type TabType = "my-space" | "dashboard" | "kpi-dashboard" | "leads" | "training" | "zakaria-onboarding" | "drivers" | "flagged-drivers" | "fleet" | "vehicle-ops" | "tickets" | "ticket-chats" | "garages" | "performance" | "indrive-perf" | "invoices" | "field" | "field-missions" | "insurance" | "whatsapp" | "settings";

// Default Landing Page for each role on initial login
const ROLE_DEFAULT_LANDING_TAB: Record<string, TabType> = {
  LEAD_ACQUISITION_JR:   "my-space",
  BRAND_MANAGER:         "my-space",
  ONBOARDING_SPECIALIST: "my-space",
  FLEET_PERF_MANAGER:    "my-space",
  FIELD_SUPERVISOR:      "my-space",
  FINANCE_OFFICER:       "my-space",
  ASSURANCE:             "insurance",
  OPS_MANAGER:           "my-space",
  ADMIN:                 "my-space",
};


const LEADS_COLUMNS = [
  "NEW_LEADS",
  "Not interested",
  "No response 1",
  "Training fixed",
  "To Recall",
  "Wrong number",
  "No response 2",
  "Hors zone",
  "Already a client",
] as const;

const TRAINING_COLUMNS = [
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

const OVERRIDE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface LeadOverrideRecord {
  lead: Lead;
  savedAtClientMs: number;
  serverUpdatedMs: number;
}

const memoryLeadOverrides = new Map<string, LeadOverrideRecord>();

function getLocalLeadOverrides(): Record<string, LeadOverrideRecord> {
  const now = Date.now();
  const valid: Record<string, LeadOverrideRecord> = {};

  for (const [id, entry] of memoryLeadOverrides.entries()) {
    if (entry && now - entry.savedAtClientMs < OVERRIDE_TTL_MS) {
      valid[id] = entry;
    } else {
      memoryLeadOverrides.delete(id);
    }
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("gocab_lead_overrides");
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const [id, rawEntry] of Object.entries(parsed)) {
          if (!rawEntry || typeof rawEntry !== "object") continue;
          const entryObj = rawEntry as any;
          const savedAtClientMs = Number(entryObj.savedAtClientMs ?? entryObj.timestamp ?? 0);
          if (savedAtClientMs > 0 && now - savedAtClientMs < OVERRIDE_TTL_MS && entryObj.lead) {
            const serverUpdatedMs = Number(
              entryObj.serverUpdatedMs ??
                (entryObj.lead.updated_at ? new Date(entryObj.lead.updated_at).getTime() : 0)
            );
            const existingMem = valid[id];
            if (!existingMem || savedAtClientMs >= existingMem.savedAtClientMs) {
              const mergedRecord: LeadOverrideRecord = {
                lead: existingMem?.lead ? { ...existingMem.lead, ...entryObj.lead } : entryObj.lead,
                savedAtClientMs,
                serverUpdatedMs: Number.isFinite(serverUpdatedMs) ? serverUpdatedMs : 0,
              };
              valid[id] = mergedRecord;
              memoryLeadOverrides.set(id, mergedRecord);
            }
          }
        }
      }
    } catch {}
  }

  return valid;
}

function saveLocalLeadOverride(lead: Partial<Lead> & { id: string }, serverUpdatedIso?: string | null) {
  if (!lead?.id) return;
  const now = Date.now();
  const overrides = getLocalLeadOverrides();
  const existing = overrides[lead.id];
  const mergedLead = { ...(existing?.lead || ({} as Lead)), ...lead } as Lead;

  // Only set serverUpdatedMs from an authoritative server response timestamp (never from client Date.now())
  const parsedServerMs = serverUpdatedIso ? new Date(serverUpdatedIso).getTime() : NaN;
  const serverUpdatedMs = Number.isFinite(parsedServerMs) ? parsedServerMs : 0;

  const record: LeadOverrideRecord = {
    lead: mergedLead,
    savedAtClientMs: now,
    serverUpdatedMs,
  };

  memoryLeadOverrides.set(lead.id, record);
  overrides[lead.id] = record;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("gocab_lead_overrides", JSON.stringify(overrides));
    } catch {}
  }
}

function removeLocalLeadOverride(leadId: string) {
  memoryLeadOverrides.delete(leadId);
  if (typeof window !== "undefined") {
    try {
      const overrides = getLocalLeadOverrides();
      delete overrides[leadId];
      localStorage.setItem("gocab_lead_overrides", JSON.stringify(overrides));
    } catch {}
  }
}

export default function KanbanBoard() {
  const { language, setLanguage, t, dir } = useLanguage();
  const { data: session, status: sessionStatus, update: updateSession } = useSession() || {};
  const userRole = session?.user?.role || "ADMIN";
  const userName = session?.user?.name || "";

  const [rolePermissions, setRolePermissions] = useState<Record<string, TabType[]>>(DEFAULT_ROLE_PERMISSIONS);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>(DEFAULT_ROLE_LABELS);

  const userRoleTabs = rolePermissions[userRole] || DEFAULT_ROLE_PERMISSIONS[userRole] || DEFAULT_ROLE_PERMISSIONS.ADMIN || [];
  let allowedTabs: TabType[] = userRoleTabs;

  if (userRole === "ASSURANCE") {
    // External Insurance Agent: strictly limited to the Assurance page only
    allowedTabs = ["insurance"];
  } else {
    if (!allowedTabs.includes("my-space")) {
      allowedTabs = ["my-space", ...allowedTabs];
    }
    allowedTabs = allowedTabs.includes("drivers") ? allowedTabs : [...allowedTabs, "drivers"];
    if (!allowedTabs.includes("kpi-dashboard")) {
      allowedTabs = [
        "my-space",
        "dashboard",
        "kpi-dashboard",
        ...allowedTabs.filter((t) => t !== "my-space" && t !== "dashboard"),
      ];
    }
    if ((userRole === "ADMIN" || userRole === "OPS_MANAGER") && !allowedTabs.includes("whatsapp")) {
      allowedTabs = [...allowedTabs, "whatsapp"];
    }
    if (!allowedTabs.includes("vehicle-ops")) {
      allowedTabs = [...allowedTabs, "vehicle-ops"];
    }
    if (!allowedTabs.includes("flagged-drivers")) {
      allowedTabs = [...allowedTabs, "flagged-drivers"];
    }
    if (!allowedTabs.includes("field-missions")) {
      allowedTabs = [...allowedTabs, "field-missions"];
    }
    if (
      ["ADMIN", "OPS_MANAGER", "FINANCE_OFFICER", "FLEET_PERF_MANAGER", "FIELD_SUPERVISOR"].includes(userRole) &&
      !allowedTabs.includes("invoices")
    ) {
      allowedTabs = [...allowedTabs, "invoices"];
    }
    if (
      (allowedTabs.includes("tickets") ||
        ["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER", "FIELD_SUPERVISOR"].includes(userRole)) &&
      !allowedTabs.includes("ticket-chats")
    ) {
      allowedTabs = [...allowedTabs, "ticket-chats"];
    }
    if (
      ["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER"].includes(userRole) &&
      !allowedTabs.includes("garages")
    ) {
      allowedTabs = [...allowedTabs, "garages"];
    }
    if (
      ["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER", "FIELD_SUPERVISOR"].includes(userRole) &&
      !allowedTabs.includes("indrive-perf")
    ) {
      allowedTabs = [...allowedTabs, "indrive-perf"];
    }
  }

  const [isAgentLogOpen, setIsAgentLogOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [customAvatar, setCustomAvatar] = useState<string | null>(null);
  const [customName, setCustomName] = useState<string | null>(null);
  const [showPasswordChangeModal, setShowPasswordChangeModal] = useState(false);
  const [dailyCallsTarget, setDailyCallsTarget] = useState(153);
  const [dailyTrainingTarget, setDailyTrainingTarget] = useState(46);
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false);
  const [showCelebrationModal, setShowCelebrationModal] = useState(false);
  const [hasCelebratedToday, setHasCelebratedToday] = useState(false);

  useEffect(() => {
    if (session?.user && (session.user as any).mustChangePassword) {
      setShowPasswordChangeModal(true);
    }
  }, [session]);

  // Load latest profile info (custom avatar & name)
  useEffect(() => {
    if (session?.user?.email) {
      fetch("/api/users/profile")
        .then((res) => res.json())
        .then((data) => {
          if (data.user) {
            if (data.user.image) setCustomAvatar(data.user.image);
            if (data.user.name) setCustomName(data.user.name);
          }
        })
        .catch(() => {});
    }
  }, [session?.user?.email]);

  const effectiveUserName = customName || userName;
  const effectiveAvatar = customAvatar || (session?.user as any)?.image || null;
  const isPresetAvatar = Boolean(effectiveAvatar && effectiveAvatar.length <= 4);
  const isCustomAvatar = Boolean(
    effectiveAvatar &&
      (effectiveAvatar.startsWith("data:image") ||
        effectiveAvatar.startsWith("/") ||
        effectiveAvatar.startsWith("http"))
  );
  const userInitials = (effectiveUserName || "Agent")
    .split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const [leads, setLeads] = useState<Lead[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("gocab_leads_cached_board");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [];
  });
  const [isLoading, setIsLoading] = useState(() => leads.length === 0 && userRole !== "ASSURANCE");
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [activeColumnDragId, setActiveColumnDragId] = useState<string | null>(null);

  // Column order states
  const [leadsColumns, setLeadsColumns] = useState<string[]>([...LEADS_COLUMNS]);
  const [trainingColumns, setTrainingColumns] = useState<string[]>([...TRAINING_COLUMNS]);
  
  // Navigation & Settings State — persisted across refreshes, defaults to Mon Espace on fresh login
  const [activeTab, setActiveTab] = useState<TabType>("my-space");
  const [trainingSubpage, setTrainingSubpage] = useState<"pipeline" | "zakaria">("pipeline");
  const [isTabRestored, setIsTabRestored] = useState(false);
  const [whatsappTemplate, setWhatsappTemplate] = useState("");
  const [whatsappMissingDocsTemplate, setWhatsappMissingDocsTemplate] = useState("");
  const [unreadWhatsAppCount, setUnreadWhatsAppCount] = useState(0);
  const [openTicketChatsCount, setOpenTicketChatsCount] = useState(0);
  const [activeTicketChatId, setActiveTicketChatId] = useState<string | null>(null);
  const [floatingChatOpenRequest, setFloatingChatOpenRequest] = useState<{
    ticketId: string;
    nonce: number;
  } | null>(null);

  // Poll unread WhatsApp count + open Ticket Chats count
  const fetchWhatsAppUnread = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const [waRes, tcRes] = await Promise.all([
        fetch("/api/whatsapp/conversations?summary=unread"),
        fetch("/api/ticket-chats"),
      ]);
      if (waRes.ok) {
        const data = await waRes.json();
        setUnreadWhatsAppCount(data.totalUnread || 0);
      }
      if (tcRes.ok) {
        const tcData = await tcRes.json();
        setOpenTicketChatsCount(tcData.openCount || 0);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (sessionStatus === "loading" || userRole === "ASSURANCE") return;
    const initialTimer = setTimeout(fetchWhatsAppUnread, 400);
    const interval = setInterval(fetchWhatsAppUnread, 20000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [fetchWhatsAppUnread, sessionStatus, userRole]);

  // Filters
  const [filterCity, setFilterCity] = useState("");
  const [newLeadsZoneFilter, setNewLeadsZoneFilter] = useState<ZoneFilterValue>("CASA_RABAT_ZONE");
  const [filterHasNote, setFilterHasNote] = useState<"ALL" | "YES" | "NO">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [trainingDateFilter, setTrainingDateFilter] = useState<string>("ALL");
  const [leadsDateFilter, setLeadsDateFilter] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = sessionStorage.getItem("gocab_leads_date_filter");
      if (saved !== null) return saved;
    }
    return new Date().toISOString().split("T")[0];
  });

  const handleLeadsDateChange = (val: string) => {
    setLeadsDateFilter(val);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("gocab_leads_date_filter", val);
    }
  };

  // Restore tab on mount/refresh or default to role's assigned page on sign in
  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const urlTab = new URLSearchParams(window.location.search).get("tab") as TabType;
      const storedTab = (
        localStorage.getItem(`gocab_active_tab_${userRole}`) ||
        localStorage.getItem("gocab_active_tab")
      ) as TabType;

      const candidate = urlTab || storedTab;

      if (candidate && allowedTabs.includes(candidate)) {
        setActiveTab(candidate);
      } else {
        const defaultLanding =
          ROLE_DEFAULT_LANDING_TAB[userRole] ||
          (allowedTabs.length > 0 ? allowedTabs[0] : "dashboard");
        setActiveTab(defaultLanding);
      }
    } catch (e) {
      const defaultLanding =
        ROLE_DEFAULT_LANDING_TAB[userRole] ||
        (allowedTabs.length > 0 ? allowedTabs[0] : "dashboard");
      setActiveTab(defaultLanding);
    }
    setIsTabRestored(true);
  }, [userRole, allowedTabs]);

  // Tab switcher that saves state for page refreshes
  const handleSelectTab = (tab: TabType) => {
    if (!allowedTabs.includes(tab)) return;
    setActiveTab(tab);
    if (tab === "training") {
      fetchSettings();
    }
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`gocab_active_tab_${userRole}`, tab);
        localStorage.setItem("gocab_active_tab", tab);
        const url = new URL(window.location.href);
        url.searchParams.set("tab", tab);
        window.history.replaceState({}, "", url.toString());
      } catch (e) {}
    }
  };

  // Global tab navigation event listener
  useEffect(() => {
    const handleNavEvent = (e: any) => {
      if (e.detail && allowedTabs.includes(e.detail)) {
        handleSelectTab(e.detail);
      }
    };
    window.addEventListener("gocab_navigate_tab", handleNavEvent);
    return () => window.removeEventListener("gocab_navigate_tab", handleNavEvent);
  }, [allowedTabs]);

  // Drawer state
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false);

  // Multi-selection state for bulk status actions
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<string>("");
  const [bulkDate, setBulkDate] = useState<string>("");
  const [isUpdatingBulkStatus, setIsUpdatingBulkStatus] = useState<boolean>(false);

  // Clear selection on tab change
  useEffect(() => {
    setSelectedLeadIds([]);
    setBulkStatus("");
    setBulkDate("");
  }, [activeTab]);

  const handleToggleSelectLead = useCallback((leadId: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId]
    );
  }, []);

  const handleToggleSelectColumn = useCallback((columnLeadIds: string[]) => {
    setSelectedLeadIds((prev) => {
      const allInCol = columnLeadIds.length > 0 && columnLeadIds.every((id) => prev.includes(id));
      if (allInCol) {
        return prev.filter((id) => !columnLeadIds.includes(id));
      } else {
        const set = new Set([...prev, ...columnLeadIds]);
        return Array.from(set);
      }
    });
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedLeadIds([]);
    setBulkStatus("");
    setBulkDate("");
  }, []);

  const handleApplyBulkStatus = async () => {
    if (selectedLeadIds.length === 0 || !bulkStatus) {
      toast.error("Veuillez sélectionner au moins un lead et un statut.");
      return;
    }
    setIsUpdatingBulkStatus(true);
    try {
      const res = await fetch("/api/leads/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadIds: selectedLeadIds,
          targetStatus: bulkStatus,
          reminderDate: bulkDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Échec de la mise à jour groupée");
      }

      const updatePatch = data.updateData || {};
      const nowIso = new Date().toISOString();
      const updatedMap = new Map<string, Lead>();
      for (const l of leads) {
        if (!selectedLeadIds.includes(l.id)) continue;
        const nextLead: Lead = {
          ...l,
          ...updatePatch,
          updated_at: updatePatch.updated_at || nowIso,
          status_changed_at:
            bulkStatus === "NEW_LEADS"
              ? null
              : updatePatch.status_changed_at || nowIso,
          reminder_date: bulkDate
            ? new Date(bulkDate).toISOString()
            : updatePatch.reminder_date !== undefined
            ? updatePatch.reminder_date
            : l.reminder_date,
        };
        saveLocalLeadOverride(nextLead, updatePatch.updated_at || null);
        updatedMap.set(l.id, nextLead);
      }
      setLeads((prev) => prev.map((l) => updatedMap.get(l.id) || l));

      toast.success(`✅ Statut mis à jour pour ${selectedLeadIds.length} lead(s) !`);
      setSelectedLeadIds([]);
      setBulkStatus("");
      setBulkDate("");
      notifyMutation("leads");
    } catch (err: any) {
      toast.error(err.message || "Erreur lors de la mise à jour groupée");
      console.error("Bulk status update error:", err);
    } finally {
      setIsUpdatingBulkStatus(false);
    }
  };

  // Configure drag sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  /** Fetch all leads from the API. */
  const fetchLeads = useCallback(async () => {
    try {
      const res = await fetch("/api/leads", { cache: "no-store" });
      if (!res.ok) {
        console.error("Leads API error status:", res.status);
        if (res.status === 401) {
          toast.error("Session expirée. Veuillez recharger la page pour vous reconnecter.", { id: "auth-expired" });
        } else {
          // Do not wipe out leads! Keep current leads on screen and auto-retry after 2.5s
          setTimeout(() => {
            fetchLeads();
          }, 2500);
        }
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.leads)) {
        const overrides = getLocalLeadOverrides();
        const now = Date.now();
        const mergedLeads = data.leads.map((serverLead: Lead) => {
          const override = overrides[serverLead.id];
          if (override?.lead && now - override.savedAtClientMs < OVERRIDE_TTL_MS) {
            // Anti-Ghosting / Anti-Stale-Intake Rules:
            // 1. If server lead has already moved out of NEW_LEADS, but override still says NEW_LEADS,
            //    the server is authoritative. Discard the stale NEW_LEADS override!
            if (serverLead.board_column !== "NEW_LEADS" && override.lead.board_column === "NEW_LEADS") {
              removeLocalLeadOverride(serverLead.id);
              return serverLead;
            }

            // 2. If the lead has brand_status (e.g. Training fixed) or training_status,
            //    its board_column must NEVER be NEW_LEADS. Force correct board_column!
            if (
              (override.lead.brand_status || override.lead.training_status) &&
              override.lead.board_column === "NEW_LEADS"
            ) {
              override.lead.board_column =
                override.lead.brand_status === "Training fixed"
                  ? "TRAINING_PIPELINE"
                  : "BRAND_PRE_FILTER";
            }

            const serverUpdated = serverLead.updated_at ? new Date(serverLead.updated_at).getTime() : 0;
            const overrideMovedOutOfNewLeads =
              Boolean(override.lead.board_column) &&
              override.lead.board_column !== "NEW_LEADS" &&
              serverLead.board_column === "NEW_LEADS";

            if (
              overrideMovedOutOfNewLeads ||
              (override.serverUpdatedMs > 0 && serverUpdated <= override.serverUpdatedMs)
            ) {
              return { ...serverLead, ...override.lead };
            }
          }
          return serverLead;
        });
        setLeads(mergedLeads);
        try {
          localStorage.setItem("gocab_leads_cached_board", JSON.stringify(mergedLeads));
        } catch {}
      }
    } catch (err) {
      console.error("Failed to fetch leads:", err);
      setTimeout(() => {
        fetchLeads();
      }, 3000);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /** Fetch settings on mount. */
  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.settings) {
        if (data.settings.whatsapp_invite_template) {
          setWhatsappTemplate(data.settings.whatsapp_invite_template);
        }
        if (data.settings.whatsapp_missing_docs_template) {
          setWhatsappMissingDocsTemplate(data.settings.whatsapp_missing_docs_template);
        }
        if (data.settings.role_tab_permissions) {
          try {
            const parsed = JSON.parse(data.settings.role_tab_permissions);
            const merged: Record<string, TabType[]> = { ...DEFAULT_ROLE_PERMISSIONS };
            for (const [k, v] of Object.entries(parsed)) {
              const tabs = Array.isArray(v) ? (v as TabType[]) : [];
              if (!tabs.includes("drivers")) {
                tabs.push("drivers");
              }
              if (!tabs.includes("kpi-dashboard")) {
                tabs.push("kpi-dashboard");
              }
              if ((k === "ADMIN" || k === "OPS_MANAGER") && !tabs.includes("whatsapp")) {
                tabs.push("whatsapp");
              }
              merged[k] = tabs;
            }
            setRolePermissions(merged);
          } catch (e) {}
        }
        let currentTargetsObj: any = null;
        if (data.settings.department_weekly_targets) {
          try {
            currentTargetsObj = JSON.parse(data.settings.department_weekly_targets);
            if (currentTargetsObj.target_daily_calls) setDailyCallsTarget(Number(currentTargetsObj.target_daily_calls));
            if (currentTargetsObj.target_daily_training_fixed) setDailyTrainingTarget(Number(currentTargetsObj.target_daily_training_fixed));
          } catch (e) {}
        }
        if (data.settings.department_target_history) {
          try {
            const parsedHistory = parseTargetHistory(data.settings.department_target_history);
            const todayStr = new Date().toISOString().split("T")[0];
            const dayTarget = getTargetForDate(todayStr, parsedHistory, currentTargetsObj);
            if (dayTarget?.target_daily_calls) setDailyCallsTarget(Number(dayTarget.target_daily_calls));
            if (dayTarget?.target_daily_training_fixed) setDailyTrainingTarget(Number(dayTarget.target_daily_training_fixed));
          } catch (e) {}
        }
        if (data.settings.custom_role_labels) {
          try {
            const parsedLabels = JSON.parse(data.settings.custom_role_labels);
            setRoleLabels((prev) => ({ ...prev, ...parsedLabels }));
          } catch (e) {}
        }
        setIsSettingsLoaded(true);
      } else {
        setIsSettingsLoaded(true);
      }
    } catch (err) {
      console.error("Failed to fetch settings:", err);
      setIsSettingsLoaded(true);
    }
  }, []);

  // Connect to Live Session Sync: automatically re-fetches leads & settings when updated anywhere
  const { notifyMutation } = useLiveSync("leads", fetchLeads);
  useLiveSync("settings", fetchSettings);

  useEffect(() => {
    if (sessionStatus === "loading") return;
    if (userRole === "ASSURANCE") {
      setIsLoading(false);
      return;
    }
    fetchSettings();
    // Prioritize active page's primary API call before background-fetching 6,000+ Kanban leads
    const delayMs = activeTab === "leads" || activeTab === "training" ? 0 : 220;
    const tId = setTimeout(() => {
      fetchLeads();
    }, delayMs);
    return () => clearTimeout(tId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchLeads, fetchSettings, sessionStatus, userRole]);

  // Automated background lead recycling check (No response 1/2 after 24h & To Recall on due day)
  useEffect(() => {
    if (activeTab !== "leads") return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch("/api/leads/recycle-auto", { method: "POST" });
        if (res.ok) {
          const data = await res.json();
          if (data.totalRecycled > 0) {
            fetchLeads();
            notifyMutation("leads");
          }
        }
      } catch {}
    }, 60000);
    return () => clearInterval(interval);
  }, [activeTab, fetchLeads, notifyMutation]);

  // Daily Performance Metrics for Target Gating
  const todayStr = new Date().toISOString().split("T")[0];

  // Deterministic helper: Check if a date matches today strictly across all environments & timezones
  const isScheduledDateToday = useCallback((dateVal: any): boolean => {
    if (!dateVal) return false;
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return false;

      const now = new Date();
      // 1. Same local calendar day
      if (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      ) {
        return true;
      }

      // 2. ISO UTC date string matches
      const dIso = d.toISOString().slice(0, 10);
      const nowIso = now.toISOString().slice(0, 10);
      if (dIso === nowIso) return true;

      // 3. Formatted French tag matches (DD/MM/YYYY)
      const dTag = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
      const nowTag = now.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
      if (dTag === nowTag) return true;

      // 4. Local YYYY-MM-DD matches
      const localNowStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      if (dIso === localNowStr) return true;

      return false;
    } catch {
      return false;
    }
  }, []);

  // Helper: check if a date matches a target filter ("ALL", "TODAY", "TOMORROW", or "YYYY-MM-DD")
  const matchesDate = useCallback((dateVal: any, targetFilter: string): boolean => {
    if (!dateVal) return false;
    if (!targetFilter || targetFilter === "ALL") return true;

    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return false;

      const localYear = d.getFullYear();
      const localMonth = String(d.getMonth() + 1).padStart(2, "0");
      const localDay = String(d.getDate()).padStart(2, "0");
      const localYMD = `${localYear}-${localMonth}-${localDay}`;
      const utcYMD = d.toISOString().slice(0, 10);

      const now = new Date();
      const todayLocalYMD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const todayUtcYMD = now.toISOString().slice(0, 10);

      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowLocalYMD = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
      const tomorrowUtcYMD = tomorrow.toISOString().slice(0, 10);

      if (targetFilter === "TODAY") {
        return localYMD === todayLocalYMD || utcYMD === todayUtcYMD || isScheduledDateToday(dateVal);
      }

      if (targetFilter === "TOMORROW") {
        return localYMD === tomorrowLocalYMD || utcYMD === tomorrowUtcYMD;
      }

      // Date range: "YYYY-MM-DD..YYYY-MM-DD", "YYYY-MM-DD..", or "..YYYY-MM-DD"
      if (targetFilter.includes("..")) {
        const [rangeStart, rangeEnd] = targetFilter.split("..");
        const checkLocal = (!rangeStart || localYMD >= rangeStart) && (!rangeEnd || localYMD <= rangeEnd);
        const checkUtc = (!rangeStart || utcYMD >= rangeStart) && (!rangeEnd || utcYMD <= rangeEnd);
        return checkLocal || checkUtc;
      }

      // Exact YYYY-MM-DD string
      if (targetFilter === localYMD || targetFilter === utcYMD) {
        return true;
      }

      // French tag DD/MM/YYYY match
      const dTag = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
      if (targetFilter === dTag) return true;

      return false;
    } catch {
      return false;
    }
  }, [isScheduledDateToday]);

  // Helper: check if a lead matches the selected training date filter
  const isLeadTrainingDateMatch = useCallback(
    (lead: Lead, filter: string): boolean => {
      if (!filter || filter === "ALL") return true;

      // Only match on reminder_date — the date the training is SCHEDULED FOR.
      // Do NOT fall back to status_changed_at (that's the date the agent
      // marked the status, which is unrelated to when the training takes place).
      if (lead.reminder_date && matchesDate(lead.reminder_date, filter)) {
        return true;
      }

      return false;
    },
    [matchesDate]
  );

  // Distinct training dates for quick chips (scoped to current city filter)
  const availableTrainingDates = useMemo(() => {
    const countsByDate = new Map<string, number>();
    const scopedLeads = filterCity
      ? leads.filter((l) => l.city && l.city.toLowerCase().includes(filterCity.toLowerCase()))
      : leads;

    scopedLeads.forEach((l) => {
      const isTrainingFixed =
        l.board_column === "TRAINING_PIPELINE" ||
        l.board_column === "VEHICLE_ASSIGNMENT" ||
        (l.brand_status || "").toLowerCase() === "training fixed";
      if (!isTrainingFixed) return;

      // Only index by reminder_date (the actual training session date).
      // Skip leads without a scheduled training date — they have no date chip to show.
      const dateStr = l.reminder_date;
      if (!dateStr) return;
      try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return;
        const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        countsByDate.set(ymd, (countsByDate.get(ymd) || 0) + 1);
      } catch {}
    });

    return Array.from(countsByDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => {
        try {
          const [y, m, d] = date.split("-").map(Number);
          const dateObj = new Date(y, m - 1, d);
          const label = dateObj.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
          return { date, label, count };
        } catch {
          return { date, label: date, count };
        }
      });
  }, [leads, filterCity]);

  const totalTrainingFixedCount = useMemo(() => {
    const scopedLeads = filterCity
      ? leads.filter((l) => l.city && l.city.toLowerCase().includes(filterCity.toLowerCase()))
      : leads;
    return scopedLeads.filter((l) => {
      return (
        l.board_column === "TRAINING_PIPELINE" ||
        l.board_column === "VEHICLE_ASSIGNMENT" ||
        (l.brand_status || "").toLowerCase() === "training fixed"
      );
    }).length;
  }, [leads, filterCity]);

  const callsDoneToday = useMemo(() => {
    return leads.filter((l) => {
      if (l.board_column === "NEW_LEADS" && !l.brand_status) return false;
      if (!l.status_changed_at) return false;
      // Strictly Leads page interactions: either BRAND_PRE_FILTER or TRAINING_PIPELINE or VEHICLE_ASSIGNMENT or Training fixed
      const isLeadsWorkflow =
        l.board_column === "BRAND_PRE_FILTER" ||
        l.board_column === "TRAINING_PIPELINE" ||
        l.board_column === "VEHICLE_ASSIGNMENT" ||
        (l.brand_status || "").toLowerCase() === "training fixed";
      if (!isLeadsWorkflow) return false;
      return isScheduledDateToday(l.status_changed_at);
    }).length;
  }, [leads, isScheduledDateToday]);

  const trainingFixedToday = useMemo(() => {
    return leads.filter((l) => {
      if (l.board_column === "NEW_LEADS" && !l.brand_status) return false;
      if (!l.status_changed_at) return false;
      const isFixed =
        (l.brand_status || "").toLowerCase() === "training fixed" ||
        l.board_column === "TRAINING_PIPELINE" ||
        l.board_column === "VEHICLE_ASSIGNMENT" ||
        Boolean(l.training_status);
      if (!isFixed) return false;
      return isScheduledDateToday(l.status_changed_at);
    }).length;
  }, [leads, isScheduledDateToday]);

  const ayoubCallsDoneToday = useMemo(() => {
    return leads.filter((l) => {
      if (!l.presence_confirmed_at) return false;
      return isScheduledDateToday(l.presence_confirmed_at);
    }).length;
  }, [leads, isScheduledDateToday]);

  const isDailyTrainingGoalAchieved = useMemo(() => {
    if (!isSettingsLoaded) return false;
    if (!dailyTrainingTarget || dailyTrainingTarget <= 0) return false;
    return trainingFixedToday >= dailyTrainingTarget;
  }, [isSettingsLoaded, dailyTrainingTarget, trainingFixedToday]);
  const newLeadsZoneCounts = useMemo<Record<ZoneFilterValue, number>>(() => {
    const baseNew = leads.filter(
      (l) =>
        l.board_column === "NEW_LEADS" &&
        !l.brand_status &&
        (!l.training_status || l.training_status === "NEW_LEADS")
    );
    const counts: Record<ZoneFilterValue, number> = {
      CASA_RABAT_ZONE: 0,
      CASABLANCA: 0,
      RABAT_SALE_TEMARA: 0,
      AXE_COTIER: 0,
      ENVIRONS_CASA: 0,
      ALL: baseNew.length,
    };
    for (const l of baseNew) {
      if (matchesNewLeadsZoneFilter(l.city, "CASA_RABAT_ZONE")) counts.CASA_RABAT_ZONE++;
      if (matchesNewLeadsZoneFilter(l.city, "CASABLANCA")) counts.CASABLANCA++;
      if (matchesNewLeadsZoneFilter(l.city, "RABAT_SALE_TEMARA")) counts.RABAT_SALE_TEMARA++;
      if (matchesNewLeadsZoneFilter(l.city, "AXE_COTIER")) counts.AXE_COTIER++;
      if (matchesNewLeadsZoneFilter(l.city, "ENVIRONS_CASA")) counts.ENVIRONS_CASA++;
    }
    return counts;
  }, [leads]);

  const totalNewLeadsInDB = useMemo(() => {
    return newLeadsZoneCounts[newLeadsZoneFilter] ?? 0;
  }, [newLeadsZoneCounts, newLeadsZoneFilter]);

  // Scheduled counts for training header/filter (scoped to current city filter)
  const scheduledCounts = useMemo(() => {
    const scopedLeads = filterCity
      ? leads.filter((l) => l.city && l.city.toLowerCase().includes(filterCity.toLowerCase()))
      : leads;
    const scheduled = scopedLeads.filter(
      (l) =>
        (l.board_column === "TRAINING_PIPELINE" || (l.brand_status || "").toLowerCase() === "training fixed") &&
        (!l.training_status || (l.training_status || "").toLowerCase() === "scheduled")
    );
    const today = scheduled.filter((l) => isScheduledDateToday(l.reminder_date)).length;
    return { all: scheduled.length, today };
  }, [leads, filterCity, isScheduledDateToday]);
  const allScheduledCount = scheduledCounts.all;
  const todayScheduledCount = scheduledCounts.today;

  // Trigger celebration modal once when training goal is reached — ONLY for Lead Acquisition
  useEffect(() => {
    const isLeadAcquisition = activeTab === "leads" || userRole === "LEAD_ACQUISITION_JR";
    if (isLeadAcquisition && isDailyTrainingGoalAchieved && !hasCelebratedToday && leads.length > 0) {
      setShowCelebrationModal(true);
      setHasCelebratedToday(true);
    } else if (!isDailyTrainingGoalAchieved && showCelebrationModal) {
      // Guard: If goal is not achieved (e.g. 32 < 46), close the celebration modal immediately
      setShowCelebrationModal(false);
    }
  }, [isDailyTrainingGoalAchieved, hasCelebratedToday, leads.length, activeTab, userRole, showCelebrationModal]);

  /** Check if a lead matches the search query by name or flexible phone formatting */
  const doesLeadMatchSearch = useCallback((l: Lead, cleanQuery: string): boolean => {
    if (!cleanQuery) return true;
    const name = (l.raw_name || "").toLowerCase();
    if (name.includes(cleanQuery)) return true;

    const cleanPhoneQuery = cleanQuery.replace(/\s+/g, "");
    const rawPhone = (l.sanitized_phone || "").toLowerCase();
    if (rawPhone.includes(cleanPhoneQuery)) return true;

    const queryDigits = cleanQuery.replace(/\D/g, "");
    if (queryDigits.length > 0) {
      const phoneDigits = rawPhone.replace(/\D/g, "");
      if (phoneDigits.includes(queryDigits)) return true;

      // Strip leading Moroccan country code '212' or national prefix '0'
      const normalizedQueryDigits = queryDigits.startsWith("212")
        ? queryDigits.slice(3)
        : queryDigits.startsWith("0")
        ? queryDigits.slice(1)
        : queryDigits;

      const normalizedPhoneDigits = phoneDigits.startsWith("212")
        ? phoneDigits.slice(3)
        : phoneDigits.startsWith("0")
        ? phoneDigits.slice(1)
        : phoneDigits;

      if (
        normalizedQueryDigits.length > 0 &&
        (normalizedPhoneDigits.includes(normalizedQueryDigits) ||
          ("0" + normalizedPhoneDigits).includes(queryDigits))
      ) {
        return true;
      }
    }

    return false;
  }, []);

  // Multi-tab search result discovery
  const searchMatches = useMemo(() => {
    const cleanQuery = searchQuery.trim().toLowerCase();
    if (!cleanQuery) return { inLeadsTab: 0, inTrainingTab: 0, total: 0, leadList: [] as Lead[] };

    const matched = leads.filter((l) => doesLeadMatchSearch(l, cleanQuery));
    const inLeadsTab = matched.filter(
      (l) =>
        l.board_column === "NEW_LEADS" ||
        l.board_column === "BRAND_PRE_FILTER" ||
        l.board_column === "TRAINING_PIPELINE" ||
        l.board_column === "VEHICLE_ASSIGNMENT" ||
        (l.brand_status || "").toLowerCase() === "training fixed"
    ).length;
    const inTrainingTab = matched.filter(
      (l) => l.board_column === "TRAINING_PIPELINE" || l.board_column === "VEHICLE_ASSIGNMENT"
    ).length;

    return {
      inLeadsTab,
      inTrainingTab,
      total: matched.length,
      leadList: matched,
    };
  }, [leads, searchQuery, doesLeadMatchSearch]);

  /** Group leads dynamically based on their specific status/column. */
  const getLeadsByColumn = useCallback((column: string): Lead[] => {
    let filteredLeads = leads;

    const cleanQuery = searchQuery.trim().toLowerCase();
    const isSearching = cleanQuery.length > 0;

    if (isSearching) {
      filteredLeads = filteredLeads.filter((l) => doesLeadMatchSearch(l, cleanQuery));
    }

    if (filterCity) {
      filteredLeads = filteredLeads.filter(l => l.city && l.city.toLowerCase().includes(filterCity.toLowerCase()));
    }
    
    if (filterHasNote === "YES") {
      filteredLeads = filteredLeads.filter(l => (l as any).notes && (l as any).notes.trim() !== "");
    } else if (filterHasNote === "NO") {
      filteredLeads = filteredLeads.filter(l => !(l as any).notes || (l as any).notes.trim() === "");
    }

    // Helper: Exact date tag matching as rendered on the card (fr-FR format: DD/MM/YYYY)
    const todayDateTag = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const getLeadDateTag = (dateVal: any): string | null => {
      if (!dateVal) return null;
      try {
        const d = new Date(dateVal);
        if (isNaN(d.getTime())) return null;
        return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
      } catch {
        return null;
      }
    };

    // Helper: Check if a date matches today (handles fr-FR date tag, local time & ISO UTC strings)
    const isDateMatchToday = (dateVal: any) => isScheduledDateToday(dateVal);

    // Helper: Check if lead had its status changed TODAY strictly (using status_changed_at or updated_at)
    const isStatusChangedToday = (l: Lead) => {
      if (l.status_changed_at && isScheduledDateToday(l.status_changed_at)) return true;
      if ((l as any).updated_at && isScheduledDateToday((l as any).updated_at)) return true;
      return false;
    };

    // Helper: Check if lead is scheduled to attend TODAY strictly (date tag must equal today's date tag)
    const isScheduledToAttendToday = (l: Lead) => {
      if (!l.reminder_date) return false;
      return isScheduledDateToday(l.reminder_date);
    };

    // Helper: Match training leads to the current trainingDateFilter
    const isLeadStatusMatchingTrainingFilter = (l: Lead, filter: string): boolean => {
      if (!filter || filter === "ALL") return true;

      // If the lead has a scheduled training date (reminder_date), it is authoritative:
      // it MUST match the filter date strictly and never match today if scheduled for another day.
      if (l.reminder_date) {
        return matchesDate(l.reminder_date, filter);
      }

      // If no reminder_date is set, fallback only if status_changed_at matches the filter
      if (l.status_changed_at && matchesDate(l.status_changed_at, filter)) return true;
      return false;
    };

    // Helper: Match converted leads (Assign vehicle / Preorder) strictly by conversion date (status_changed_at)
    const isLeadConversionMatchingTrainingFilter = (l: Lead, filter: string): boolean => {
      if (!filter || filter === "ALL") return true;
      const convDate = l.status_changed_at || l.reminder_date || (l as any).created_at;
      return convDate ? matchesDate(convDate, filter) : false;
    };

    // Helper: Match leads page columns to the current leadsDateFilter (single date or "YYYY-MM-DD..YYYY-MM-DD" range)
    const isLeadMatchingLeadsDateFilter = (l: Lead, filter: string): boolean => {
      if (!filter || filter === "ALL" || filter === "") return true;

      if (filter.includes("..")) {
        const [rawStart, rawEnd] = filter.split("..");
        const rStart = rawStart <= rawEnd ? rawStart : rawEnd;
        const rEnd = rawStart <= rawEnd ? rawEnd : rawStart;
        const inRange = (val: any) => {
          if (!val) return false;
          try {
            const d = new Date(val);
            if (isNaN(d.getTime())) return false;
            const utc = d.toISOString().split("T")[0];
            const loc = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            return (utc >= rStart && utc <= rEnd) || (loc >= rStart && loc <= rEnd);
          } catch {
            return false;
          }
        };
        return inRange(l.status_changed_at) || inRange(l.reminder_date) || inRange((l as any).updated_at);
      }

      const today = new Date();
      const todayIso = today.toISOString().split("T")[0];
      const todayLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

      const isTodayFilter = filter === "TODAY" || filter === todayIso || filter === todayLocal;

      if (isTodayFilter) {
        if (isStatusChangedToday(l)) return true;
        if (l.reminder_date && isScheduledDateToday(l.reminder_date)) return true;
      }

      if (l.status_changed_at) {
        try {
          const d = new Date(l.status_changed_at);
          if (!isNaN(d.getTime())) {
            const changedUtc = d.toISOString().split("T")[0];
            const changedLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            if (isTodayFilter) {
              if (changedUtc === todayIso || changedUtc === todayLocal || changedLocal === todayIso || changedLocal === todayLocal) {
                return true;
              }
            } else if (changedUtc === filter || changedLocal === filter) {
              return true;
            }
          }
        } catch {}
      }

      if (l.reminder_date) {
        try {
          const rDate = new Date(l.reminder_date);
          if (!isNaN(rDate.getTime())) {
            const rUtc = rDate.toISOString().split("T")[0];
            const rLocal = `${rDate.getFullYear()}-${String(rDate.getMonth() + 1).padStart(2, "0")}-${String(rDate.getDate()).padStart(2, "0")}`;
            if (isTodayFilter) {
              if (rUtc === todayIso || rUtc === todayLocal || rLocal === todayIso || rLocal === todayLocal) {
                return true;
              }
            } else if (rUtc === filter || rLocal === filter) {
              return true;
            }
          }
        } catch {}
      }

      if ((l as any).updated_at) {
        try {
          const uDate = new Date((l as any).updated_at);
          if (!isNaN(uDate.getTime())) {
            const uUtc = uDate.toISOString().split("T")[0];
            const uLocal = `${uDate.getFullYear()}-${String(uDate.getMonth() + 1).padStart(2, "0")}-${String(uDate.getDate()).padStart(2, "0")}`;
            if (isTodayFilter) {
              if (uUtc === todayIso || uUtc === todayLocal || uLocal === todayIso || uLocal === todayLocal) {
                return true;
              }
            } else if (uUtc === filter || uLocal === filter) {
              return true;
            }
          }
        } catch {}
      }

      return false;
    };

    if (activeTab === "leads") {
      if (column === "NEW_LEADS") {
        const allNewLeads = filteredLeads
          .filter(
            (l) =>
              l.board_column === "NEW_LEADS" &&
              !l.brand_status &&
              (!l.training_status || l.training_status === "NEW_LEADS") &&
              matchesNewLeadsZoneFilter(l.city, newLeadsZoneFilter)
          )
          .sort((a, b) => {
            const isZak = (item: any) =>
              (item?.referrer_name || "").toLowerCase().includes("zakaria") ||
              (item?.campaign_source || "").toLowerCase().includes("zakaria");
            const aZak = isZak(a);
            const bZak = isZak(b);
            if (aZak !== bZak) return aZak ? -1 : 1;

            const getTimestamp = (item: any) => {
              try {
                const dateStr = item?.updated_at || item?.created_at;
                if (!dateStr) return 0;
                const time = new Date(dateStr).getTime();
                return isNaN(time) ? 0 : time;
              } catch {
                return 0;
              }
            };
            return getTimestamp(b) - getTimestamp(a);
          });

        if (isSearching) {
          return allNewLeads;
        }

        // If daily training target is achieved or calls target reached, continue displaying the active queue
        let targetBatchCount = dailyCallsTarget - callsDoneToday;
        if (targetBatchCount <= 0 || isDailyTrainingGoalAchieved) {
          targetBatchCount = Math.max(15, Math.min(allNewLeads.length, dailyCallsTarget));
        }

        return allNewLeads.slice(0, Math.max(1, targetBatchCount));
      }

      if (column === "Training fixed") {
        return filteredLeads.filter((l) => {
          const isMatch =
            l.board_column === "TRAINING_PIPELINE" ||
            l.board_column === "VEHICLE_ASSIGNMENT" ||
            (l.brand_status || "").toLowerCase() === "training fixed";
          if (!isMatch) return false;
          if (isSearching || l.id === activeDragId) return true;
          return isLeadTrainingDateMatch(l, trainingDateFilter);
        });
      }

      if (column === "To Recall") {
        return filteredLeads.filter((l) => {
          if (l.board_column !== "BRAND_PRE_FILTER" || (l.brand_status || "").toLowerCase() !== "to recall") return false;
          if (isSearching || l.id === activeDragId) return true;
          return isLeadMatchingLeadsDateFilter(l, leadsDateFilter);
        });
      }

      // All other BRAND_PRE_FILTER columns (Not interested, No response 1, No response 2, Wrong number, Already a client)
      return filteredLeads.filter((l) => {
        if (l.board_column !== "BRAND_PRE_FILTER" || (l.brand_status || "").toLowerCase() !== column.toLowerCase()) return false;
        if (isSearching || l.id === activeDragId) return true;
        return isLeadMatchingLeadsDateFilter(l, leadsDateFilter);
      });
    } else {
      // Training Tab
      if (column === "Assign vehicle" || column === "VEHICLE_ASSIGNMENT" || column === "Accept offer") {
        return filteredLeads.filter((l) => {
          const isVehicleMatch =
            l.board_column === "VEHICLE_ASSIGNMENT" ||
            (l.training_status || "").toLowerCase() === "assign vehicle" ||
            (l.training_status || "").toLowerCase() === "accept offer";
          if (!isVehicleMatch) return false;
          if (isSearching) return true;
          return isLeadConversionMatchingTrainingFilter(l, trainingDateFilter);
        });
      }

      if (column === "Scheduled") {
        return filteredLeads.filter((l) => {
          const isScheduledMatch =
            (l.board_column === "TRAINING_PIPELINE" || (l.brand_status || "").toLowerCase() === "training fixed") &&
            (!l.training_status || (l.training_status || "").toLowerCase() === "scheduled");
          if (!isScheduledMatch) return false;
          if (isSearching) return true;
          return isLeadTrainingDateMatch(l, trainingDateFilter);
        });
      }

      // For Pending: display leads matching trainingDateFilter (or today if specific role)
      if (column === "Pending") {
        return filteredLeads.filter((l) => {
          if (l.board_column !== "TRAINING_PIPELINE" || (l.training_status || "").toLowerCase() !== "pending") return false;
          if (isSearching) return true;
          return isLeadStatusMatchingTrainingFilter(l, trainingDateFilter);
        });
      }

      // All other training columns (Attended, Attended and not interested, Refused the offer, Preorder, Not attended, No response)
      return filteredLeads.filter((l) => {
        if (l.board_column !== "TRAINING_PIPELINE" || (l.training_status || "").toLowerCase() !== column.toLowerCase()) {
          return false;
        }
        if (isSearching) return true;
        if (column.toLowerCase() === "preorder") {
          return isLeadConversionMatchingTrainingFilter(l, trainingDateFilter);
        }
        return isLeadStatusMatchingTrainingFilter(l, trainingDateFilter);
      });
    }
  }, [
    leads,
    searchQuery,
    filterCity,
    newLeadsZoneFilter,
    filterHasNote,
    activeTab,
    leadsDateFilter,
    trainingDateFilter,
    dailyCallsTarget,
    callsDoneToday,
    isDailyTrainingGoalAchieved,
    activeDragId,
    doesLeadMatchSearch,
    isScheduledDateToday,
    matchesDate,
    isLeadTrainingDateMatch,
  ]);

  /** Precompute memoized column leads map — avoids re-filtering all leads on every card click / hover */
  const columnLeadsMap = useMemo(() => {
    const isZak = (item: any) =>
      (item?.referrer_name || "").toLowerCase().includes("zakaria") ||
      (item?.campaign_source || "").toLowerCase().includes("zakaria");

    const map: Record<string, Lead[]> = {};
    const cols = activeTab === "leads" ? leadsColumns : trainingColumns;
    for (const col of cols) {
      const list = getLeadsByColumn(col);
      // Always keep Zakaria referral leads prioritized at the top of every column
      map[col] = [...list].sort((a, b) => {
        const aZak = isZak(a);
        const bZak = isZak(b);
        if (aZak !== bZak) return aZak ? -1 : 1;
        return 0;
      });
    }
    return map;
  }, [activeTab, leadsColumns, trainingColumns, getLeadsByColumn]);

  /** Handle clicking on a card — open sliding detail drawer immediately (0ms delay). */
  const handleCardClick = useCallback((lead: Lead) => {
    setSelectedLead(lead as any);
  }, []);

  /** After drawer update, update the lead in state and notify live sessions. */
  const handleLeadUpdate = useCallback((updatedLead: Lead) => {
    saveLocalLeadOverride(updatedLead, updatedLead.updated_at || null);
    setLeads((prev) =>
      prev.map((l) => (l.id === updatedLead.id ? { ...l, ...updatedLead } : l))
    );
    setSelectedLead((prev) => (prev?.id === updatedLead.id ? { ...prev, ...updatedLead } : prev));
    notifyMutation("leads");
  }, [notifyMutation]);

  /** After drawer deletion, remove the lead from state and notify live sessions. */
  const handleLeadDelete = useCallback((deletedLeadId: string) => {
    removeLocalLeadOverride(deletedLeadId);
    setLeads((prev) => prev.filter((l) => l.id !== deletedLeadId));
    setSelectedLead(null);
    notifyMutation("leads");
  }, [notifyMutation]);

  /** Bring selected status column to 2nd position (right after NEW_LEADS) */
  const handleBringColumnToSecond = useCallback((columnKey: string) => {
    if (activeTab === "leads") {
      setLeadsColumns((prev) => {
        const withoutTarget = prev.filter((c) => c !== columnKey && c !== "NEW_LEADS");
        return ["NEW_LEADS", columnKey, ...withoutTarget];
      });
    } else {
      setTrainingColumns((prev) => {
        const withoutTarget = prev.filter((c) => c !== columnKey);
        if (withoutTarget.length > 0) {
          const first = withoutTarget[0];
          const rest = withoutTarget.slice(1);
          return [first, columnKey, ...rest];
        }
        return prev;
      });
    }
  }, [activeTab]);

  // ─── Drag & Drop Handlers ───────────────────────────────

  const lastDragTargetColumnRef = useRef<string | null>(null);
  const dragStartLeadRef = useRef<Lead | null>(null);

  /**
   * Custom collision detector for Kanban columns:
   * Because NEW_LEADS has up to 34 stacked cards (~3,500px tall) while status columns
   * have fewer cards, `closestCorners` alone measures distance to top/bottom column
   * corners (`dy = 500..3000px`) vs adjacent NEW_LEADS cards (`dx = 150px, dy = 0px`)
   * and snaps dragged cards back to NEW_LEADS. Prioritizing `pointerWithin` on column
   * droppables ensures dropping anywhere inside a column always lands in that column.
   */
  const kanbanCollisionDetection: CollisionDetection = useCallback((args) => {
    const isColumnDrag = args.active.data.current?.type === "Column";
    const columnIdSet = new Set<string>([...LEADS_COLUMNS, ...TRAINING_COLUMNS, "VEHICLE_ASSIGNMENT", "Accept offer"]);
    const columnContainers = args.droppableContainers.filter(
      (c) => c.data.current?.type === "Column" || columnIdSet.has(String(c.id))
    );

    if (isColumnDrag) {
      return closestCorners({ ...args, droppableContainers: columnContainers });
    }

    // 1. Direct pointer hit on a column container
    const colPointerCollisions = pointerWithin({ ...args, droppableContainers: columnContainers });
    if (colPointerCollisions.length > 0) {
      return [colPointerCollisions[0]];
    }

    // 2. Direct pointer hit on any card
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      const colHit = pointerCollisions.find((c) => columnIdSet.has(String(c.id)));
      if (colHit) return [colHit];
      const nonSelfHit = pointerCollisions.find((c) => c.id !== args.active.id);
      if (nonSelfHit) return [nonSelfHit];
    }

    // 3. Horizontal X-coordinate column match (handles dropping in the 20px gap between columns
    //    or below short columns without ever snapping back to tall 133-card NEW_LEADS column)
    const pointerX =
      args.pointerCoordinates?.x ??
      (args.collisionRect ? args.collisionRect.left + args.collisionRect.width / 2 : null);

    if (pointerX !== null && columnContainers.length > 0) {
      let bestCol = columnContainers[0];
      let bestDist = Infinity;
      for (const col of columnContainers) {
        const rect = args.droppableRects.get(col.id);
        if (!rect) continue;
        const dist =
          pointerX >= rect.left && pointerX <= rect.right
            ? 0
            : Math.min(Math.abs(pointerX - rect.left), Math.abs(pointerX - rect.right));
        if (dist < bestDist) {
          bestDist = dist;
          bestCol = col;
        }
      }
      return [{ id: bestCol.id, data: { droppableContainer: bestCol, value: bestDist } }];
    }

    // 4. Rect intersection against column containers
    const rectCollisions = rectIntersection({ ...args, droppableContainers: columnContainers });
    if (rectCollisions.length > 0) {
      return [rectCollisions[0]];
    }

    return closestCorners({ ...args, droppableContainers: columnContainers });
  }, []);

  function resolveDropTargetColumn(overId: string, draggedLeadId?: string): string {
    const columnIdSet = new Set<string>([...LEADS_COLUMNS, ...TRAINING_COLUMNS, "VEHICLE_ASSIGNMENT", "Accept offer"]);
    if (columnIdSet.has(overId)) {
      return overId;
    }

    if (draggedLeadId && overId === draggedLeadId && lastDragTargetColumnRef.current) {
      return lastDragTargetColumnRef.current;
    }

    const overLead = leads.find((l) => l.id === overId);
    if (overLead) {
      if (activeTab === "leads") {
        if (
          overLead.board_column === "TRAINING_PIPELINE" ||
          overLead.board_column === "VEHICLE_ASSIGNMENT" ||
          (overLead.brand_status || "").toLowerCase() === "training fixed"
        ) {
          return "Training fixed";
        }
        if (overLead.board_column === "NEW_LEADS" && !overLead.brand_status) {
          return "NEW_LEADS";
        }
        return overLead.brand_status || "NEW_LEADS";
      } else {
        return overLead.board_column === "VEHICLE_ASSIGNMENT"
          ? "Assign vehicle"
          : overLead.training_status || "Scheduled";
      }
    }

    return overId;
  }

  function handleDragStart(event: DragStartEvent) {
    if (event.active.data.current?.type === "Column") {
      setActiveColumnDragId(event.active.id as string);
      return;
    }
    const leadId = event.active.id as string;
    const found = leads.find((l) => l.id === leadId);
    dragStartLeadRef.current = found ? { ...found } : null;
    lastDragTargetColumnRef.current = null;
    setActiveDragId(leadId);
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    // Handle Column Dragging
    if (active.data.current?.type === "Column") {
      setActiveColumnDragId(null);
      if (!over) return;
      if (active.id !== over.id) {
        if (activeTab === "leads") {
          const oldIndex = leadsColumns.indexOf(active.id as string);
          const newIndex = leadsColumns.indexOf(over.id as string);
          const newOrder = [...leadsColumns];
          newOrder.splice(oldIndex, 1);
          newOrder.splice(newIndex, 0, active.id as string);
          setLeadsColumns(newOrder);
        } else {
          const oldIndex = trainingColumns.indexOf(active.id as string);
          const newIndex = trainingColumns.indexOf(over.id as string);
          const newOrder = [...trainingColumns];
          newOrder.splice(oldIndex, 1);
          newOrder.splice(newIndex, 0, active.id as string);
          setTrainingColumns(newOrder);
        }
      }
      return;
    }

    setActiveDragId(null);
    const leadId = active.id as string;
    const lead = dragStartLeadRef.current?.id === leadId
      ? dragStartLeadRef.current
      : leads.find((l) => l.id === leadId);
    dragStartLeadRef.current = null;

    const fallbackTarget = lastDragTargetColumnRef.current;
    lastDragTargetColumnRef.current = null;

    if (!lead) return;
    if (!over && !fallbackTarget) return;

    const targetColumn = over
      ? resolveDropTargetColumn(over.id as string, leadId)
      : fallbackTarget!;

    // If dropped back onto NEW_LEADS when it started in NEW_LEADS, no-op
    if (
      activeTab === "leads" &&
      targetColumn === "NEW_LEADS" &&
      lead.board_column === "NEW_LEADS" &&
      !lead.brand_status
    ) {
      return;
    }

    const nowIso = new Date().toISOString();

    const patchLeadWithRetry = async (
      targetId: string,
      payload: Record<string, any>
    ): Promise<Response> => {
      let attemptErr: unknown = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await fetch(`/api/leads/${targetId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (response.status >= 500 && attempt < 2) {
            await new Promise((r) => setTimeout(r, 250));
            continue;
          }
          return response;
        } catch (err) {
          attemptErr = err;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 250));
            continue;
          }
        }
      }
      throw attemptErr;
    };

    // Handle Leads Tab Drops
    if (activeTab === "leads") {
      if (targetColumn === "NEW_LEADS") {
        const updated: Lead = {
          ...lead,
          board_column: "NEW_LEADS",
          brand_status: null,
          training_status: null,
          reminder_date: null,
          status_changed_at: null,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await fetch(`/api/leads/${leadId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ board_column: "NEW_LEADS", brand_status: null, training_status: null, reminder_date: null }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.lead) {
              saveLocalLeadOverride(data.lead, data.lead.updated_at);
              setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, ...data.lead } : l)));
            }
          }
        } catch (err) {
          fetchLeads();
        }
      } else if (targetColumn === "Training fixed") {
        // Move to Training Pipeline, preserve existing training status if already progressed
        const targetTrainingStatus = lead.training_status || "Scheduled";
        const targetBoardColumn = lead.board_column === "VEHICLE_ASSIGNMENT" ? "VEHICLE_ASSIGNMENT" : "TRAINING_PIPELINE";
        const updated: Lead = {
          ...lead,
          board_column: targetBoardColumn,
          brand_status: targetColumn,
          training_status: targetTrainingStatus,
          status_changed_at: nowIso,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await patchLeadWithRetry(leadId, {
            board_column: targetBoardColumn,
            brand_status: targetColumn,
            training_status: targetTrainingStatus,
            mark_as_called: true,
            is_recalled: true,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            toast.error(errData.error || "Erreur lors du déplacement du prospect");
            fetchLeads();
          } else {
            const data = await res.json();
            const committedLead: Lead = data.lead ? { ...updated, ...data.lead } : updated;
            saveLocalLeadOverride(committedLead, data.lead?.updated_at);
            setLeads((prev) => prev.map((l) => (l.id === leadId ? committedLead : l)));
            if (!committedLead.reminder_date) {
              setSelectedLead(committedLead);
            }
          }
        } catch (err) {
          toast.error("Erreur de connexion");
          fetchLeads();
        }
      } else {
        // Move to Brand Pre-Filter status
        const isRecall = targetColumn === "To Recall";
        const updated: Lead = {
          ...lead,
          board_column: "BRAND_PRE_FILTER",
          brand_status: targetColumn,
          training_status: null,
          reminder_date: isRecall ? lead.reminder_date : null,
          status_changed_at: nowIso,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await patchLeadWithRetry(leadId, {
            board_column: "BRAND_PRE_FILTER",
            brand_status: targetColumn,
            training_status: null,
            reminder_date: isRecall ? lead.reminder_date : null,
            mark_as_called: true,
            is_recalled: true,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            toast.error(errData.error || "Erreur lors du déplacement du prospect");
            fetchLeads();
          } else {
            const data = await res.json();
            const committedLead: Lead = data.lead ? { ...updated, ...data.lead } : updated;
            saveLocalLeadOverride(committedLead, data.lead?.updated_at);
            setLeads((prev) => prev.map((l) => (l.id === leadId ? committedLead : l)));
          }
        } catch (err) {
          toast.error("Erreur de connexion");
          fetchLeads();
        }
      }
    }
    // Handle Training Tab Drops
    else if (activeTab === "training") {
      if (targetColumn === "Assign vehicle" || targetColumn === "VEHICLE_ASSIGNMENT" || targetColumn === "Accept offer") {
        // Enforce KYC Document Checklist validation
        const isKycComplete =
          lead.has_cin &&
          lead.has_fiche_anthropometrique &&
          lead.has_confirmation_adresse &&
          lead.has_permis;

        if (!isKycComplete) {
          alert(
            "⚠️ Cannot assign vehicle: KYC Documents Checklist is incomplete!\nPlease verify CIN, Fiche anthropométrique, Confirmation d'adresse, and Permis first."
          );
          // Automatically open the details drawer to guide the user
          setSelectedLead(lead as any);
          return;
        }

        // Move to Vehicle Assignment immediately and open drawer to choose vehicle
        const updated: Lead = {
          ...lead,
          board_column: "VEHICLE_ASSIGNMENT",
          training_status: "Assign vehicle",
          reminder_date: null,
          status_changed_at: nowIso,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await patchLeadWithRetry(leadId, {
            board_column: "VEHICLE_ASSIGNMENT",
            training_status: "Assign vehicle",
            reminder_date: null,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            toast.error(errData.error || "Erreur lors de l'assignation");
            fetchLeads();
          } else {
            const data = await res.json();
            const committedLead: Lead = data.lead ? { ...updated, ...data.lead } : updated;
            saveLocalLeadOverride(committedLead, data.lead?.updated_at);
            setLeads((prev) => prev.map((l) => (l.id === leadId ? committedLead : l)));
            // Trigger WhatsApp thank you & Alert
            const waUrl = generateThankYouURL(lead.sanitized_phone);
            window.open(waUrl, "_blank");
            setSelectedLead(committedLead as any);
          }
        } catch (err) {
          toast.error("Erreur de connexion");
          fetchLeads();
        }
      } else if (targetColumn === "Pending") {
        // Move to Pending immediately and open drawer
        const updated: Lead = {
          ...lead,
          board_column: "TRAINING_PIPELINE",
          training_status: targetColumn,
          status_changed_at: nowIso,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await patchLeadWithRetry(leadId, {
            board_column: "TRAINING_PIPELINE",
            training_status: targetColumn,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            toast.error(errData.error || "Erreur de mise à jour");
            fetchLeads();
          } else {
            const data = await res.json();
            const committedLead: Lead = data.lead ? { ...updated, ...data.lead } : updated;
            saveLocalLeadOverride(committedLead, data.lead?.updated_at);
            setLeads((prev) => prev.map((l) => (l.id === leadId ? committedLead : l)));
            setSelectedLead(committedLead);
          }
        } catch (err) {
          toast.error("Erreur de connexion");
          fetchLeads();
        }
      } else if (targetColumn === "Preorder") {
        // Move to Preorder immediately and open drawer
        const updated: Lead = {
          ...lead,
          board_column: "TRAINING_PIPELINE",
          training_status: targetColumn,
          status_changed_at: nowIso,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await patchLeadWithRetry(leadId, {
            board_column: "TRAINING_PIPELINE",
            training_status: targetColumn,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            toast.error(errData.error || "Erreur de mise à jour");
            fetchLeads();
          } else {
            const data = await res.json();
            const committedLead: Lead = data.lead ? { ...updated, ...data.lead } : updated;
            saveLocalLeadOverride(committedLead, data.lead?.updated_at);
            setLeads((prev) => prev.map((l) => (l.id === leadId ? committedLead : l)));
            setSelectedLead(committedLead);
          }
        } catch (err) {
          toast.error("Erreur de connexion");
          fetchLeads();
        }
      } else {
        // Standard training status move
        const updated: Lead = {
          ...lead,
          board_column: "TRAINING_PIPELINE",
          training_status: targetColumn,
          reminder_date: null,
          status_changed_at: nowIso,
          updated_at: nowIso,
        };
        saveLocalLeadOverride(updated);
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? updated : l))
        );
        try {
          const res = await patchLeadWithRetry(leadId, {
            board_column: "TRAINING_PIPELINE",
            training_status: targetColumn,
            reminder_date: null,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            toast.error(errData.error || "Erreur de mise à jour");
            fetchLeads();
          } else {
            const data = await res.json();
            const committedLead: Lead = data.lead ? { ...updated, ...data.lead } : updated;
            saveLocalLeadOverride(committedLead, data.lead?.updated_at);
            setLeads((prev) => prev.map((l) => (l.id === leadId ? committedLead : l)));
          }
        } catch (err) {
          toast.error("Erreur de connexion");
          fetchLeads();
        }
      }
    }

    notifyMutation("leads");
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    if (active.data.current?.type === "Column") {
      return; // Handled in DragEnd
    }

    const leadId = active.id as string;
    if (over.id === leadId) return;

    const targetColumn = resolveDropTargetColumn(over.id as string, leadId);
    const columnIdSet = new Set<string>([
      ...LEADS_COLUMNS,
      ...TRAINING_COLUMNS,
      "VEHICLE_ASSIGNMENT",
      "Accept offer",
    ]);
    if (columnIdSet.has(targetColumn)) {
      lastDragTargetColumnRef.current = targetColumn;
    }
  }

  const activeLead = activeDragId ? leads.find((l) => l.id === activeDragId) : null;

  // Active columns arrays based on current tab
  const activeColumns = activeTab === "leads" ? leadsColumns : trainingColumns;

  // Tab count indicators: Prospects shows only leads left to call (New Lead, No response 1, To Recall)
  const leadsCount = useMemo(() => {
    return leads.filter((l) => {
      const status = (l.brand_status || "").toLowerCase();
      if (l.board_column === "NEW_LEADS") {
        return !status || status === "no response 1" || status === "to recall";
      }
      if (l.board_column === "BRAND_PRE_FILTER") {
        return status === "no response 1" || status === "to recall";
      }
      return false;
    }).length;
  }, [leads]);

  const trainingCount = useMemo(() => {
    return leads.filter(
      (l) => l.board_column === "TRAINING_PIPELINE" || l.board_column === "VEHICLE_ASSIGNMENT"
    ).length;
  }, [leads]);

  const zakariaCount = useMemo(() => {
    return leads.filter(
      (l) =>
        (l.campaign_source && l.campaign_source.toLowerCase().includes("zakaria")) ||
        ((l as any).referrer_name && (l as any).referrer_name.toLowerCase().includes("zakaria"))
    ).length;
  }, [leads]);

  const activeTabTitle = useMemo(() => {
    const labels: Record<TabType, string> = {
      "my-space":
        language === "fr"
          ? "Mon Espace Performance"
          : language === "ar"
          ? "مساحتي وأدائي"
          : language === "ru"
          ? "Моё Пространство KPI"
          : "My Performance Space",
      dashboard: (t as any).dashboard || t.executiveDashboard || "Tableau de Bord Exécutif",
      "kpi-dashboard": "KPI Analytics",
      leads: t.leads || "Prospects",
      training: t.training || "Formation",
      "zakaria-onboarding": t.zakariaOnboarding || "Candidats Zakaria",
      drivers: t.drivers || "Chauffeurs",
      "flagged-drivers": t.flaggedDrivers || "Chauffeurs Signalés",
      fleet: t.fleet || "Flotte",
      "vehicle-ops": t.vehicleOps || "Journal Flotte",
      tickets: t.support || "Support",
      "ticket-chats": "Ticket Messenger (Immat)",
      garages: "Annuaire Garages (Salma)",
      performance: t.perf || "Encaissements & Perf",
      "indrive-perf": "inDrive Performance",
      invoices:
        language === "ar"
          ? "الفواتير والمصاريف"
          : language === "en"
          ? "Invoices & Billing"
          : language === "ru"
          ? "Счета и Расходы"
          : "Facturation & Dépenses",
      field: t.field || "Terrain",
      "field-missions": t.fieldMissions || "Missions Telegram",
      insurance: t.insurance || "Assurance",
      whatsapp: "WhatsApp CRM",
      settings: t.settings || "Paramètres",
    };
    return labels[activeTab] || "GoCab CRM";
  }, [activeTab, language, t]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EEF2F8] via-[#F4F6FB] to-[#EAEEF5] flex">
      {/* Floating Glassy Left Sidebar (Glassy SideBar V5 with GoCab Navy & Olive chart) */}
      <GlassySidebar
        activeTab={activeTab}
        allowedTabs={allowedTabs}
        onSelectTab={handleSelectTab}
        leadsCount={leadsCount}
        trainingCount={trainingCount}
        zakariaCount={zakariaCount}
        unreadWhatsAppCount={unreadWhatsAppCount}
        openTicketChatsCount={openTicketChatsCount}
        language={language as "fr" | "ar" | "en" | "ru"}
        onChangeLanguage={(lang) => setLanguage(lang)}
        dir={dir as "ltr" | "rtl"}
        t={t as Record<string, any>}
        userName={effectiveUserName}
        userEmail={session?.user?.email || undefined}
        userRoleLabel={roleLabels[userRole] || DEFAULT_ROLE_LABELS[userRole] || userRole}
        userInitials={userInitials}
        effectiveAvatar={effectiveAvatar}
        isCustomAvatar={isCustomAvatar}
        isPresetAvatar={isPresetAvatar}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onSignOut={() => {
          try {
            Object.keys(localStorage).forEach((key) => {
              if (key === "gocab_active_tab" || key.startsWith("gocab_active_tab_")) {
                localStorage.removeItem(key);
              }
            });
          } catch {}
          signOut({ callbackUrl: "/login" });
        }}
        mobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Right Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Slim Contextual Top Bar */}
        <header className="bg-white/75 backdrop-blur-xl border-b border-slate-200/60 sticky top-0 z-30">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-navy/10 text-navy hover:bg-navy/15 transition-colors cursor-pointer"
                aria-label="Ouvrir le menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="lg:hidden shrink-0">
                <GoCabLogo className="w-7 h-7" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                {activeTabTitle}
              </h2>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {(activeTab === "leads" || activeTab === "training") && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddLeadModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#5D6B2D] hover:bg-[#4E5A25] text-white shadow-2xs transition-all cursor-pointer"
                    title={language === "fr" ? "Ajouter un prospect manuellement" : language === "ar" ? "إضافة مرشح جديد يدوياً" : language === "ru" ? "Добавить лида вручную" : "Add lead manually"}
                  >
                    <span>👤➕</span>
                    <span className="hidden sm:inline">
                      {language === "fr" ? "Nouveau Prospect" : language === "ar" ? "إضافة مرشح" : language === "ru" ? "Новый Лид" : "Add Lead"}
                    </span>
                  </button>
                  <CSVUploader onUploadComplete={fetchLeads} />
                </div>
              )}

              {/* Agent Activity Log Button & Recall Bell (Hidden for external ASSURANCE role) */}
              {userRole !== "ASSURANCE" && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsAgentLogOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 shadow-2xs transition-all cursor-pointer"
                    title={language === "fr" ? "Consulter mon journal d'activité" : language === "ar" ? "سجل نشاطي" : language === "ru" ? "Мой журнал активности" : "My Activity Log"}
                  >
                    <span>📋</span>
                    <span className="hidden sm:inline">
                      {language === "fr" ? "Mon Journal" : language === "ar" ? "سجلي" : language === "ru" ? "Мой Журнал" : "My Log"}
                    </span>
                  </button>

                  {/* Notification Icon for Due Reminders */}
                  <ReminderAlert
                    leads={leads}
                    onSelectLead={(lead) => setSelectedLead(lead as any)}
                  />
                </>
              )}
            </div>
          </div>
        </header>

      {/* Leads/Training Toolbar */}
      {(activeTab === "leads" || activeTab === "training") && (
        <div className="bg-white/95 backdrop-blur-md px-6 py-2.5 border-b border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {/* Search Field (Name or Phone number) */}
            <div className="relative flex items-center">
              <span className="absolute left-3 text-slate-400 text-xs">🔍</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  language === "fr"
                    ? "Rechercher par nom ou tél..."
                    : language === "ar"
                    ? "بحث بالاسم أو الهاتف..."
                    : language === "ru"
                    ? "Поиск по имени или телефону..."
                    : "Search by name or phone..."
                }
                className="pl-8 pr-7 py-2 border border-slate-200 hover:border-slate-300 rounded-xl text-xs text-slate-900 bg-slate-50/50 hover:bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy w-60 shadow-2xs font-semibold transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 text-slate-400 hover:text-rose-600 text-xs font-bold"
                  title="Effacer la recherche"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Live Search Discovery Feedback */}
            {searchQuery.trim().length > 0 && (
              <div className="flex items-center gap-1.5 animate-fade-in">
                <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-navy/10 text-navy border border-navy/15 shadow-2xs">
                  {searchMatches.total}{" "}
                  {language === "fr"
                    ? (searchMatches.total > 1 ? "résultats" : "résultat")
                    : language === "ru"
                    ? (searchMatches.total === 1 ? "результат" : searchMatches.total > 1 && searchMatches.total < 5 ? "результата" : "результатов")
                    : "result(s)"}
                </span>

                {activeTab === "leads" && searchMatches.inLeadsTab === 0 && searchMatches.inTrainingTab > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab("training")}
                    className="flex items-center gap-1 px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs shadow-xs transition-all cursor-pointer animate-pulse"
                    title={language === "ru" ? "Посмотреть результаты в Обучении" : "Voir les résultats dans l'onglet Formation"}
                  >
                    <span>🎓</span>
                    <span>
                      {searchMatches.inTrainingTab}{" "}
                      {language === "fr" ? "dans Formation → Voir" : language === "ru" ? "в Обучении → Посмотреть" : "in Training → View"}
                    </span>
                  </button>
                )}

                {activeTab === "training" && searchMatches.inTrainingTab === 0 && searchMatches.inLeadsTab > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab("leads")}
                    className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-xs transition-all cursor-pointer animate-pulse"
                    title={language === "ru" ? "Посмотреть результаты в Лидах" : "Voir les résultats dans l'onglet Prospects"}
                  >
                    <span>💼</span>
                    <span>
                      {searchMatches.inLeadsTab}{" "}
                      {language === "fr" ? "dans Prospects → Voir" : language === "ru" ? "в Лидах → Посмотреть" : "in Leads → View"}
                    </span>
                  </button>
                )}

                {searchMatches.leadList.length === 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedLead(searchMatches.leadList[0])}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-2xs"
                    title={language === "ru" ? "Открыть карточку лида" : "Ouvrir la fiche de ce prospect"}
                  >
                    <span>👤</span>
                    <span className="truncate max-w-[200px]">
                      {searchMatches.leadList[0].raw_name} ({searchMatches.leadList[0].brand_status || searchMatches.leadList[0].training_status || (language === "ru" ? "Новый" : "Nouveau")})
                    </span>
                    <span className="underline ml-0.5">{language === "fr" ? "Ouvrir" : language === "ru" ? "Открыть" : "Open"}</span>
                  </button>
                )}
              </div>
            )}

            {/* City Filter */}
            <div className="relative flex items-center">
              <span className="absolute left-2.5 text-slate-400 text-xs">📍</span>
              <input
                type="text"
                value={filterCity}
                onChange={(e) => setFilterCity(e.target.value)}
                placeholder="Ville (ex: Casablanca)"
                className="pl-7 pr-6 py-2 border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50/50 hover:bg-white outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy w-36 shadow-2xs transition-all"
              />
              {filterCity && (
                <button
                  type="button"
                  onClick={() => setFilterCity("")}
                  className="absolute right-2 text-slate-400 hover:text-rose-600 text-xs font-bold cursor-pointer"
                  title="Effacer filtre ville"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Has Note Filter */}
            <div className="relative flex items-center">
              <span className="absolute left-2.5 text-slate-400 text-xs">📝</span>
              <select
                value={filterHasNote}
                onChange={(e) => setFilterHasNote(e.target.value as "ALL" | "YES" | "NO")}
                className="pl-7 pr-3 py-2 border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50/50 hover:bg-white outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy cursor-pointer shadow-2xs transition-all"
              >
                <option value="ALL">Toutes les notes</option>
                <option value="YES">Avec note</option>
                <option value="NO">Sans note</option>
              </select>
            </div>

            {/* Training Date Filter for Leads & Training Tabs */}
            <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 shadow-2xs">
              <span className="text-3xs font-black text-slate-500 uppercase tracking-wider px-2 flex items-center gap-1">
                <span>🗓️</span>
                <span>Formation :</span>
              </span>
              <button
                type="button"
                onClick={() => setTrainingDateFilter("ALL")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  trainingDateFilter === "ALL"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Toutes ({totalTrainingFixedCount})
              </button>
              <button
                type="button"
                onClick={() => setTrainingDateFilter("TODAY")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  trainingDateFilter === "TODAY"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Aujourd&apos;hui
              </button>
              <button
                type="button"
                onClick={() => setTrainingDateFilter("TOMORROW")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  trainingDateFilter === "TOMORROW"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Demain
              </button>
              <div className="relative flex items-center pl-1 border-l border-slate-300">
                {trainingDateFilter.includes("..") ? (
                  <div className="flex items-center gap-1 bg-white border border-emerald-300 px-2 py-0.5 rounded-lg text-xs font-semibold text-emerald-900 shadow-2xs">
                    <span>
                      {trainingDateFilter.split("..")[0] ? new Date(trainingDateFilter.split("..")[0] + "T12:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) : "—"}
                      {" → "}
                      {trainingDateFilter.split("..")[1] ? new Date(trainingDateFilter.split("..")[1] + "T12:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) : "—"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTrainingDateFilter("ALL")}
                      className="ml-1 text-slate-400 hover:text-rose-600 text-xs font-bold cursor-pointer"
                      title="Réinitialiser"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="date"
                      value={
                        trainingDateFilter !== "ALL" &&
                        trainingDateFilter !== "TODAY" &&
                        trainingDateFilter !== "TOMORROW"
                          ? trainingDateFilter
                          : ""
                      }
                      onChange={(e) => setTrainingDateFilter(e.target.value || "ALL")}
                      className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg px-2 py-0.5 text-xs text-slate-800 font-semibold outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer shadow-3xs"
                      title="Choisir une date de formation personnalisée"
                    />
                    {trainingDateFilter !== "ALL" &&
                      trainingDateFilter !== "TODAY" &&
                      trainingDateFilter !== "TOMORROW" && (
                        <button
                          type="button"
                          onClick={() => setTrainingDateFilter("ALL")}
                          className="ml-1 text-slate-400 hover:text-rose-600 text-xs font-bold p-0.5 cursor-pointer"
                          title="Réinitialiser"
                        >
                          ✕
                        </button>
                      )}
                  </>
                )}
              </div>
            </div>

            {/* Ayoub Confirmation Calls Counter Pill for Training Tab */}
            {activeTab === "training" && (
              <div className="flex items-center gap-1.5 bg-emerald-50/90 border border-emerald-200/90 px-3 py-1 rounded-xl text-xs font-bold text-emerald-900 shadow-2xs">
                <span>📞</span>
                <span>Appels Confirmation (Ayoub) :</span>
                <span className="bg-emerald-600 text-white text-xs px-2 py-0.5 rounded-full font-black">
                  {ayoubCallsDoneToday}
                </span>
              </div>
            )}
          </div>

          {/* Active Filter Clear Button */}
          {(searchQuery || filterCity || filterHasNote !== "ALL" || trainingDateFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilterCity("");
                setFilterHasNote("ALL");
                setTrainingDateFilter("ALL");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 transition-all cursor-pointer shadow-2xs"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
              <span>Réinitialiser filtres</span>
            </button>
          )}
        </div>
      )}

      {/* Main Board Grid / Settings View / Fleet / Tickets / Performance / Field */}
      <main className="px-6 py-6 flex-1 w-full overflow-hidden flex flex-col">
        {userRole === "ASSURANCE" ? (
          <InsuranceView />
        ) : activeTab === "my-space" ? (
          <AgentPersonalPageView
            onNavigateTab={handleSelectTab}
            language={language as "fr" | "ar" | "en" | "ru"}
          />
        ) : activeTab === "dashboard" ? (
          <DashboardView />
        ) : activeTab === "kpi-dashboard" ? (
          <PowerBiDashboardView />
        ) : activeTab === "settings" ? (
          <SettingsView />
        ) : activeTab === "drivers" ? (
          <DriversView />
        ) : activeTab === "flagged-drivers" ? (
          <FlaggedDriversView />
        ) : activeTab === "fleet" ? (
          <FleetView />
        ) : activeTab === "vehicle-ops" ? (
          <SharedVehicleHubView />
        ) : activeTab === "tickets" ? (
          <SupportTicketsView />
        ) : activeTab === "ticket-chats" ? (
          <TicketChatMessenger
            currentUserEmail={session?.user?.email || ""}
            currentUserName={effectiveUserName}
            currentUserRole={userRole}
            initialThreadId={activeTicketChatId}
            onOpenGaragesTab={() => handleSelectTab("garages")}
          />
        ) : activeTab === "garages" ? (
          <GarageDirectoryView />
        ) : activeTab === "performance" ? (
          <FleetPerformanceView
            onOpenTicketChat={(ticketId) => {
              setActiveTicketChatId(ticketId);
              setFloatingChatOpenRequest({ ticketId, nonce: Date.now() });
            }}
          />
        ) : activeTab === "indrive-perf" ? (
          <InDrivePerfView />
        ) : activeTab === "invoices" ? (
          <InvoicesHubView />
        ) : activeTab === "field" ? (
          <FieldSupervisorView />
        ) : activeTab === "field-missions" ? (
          <FieldMissionsView standalone={false} onBackToAgenda={() => handleSelectTab("field")} />
        ) : activeTab === "insurance" ? (
          <InsuranceView />
        ) : activeTab === "zakaria-onboarding" ? (
          <ZakariaOnboardingView />
        ) : activeTab === "whatsapp" ? (
          <WhatsAppCrmView />
        ) : isLoading && leads.length === 0 ? (
          <ViewLoadingSkeleton />
        ) : activeTab === "training" && trainingSubpage === "zakaria" ? (
          <div className="flex flex-col flex-1">
            {/* Training Page Subpage Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTrainingSubpage("pipeline")}
                  className="px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer bg-slate-100 text-slate-700 hover:bg-slate-200"
                >
                  <span>🎓</span>
                  <span>Pipeline Formation</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrainingSubpage("zakaria")}
                  className="px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer bg-purple-700 text-white shadow-sm"
                >
                  <span>🤝</span>
                  <span>Leads Zakaria — Présence &amp; Validation</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-white/20 text-white">
                    {leads.filter(l => (l.campaign_source && l.campaign_source.toLowerCase().includes("zakaria")) || ((l as any).referrer_name && (l as any).referrer_name.toLowerCase().includes("zakaria"))).length}
                  </span>
                </button>
              </div>
              <span className="text-[11px] font-semibold text-purple-800 bg-purple-50 px-3 py-1 rounded-lg border border-purple-200">
                Validez la présence le jour de formation + Précommande / Prise de véhicule (+150 DH)
              </span>
            </div>
            <ZakariaOnboardingView />
          </div>
        ) : (

          <DndContext
            sensors={sensors}
            collisionDetection={kanbanCollisionDetection}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            {activeTab === "leads" && (
              <LeadsScorecard
                leads={leads}
                cityFilter={filterCity}
                onSelectStatus={handleBringColumnToSecond}
                selectedDate={leadsDateFilter}
                onDateChange={handleLeadsDateChange}
              />
            )}
            {activeTab === "training" && (
              <div className="space-y-3 mb-2">
                {/* Training Page Subpage Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTrainingSubpage("pipeline")}
                      className="px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer bg-navy text-white shadow-sm"
                    >
                      <span>🎓</span>
                      <span>Pipeline Formation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrainingSubpage("zakaria")}
                      className="px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer bg-purple-50 text-purple-900 border border-purple-200 hover:bg-purple-100"
                    >
                      <span>🤝</span>
                      <span>Leads Zakaria — Présence &amp; Validation</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-purple-700 text-white">
                        {leads.filter(l => (l.campaign_source && l.campaign_source.toLowerCase().includes("zakaria")) || ((l as any).referrer_name && (l as any).referrer_name.toLowerCase().includes("zakaria"))).length}
                      </span>
                    </button>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    Basculez sur &laquo; Leads Zakaria &raquo; pour confirmer la présence le jour J, précommande ou véhicule
                  </span>
                </div>
                <TrainingScorecard
                  leads={leads}
                  onSelectStatus={handleBringColumnToSecond}
                  selectedDate={trainingDateFilter}
                  onDateChange={setTrainingDateFilter}
                />
              </div>
            )}
            
            {/* Scrollable Horizontal Kanban Board Container */}
            <div className="flex-1 overflow-x-auto pb-4 scrollbar-thin">
              <div className="flex gap-5 min-h-[calc(100vh-14rem)] pb-2">
                <SortableContext items={activeColumns} strategy={horizontalListSortingStrategy}>
                  {activeColumns.map((col) => (
                    <KanbanColumn
                      key={col}
                      columnId={col}
                      leads={columnLeadsMap[col] || []}
                      onCardClick={handleCardClick}
                      onLeadUpdate={handleLeadUpdate}
                      selectedLeadIds={selectedLeadIds}
                      onToggleSelectLead={handleToggleSelectLead}
                      onToggleSelectColumn={handleToggleSelectColumn}
                      isDailyGoalAchieved={col === "NEW_LEADS" && isDailyTrainingGoalAchieved}
                      totalNewLeadsCount={col === "NEW_LEADS" ? totalNewLeadsInDB : undefined}
                      dailyTrainingFixedToday={trainingFixedToday}
                      dailyTrainingTarget={dailyTrainingTarget}
                      callsDoneToday={callsDoneToday}
                      dailyCallsTarget={dailyCallsTarget}
                      trainingDateFilter={trainingDateFilter}
                      onTrainingDateFilterChange={setTrainingDateFilter}
                      availableTrainingDates={availableTrainingDates}
                      totalTrainingFixedCount={
                        activeTab === "leads" ? totalTrainingFixedCount : allScheduledCount
                      }
                      newLeadsZoneFilter={col === "NEW_LEADS" ? newLeadsZoneFilter : undefined}
                      onNewLeadsZoneFilterChange={col === "NEW_LEADS" ? setNewLeadsZoneFilter : undefined}
                      newLeadsZoneCounts={col === "NEW_LEADS" ? newLeadsZoneCounts : undefined}
                    />
                  ))}
                </SortableContext>
              </div>
            </div>

            {/* Drag Overlay — ghost card while dragging */}
            <DragOverlay>
              {activeLead ? (
                <div className="bg-white rounded-xl shadow-2xl border-2 border-navy/30 p-4 rotate-2 opacity-95">
                  <p className="font-semibold text-gray-900 text-sm">{activeLead.raw_name}</p>
                  <p className="text-xs text-gray-500 font-mono">{activeLead.sanitized_phone}</p>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}

        {/* Floating Bulk Action Bar for Multi-Selected Leads */}
        {selectedLeadIds.length > 0 && (activeTab === "leads" || activeTab === "training") && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-3xl px-4 animate-slideUp">
            <div className="bg-slate-950/95 dark:bg-slate-900/95 backdrop-blur-md text-white border border-slate-700/80 rounded-2xl shadow-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 ring-1 ring-white/10">
              {/* Count & Info */}
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-blue-600/30 text-blue-400 flex items-center justify-center font-bold text-sm border border-blue-500/30">
                  {selectedLeadIds.length}
                </span>
                <div>
                  <p className="text-xs font-bold text-white">
                    {selectedLeadIds.length} lead{selectedLeadIds.length > 1 ? "s" : ""} sélectionné{selectedLeadIds.length > 1 ? "s" : ""}
                  </p>
                  <p className="text-3xs text-slate-400">
                    Déplacer vers un nouveau statut
                  </p>
                </div>
              </div>

              {/* Status Picker & Optional Date */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                  className="bg-slate-800 text-white border border-slate-600 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">-- Choisir le statut --</option>

                  {/* Training statuses */}
                  <optgroup label="📅 Formation (Training)">
                    <option value="Scheduled">Scheduled (Programmé)</option>
                    <option value="Attended">Attended (Présent)</option>
                    <option value="Attended and not interested">Attended & Not Interested</option>
                    <option value="Pending">Pending (En attente)</option>
                    <option value="Assign vehicle">Assign Vehicle (Affectation)</option>
                    <option value="Not attended">Not Attended (Absent)</option>
                    <option value="No response">No Response (Pas de réponse)</option>
                    <option value="Refused the offer">Refused the offer</option>
                    <option value="Preorder">Preorder (Précommande)</option>
                  </optgroup>

                  {/* Brand / Lead statuses */}
                  <optgroup label="📋 Prospection (Leads)">
                    <option value="NEW_LEADS">NEW_LEADS (Nouveau)</option>
                    <option value="Training fixed">Training fixed (Formation fixée)</option>
                    <option value="To Recall">To Recall (À rappeler)</option>
                    <option value="Not interested">Not interested</option>
                    <option value="No response 1">No response 1</option>
                    <option value="No response 2">No response 2</option>
                    <option value="Hors zone">Hors zone</option>
                    <option value="Wrong number">Wrong number</option>
                    <option value="Already a client">Already a client</option>
                  </optgroup>
                </select>

                {/* Date picker (if Scheduled, Training fixed, or To Recall) */}
                {(bulkStatus === "Scheduled" || bulkStatus === "Training fixed" || bulkStatus === "To Recall") && (
                  <input
                    type="date"
                    value={bulkDate}
                    onChange={(e) => setBulkDate(e.target.value)}
                    className="bg-slate-800 text-white border border-slate-600 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    title="Date de formation ou de rappel (optionnel)"
                  />
                )}

                {/* Apply button */}
                <button
                  type="button"
                  onClick={handleApplyBulkStatus}
                  disabled={!bulkStatus || isUpdatingBulkStatus}
                  className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-md active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  {isUpdatingBulkStatus ? (
                    <span>Mise à jour...</span>
                  ) : (
                    <>
                      <span>Appliquer</span>
                      <span className="text-3xs font-mono font-normal">({selectedLeadIds.length})</span>
                    </>
                  )}
                </button>

                {/* Cancel / Deselect button */}
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer text-xs"
                  title="Désélectionner tout"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
      </div>

      {/* Sliding Sidebar Drawer Detail View */}
      {selectedLead && (
        <LeadDrawer
          lead={selectedLead}
          boardType={activeTab === "leads" ? "leads" : "training"}
          onClose={() => setSelectedLead(null)}
          onUpdate={handleLeadUpdate}
          onDelete={handleLeadDelete}
          whatsappTemplate={whatsappTemplate}
          whatsappMissingDocsTemplate={whatsappMissingDocsTemplate}
          onOpenWhatsAppChat={(phone) => {
            setSelectedLead(null);
            try {
              localStorage.setItem("gocab_target_whatsapp_phone", phone);
            } catch (e) {}
            handleSelectTab("whatsapp");
          }}
        />
      )}

      {/* Mandatory First-Login Password Change Modal */}
      {showPasswordChangeModal && session?.user && (
        <PasswordChangeModal
          userEmail={session.user.email}
          userName={session.user.name}
          onPasswordChanged={() => setShowPasswordChangeModal(false)}
        />
      )}

      {/* Manual Add Lead Modal */}
      <AddLeadModal
        isOpen={isAddLeadModalOpen}
        onClose={() => setIsAddLeadModalOpen(false)}
        onLeadAdded={fetchLeads}
        activeTab={activeTab}
        onSelectExistingLead={(existing) => {
          if (existing.board_column === "TRAINING_PIPELINE" || existing.board_column === "VEHICLE_ASSIGNMENT") {
            handleSelectTab("training");
          } else {
            handleSelectTab("leads");
          }
          if (existing.sanitized_phone) {
            setSearchQuery(existing.sanitized_phone);
          }
          const found = leads.find((l) => l.id === existing.id);
          if (found) {
            setSelectedLead(found);
          } else if (existing) {
            setSelectedLead(existing as any);
          }
        }}
      />

      {/* Agent Personal & Team Activity Log Drawer */}
      <AgentActivityModal
        isOpen={isAgentLogOpen}
        onClose={() => setIsAgentLogOpen(false)}
        onSelectLead={(lead) => setSelectedLead(lead as any)}
        currentUserName={effectiveUserName}
        currentUserRole={userRole}
      />

      {/* Agent & User Profile Management Modal */}
      {session?.user && (
        <UserProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          currentUser={{
            name: effectiveUserName,
            email: session.user.email,
            role: roleLabels[userRole] || DEFAULT_ROLE_LABELS[userRole] || userRole,
            image: effectiveAvatar,
          }}
          onProfileUpdated={(updated) => {
            if (updated.name) setCustomName(updated.name);
            if (updated.image !== undefined) setCustomAvatar(updated.image);
            if (updateSession) {
              updateSession({ name: updated.name, image: updated.image });
            }
          }}
        />
      )}



      {/* Target Reached Celebration Modal (Lead Acquisition Only) */}
      {showCelebrationModal && (activeTab === "leads" || userRole === "LEAD_ACQUISITION_JR") && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl border border-emerald-100 max-w-md w-full overflow-hidden text-center p-8 space-y-5">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-tr from-amber-400 via-emerald-400 to-teal-400 p-1 flex items-center justify-center shadow-lg">
              <div className="w-full h-full bg-white rounded-full flex items-center justify-center text-4xl animate-bounce">
                🏆
              </div>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-black">
                <span>✨</span> OBJECTIF DU JOUR ATTEINT <span>✨</span>
              </div>
              <h2 className="text-2xl font-black text-navy tracking-tight">
                🎉 Félicitations ! 🎉
              </h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                Bravo ! Vous avez atteint votre objectif de{" "}
                <strong>{dailyTrainingTarget} formations fixées</strong> aujourd&apos;hui avec{" "}
                <strong>{callsDoneToday} appels</strong> !
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-xs">
              <div className="bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-3xs font-bold text-gray-400 uppercase">Formations Fixées</span>
                <p className="text-lg font-black text-emerald-600 mt-0.5">
                  {trainingFixedToday} / {dailyTrainingTarget}
                </p>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-3xs font-bold text-gray-400 uppercase">Appels Totaux</span>
                <p className="text-lg font-black text-navy mt-0.5">
                  {callsDoneToday}
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowCelebrationModal(false)}
              className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-2xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Super ! Merci 🚀</span>
            </button>
          </div>
        </div>
      )}
      {/* Persistent Facebook Messenger–Style Floating Ticket & Team Chat Dock across all CRM pages */}
      {session?.user?.email && (
        <FloatingTicketChatDock
          currentUserEmail={session.user.email}
          currentUserName={effectiveUserName}
          currentUserRole={userRole}
          openRequest={floatingChatOpenRequest}
          onOpenCountChange={setOpenTicketChatsCount}
          hideLauncherWhenOnFullPage={activeTab === "ticket-chats"}
          onExpandToFullPage={(ticketId) => {
            setActiveTicketChatId(ticketId);
            if (allowedTabs.includes("ticket-chats")) {
              handleSelectTab("ticket-chats");
            }
          }}
        />
      )}
    </div>
  );
}

