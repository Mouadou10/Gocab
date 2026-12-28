"use client";

/**
 * SettingsView Component — Operations Manager Configuration Hub
 * 
 * Sections:
 * 1. 🎯 Department Targets: Configure weekly target KPIs across all operational departments.
 * 2. 🛡️ Role & Tab Permissions: Manage role mappings and tab visibility.
 * 3. 👥 Team Member Accounts: Provision new accounts, assign roles, or delete users.
 * 4. 💬 WhatsApp Templates: Customize messaging for candidate training invites.
 */

import { useState, useEffect, useMemo } from "react";
import { useLanguage } from "@/context/LanguageContext";
import toast from "react-hot-toast";
import { getWorkingDaysInFullMonth } from "@/lib/moroccoCalendar";
import { TargetSnapshot, parseTargetHistory } from "@/lib/target-history";

type TabType = "my-space" | "dashboard" | "kpi-dashboard" | "leads" | "training" | "drivers" | "flagged-drivers" | "fleet" | "vehicle-ops" | "tickets" | "performance" | "invoices" | "field" | "field-missions" | "insurance" | "whatsapp" | "settings";

const ALL_TABS: { id: TabType; label: string; icon: string; description: string }[] = [
  { id: "my-space", label: "Mon Espace", icon: "✨", description: "Espace performance individuel & avatar interactif" },
  { id: "dashboard", label: "Home", icon: "📊", description: "KPI overview & command metrics" },
  { id: "kpi-dashboard", label: "KPIs", icon: "📈", description: "Executive PowerBI-style performance analytics" },
  { id: "leads", label: "Leads", icon: "💼", description: "Lead acquisition Kanban & intake" },
  { id: "training", label: "Training", icon: "🎓", description: "Driver training pipeline & KYC checks" },
  { id: "drivers", label: "Drivers", icon: "🚖", description: "Driver fleet profiles & CSV imports" },
  { id: "flagged-drivers", label: "Signalements", icon: "🚩", description: "Blacklist nationale & conducteurs à risque" },
  { id: "fleet", label: "Fleet", icon: "🚗", description: "Vehicle fleet inventory & assignments" },
  { id: "vehicle-ops", label: "Journal Flotte", icon: "🚘", description: "Journal partagé des événements, pannes et interventions véhicules" },
  { id: "tickets", label: "Support", icon: "🔧", description: "Maintenance & 24h SLA tickets" },
  { id: "performance", label: "Perf", icon: "📈", description: "Fleet performance, collections & waivers" },
  { id: "invoices", label: "Facturation", icon: "🧾", description: "Centralisation des factures, upload par véhicule & validation paiement" },
  { id: "field", label: "Field", icon: "🛡️", description: "Field supervisor inspections & recoveries" },
  { id: "field-missions", label: "Missions Telegram", icon: "📱", description: "Missions terrain & dispatch interactif Telegram pour les agents" },
  { id: "insurance", label: "Insurance", icon: "📝", description: "Accident claims & insurance tracking" },
  { id: "whatsapp", label: "WhatsApp CRM", icon: "💬", description: "WhatsApp live chat CRM & automated notifications" },
  { id: "settings", label: "Settings", icon: "⚙️", description: "Role permissions & system settings" },
];

const DEFAULT_ROLE_PERMISSIONS: Record<string, TabType[]> = {
  LEAD_ACQUISITION_JR: ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "drivers", "flagged-drivers", "whatsapp"],
  BRAND_MANAGER: ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "drivers", "flagged-drivers", "whatsapp"],
  ONBOARDING_SPECIALIST: ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "drivers", "flagged-drivers", "fleet", "whatsapp"],
  FLEET_PERF_MANAGER: ["my-space", "dashboard", "kpi-dashboard", "leads", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "tickets", "performance", "invoices", "insurance", "whatsapp"],
  FIELD_SUPERVISOR: ["my-space", "dashboard", "kpi-dashboard", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "field", "field-missions", "tickets", "invoices", "whatsapp"],
  FINANCE_OFFICER: ["my-space", "dashboard", "kpi-dashboard", "drivers", "flagged-drivers", "vehicle-ops", "performance", "invoices", "insurance", "whatsapp"],
  ASSURANCE: ["insurance"],
  OPS_MANAGER: ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "tickets", "performance", "invoices", "field", "field-missions", "insurance", "whatsapp", "settings"],
  ADMIN: ["my-space", "dashboard", "kpi-dashboard", "leads", "training", "drivers", "flagged-drivers", "fleet", "vehicle-ops", "tickets", "performance", "invoices", "field", "field-missions", "insurance", "whatsapp", "settings"],
};

const DEFAULT_ROLE_LABELS: Record<string, string> = {
  LEAD_ACQUISITION_JR: "Lead Acquisition Jr",
  BRAND_MANAGER: "Brand Manager",
  ONBOARDING_SPECIALIST: "Onboarding Specialist",
  FLEET_PERF_MANAGER: "Fleet Performance Manager",
  FIELD_SUPERVISOR: "Field Supervisor",
  FINANCE_OFFICER: "Finance Officer",
  ASSURANCE: "Agent Assurance (Externe)",
  OPS_MANAGER: "Operations Manager",
  ADMIN: "Administrator",
};

interface DepartmentTargets {
  target_daily_calls: number;
  target_daily_training_fixed: number;
  target_weekly_leads: number;
  target_daily_preorders: number;
  target_daily_attended?: number;
  target_training_showup_rate: number;
  target_kyc_completion_rate: number;
  target_lead_conversion_rate: number;
  target_preorder_conversion_rate?: number;
  target_active_fleet_rate: number;
  target_max_downtime_days: number;
  target_weekly_churn_limit: number;
  target_monthly_churn_rate?: number;
  target_max_vidange_hours?: number;
  target_max_field_mission_hours?: number;
  target_min_collection_rate?: number;
  target_max_waived_days: number;
  target_monthly_inspection_rate: number;
  target_gps_connectivity_rate: number;
  target_asset_recovery_rate: number;
  target_sla_resolution_rate: number;
  target_max_open_tickets: number;
  target_collection_rate: number;
  target_weekly_revenue_mad: number;
  target_avg_available_days?: number;
  monthly_bonus_amount_mad?: number;

  // 🎯 Dynamic Objective Weights (%)
  weight_traffic_calls?: number;
  weight_traffic_training?: number;
  weight_traffic_conversion?: number;

  weight_onboarding_attended?: number;
  weight_onboarding_preorders?: number;
  weight_onboarding_velocity?: number;

  weight_fleet_cash?: number;
  weight_fleet_churn?: number;
  weight_fleet_maintenance?: number;
  weight_fleet_vidange?: number;
  weight_fleet_mission?: number;

  weight_field_mission?: number;
  weight_field_attestation?: number;
  weight_field_tickets?: number;
}

const DEFAULT_TARGETS: DepartmentTargets = {
  target_daily_calls: 50,
  target_daily_training_fixed: 15,
  target_weekly_leads: 100,
  target_daily_preorders: 2,
  target_daily_attended: 8,
  target_training_showup_rate: 50,
  target_kyc_completion_rate: 25,
  target_lead_conversion_rate: 30,
  target_preorder_conversion_rate: 30,
  target_active_fleet_rate: 85,
  target_max_downtime_days: 10,
  target_weekly_churn_limit: 2,
  target_monthly_churn_rate: 20,
  target_max_vidange_hours: 1.0,
  target_max_field_mission_hours: 3.0,
  target_min_collection_rate: 50,
  target_max_waived_days: 10,
  target_monthly_inspection_rate: 90,
  target_gps_connectivity_rate: 100,
  target_asset_recovery_rate: 100,
  target_sla_resolution_rate: 95,
  target_max_open_tickets: 5,
  target_collection_rate: 60,
  target_weekly_revenue_mad: 50000,
  target_avg_available_days: 1.0,
  monthly_bonus_amount_mad: 1000,

  // Default Weights
  weight_traffic_calls: 40,
  weight_traffic_training: 40,
  weight_traffic_conversion: 20,

  weight_onboarding_attended: 40,
  weight_onboarding_preorders: 40,
  weight_onboarding_velocity: 20,

  weight_fleet_cash: 20,
  weight_fleet_churn: 20,
  weight_fleet_maintenance: 20,
  weight_fleet_vidange: 20,
  weight_fleet_mission: 20,

  weight_field_mission: 33.3,
  weight_field_attestation: 33.3,
  weight_field_tickets: 33.4,
};

interface UserRecord {
  id: string;
  email: string;
  name: string;
  fullName: string;
  role: string;
  region: string;
  isActive: boolean;
}

export default function SettingsView() {
  const { t, language } = useLanguage();
  const [activeSection, setActiveSection] = useState<"targets" | "roles" | "users" | "whatsapp" | "telegram" | "backup">("targets");
  const [targets, setTargets] = useState<DepartmentTargets>(DEFAULT_TARGETS);
  const [permissions, setPermissions] = useState<Record<string, TabType[]>>(DEFAULT_ROLE_PERMISSIONS);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>(DEFAULT_ROLE_LABELS);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [template, setTemplate] = useState("");
  const [missingDocsTemplate, setMissingDocsTemplate] = useState("");
  const [paymentReminderTemplate, setPaymentReminderTemplate] = useState("");
  const [blockWarningTemplate, setBlockWarningTemplate] = useState("");

  // Google Drive & Cloud Backup State
  const [backupStatus, setBackupStatus] = useState<any>(null);
  const [isLoadingBackup, setIsLoadingBackup] = useState(false);
  const [isSyncingBackup, setIsSyncingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [webhookInput, setWebhookInput] = useState("");
  const [isSavingWebhook, setIsSavingWebhook] = useState(false);
  const [showScriptModal, setShowScriptModal] = useState(false);

  // WhatsApp Cloud API Configuration (360dialog & Meta)
  const [waProvider, setWaProvider] = useState("360dialog");
  const [waD360ApiKey, setWaD360ApiKey] = useState("");
  const [waD360ApiUrl, setWaD360ApiUrl] = useState("https://waba-v2.360dialog.io");
  const [waPhoneNumber, setWaPhoneNumber] = useState("+212662145109");
  const [waChannelId, setWaChannelId] = useState("1317636061430129");
  const [waPhoneNumberId, setWaPhoneNumberId] = useState("");
  const [waAccessToken, setWaAccessToken] = useState("");
  const [waVerifyToken, setWaVerifyToken] = useState("gocab_whatsapp_crm_token_2026");
  const [waWabaId, setWaWabaId] = useState("2092399898064944");
  const [waWebhookUrl, setWaWebhookUrl] = useState("https://gocab-psi.vercel.app/api/whatsapp/webhook");
  const [waIsLiveConfigured, setWaIsLiveConfigured] = useState(true);
  const [isSavingWaConfig, setIsSavingWaConfig] = useState(false);
  const [showWaToken, setShowWaToken] = useState(false);
  const [isRegisteringWebhook, setIsRegisteringWebhook] = useState(false);
  const [isTestingWhatsApp, setIsTestingWhatsApp] = useState(false);
  const [testWhatsAppPhone, setTestWhatsAppPhone] = useState("+212662145109");
  const [testWhatsAppMessage, setTestWhatsAppMessage] = useState("Test de message WhatsApp direct depuis GoCab CRM !");

  // 360dialog Allowlist State
  const [waAllowlist, setWaAllowlist] = useState<string[]>(["+212645398932"]);
  const [waAudience, setWaAudience] = useState<string>("ALLOWLISTED_ONLY");
  const [newAllowlistPhone, setNewAllowlistPhone] = useState("+212645398932");
  const [isAddingAllowlist, setIsAddingAllowlist] = useState(false);

  // Telegram Notifications State
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramEnabled, setTelegramEnabled] = useState(true);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);

  // Date-Effective Target History State
  const [targetHistory, setTargetHistory] = useState<TargetSnapshot[]>([]);
  const [effectiveDate, setEffectiveDate] = useState<string>(new Date().toISOString().split("T")[0]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Modal: Create New Role
  const [isNewRoleModalOpen, setIsNewRoleModalOpen] = useState(false);
  const [newRoleKey, setNewRoleKey] = useState("");
  const [newRoleLabel, setNewRoleLabel] = useState("");
  const [newRoleTabs, setNewRoleTabs] = useState<TabType[]>(["dashboard"]);

  // Modal: Create New User
  const [isNewUserModalOpen, setIsNewUserModalOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("GoCab2024!");
  const [newUserRole, setNewUserRole] = useState("LEAD_ACQUISITION_JR");

  // Modal: Edit User Profile & Change Password
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserFullName, setEditUserFullName] = useState("");
  const [editUserEmail, setEditUserEmail] = useState("");
  const [editUserRegion, setEditUserRegion] = useState("CASABLANCA");
  const [editUserRole, setEditUserRole] = useState("LEAD_ACQUISITION_JR");
  const [editUserPassword, setEditUserPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [isSavingEditUser, setIsSavingEditUser] = useState(false);

  // Role saving states
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [savedUserIds, setSavedUserIds] = useState<Record<string, boolean>>({});
  const [pendingRoles, setPendingRoles] = useState<Record<string, string>>({});

  // Load all settings and users on mount
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const [settingsRes, usersRes] = await Promise.all([
          fetch("/api/settings"),
          fetch("/api/users"),
        ]);
        const settingsData = await settingsRes.json();
        const usersData = await usersRes.json();

        if (settingsData.settings) {
          if (settingsData.settings.department_target_history) {
            try {
              const hist = parseTargetHistory(settingsData.settings.department_target_history);
              setTargetHistory(hist);
            } catch (e) {}
          }
          if (settingsData.settings.department_weekly_targets) {
            try {
              const parsed = JSON.parse(settingsData.settings.department_weekly_targets);
              setTargets({ ...DEFAULT_TARGETS, ...parsed });
            } catch (e) {}
          }
          if (settingsData.settings.whatsapp_invite_template) {
            setTemplate(settingsData.settings.whatsapp_invite_template);
          }
          if (settingsData.settings.whatsapp_missing_docs_template) {
            setMissingDocsTemplate(settingsData.settings.whatsapp_missing_docs_template);
          }
          if (settingsData.settings.whatsapp_payment_reminder_template) {
            setPaymentReminderTemplate(settingsData.settings.whatsapp_payment_reminder_template);
          }
          if (settingsData.settings.whatsapp_block_warning_template) {
            setBlockWarningTemplate(settingsData.settings.whatsapp_block_warning_template);
          }
          if (settingsData.settings.telegram_bot_token) {
            setTelegramBotToken(settingsData.settings.telegram_bot_token);
          }
          if (settingsData.settings.telegram_chat_id) {
            setTelegramChatId(settingsData.settings.telegram_chat_id);
          }
          if (settingsData.settings.telegram_notifications_enabled !== undefined) {
            setTelegramEnabled(settingsData.settings.telegram_notifications_enabled !== "false");
          }
          if (settingsData.settings.role_tab_permissions) {
            try {
              const parsed = JSON.parse(settingsData.settings.role_tab_permissions);
              setPermissions((prev) => ({ ...prev, ...parsed }));
            } catch (e) {}
          }
          if (settingsData.settings.custom_role_labels) {
            try {
              const parsedLabels = JSON.parse(settingsData.settings.custom_role_labels);
              setRoleLabels((prev) => ({ ...prev, ...parsedLabels }));
            } catch (e) {}
          }
        }

        if (usersData.users) {
          setUsers(usersData.users);
        }

        // Load WhatsApp Cloud API status
        fetch("/api/whatsapp/config")
          .then((res) => res.json())
          .then((data) => {
            if (data.config) {
              setWaProvider(data.config.provider || "360dialog");
              setWaD360ApiKey(data.config.d360ApiKeyMasked || "");
              setWaD360ApiUrl(data.config.d360ApiUrl || "https://waba-v2.360dialog.io");
              setWaPhoneNumber(data.config.phoneNumber || "+212662145109");
              setWaChannelId(data.config.channelId || "1317636061430129");
              setWaPhoneNumberId(data.config.phoneNumberId || "");
              setWaVerifyToken(data.config.verifyToken || "gocab_whatsapp_crm_token_2026");
              setWaWabaId(data.config.wabaId || "2092399898064944");
              setWaWebhookUrl(data.config.webhookUrl || "https://gocab-psi.vercel.app/api/whatsapp/webhook");
              setWaIsLiveConfigured(data.config.isLiveConfigured !== false);
              if (data.config.hasAccessToken) {
                setWaAccessToken(data.config.accessTokenMasked || "");
              }
            }
          })
          .catch(() => {});

        // Fetch 360dialog allowlist
        fetch("/api/whatsapp/allowlist")
          .then((res) => res.json())
          .then((data) => {
            if (data.allowlist) setWaAllowlist(data.allowlist);
            if (data.audience) setWaAudience(data.audience);
          })
          .catch(() => {});

        // Fetch Google Drive backup status
        fetch("/api/backup")
          .then((res) => res.json())
          .then((data) => {
            setBackupStatus(data);
            if (data.webhookUrl) setWebhookInput(data.webhookUrl);
          })
          .catch(() => {});
      } catch (err) {
        console.error("Failed to load settings:", err);
        toast.error("Failed to load settings data");
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const fetchBackupStatus = async () => {
    setIsLoadingBackup(true);
    try {
      const res = await fetch("/api/backup");
      const data = await res.json();
      setBackupStatus(data);
      if (data.webhookUrl) {
        setWebhookInput(data.webhookUrl);
      }
    } catch {
      toast.error("Impossible de charger l'état de la sauvegarde");
    } finally {
      setIsLoadingBackup(false);
    }
  };

  const handleTriggerBackup = async () => {
    setIsSyncingBackup(true);
    try {
      toast.loading("Synchronisation avec Google Drive en cours...", { id: "sync-drive" });
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Sauvegarde réussie !", { id: "sync-drive" });
      } else {
        toast.error(data.error || "Erreur de sauvegarde", { id: "sync-drive" });
      }
      fetchBackupStatus();
    } catch (e: any) {
      toast.error("Échec de la sauvegarde: " + e.message, { id: "sync-drive" });
    } finally {
      setIsSyncingBackup(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    if (
      !confirm(
        "⚠️ PLAN DE SECOURS / RESTAURATION GOOGLE DRIVE :\n\nCette action va recharger l'état complet du CRM (Leads, Chauffeurs, Flotte, Versements, Tickets, WhatsApp, Signalements, Formations) depuis le miroir Google Drive (GoCab_Master_Snapshot_Latest.json).\n\nVoulez-vous procéder à la restauration d'urgence ?"
      )
    ) {
      return;
    }
    setIsRestoringBackup(true);
    try {
      toast.loading("Restauration d'urgence depuis le miroir Google Drive en cours...", { id: "restore-drive" });
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore-from-drive" }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || "Restauration terminée avec succès !", { id: "restore-drive", duration: 6000 });
        fetchBackupStatus();
      } else {
        toast.error(data.error || "Erreur lors de la restauration", { id: "restore-drive" });
      }
    } catch (e: any) {
      toast.error("Échec de la restauration : " + e.message, { id: "restore-drive" });
    } finally {
      setIsRestoringBackup(false);
    }
  };

  const handleSaveWebhook = async () => {
    setIsSavingWebhook(true);
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-webhook", webhookUrl: webhookInput }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Webhook Google Apps Script enregistré !");
        fetchBackupStatus();
      } else {
        toast.error("Erreur lors de l'enregistrement");
      }
    } catch {
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setIsSavingWebhook(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      toast.loading("Génération de l'archive complète...", { id: "download-archive" });
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "export-json" }),
      });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gocab_full_backup_${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success("Téléchargement de l'archive terminé !", { id: "download-archive" });
    } catch {
      toast.error("Erreur de téléchargement", { id: "download-archive" });
    }
  };

  const handleDownloadCsv = async (type: "leads" | "vehicles" | "drivers" | "payments") => {
    try {
      toast.loading(`Génération du fichier CSV (${type})...`, { id: `download-${type}` });
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "export-csv", type }),
      });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gocab_${type}_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success(`Export CSV (${type}) téléchargé !`, { id: `download-${type}` });
    } catch {
      toast.error(`Erreur d'exportation CSV (${type})`, { id: `download-${type}` });
    }
  };

  // Handle adding phone number to 360dialog allowlist
  async function handleAddAllowlistPhone(phoneToAdd: string) {
    if (!phoneToAdd || !phoneToAdd.trim()) {
      toast.error("Veuillez saisir un numéro de téléphone");
      return;
    }

    setIsAddingAllowlist(true);
    try {
      const res = await fetch("/api/whatsapp/allowlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phoneToAdd.trim() }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || `✓ ${phoneToAdd} ajouté à la allowlist 360dialog !`, { icon: "🛡️" });
        if (data.allowlist) setWaAllowlist(data.allowlist);
        setNewAllowlistPhone("");
      } else {
        toast.error(data.error || "Échec d'ajout à la allowlist");
      }
    } catch (err: any) {
      toast.error(err.message || "Erreur réseau");
    } finally {
      setIsAddingAllowlist(false);
    }
  }

  // Dynamic Moroccan Calendar calculation for current month
  const today = useMemo(() => new Date(), []);
  const moroccanMonthData = useMemo(() => {
    return getWorkingDaysInFullMonth(today.getFullYear(), today.getMonth());
  }, [today]);

  const workingDaysMonth = moroccanMonthData.workingDays;

  // Real-time KPI Weight sums for all 4 operational pillars
  const trafficWeightSum = useMemo(() => {
    return (
      (targets.weight_traffic_calls ?? 40) +
      (targets.weight_traffic_training ?? 40) +
      (targets.weight_traffic_conversion ?? 20)
    );
  }, [targets.weight_traffic_calls, targets.weight_traffic_training, targets.weight_traffic_conversion]);

  const onboardingWeightSum = useMemo(() => {
    return (
      (targets.weight_onboarding_attended ?? 40) +
      (targets.weight_onboarding_preorders ?? 40) +
      (targets.weight_onboarding_velocity ?? 20)
    );
  }, [targets.weight_onboarding_attended, targets.weight_onboarding_preorders, targets.weight_onboarding_velocity]);

  const fleetWeightSum = useMemo(() => {
    return (
      (targets.weight_fleet_cash ?? 20) +
      (targets.weight_fleet_churn ?? 20) +
      (targets.weight_fleet_maintenance ?? 20) +
      (targets.weight_fleet_vidange ?? 20) +
      (targets.weight_fleet_mission ?? 20)
    );
  }, [
    targets.weight_fleet_cash,
    targets.weight_fleet_churn,
    targets.weight_fleet_maintenance,
    targets.weight_fleet_vidange,
    targets.weight_fleet_mission,
  ]);

  const fieldWeightSum = useMemo(() => {
    return (
      (targets.weight_field_mission ?? 33.3) +
      (targets.weight_field_attestation ?? 33.3) +
      (targets.weight_field_tickets ?? 33.4)
    );
  }, [targets.weight_field_mission, targets.weight_field_attestation, targets.weight_field_tickets]);

  // Bi-directional Funnel Handlers (driven by live editable % targets):
  // 1. Changing Daily Calls -> recalculates Training Fixed, Attended, Preorders using active % targets
  function handleDailyCallsChange(val: number) {
    const calls = Math.max(0, val);
    setTargets((prev) => {
      const convPct = Math.max(1, Number(prev.target_lead_conversion_rate) || 30);
      const showupPct = Math.max(1, Number(prev.target_training_showup_rate) || 50);
      const preorderPct = Math.max(1, Number(prev.target_preorder_conversion_rate) || 30);
      const fixed = Math.round(calls * (convPct / 100));
      const attended = Math.round(fixed * (showupPct / 100));
      const preorders = Math.round(attended * (preorderPct / 100));
      return {
        ...prev,
        target_daily_calls: calls,
        target_daily_training_fixed: fixed,
        target_daily_attended: attended,
        target_daily_preorders: preorders,
      };
    });
  }

  // 2. Changing Daily Preorders -> reverse calculates Attended, Training Fixed, and Calls using active % targets
  function handleDailyPreordersChange(val: number) {
    const preorders = Math.max(0, val);
    setTargets((prev) => {
      const convPct = Math.max(1, Number(prev.target_lead_conversion_rate) || 30);
      const showupPct = Math.max(1, Number(prev.target_training_showup_rate) || 50);
      const preorderPct = Math.max(1, Number(prev.target_preorder_conversion_rate) || 30);
      const attended = Math.round(preorders / (preorderPct / 100));
      const fixed = Math.round(attended / (showupPct / 100));
      const calls = Math.round(fixed / (convPct / 100));
      return {
        ...prev,
        target_daily_preorders: preorders,
        target_daily_attended: attended,
        target_daily_training_fixed: fixed,
        target_daily_calls: calls,
      };
    });
  }

  // 3. Changing Training Fixed -> recalculates Calls, Attended, and Preorders using active % targets
  function handleTrainingFixedChange(val: number) {
    const fixed = Math.max(0, val);
    setTargets((prev) => {
      const convPct = Math.max(1, Number(prev.target_lead_conversion_rate) || 30);
      const showupPct = Math.max(1, Number(prev.target_training_showup_rate) || 50);
      const preorderPct = Math.max(1, Number(prev.target_preorder_conversion_rate) || 30);
      const calls = Math.round(fixed / (convPct / 100));
      const attended = Math.round(fixed * (showupPct / 100));
      const preorders = Math.round(attended * (preorderPct / 100));
      return {
        ...prev,
        target_daily_training_fixed: fixed,
        target_daily_calls: calls,
        target_daily_attended: attended,
        target_daily_preorders: preorders,
      };
    });
  }

  // 4. Changing Daily Attended -> updates attended and recalculates Preorders using active % target
  function handleDailyAttendedChange(val: number) {
    const attended = Math.max(0, val);
    setTargets((prev) => {
      const preorderPct = Math.max(1, Number(prev.target_preorder_conversion_rate) || 30);
      return {
        ...prev,
        target_daily_attended: attended,
        target_daily_preorders: Math.round(attended * (preorderPct / 100)),
      };
    });
  }

  // 5. Changing Lead Conversion % -> recalculates Training Fixed, Attended, Preorders
  function handleLeadConversionRateChange(val: number) {
    const convPct = Math.min(100, Math.max(1, Number.isFinite(val) ? val : 30));
    setTargets((prev) => {
      const calls = Math.max(0, Number(prev.target_daily_calls) || 50);
      const showupPct = Math.max(1, Number(prev.target_training_showup_rate) || 50);
      const preorderPct = Math.max(1, Number(prev.target_preorder_conversion_rate) || 30);
      const fixed = Math.round(calls * (convPct / 100));
      const attended = Math.round(fixed * (showupPct / 100));
      const preorders = Math.round(attended * (preorderPct / 100));
      return {
        ...prev,
        target_lead_conversion_rate: convPct,
        target_daily_training_fixed: fixed,
        target_daily_attended: attended,
        target_daily_preorders: preorders,
      };
    });
  }

  // 6. Changing Presence % (of Training Fixed) -> recalculates Attended & Preorders
  function handleShowupRateChange(val: number) {
    const showupPct = Math.min(100, Math.max(1, Number.isFinite(val) ? val : 50));
    setTargets((prev) => {
      const fixed = Math.max(0, Number(prev.target_daily_training_fixed) || 15);
      const preorderPct = Math.max(1, Number(prev.target_preorder_conversion_rate) || 30);
      const attended = Math.round(fixed * (showupPct / 100));
      const preorders = Math.round(attended * (preorderPct / 100));
      return {
        ...prev,
        target_training_showup_rate: showupPct,
        target_daily_attended: attended,
        target_daily_preorders: preorders,
      };
    });
  }

  // 7. Changing Preorder/Assignment % (of Presence) -> recalculates Preorders
  function handlePreorderConversionRateChange(val: number) {
    const preorderPct = Math.min(100, Math.max(1, Number.isFinite(val) ? val : 30));
    setTargets((prev) => {
      const attended = Math.max(0, Number(prev.target_daily_attended) || 8);
      return {
        ...prev,
        target_preorder_conversion_rate: preorderPct,
        target_daily_preorders: Math.round(attended * (preorderPct / 100)),
      };
    });
  }

  // Save Department Targets
  async function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "department_weekly_targets",
          value: JSON.stringify(targets),
          effective_date: effectiveDate,
        }),
      });

      if (res.ok) {
        toast.success(`🎯 Objectifs sauvegardés avec succès (Date d'effet : ${effectiveDate})`);
        const sRes = await fetch("/api/settings");
        const sData = await sRes.json();
        if (sData.settings?.department_target_history) {
          setTargetHistory(parseTargetHistory(sData.settings.department_target_history));
        }
      } else {
        toast.error("Failed to save targets.");
      }
    } catch (err) {
      toast.error("Network error while saving targets");
    } finally {
      setIsSaving(false);
    }
  }

  // Toggle tab access for a role
  function handleToggleTab(role: string, tab: TabType) {
    setPermissions((prev) => {
      const currentTabs = prev[role] || [];
      const updated = currentTabs.includes(tab)
        ? currentTabs.filter((t) => t !== tab)
        : [...currentTabs, tab];
      return { ...prev, [role]: updated };
    });
  }

  // Toggle WhatsApp access for a specific role and save immediately
  async function handleToggleWhatsAppRoleAccess(roleKey: string) {
    const currentTabs = permissions[roleKey] || [];
    const hasAccess = currentTabs.includes("whatsapp");
    const updatedTabs = hasAccess
      ? currentTabs.filter((t) => t !== "whatsapp")
      : [...currentTabs, "whatsapp"];

    const updatedPermissions = { ...permissions, [roleKey]: updatedTabs };
    setPermissions(updatedPermissions as any);

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "role_tab_permissions",
          value: JSON.stringify(updatedPermissions),
        }),
      });
      if (res.ok) {
        toast.success(
          hasAccess
            ? `Accès WhatsApp retiré pour ${roleLabels[roleKey] || roleKey}`
            : `Accès WhatsApp accordé à ${roleLabels[roleKey] || roleKey}`
        );
      }
    } catch {
      toast.error("Erreur lors de l'enregistrement de l'accès");
    }
  }

  // Save Role Tab Permissions
  async function handleSavePermissions() {
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "role_tab_permissions",
          value: JSON.stringify(permissions),
        }),
      });

      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "custom_role_labels",
          value: JSON.stringify(roleLabels),
        }),
      });

      if (res.ok) {
        toast.success("Role & Tab permissions saved successfully!");
      } else {
        toast.error("Failed to save permissions.");
      }
    } catch (err) {
      toast.error("Network error while saving permissions");
    } finally {
      setIsSaving(false);
    }
  }

  // Create New Role
  function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    const cleanKey = newRoleKey.trim().toUpperCase().replace(/\s+/g, "_");
    if (!cleanKey || !newRoleLabel.trim()) {
      toast.error("Please enter a valid role name and label");
      return;
    }

    if (permissions[cleanKey]) {
      toast.error("A role with this key already exists");
      return;
    }

    setPermissions((prev) => ({ ...prev, [cleanKey]: newRoleTabs }));
    setRoleLabels((prev) => ({ ...prev, [cleanKey]: newRoleLabel.trim() }));
    setIsNewRoleModalOpen(false);
    setNewRoleKey("");
    setNewRoleLabel("");
    setNewRoleTabs(["dashboard"]);
    toast.success(`Role "${newRoleLabel}" created! Click "Save All Permissions" to persist.`);
  }

  // Delete a custom role
  function handleDeleteRole(role: string) {
    const isDefault = Object.keys(DEFAULT_ROLE_PERMISSIONS).includes(role);
    if (isDefault) {
      toast.error("Cannot delete a core system role");
      return;
    }
    if (!confirm(`Are you sure you want to delete role "${roleLabels[role] || role}"?`)) return;

    setPermissions((prev) => {
      const next = { ...prev };
      delete next[role];
      return next;
    });
    setRoleLabels((prev) => {
      const next = { ...prev };
      delete next[role];
      return next;
    });
    toast.success(`Role deleted. Click "Save All Permissions" to apply.`);
  }

  // Delete user account
  async function handleDeleteUser(userId: string, email: string) {
    if (email === "mouad.koudia@gocab.io") {
      toast.error("Cannot delete the primary Operations Manager account");
      return;
    }
    if (!confirm(`Are you sure you want to permanently delete user "${email}"?`)) return;

    try {
      const res = await fetch(`/api/users?id=${userId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`User ${email} deleted.`);
        setUsers((prev) => prev.filter((u) => u.id !== userId));
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to delete user");
      }
    } catch (err) {
      toast.error("Network error deleting user");
    }
  }

  // Save WhatsApp template
  async function handleSaveTemplate() {
    setIsSaving(true);
    try {
      const templatesToSave = [
        { key: "whatsapp_invite_template", value: template },
        { key: "whatsapp_missing_docs_template", value: missingDocsTemplate },
        { key: "whatsapp_payment_reminder_template", value: paymentReminderTemplate },
        { key: "whatsapp_block_warning_template", value: blockWarningTemplate }
      ];

      const savePromises = templatesToSave.map(t => 
        fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(t),
        })
      );

      const results = await Promise.all(savePromises);
      if (results.every(r => r.ok)) {
        toast.success("WhatsApp templates saved!");
      } else {
        toast.error("Some templates failed to save.");
      }
    } catch (err) {
      toast.error("Error saving templates");
    } finally {
      setIsSaving(false);
    }
  }

  // Save WhatsApp Cloud API Settings
  async function handleSaveWhatsAppConfig(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingWaConfig(true);
    try {
      const res = await fetch("/api/whatsapp/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: waProvider,
          d360ApiKey: waD360ApiKey.trim(),
          d360ApiUrl: waD360ApiUrl.trim(),
          phoneNumber: waPhoneNumber.trim(),
          channelId: waChannelId.trim(),
          phoneNumberId: waPhoneNumberId.trim(),
          accessToken: waAccessToken.trim(),
          verifyToken: waVerifyToken.trim(),
          wabaId: waWabaId.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("✅ Configuration WhatsApp 360dialog enregistrée avec succès !");
        setWaIsLiveConfigured(true);
      } else {
        toast.error(data.error || "Échec de l'enregistrement");
      }
    } catch (err) {
      toast.error("Erreur réseau");
    } finally {
      setIsSavingWaConfig(false);
    }
  }

  // Register Webhook with 360dialog
  async function handleRegister360dialogWebhook() {
    setIsRegisteringWebhook(true);
    try {
      const res = await fetch("/api/whatsapp/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_360dialog_webhook",
          d360ApiKey: waD360ApiKey.trim(),
          d360ApiUrl: waD360ApiUrl.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("🔗 Webhook 360dialog enregistré avec succès !", { icon: "✅" });
      } else {
        toast.error(data.message || data.error || "Échec d'enregistrement du webhook");
      }
    } catch (err) {
      toast.error("Erreur réseau");
    } finally {
      setIsRegisteringWebhook(false);
    }
  }

  // Send Direct Live Test Message
  async function handleTestWhatsAppDirect() {
    if (!testWhatsAppPhone.trim() || !testWhatsAppMessage.trim()) {
      toast.error("Veuillez renseigner le numéro et le message test");
      return;
    }
    setIsTestingWhatsApp(true);
    try {
      const res = await fetch("/api/whatsapp/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneNumber: testWhatsAppPhone.trim(),
          text: testWhatsAppMessage.trim(),
          senderName: "GoCab Test Admin",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("🚀 Message test WhatsApp transmis en direct avec succès !", { icon: "✅" });
      } else {
        toast.error(data.apiError || data.error || "Échec de l'envoi test");
      }
    } catch (err) {
      toast.error("Erreur réseau lors du test");
    } finally {
      setIsTestingWhatsApp(false);
    }
  }

  // Save Telegram Settings
  async function handleSaveTelegram(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const settingsToSave = [
        { key: "telegram_bot_token", value: telegramBotToken.trim() },
        { key: "telegram_chat_id", value: telegramChatId.trim() },
        { key: "telegram_notifications_enabled", value: String(telegramEnabled) }
      ];

      const results = await Promise.all(
        settingsToSave.map((s) =>
          fetch("/api/settings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(s),
          })
        )
      );

      if (results.every((r) => r.ok)) {
        toast.success("📱 Paramètres Telegram enregistrés avec succès !");
      } else {
        toast.error("Certains paramètres Telegram n'ont pas pu être enregistrés.");
      }
    } catch (err) {
      toast.error("Erreur réseau lors de l'enregistrement Telegram");
    } finally {
      setIsSaving(false);
    }
  }

  // Send Test Notification to Telegram
  async function handleTestTelegram() {
    if (!telegramBotToken.trim() || !telegramChatId.trim()) {
      toast.error("Veuillez renseigner le Token du Bot et l'ID du Groupe Telegram avant de tester.");
      return;
    }
    setIsTestingTelegram(true);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bot_token: telegramBotToken.trim(),
          chat_id: telegramChatId.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success("🚀 Notification test envoyée avec succès sur votre groupe Telegram !");
      } else {
        toast.error(data.error || "Échec de l'envoi test Telegram");
      }
    } catch (err) {
      toast.error("Erreur réseau lors du test Telegram");
    } finally {
      setIsTestingTelegram(false);
    }
  }

  // Change User Role & Persist in Database
  async function handleUserRoleChange(userId: string, newRole: string) {
    setSavingUserId(userId);
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: userId, role: newRole }),
      });

      if (res.ok) {
        const userName = users.find((u) => u.id === userId)?.name || "L'agent";
        toast.success(`Rôle de ${userName} enregistré avec succès (${roleLabels[newRole] || newRole}) ! Conservé lors des redéploiements.`);
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
        );
        setPendingRoles((prev) => {
          const next = { ...prev };
          delete next[userId];
          return next;
        });
        setSavedUserIds((prev) => ({ ...prev, [userId]: true }));
        setTimeout(() => {
          setSavedUserIds((prev) => ({ ...prev, [userId]: false }));
        }, 3000);
      } else {
        toast.error("Échec de l'enregistrement du rôle");
      }
    } catch (err) {
      toast.error("Erreur réseau lors de la mise à jour du rôle");
    } finally {
      setSavingUserId(null);
    }
  }

  // Create New User
  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          password: newUserPassword,
          role: newUserRole,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success(`Team member ${data.user.name} created!`);
        setUsers((prev) => [...prev, data.user]);
        setIsNewUserModalOpen(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserPassword("GoCab2024!");
      } else {
        toast.error(data.error || "Failed to create user");
      }
    } catch (err) {
      toast.error("Failed to create user account");
    }
  }

  function openEditUserModal(u: UserRecord) {
    setEditingUser(u);
    setEditUserName(u.name || "");
    setEditUserFullName(u.fullName || u.name || "");
    setEditUserEmail(u.email || "");
    setEditUserRegion(u.region || "CASABLANCA");
    setEditUserRole(u.role || "LEAD_ACQUISITION_JR");
    setEditUserPassword("");
    setShowEditPassword(false);
  }

  async function handleUpdateUserProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    if (editUserPassword.trim().length > 0 && editUserPassword.trim().length < 6) {
      toast.error("Le nouveau mot de passe doit contenir au moins 6 caractères.");
      return;
    }

    setIsSavingEditUser(true);
    try {
      const payload: Record<string, unknown> = {
        id: editingUser.id,
        name: editUserName.trim(),
        fullName: (editUserFullName || editUserName).trim(),
        email: editUserEmail.trim(),
        region: editUserRegion.trim() || "CASABLANCA",
        role: editUserRole,
      };
      if (editUserPassword.trim().length > 0) {
        payload.password = editUserPassword.trim();
      }

      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === editingUser.id ? { ...u, ...data.user } : u))
        );
        const pwChanged = editUserPassword.trim().length > 0;
        toast.success(
          pwChanged
            ? `Profil et mot de passe de ${data.user.name} mis à jour !`
            : `Profil de ${data.user.name} mis à jour !`
        );
        setEditingUser(null);
        setEditUserPassword("");
      } else {
        toast.error(data.error || "Échec de la mise à jour du profil");
      }
    } catch {
      toast.error("Erreur réseau lors de la mise à jour du profil");
    } finally {
      setIsSavingEditUser(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-16 bg-white rounded-2xl shadow-sm border border-gray-100 max-w-5xl mx-auto mt-8">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-navy/20 border-t-navy rounded-full animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Loading Operations Hub…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-navy via-navy/95 to-[#1a3352] text-white p-6 rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">⚙️</span>
            <h2 className="text-xl font-bold tracking-tight">{t.settings}</h2>
          </div>
          <p className="text-white/70 text-xs mt-1">
            {t.rolePermissionsSubtitle}
          </p>
        </div>

        {/* Section Navigation Tabs */}
        <div className="flex items-center bg-white/10 p-1 rounded-2xl backdrop-blur-md border border-white/10 shrink-0 flex-wrap gap-1">
          <button
            onClick={() => setActiveSection("targets")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSection === "targets"
                ? "bg-[#f5c842] text-navy shadow-sm font-bold"
                : "text-white/80 hover:text-white hover:bg-white/5"
            }`}
          >
            🎯 Weekly Targets
          </button>
          <button
            onClick={() => setActiveSection("roles")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSection === "roles"
                ? "bg-white text-navy shadow-sm"
                : "text-white/80 hover:text-white hover:bg-white/5"
            }`}
          >
            🛡️ Role Permissions
          </button>
          <button
            onClick={() => setActiveSection("users")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSection === "users"
                ? "bg-white text-navy shadow-sm"
                : "text-white/80 hover:text-white hover:bg-white/5"
            }`}
          >
            👥 Team ({users.length})
          </button>
          <button
            onClick={() => setActiveSection("whatsapp")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSection === "whatsapp"
                ? "bg-white text-navy shadow-sm"
                : "text-white/80 hover:text-white hover:bg-white/5"
            }`}
          >
            💬 WhatsApp
          </button>
          <button
            onClick={() => setActiveSection("telegram")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSection === "telegram"
                ? "bg-white text-navy shadow-sm font-bold"
                : "text-white/80 hover:text-white hover:bg-white/5"
            }`}
          >
            📱 Telegram
          </button>
          <button
            onClick={() => {
              setActiveSection("backup");
              fetchBackupStatus();
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSection === "backup"
                ? "bg-[#34a853] text-white shadow-sm font-bold"
                : "text-white/80 hover:text-white hover:bg-white/5"
            }`}
          >
            💾 Google Drive
          </button>
        </div>
      </div>

      {/* SECTION 1: WEEKLY DEPARTMENT TARGETS */}
      {activeSection === "targets" && (
        <form onSubmit={handleSaveTargets} className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span>🎯</span> Objectifs Hebdomadaires & Pondérations des KPIs (Weights %)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Configurez les objectifs de volume et le poids (%) de chaque KPI par équipe opérationnelle pour le calcul automatique des primes mensuelles.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                  <span className="text-3xs text-slate-500 font-bold uppercase tracking-wider">Date d&apos;Effet :</span>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-navy cursor-pointer"
                    title="Date à partir de laquelle ces objectifs s'appliquent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTargets(DEFAULT_TARGETS)}
                  className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Valeurs par Défaut
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {isSaving ? "Enregistrement…" : "💾 Enregistrer Cibles & Pondérations"}
                </button>
              </div>
            </div>

            {/* Department Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              
              {/* Moroccan Business Calendar & Dynamic Funnel Banner */}
              <div className="col-span-1 md:col-span-2 lg:col-span-3 bg-gradient-to-r from-blue-900 via-indigo-900 to-navy text-white rounded-2xl p-5 shadow-sm space-y-3 border border-blue-800">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl p-2 bg-white/10 rounded-xl">🇲🇦</span>
                    <div>
                      <h4 className="font-black text-sm text-amber-300 flex items-center gap-2">
                        <span>Moteur d&apos;Objectifs Dynamiques & Calendrier Marocain</span>
                        <span className="text-3xs bg-amber-400 text-slate-900 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Automatisé</span>
                      </h4>
                      <p className="text-xs text-white/80 mt-0.5">
                        Semaine du <strong>Lundi au Vendredi</strong> (5j ouvrés) · Jours fériés officiels marocains déduits automatiquement.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/15 text-xs font-semibold">
                    <span>🗓️ Mois en cours :</span>
                    <strong className="text-amber-300 font-mono text-sm">{workingDaysMonth} jours ouvrés</strong>
                  </div>
                </div>

                {/* Quick Interactive Formula Preview */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-3xs font-medium">
                  <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                    <p className="text-white/60">📞 1. Appels</p>
                    <p className="text-white font-bold text-xs mt-0.5">{targets.target_daily_calls || 50} / jour</p>
                    <p className="text-white/50">{targets.target_daily_calls * 5} / sem · {targets.target_daily_calls * workingDaysMonth} / mois</p>
                  </div>
                  <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                    <p className="text-white/60">📅 2. Formations Fixées ({targets.target_lead_conversion_rate || 30}%)</p>
                    <p className="text-amber-300 font-bold text-xs mt-0.5">{targets.target_daily_training_fixed || 15} / jour</p>
                    <p className="text-white/50">{targets.target_daily_training_fixed * 5} / sem · {targets.target_daily_training_fixed * workingDaysMonth} / mois</p>
                  </div>
                  <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                    <p className="text-white/60">🎓 3. Présents ({targets.target_training_showup_rate || 50}%)</p>
                    <p className="text-emerald-300 font-bold text-xs mt-0.5">{targets.target_daily_attended || 8} / jour</p>
                    <p className="text-white/50">{(targets.target_daily_attended || 8) * 5} / sem · {(targets.target_daily_attended || 8) * workingDaysMonth} / mois</p>
                  </div>
                  <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                    <p className="text-white/60">🚗 4. Précommandes ({targets.target_preorder_conversion_rate || 30}% prés.)</p>
                    <p className="text-purple-300 font-bold text-xs mt-0.5">{targets.target_daily_preorders || 2} / jour</p>
                    <p className="text-white/50">{(targets.target_daily_preorders || 2) * 5} / sem · {(targets.target_daily_preorders || 2) * workingDaysMonth} / mois</p>
                  </div>
                </div>
              </div>

              {/* Date-Effective Target History Timeline Card */}
              {targetHistory && targetHistory.length > 0 && (
                <div className="col-span-1 md:col-span-2 lg:col-span-3 bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-base">📜</span>
                      <h5 className="font-bold text-xs text-slate-800">
                        Historique des Objectifs Opérationnels par Période (Date d&apos;Effet)
                      </h5>
                    </div>
                    <span className="text-3xs text-slate-500 font-medium">
                      Les KPIs passés (Leads, Formation, Primes) conservent automatiquement l&apos;objectif exact fixé à leur date.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {[...targetHistory].reverse().map((snap, idx) => {
                      const isCurrent = idx === 0;
                      return (
                        <div
                          key={snap.effective_date}
                          className={`p-3 rounded-xl border text-xs transition-all ${
                            isCurrent
                              ? "bg-blue-50/60 border-blue-200 text-blue-950 shadow-2xs"
                              : "bg-slate-50/70 border-slate-200/70 text-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-bold text-xs flex items-center gap-1.5">
                              <span>🗓️</span>
                              <span>
                                {new Date(snap.effective_date + "T12:00:00").toLocaleDateString("fr-FR", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </span>
                            </span>
                            <span
                              className={`text-3xs font-extrabold px-2 py-0.5 rounded-full ${
                                isCurrent
                                  ? "bg-blue-600 text-white"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {isCurrent ? "En vigueur" : "Historique"}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-3xs font-semibold pt-1 border-t border-slate-200/50">
                            <div>
                              <span className="text-slate-400">Appels : </span>
                              <strong className="text-slate-900">{snap.target_daily_calls} /j</strong>
                            </div>
                            <div>
                              <span className="text-slate-400">Formations : </span>
                              <strong className="text-amber-700">{snap.target_daily_training_fixed} /j</strong>
                            </div>
                            <div>
                              <span className="text-slate-400">Présents : </span>
                              <strong className="text-emerald-700">{snap.target_daily_attended} /j ({snap.target_training_showup_rate ?? 50}%)</strong>
                            </div>
                            <div>
                              <span className="text-slate-400">Véhicules : </span>
                              <strong className="text-purple-700">{snap.target_daily_preorders} /j ({snap.target_preorder_conversion_rate ?? 30}%)</strong>
                            </div>
                            <div>
                              <span className="text-slate-400">Immo : </span>
                              <strong className="text-rose-700">&le; {snap.target_max_downtime_days ?? 10}j</strong>
                            </div>
                            <div>
                              <span className="text-slate-400">Cash : </span>
                              <strong className="text-teal-700">{snap.target_collection_rate ?? 60}%</strong>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pillar 1: Traffic Acquisition Team (Nour & Kaoutar) */}
              <div className="border border-blue-200 bg-blue-50/50 rounded-2xl p-5 space-y-4 shadow-2xs">
                <div className="flex items-center justify-between text-blue-900 border-b border-blue-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">💼</span>
                    <div>
                      <h4 className="font-bold text-sm">Traffic Acquisition Team</h4>
                      <p className="text-3xs text-blue-700 font-semibold">Nour Abouri &amp; Kaoutar Ouardi</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      title="Total des pondérations de cette équipe"
                      className={`text-3xs px-2 py-0.5 font-bold rounded-full border ${
                        Math.round(trafficWeightSum) === 100
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : "bg-amber-100 text-amber-800 border-amber-300"
                      }`}
                    >
                      {Math.round(trafficWeightSum * 10) / 10}% {Math.round(trafficWeightSum) === 100 ? "✓" : "≠100%"}
                    </span>
                    <span className="text-3xs px-2 py-0.5 bg-blue-200/80 text-blue-900 font-bold rounded-full">
                      Équipe 1
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        1. Daily Calls Objective (Pilote Maître)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                        <span className="text-3xs text-blue-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_traffic_calls ?? 40}
                          onChange={(e) => setTargets({ ...targets, weight_traffic_calls: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-blue-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-blue-400 rounded"
                        />
                        <span className="text-3xs font-bold text-blue-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        value={targets.target_daily_calls || 50}
                        onChange={(e) => handleDailyCallsChange(Number(e.target.value))}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">appels/jour</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        2. Objectif Formations Fixées ({targets.target_lead_conversion_rate || 30}%)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                        <span className="text-3xs text-blue-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_traffic_training ?? 40}
                          onChange={(e) => setTargets({ ...targets, weight_traffic_training: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-blue-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-blue-400 rounded"
                        />
                        <span className="text-3xs font-bold text-blue-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        value={targets.target_daily_training_fixed || 15}
                        onChange={(e) => handleTrainingFixedChange(Number(e.target.value))}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">formations/jour</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        3. Taux de Conversion Funnel
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                        <span className="text-3xs text-blue-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_traffic_conversion ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_traffic_conversion: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-blue-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-blue-400 rounded"
                        />
                        <span className="text-3xs font-bold text-blue-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={targets.target_lead_conversion_rate || 30}
                        onChange={(e) => handleLeadConversionRateChange(Number(e.target.value))}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">% conversion</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-blue-100 space-y-1.5 text-2xs">
                    <div className="flex justify-between text-gray-600">
                      <span>Cible Hebdomadaire (5j ouvrés) :</span>
                      <strong className="text-gray-900 font-mono">{targets.target_daily_calls * 5} appels · {targets.target_daily_training_fixed * 5} fixées</strong>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Cible Mensuelle ({workingDaysMonth}j ouvrés) :</span>
                      <strong className="text-gray-900 font-mono">{targets.target_daily_calls * workingDaysMonth} appels · {targets.target_daily_training_fixed * workingDaysMonth} fixées</strong>
                    </div>
                    <div className="flex justify-between items-center pt-1.5 border-t border-gray-100 text-gray-700 font-medium">
                      <span>Pondération KPI :</span>
                      <span className="font-mono text-3xs font-bold text-blue-900">
                        {targets.weight_traffic_calls ?? 40}% Appels · {targets.weight_traffic_training ?? 40}% Formations · {targets.weight_traffic_conversion ?? 20}% Conv.
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-gray-100 text-emerald-700 font-bold">
                      <span>Prime Mensuelle Équipe :</span>
                      <span>💰 1 000 DH / collaborateur (Prop. pur)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pillar 1b: Onboarding Specialist Team (Ayoub Gsaib) */}
              <div className="border border-purple-200 bg-purple-50/50 rounded-2xl p-5 space-y-4 shadow-2xs">
                <div className="flex items-center justify-between text-purple-900 border-b border-purple-100 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🎓</span>
                    <div>
                      <h4 className="font-bold text-sm">Onboarding Specialist</h4>
                      <p className="text-3xs text-purple-700 font-semibold">Ayoub Gsaib</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      title="Total des pondérations de cette équipe"
                      className={`text-3xs px-2 py-0.5 font-bold rounded-full border ${
                        Math.round(onboardingWeightSum) === 100
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : "bg-amber-100 text-amber-800 border-amber-300"
                      }`}
                    >
                      {Math.round(onboardingWeightSum * 10) / 10}% {Math.round(onboardingWeightSum) === 100 ? "✓" : "≠100%"}
                    </span>
                    <span className="text-3xs px-2 py-0.5 bg-purple-200/80 text-purple-900 font-bold rounded-full">
                      Équipe 2
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        1. Objectif Présence Candidats ({targets.target_training_showup_rate || 50}% des fixées)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-purple-200 shadow-2xs">
                        <span className="text-3xs text-purple-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_onboarding_attended ?? 40}
                          onChange={(e) => setTargets({ ...targets, weight_onboarding_attended: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-purple-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-purple-400 rounded"
                        />
                        <span className="text-3xs font-bold text-purple-600">%</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          value={targets.target_daily_attended || 8}
                          onChange={(e) => handleDailyAttendedChange(Number(e.target.value))}
                          className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-[10px]">présents/j</span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={targets.target_training_showup_rate ?? 50}
                          onChange={(e) => handleShowupRateChange(Number(e.target.value))}
                          className="w-full bg-white border border-purple-300 rounded-xl px-3 py-2 text-xs font-bold text-purple-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-500 font-semibold text-[10px]">% des fixées</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        2. Objectif Précommandes &amp; Affectations ({targets.target_preorder_conversion_rate || 30}% des présents)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-purple-200 shadow-2xs">
                        <span className="text-3xs text-purple-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_onboarding_preorders ?? 40}
                          onChange={(e) => setTargets({ ...targets, weight_onboarding_preorders: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-purple-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-purple-400 rounded"
                        />
                        <span className="text-3xs font-bold text-purple-600">%</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          value={targets.target_daily_preorders || 2}
                          onChange={(e) => handleDailyPreordersChange(Number(e.target.value))}
                          className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-[10px]">préc./j</span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={targets.target_preorder_conversion_rate ?? 30}
                          onChange={(e) => handlePreorderConversionRateChange(Number(e.target.value))}
                          className="w-full bg-white border border-purple-300 rounded-xl px-3 py-2 text-xs font-bold text-purple-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-500 font-semibold text-[10px]">% des présents</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        3. Vélocité Véhicule Disponible au Parc
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-purple-200 shadow-2xs">
                        <span className="text-3xs text-purple-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={100}
                          value={targets.weight_onboarding_velocity ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_onboarding_velocity: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-purple-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-purple-400 rounded"
                        />
                        <span className="text-3xs font-bold text-purple-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step={0.1}
                        min={0.1}
                        value={targets.target_avg_available_days || 1.0}
                        onChange={(e) => setTargets({ ...targets, target_avg_available_days: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">jour max</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-purple-100 space-y-1.5 text-2xs">
                    <div className="flex justify-between text-gray-600">
                      <span>Cible Mensuelle ({workingDaysMonth}j ouvrés) :</span>
                      <strong className="text-gray-900 font-mono">{(targets.target_daily_attended || 10) * workingDaysMonth} présents · {(targets.target_daily_preorders || 4) * workingDaysMonth} précommandes</strong>
                    </div>
                    <div className="flex justify-between items-center pt-1.5 border-t border-gray-100 text-gray-700 font-medium">
                      <span>Pondération KPI :</span>
                      <span className="font-mono text-3xs font-bold text-purple-900">
                        {targets.weight_onboarding_attended ?? 40}% Présents · {targets.weight_onboarding_preorders ?? 40}% Précommandes · {targets.weight_onboarding_velocity ?? 20}% Vélocité
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-gray-100 text-purple-700 font-bold">
                      <span>Prime Mensuelle Équipe :</span>
                      <span>💰 1 000 DH (Option 2 Prop. pur)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pillar 2: Fleet Performance (Salma Abouri & Mohamed Aziz) */}
              <div className="border-2 border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/30 rounded-2xl p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-900">
                    <span className="text-lg">🚗</span>
                    <div>
                      <h4 className="font-bold text-sm">Équipe 3 : Fleet Performance</h4>
                      <p className="text-3xs text-amber-600 font-semibold">Salma Abouri &amp; Mohamed Aziz</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      title="Total des pondérations de cette équipe"
                      className={`text-3xs px-2 py-0.5 font-bold rounded-full border ${
                        Math.round(fleetWeightSum) === 100
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : "bg-amber-100 text-amber-800 border-amber-300"
                      }`}
                    >
                      {Math.round(fleetWeightSum * 10) / 10}% {Math.round(fleetWeightSum) === 100 ? "✓" : "≠100%"}
                    </span>
                    <span className="text-3xs font-black px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full">
                      💰 1 000 DH
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        1. Cash Collect (Min / Cible)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs">
                        <span className="text-3xs text-amber-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_fleet_cash ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_fleet_cash: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-amber-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-400 rounded"
                        />
                        <span className="text-3xs font-bold text-amber-600">%</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={targets.target_min_collection_rate ?? 50}
                          onChange={(e) => setTargets({ ...targets, target_min_collection_rate: Number(e.target.value) })}
                          className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">% min</span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={targets.target_collection_rate || 60}
                          onChange={(e) => setTargets({ ...targets, target_collection_rate: Number(e.target.value) })}
                          className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">% cible</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        2. Churn Max Mensuel (&le; {targets.target_monthly_churn_rate ?? 20}%)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs">
                        <span className="text-3xs text-amber-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_fleet_churn ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_fleet_churn: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-amber-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-400 rounded"
                        />
                        <span className="text-3xs font-bold text-amber-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={targets.target_monthly_churn_rate ?? 20}
                        onChange={(e) => setTargets({ ...targets, target_monthly_churn_rate: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">%/mois</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        3. Immobilisation Garage (&le; {targets.target_max_downtime_days || 10}j)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs">
                        <span className="text-3xs text-amber-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={targets.weight_fleet_maintenance ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_fleet_maintenance: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-amber-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-400 rounded"
                        />
                        <span className="text-3xs font-bold text-amber-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        value={targets.target_max_downtime_days || 10}
                        onChange={(e) => setTargets({ ...targets, target_max_downtime_days: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">jours</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        4. SLA Vidange / AdBleu (&le; {targets.target_max_vidange_hours ?? 1}h)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs">
                        <span className="text-3xs text-amber-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          max={100}
                          value={targets.weight_fleet_vidange ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_fleet_vidange: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-amber-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-400 rounded"
                        />
                        <span className="text-3xs font-bold text-amber-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        value={targets.target_max_vidange_hours ?? 1.0}
                        onChange={(e) => setTargets({ ...targets, target_max_vidange_hours: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">h moy</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        5. SLA Mission Terrain (&le; {targets.target_max_field_mission_hours ?? 3}h)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs">
                        <span className="text-3xs text-amber-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          max={100}
                          value={targets.weight_fleet_mission ?? 20}
                          onChange={(e) => setTargets({ ...targets, weight_fleet_mission: Number(e.target.value) })}
                          className="w-10 text-right font-bold text-xs text-amber-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-400 rounded"
                        />
                        <span className="text-3xs font-bold text-amber-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        value={targets.target_max_field_mission_hours ?? 3.0}
                        onChange={(e) => setTargets({ ...targets, target_max_field_mission_hours: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">h moy</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-amber-100 space-y-1.5 text-2xs">
                    <div className="flex justify-between items-center text-gray-600">
                      <span>Pondération KPI :</span>
                      <strong className="text-gray-900 font-mono text-3xs">
                        {targets.weight_fleet_cash ?? 20}% Cash · {targets.weight_fleet_churn ?? 20}% Churn · {targets.weight_fleet_maintenance ?? 20}% Garage · {targets.weight_fleet_vidange ?? 20}% Vidange · {targets.weight_fleet_mission ?? 20}% Terrain
                      </strong>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-gray-100 text-amber-700 font-bold">
                      <span>Prime Mensuelle Équipe :</span>
                      <span>💰 1 000 DH (Option 2 Prop. pur)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pillar 3: Field Supervisor (Hamza Rassid & Ayoub Rassid) */}
              <div className="border-2 border-green-200 bg-gradient-to-br from-green-50/70 via-white to-emerald-50/30 rounded-2xl p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-green-900">
                    <span className="text-lg">🛡️</span>
                    <div>
                      <h4 className="font-bold text-sm">Équipe 4 : Field Supervisor</h4>
                      <p className="text-3xs text-green-700 font-semibold">Hamza Rassid &amp; Ayoub Rassid</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      title="Total des pondérations de cette équipe"
                      className={`text-3xs px-2 py-0.5 font-bold rounded-full border ${
                        Math.round(fieldWeightSum) === 100
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : "bg-amber-100 text-amber-800 border-amber-300"
                      }`}
                    >
                      {Math.round(fieldWeightSum * 10) / 10}% {Math.round(fieldWeightSum) === 100 ? "✓" : "≠100%"}
                    </span>
                    <span className="text-3xs font-black px-2 py-0.5 bg-green-100 text-green-800 rounded-full">
                      💰 1 000 DH
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        1. Temps Moyen d&apos;Exécution Mission (AVG &le; 3h)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-green-200 shadow-2xs">
                        <span className="text-3xs text-green-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={100}
                          value={targets.weight_field_mission ?? 33.3}
                          onChange={(e) => setTargets({ ...targets, weight_field_mission: Number(e.target.value) })}
                          className="w-12 text-right font-bold text-xs text-green-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-green-400 rounded"
                        />
                        <span className="text-3xs font-bold text-green-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        value={targets.target_max_field_mission_hours ?? 3.0}
                        onChange={(e) => setTargets({ ...targets, target_max_field_mission_hours: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">heures moy</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        2. % Attestations de Location à Temps (&ge; 90%)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-green-200 shadow-2xs">
                        <span className="text-3xs text-green-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={100}
                          value={targets.weight_field_attestation ?? 33.3}
                          onChange={(e) => setTargets({ ...targets, weight_field_attestation: Number(e.target.value) })}
                          className="w-12 text-right font-bold text-xs text-green-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-green-400 rounded"
                        />
                        <span className="text-3xs font-bold text-green-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={targets.target_monthly_inspection_rate || 90}
                        onChange={(e) => setTargets({ ...targets, target_monthly_inspection_rate: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">% chauffeurs</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">
                        3. % de Tickets Résolus (&ge; 95%)
                      </label>
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-green-200 shadow-2xs">
                        <span className="text-3xs text-green-700 font-bold uppercase tracking-wider">Poids :</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={100}
                          value={targets.weight_field_tickets ?? 33.4}
                          onChange={(e) => setTargets({ ...targets, weight_field_tickets: Number(e.target.value) })}
                          className="w-12 text-right font-bold text-xs text-green-900 bg-transparent focus:outline-none focus:ring-1 focus:ring-green-400 rounded"
                        />
                        <span className="text-3xs font-bold text-green-600">%</span>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={targets.target_sla_resolution_rate || 95}
                        onChange={(e) => setTargets({ ...targets, target_sla_resolution_rate: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 shadow-2xs"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">% résolus</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-green-100 space-y-1.5 text-2xs">
                    <div className="flex justify-between items-center text-gray-600">
                      <span>Pondération KPI :</span>
                      <strong className="text-gray-900 font-mono text-3xs">
                        {targets.weight_field_mission ?? 33.3}% Missions · {targets.weight_field_attestation ?? 33.3}% Attest. · {targets.weight_field_tickets ?? 33.4}% Tickets
                      </strong>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-gray-100 text-green-700 font-bold">
                      <span>Prime Mensuelle Équipe :</span>
                      <span>💰 1 000 DH (Option 2 Prop. pur)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pillar 4: Safety & Support SLA */}
              <div className="border border-purple-100 bg-purple-50/40 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-purple-900">
                  <span className="text-lg">🔧</span>
                  <h4 className="font-bold text-sm">Support & 24h SLA</h4>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      24h SLA Resolution Target
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={targets.target_sla_resolution_rate}
                        onChange={(e) => setTargets({ ...targets, target_sla_resolution_rate: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">%</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Max Open Tickets Backlog
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        value={targets.target_max_open_tickets}
                        onChange={(e) => setTargets({ ...targets, target_max_open_tickets: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">tickets</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pillar 5: Finance & Collections */}
              <div className="border border-emerald-100 bg-emerald-50/40 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-emerald-900">
                  <span className="text-lg">💰</span>
                  <h4 className="font-bold text-sm">Finance & Collections</h4>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Daily Clearing Rate
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={targets.target_collection_rate}
                        onChange={(e) => setTargets({ ...targets, target_collection_rate: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">%</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Target Weekly Collections
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={targets.target_weekly_revenue_mad}
                        onChange={(e) => setTargets({ ...targets, target_weekly_revenue_mad: Number(e.target.value) })}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">MAD</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* SECTION 2: ROLE & TAB PERMISSIONS */}
      {activeSection === "roles" && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span>🛡️</span> Role & Tab Access Control
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Select which tabs are accessible for each role. Changes apply to all team members assigned to that role.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsNewRoleModalOpen(true)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5"
                >
                  <span>➕</span> Create New Role
                </button>

                <button
                  onClick={handleSavePermissions}
                  disabled={isSaving}
                  className="px-5 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {isSaving ? "Saving…" : "💾 Save All Permissions"}
                </button>
              </div>
            </div>

            {/* Roles Matrix Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
              {Object.keys(permissions).map((roleKey) => {
                const assignedTabs = permissions[roleKey] || [];
                const roleLabel = roleLabels[roleKey] || roleKey;
                const isCoreRole = Object.keys(DEFAULT_ROLE_PERMISSIONS).includes(roleKey);

                return (
                  <div
                    key={roleKey}
                    className="border border-gray-200/80 rounded-2xl p-5 bg-gray-50/50 hover:bg-white hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-navy" />
                          <h4 className="font-bold text-sm text-gray-900">{roleLabel}</h4>
                          <span className="text-[10px] font-mono bg-gray-200 text-gray-600 px-2 py-0.5 rounded-md">
                            {roleKey}
                          </span>
                        </div>

                        {!isCoreRole && (
                          <button
                            onClick={() => handleDeleteRole(roleKey)}
                            title="Delete custom role"
                            className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                          >
                            🗑️ Delete
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] text-gray-500 mb-4">
                        {assignedTabs.length} of {ALL_TABS.length} tabs enabled
                      </p>

                      {/* Tab Toggles Grid */}
                      <div className="grid grid-cols-3 gap-2">
                        {ALL_TABS.map((tab) => {
                          const isEnabled = assignedTabs.includes(tab.id);
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => handleToggleTab(roleKey, tab.id)}
                              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-left ${
                                isEnabled
                                  ? "bg-navy text-white border-navy shadow-sm"
                                  : "bg-white text-gray-500 border-gray-200 hover:border-gray-300"
                              }`}
                            >
                              <span>{tab.icon}</span>
                              <span className="truncate">{tab.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-[10px] text-gray-400">
                      <span>{isCoreRole ? "Core System Role" : "Custom User Role"}</span>
                      <span>Click tabs to toggle access</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: TEAM USER MANAGEMENT */}
      {activeSection === "users" && (
        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>👥</span> Team Member Accounts ({users.length})
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Manage your real team members, change roles, or remove accounts.
              </p>
            </div>

            <button
              onClick={() => setIsNewUserModalOpen(true)}
              className="px-4 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
            >
              <span>➕</span> Add Team Member
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4 rounded-l-xl">User</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Region</th>
                  <th className="py-3 px-4">Current Role & Tab Access</th>
                  <th className="py-3 px-4">Change Role</th>
                  <th className="py-3 px-4 rounded-r-xl text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => {
                  const isPrimaryManager = u.email === "mouad.koudia@gocab.io";
                  return (
                    <tr key={u.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-gray-900">
                        <div className="flex items-center gap-2">
                          <div className={`w-8 h-8 rounded-2xl overflow-hidden font-bold flex items-center justify-center text-xs shadow-2xs ${
                            isPrimaryManager ? "bg-[#f5c842] text-navy ring-2 ring-navy/20" : "bg-navy/10 text-navy"
                          }`}>
                            {(u as any).image && (u as any).image.startsWith("data:image") ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={(u as any).image} alt={u.name} className="w-full h-full object-cover" />
                            ) : (u as any).image && (u as any).image.length <= 4 ? (
                              <span className="text-sm select-none">{(u as any).image}</span>
                            ) : (
                              u.name.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-gray-900">{u.name}</p>
                              {isPrimaryManager && (
                                <span className="px-1.5 py-0.2 bg-[#f5c842]/20 text-navy font-bold text-[9px] rounded">
                                  YOU
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-gray-400">{u.fullName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-600">{u.email}</td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 bg-gray-100 rounded-full text-[10px] font-medium text-gray-600">
                          📍 {u.region}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <span className="px-2.5 py-1 bg-navy/10 text-navy rounded-full text-[10px] font-bold">
                            {roleLabels[u.role] || u.role}
                          </span>
                          <p className="text-[10px] text-gray-400">
                            {(permissions[u.role] || []).length} tabs accessible
                          </p>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <select
                            value={pendingRoles[u.id] !== undefined ? pendingRoles[u.id] : u.role}
                            disabled={isPrimaryManager}
                            onChange={(e) => {
                              const selected = e.target.value;
                              setPendingRoles((prev) => ({ ...prev, [u.id]: selected }));
                              handleUserRoleChange(u.id, selected);
                            }}
                            className="border border-gray-300 rounded-xl px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy font-medium text-gray-800 disabled:opacity-50 cursor-pointer"
                          >
                            {Object.keys(permissions).map((roleKey) => (
                              <option key={roleKey} value={roleKey}>
                                {roleLabels[roleKey] || roleKey}
                              </option>
                            ))}
                          </select>

                          {!isPrimaryManager && (
                            <button
                              type="button"
                              disabled={savingUserId === u.id}
                              onClick={() => handleUserRoleChange(u.id, pendingRoles[u.id] || u.role)}
                              className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs shrink-0 ${
                                savedUserIds[u.id]
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                  : savingUserId === u.id
                                  ? "bg-navy/10 text-navy animate-pulse"
                                  : "bg-navy hover:bg-navy/90 text-white"
                              }`}
                              title="Sauvegarder définitivement ce rôle en base de données"
                            >
                              {savedUserIds[u.id] ? (
                                <>
                                  <span>✅</span>
                                  <span>Enregistré</span>
                                </>
                              ) : savingUserId === u.id ? (
                                <>
                                  <span>⏳</span>
                                  <span>Sauvegarde...</span>
                                </>
                              ) : (
                                <>
                                  <span>💾</span>
                                  <span>Sauvegarder</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="text-xs text-navy hover:text-navy/80 bg-navy/5 hover:bg-navy/10 border border-navy/15 px-2.5 py-1.5 rounded-lg transition-colors font-semibold cursor-pointer"
                            title="Modifier le profil et le mot de passe"
                          >
                            ✏️ Modifier
                          </button>
                          {!isPrimaryManager && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u.id, u.email)}
                              className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors font-medium cursor-pointer"
                            >
                              🗑️ Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 4: WHATSAPP CLOUD API (360DIALOG) & TEMPLATES */}
      {activeSection === "whatsapp" && (
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* 4.1 360dialog WhatsApp Business Cloud API Integration Card */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <span>⚡</span> 360dialog WhatsApp Business API — Ligne Officielle GoCab
                  </h3>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    VÉRIFIÉ & CONNECTÉ
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Envoi direct de messages WhatsApp aux chauffeurs et candidats depuis le CRM, sans passer par WhatsApp Web ni mobile.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRegister360dialogWebhook}
                  disabled={isRegisteringWebhook}
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-200 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isRegisteringWebhook ? (
                    <div className="w-3.5 h-3.5 border-2 border-emerald-800 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>🔗</span>
                  )}
                  <span>Enregistrer Webhook 360dialog</span>
                </button>
              </div>
            </div>

            {/* Account Information Chips from 360dialog Hub */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50/70 p-4 rounded-2xl border border-gray-100 text-xs">
              <div className="bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Numéro Vérifié</span>
                <p className="font-mono font-bold text-emerald-700 text-xs mt-0.5">+212 6 62 14 51 09</p>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Compte WhatsApp (WABA)</span>
                <p className="font-bold text-navy text-xs mt-0.5 truncate">Gocab SARL · Live</p>
                <p className="text-[9px] text-gray-400 font-mono">ID: 2092399898064944</p>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Portfolio Meta</span>
                <p className="font-bold text-navy text-xs mt-0.5 truncate">Gocab Rent · Live</p>
                <p className="text-[9px] text-gray-400 font-mono">ID: 1805141770678123</p>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Channel External ID</span>
                <p className="font-mono font-bold text-emerald-700 text-xs mt-0.5 truncate">1317636061430129</p>
                <p className="text-[9px] text-emerald-600 font-semibold">✓ Vérifié & Actif</p>
              </div>
            </div>

            {/* Notice Guide: How to get 360dialog API Key */}
            <div className="p-4 bg-gradient-to-r from-amber-50 to-amber-100/60 border border-amber-200/80 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-2xs">
              <div className="space-y-1">
                <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <span>🔑</span> Clé API 360dialog requise pour envoyer en direct (Évite l&apos;Erreur HTTP 401)
                </p>
                <p className="text-[11px] text-amber-900/90 leading-relaxed">
                  1. Connectez-vous sur votre console <strong>app.360dialog.com</strong> ➔ 2. Ouvrez le canal <strong>Gocab SARL (+212 6 62 14 51 09)</strong> ➔ 3. Cliquez sur <strong>&quot;Generate API Key&quot;</strong> ➔ 4. Collez la clé ci-dessous et cliquez sur <em>Sauvegarder</em>.
                </p>
              </div>
              <a
                href="https://app.360dialog.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shrink-0 transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <span>Ouvrir 360dialog Hub</span>
                <span>↗</span>
              </a>
            </div>

            <form onSubmit={handleSaveWhatsAppConfig} className="space-y-5">
              {/* API Key & Messaging URL */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-gray-800">
                      🔑 360dialog API Key (Clé secrète API)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowWaToken(!showWaToken)}
                      className="text-[11px] text-emerald-700 hover:underline cursor-pointer"
                    >
                      {showWaToken ? "Masquer" : "Afficher"}
                    </button>
                  </div>
                  <input
                    type={showWaToken ? "text" : "password"}
                    value={waD360ApiKey}
                    onChange={(e) => setWaD360ApiKey(e.target.value)}
                    placeholder="cAT0sn..."
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                  <p className="text-[10px] text-gray-500">
                    Fournie par le hub 360dialog (Cloud API Messaging).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-gray-800">
                    🌐 Messaging API URL (Base Endpoint)
                  </label>
                  <input
                    type="text"
                    value={waD360ApiUrl}
                    onChange={(e) => setWaD360ApiUrl(e.target.value)}
                    placeholder="https://waba-v2.360dialog.io"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                  <p className="text-[10px] text-gray-500">
                    Endpoint officiel 360dialog WABA v2.
                  </p>
                </div>
              </div>

              {/* Webhook Callback Display */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-emerald-900">
                    🌐 Webhook Callback URL (URL de Réception)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={waWebhookUrl}
                      className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-700 select-all"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(waWebhookUrl);
                        toast.success("URL Webhook copiée !");
                      }}
                      className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer"
                    >
                      Copier
                    </button>
                  </div>
                  <p className="text-[10px] text-emerald-800">
                    Reçoit automatiquement les messages entrants et accusés de lecture.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-emerald-900">
                    📱 Numéro Expéditeur Actif
                  </label>
                  <input
                    type="text"
                    value={waPhoneNumber}
                    onChange={(e) => setWaPhoneNumber(e.target.value)}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-800 font-bold"
                  />
                  <p className="text-[10px] text-emerald-800">
                    Numéro officiel affiché aux destinataires.
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isSavingWaConfig}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-2"
                >
                  {isSavingWaConfig ? "Enregistrement…" : "💾 Sauvegarder la configuration 360dialog"}
                </button>
              </div>
            </form>

            {/* Direct Test Message Sender */}
            <div className="mt-6 pt-6 border-t border-gray-100 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                  <span>🧪</span> Test d&apos;Envoi Direct (Vérification Live)
                </h4>
                <span className="text-[10px] text-gray-400">Permet de valider l&apos;acheminement</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Numéro destinataire
                  </label>
                  <input
                    type="text"
                    value={testWhatsAppPhone}
                    onChange={(e) => setTestWhatsAppPhone(e.target.value)}
                    placeholder="+2126..."
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Texte du message test
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={testWhatsAppMessage}
                      onChange={(e) => setTestWhatsAppMessage(e.target.value)}
                      placeholder="Message test..."
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleTestWhatsAppDirect}
                      disabled={isTestingWhatsApp}
                      className="px-4 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all shrink-0 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isTestingWhatsApp ? (
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span>🚀</span>
                      )}
                      <span>Tester l&apos;envoi</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4.2 Allowlist 360dialog (Mode Test Gratuit & Lancement Contrôlé) */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <span>🛡️</span> Allowlist 360dialog (Mode Test avant Paiement)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                    ALLOWLISTED_ONLY
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Permet de tester les échanges WhatsApp CRM avec vos numéros autorisés avant de payer le forfait 360dialog.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full border border-emerald-200">
                  {waAllowlist.length} numéro(s) autorisé(s)
                </span>
              </div>
            </div>

            {/* Quick 1-Click Allow for +212645398932 */}
            <div className="p-4 bg-gradient-to-r from-amber-50/90 to-orange-50/70 rounded-2xl border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                  <span>📱</span> Numéro de test principal demandé :
                </span>
                <p className="font-mono font-black text-sm text-navy">
                  +212 6 45 39 89 32
                </p>
                <p className="text-[11px] text-amber-900/80">
                  Ajoute ce numéro à la allowlist 360dialog pour débloquer immédiatement l&apos;envoi et la réception de tests.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleAddAllowlistPhone("+212645398932")}
                disabled={isAddingAllowlist}
                className="px-4 py-2.5 bg-gradient-to-tr from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-500/20 transition-all cursor-pointer shrink-0 flex items-center gap-2 disabled:opacity-50"
              >
                {isAddingAllowlist ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>✓</span>
                )}
                <span>Autoriser +212 6 45 39 89 32 en 1 clic</span>
              </button>
            </div>

            {/* Add custom number form */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Ajouter un autre numéro à la Allowlist
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newAllowlistPhone}
                    onChange={(e) => setNewAllowlistPhone(e.target.value)}
                    placeholder="+212645398932"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddAllowlistPhone(newAllowlistPhone)}
                    disabled={isAddingAllowlist || !newAllowlistPhone.trim()}
                    className="px-4 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Ajouter
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Numéros actuellement autorisés
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 bg-gray-50 rounded-xl border border-gray-100 min-h-[38px] items-center">
                  {waAllowlist.length === 0 ? (
                    <span className="text-[11px] text-gray-400">Aucun numéro enregistré</span>
                  ) : (
                    waAllowlist.map((ph, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1"
                      >
                        <span>✓</span>
                        <span>{ph}</span>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Official cURL Command Preview (From Documentation) */}
            <div className="bg-gray-900 text-gray-200 p-4 rounded-2xl space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-gray-400 text-[11px]">
                <span className="flex items-center gap-1.5 font-bold text-gray-300">
                  <span>💻</span> Commande cURL officielle (Documentation 360dialog)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const cmd = `curl -s -X POST https://waba-v2.360dialog.io/agent_config/allowlist \\\n  -H "D360-API-KEY: ${waD360ApiKey}" \\\n  -H "Content-Type: application/json" \\\n  -d '{ "phone_number": "+212645398932" }'`;
                    navigator.clipboard.writeText(cmd);
                    toast.success("Commande cURL copiée !");
                  }}
                  className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold underline cursor-pointer"
                >
                  Copier la commande
                </button>
              </div>
              <pre className="text-[11px] text-emerald-400 overflow-x-auto whitespace-pre-wrap leading-relaxed">
{`curl -s -X POST https://waba-v2.360dialog.io/agent_config/allowlist \\
  -H "D360-API-KEY: ${waD360ApiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{ "phone_number": "+212645398932" }'`}
              </pre>
            </div>
          </div>

          {/* 4.3 Role Access Control for WhatsApp CRM */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span>🔑</span> Accès WhatsApp CRM par Rôle
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Définissez précisément quels rôles de votre équipe ont accès à la page WhatsApp CRM dans la navigation.
                </p>
              </div>
              <span className="text-xs font-semibold bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full border border-emerald-200">
                {Object.keys(permissions).filter((r) => (permissions[r] || []).includes("whatsapp")).length} rôle(s) autorisé(s)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.keys(permissions).map((roleKey) => {
                const label = roleLabels[roleKey] || roleKey;
                const hasAccess = (permissions[roleKey] || []).includes("whatsapp");
                const membersCount = users.filter((u) => u.role === roleKey).length;

                return (
                  <div
                    key={roleKey}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      hasAccess
                        ? "bg-emerald-50/40 border-emerald-200 shadow-2xs"
                        : "bg-gray-50/60 border-gray-200 opacity-80 hover:opacity-100"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-xs text-gray-900 truncate">{label}</span>
                        <span className="text-[10px] text-gray-400 font-mono">{roleKey}</span>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        {membersCount} membre(s) dans l&apos;équipe
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleWhatsAppRoleAccess(roleKey)}
                      className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                        hasAccess
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-white hover:bg-gray-100 text-gray-700 border border-gray-300"
                      }`}
                    >
                      {hasAccess ? (
                        <>
                          <span>✓</span>
                          <span>Accès Activé</span>
                        </>
                      ) : (
                        <>
                          <span>✕</span>
                          <span>Accès Bloqué</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4.3 Template Configuration */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>💬</span> WhatsApp Communication Templates
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Customize the automatic WhatsApp messages sent to drivers and candidates across different operational touchpoints.
              </p>
            </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. Training Schedule */}
            <div className="space-y-3 bg-gray-50/50 p-4 rounded-2xl border border-gray-100">
              <label className="block text-xs font-bold text-gray-800">
                🎓 Candidate Training Confirmation
              </label>
              <textarea
                rows={5}
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="w-full border border-gray-300 rounded-xl p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy bg-white"
                placeholder="Type template message..."
              />
              <div className="text-[10px] text-gray-500 space-y-0.5">
                <span className="font-semibold text-gray-700">Tags: </span>
                <code>{"{name}"}</code>, <code>{"{date}"}</code>, <code>{"{time}"}</code>
              </div>
            </div>

            {/* 2. KYC Missing Docs */}
            <div className="space-y-3 bg-gray-50/50 p-4 rounded-2xl border border-gray-100">
              <label className="block text-xs font-bold text-gray-800">
                📁 Missing Documents Reminder (KYC)
              </label>
              <textarea
                rows={5}
                value={missingDocsTemplate}
                onChange={(e) => setMissingDocsTemplate(e.target.value)}
                className="w-full border border-gray-300 rounded-xl p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy bg-white"
                placeholder="Type template message..."
              />
              <div className="text-[10px] text-gray-500 space-y-0.5">
                <span className="font-semibold text-gray-700">Tags: </span>
                <code>{"{name}"}</code>, <code>{"{missing_docs}"}</code>
              </div>
            </div>

            {/* 3. Payment Reminder (Arrears) */}
            <div className="space-y-3 bg-gray-50/50 p-4 rounded-2xl border border-gray-100">
              <label className="block text-xs font-bold text-amber-800">
                💰 Payment Reminder (Arrears)
              </label>
              <textarea
                rows={5}
                value={paymentReminderTemplate}
                onChange={(e) => setPaymentReminderTemplate(e.target.value)}
                className="w-full border border-amber-300 rounded-xl p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white"
                placeholder="Type template message..."
              />
              <div className="text-[10px] text-gray-500 space-y-0.5">
                <span className="font-semibold text-gray-700">Tags: </span>
                <code>{"{name}"}</code>, <code>{"{amount}"}</code>, <code>{"{days_unpaid}"}</code>
              </div>
            </div>

            {/* 4. Block Warning (3rd Day Red Alert) */}
            <div className="space-y-3 bg-red-50/30 p-4 rounded-2xl border border-red-100">
              <label className="block text-xs font-bold text-red-700">
                🚨 3rd-Day Non-Payment (Block Warning)
              </label>
              <textarea
                rows={5}
                value={blockWarningTemplate}
                onChange={(e) => setBlockWarningTemplate(e.target.value)}
                className="w-full border border-red-300 rounded-xl p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 bg-white"
                placeholder="Type template message..."
              />
              <div className="text-[10px] text-gray-500 space-y-0.5">
                <span className="font-semibold text-gray-700">Tags: </span>
                <code>{"{name}"}</code>, <code>{"{amount}"}</code>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-gray-100">
            <button
              onClick={handleSaveTemplate}
              disabled={isSaving}
              className="px-5 py-2.5 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50"
            >
              {isSaving ? "Saving…" : "Save All Templates"}
            </button>
          </div>
        </div>
      </div>
    )}

      {/* SECTION 5: TELEGRAM ALERTS */}
      {activeSection === "telegram" && (
        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-100">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>📱</span> Telegram Notifications — Groupe Field Supervisor
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Envoyez des alertes instantanées avec sonnerie sur les téléphones des superviseurs de terrain dès qu&apos;une nouvelle tâche ou récupération est déclenchée.
              </p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-200">
              <input
                type="checkbox"
                checked={telegramEnabled}
                onChange={(e) => setTelegramEnabled(e.target.checked)}
                className="w-4 h-4 text-navy rounded border-gray-300 focus:ring-navy"
              />
              <span className="text-xs font-bold text-gray-700">Notifications actives</span>
            </label>
          </div>

          <form onSubmit={handleSaveTelegram} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Bot Token */}
              <div className="space-y-2 bg-gray-50/50 p-4 rounded-2xl border border-gray-100">
                <label className="block text-xs font-bold text-gray-800">
                  🤖 Telegram Bot Token
                </label>
                <input
                  type="text"
                  value={telegramBotToken}
                  onChange={(e) => setTelegramBotToken(e.target.value)}
                  placeholder="ex: 7891234567:AAHxyz... (obtenu via @BotFather)"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy bg-white"
                />
                <p className="text-[11px] text-gray-500">
                  Le token secret de votre bot fourni par <b>@BotFather</b> sur Telegram.
                </p>
              </div>

              {/* Group Chat ID */}
              <div className="space-y-2 bg-gray-50/50 p-4 rounded-2xl border border-gray-100">
                <label className="block text-xs font-bold text-gray-800">
                  👥 Group Chat ID (ID du groupe)
                </label>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="ex: -1001234567890 ou -987654321"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy bg-white"
                />
                <p className="text-[11px] text-gray-500">
                  L'identifiant numérique de votre groupe Telegram (commence par <b>-</b>).
                </p>
              </div>
            </div>

            {/* Step-by-Step Guide */}
            <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-2xl text-xs space-y-2 text-sky-900">
              <p className="font-bold flex items-center gap-1.5">
                <span>💡</span> Comment configurer les alertes Telegram pour votre équipe terrain :
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-sky-800">
                <li>Ouvrez Telegram et cherchez le bot <b>@BotFather</b> pour créer un bot gratuit (commande <code>/newbot</code>) et copier le token.</li>
                <li>Ajoutez ce bot en tant que <b>membre ou administrateur</b> dans votre groupe Telegram existant.</li>
                <li>Ajoutez également le bot <b>@RawDataBot</b> dans le groupe pour voir l'identifiant du chat (<b>Chat ID</b>), puis retirez-le.</li>
                <li>Collez le Token et le Chat ID ci-dessus, puis cliquez sur <b>"Tester la notification"</b> pour vérifier la sonnerie sur vos téléphones !</li>
              </ol>
            </div>

            {/* Action buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={handleTestTelegram}
                disabled={isTestingTelegram || !telegramBotToken.trim() || !telegramChatId.trim()}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {isTestingTelegram ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>🚀</span>
                )}
                <span>Tester la notification sur Telegram</span>
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50"
              >
                {isSaving ? "Enregistrement…" : "Enregistrer les paramètres"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION 6: SAUVEGARDE & REDONDANCE GOOGLE DRIVE */}
      {activeSection === "backup" && (
        <div className="space-y-6">
          {/* Main Card */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span>💾</span> Double Emplacement de Données : Vercel + Google Drive
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Sauvegarde automatique et redondante de l&apos;intégralité de la base de données (Leads, Flotte, Chauffeurs, Paiements).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Redondance Active
                </span>
              </div>
            </div>

            {/* Target Folder & Service Account Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-50/70 to-indigo-50/40 border border-blue-100/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                    📁 Dossier Google Drive Dédié
                  </span>
                  <a
                    href="https://drive.google.com/drive/folders/1rpJPDuKMo8Tej0lk8LUAJxeGK4p4-wtr"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-blue-700 hover:text-blue-900 underline flex items-center gap-1"
                  >
                    Ouvrir dans Drive ↗
                  </a>
                </div>
                <p className="text-xs font-mono text-gray-600 bg-white/80 px-2.5 py-1.5 rounded-lg border border-blue-100 break-all">
                  1rpJPDuKMo8Tej0lk8LUAJxeGK4p4-wtr
                </p>
                <p className="text-[11px] text-blue-800/80">
                  Nom du dossier : <b>GoCab Backups</b>
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-50/70 to-pink-50/40 border border-purple-100/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                    🤖 Compte de Service Google Cloud
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-800 rounded-md">
                    Connecté
                  </span>
                </div>
                <p className="text-[11px] font-mono text-gray-600 bg-white/80 px-2.5 py-1.5 rounded-lg border border-purple-100 break-all">
                  google-drive@gen-lang-client-0868678110.iam.gserviceaccount.com
                </p>
                <p className="text-[11px] text-purple-800/80">
                  Identifiant projet : <b>gen-lang-client-0868678110</b>
                </p>
              </div>
            </div>

            {/* Current System Counts */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
                Volume Actuel des Données Protégées
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-center">
                  <span className="text-lg">💼</span>
                  <div className="text-lg font-black text-gray-900 mt-1">
                    {backupStatus?.currentCounts?.leads ?? "..."}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium">Leads Actifs</div>
                </div>
                <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-center">
                  <span className="text-lg">🚗</span>
                  <div className="text-lg font-black text-gray-900 mt-1">
                    {backupStatus?.currentCounts?.vehicles ?? "..."}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium">Véhicules Flotte</div>
                </div>
                <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-center">
                  <span className="text-lg">🚖</span>
                  <div className="text-lg font-black text-gray-900 mt-1">
                    {backupStatus?.currentCounts?.drivers ?? "..."}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium">Chauffeurs</div>
                </div>
                <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-center">
                  <span className="text-lg">💳</span>
                  <div className="text-lg font-black text-gray-900 mt-1">
                    {backupStatus?.currentCounts?.payments ?? "..."}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium">Versements</div>
                </div>
                <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 text-center col-span-2 sm:col-span-1">
                  <span className="text-lg">🔧</span>
                  <div className="text-lg font-black text-gray-900 mt-1">
                    {backupStatus?.currentCounts?.tickets ?? "..."}
                  </div>
                  <div className="text-[11px] text-gray-500 font-medium">Tickets & Maintenance</div>
                </div>
              </div>
            </div>

            {/* Last Backup Summary */}
            {backupStatus?.lastBackup && (
              <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-lg">
                    ✓
                  </div>
                  <div>
                    <div className="text-xs font-bold text-emerald-950">
                      Dernière Sauvegarde Réussie
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      {new Date(backupStatus.lastBackup.timestamp).toLocaleString("fr-FR")} • Méthode :{" "}
                      <span className="font-semibold">{backupStatus.lastBackup.method === "webhook" ? "Google Apps Script Webhook" : "Archive Prête"}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={fetchBackupStatus}
                  className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-200 transition-all self-start sm:self-auto"
                >
                  Rafraîchir
                </button>
              </div>
            )}

            {/* Direct Instant Action Buttons */}
            <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleTriggerBackup}
                disabled={isSyncingBackup}
                className="px-5 py-2.5 bg-[#34a853] hover:bg-[#2d9248] text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {isSyncingBackup ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>🚀</span>
                )}
                <span>Synchroniser Maintenant sur Google Drive</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreFromDrive}
                disabled={isRestoringBackup || isSyncingBackup}
                className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
                title="Restaure l'intégralité du CRM depuis le snapshot Master sauvegardé sur Google Drive"
              >
                {isRestoringBackup ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>🔄</span>
                )}
                <span>Restaurer depuis Google Drive (Plan de Secours)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadBackup}
                className="px-4 py-2.5 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-2"
              >
                <span>📥</span>
                <span>Télécharger Archive Complète (.json)</span>
              </button>

              <a
                href="/backups/GoCab_Complete_Backup_2026-10-30.zip"
                download="GoCab_Complete_Backup_2026-10-30.zip"
                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-2"
              >
                <span>📦</span>
                <span>Télécharger Pack ZIP (Tous les CSV + JSON)</span>
              </a>
            </div>

            {/* Quick CSV Export Grid */}
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 space-y-2">
              <div className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <span>📊</span> Exports Rapides Excel / CSV Prêts pour Google Drive (1 clic)
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="/backups/01_Leads_GoCab.csv"
                  download="01_Leads_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>💼</span> 01_Leads (3 178)
                </a>
                <a
                  href="/backups/02_Chauffeurs_GoCab.csv"
                  download="02_Chauffeurs_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>🚖</span> 02_Chauffeurs (225)
                </a>
                <a
                  href="/backups/03_Flotte_Vehicules_GoCab.csv"
                  download="03_Flotte_Vehicules_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>🚗</span> 03_Véhicules (101)
                </a>
                <a
                  href="/backups/04_Paiements_Encaissements_GoCab.csv"
                  download="04_Paiements_Encaissements_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>💳</span> 04_Paiements (3 433)
                </a>
                <a
                  href="/backups/05_Tickets_Maintenance_GoCab.csv"
                  download="05_Tickets_Maintenance_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>🔧</span> 05_Tickets (186)
                </a>
                <a
                  href="/backups/06_Missions_Terrain_GoCab.csv"
                  download="06_Missions_Terrain_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>📍</span> 06_Missions (35)
                </a>
                <a
                  href="/backups/08_WhatsApp_Conversations_GoCab.csv"
                  download="08_WhatsApp_Conversations_GoCab.csv"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg border border-gray-200 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>💬</span> 08_WhatsApp (315)
                </a>
                <a
                  href="/backups/GoCab_Master_Snapshot_Latest.json"
                  download="GoCab_Master_Snapshot_Latest.json"
                  className="px-3 py-1.5 bg-white hover:bg-gray-100 text-navy text-xs font-bold rounded-lg border border-navy/30 shadow-2xs transition-all flex items-center gap-1.5"
                >
                  <span>⚡</span> Master JSON (5.4 Mo)
                </a>
              </div>
            </div>
          </div>

          {/* Webhook Bridge Configuration for Personal Gmail Accounts */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span>⚡</span> Liaison Google Apps Script (Pour Compte Personnel @gmail.com)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Permet à GoCab d&apos;écrire directement dans vos 15 Go de stockage personnel Google Drive sans être bloqué par le quota Google Service Account (0 Mo).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptModal(true)}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold rounded-xl border border-amber-200 transition-all self-start sm:self-auto flex items-center gap-1.5"
              >
                <span>📋</span> Voir le Script (1 clic)
              </button>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-gray-700">
                URL de l&apos;Application Web Google Apps Script
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  value={webhookInput}
                  onChange={(e) => setWebhookInput(e.target.value)}
                  className="flex-1 border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30"
                />
                <button
                  type="button"
                  onClick={handleSaveWebhook}
                  disabled={isSavingWebhook}
                  className="px-5 py-2.5 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {isSavingWebhook ? "Enregistrement…" : "Enregistrer le Webhook"}
                </button>
              </div>

              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-[11px] text-blue-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <span>💡</span> Pourquoi cette passerelle est nécessaire pour votre compte Gmail personnel :
                </div>
                <div>
                  Google Cloud n&apos;attribue <b>aucun quota de stockage (0 Mo)</b> aux comptes de service robots sur les dossiers personnels Gmail (erreur <i>403 storageQuotaExceeded</i>). 
                  Le script Google Apps Script s&apos;exécute directement sous votre propre session Google (<b>mouadou123@gmail.com</b>), ce qui permet d&apos;écrire instantanément dans votre dossier Drive avec vos 15 Go d&apos;espace disponible !
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GOOGLE APPS SCRIPT CODE */}
      {showScriptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 max-w-2xl w-full p-6 space-y-5 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>📋</span> Script Google Apps Script pour Google Drive
              </h3>
              <button
                onClick={() => setShowScriptModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto space-y-4 pr-1 text-xs">
              <div className="space-y-1.5 bg-gray-50 p-3.5 rounded-2xl border border-gray-200">
                <div className="font-bold text-gray-800">Instructions simples en 3 étapes :</div>
                <ol className="list-decimal list-inside space-y-1 text-gray-600 pl-1">
                  <li>Ouvrez <a href="https://script.google.com" target="_blank" rel="noreferrer" className="text-blue-600 font-bold underline">https://script.google.com</a> et cliquez sur <b>+ Nouveau projet</b>.</li>
                  <li>Supprimez le code existant, collez le script ci-dessous, puis appuyez sur <b>Ctrl + S</b>.</li>
                  <li>Cliquez en haut à droite sur <b>Déployer &gt; Nouveau déploiement</b> :
                    <ul className="list-disc list-inside pl-4 text-gray-500 mt-1">
                      <li>Type : <b>Application Web</b></li>
                      <li>Exécuter en tant que : <b>Moi</b></li>
                      <li>Qui a accès : <b>Tout le monde (Anyone)</b></li>
                    </ul>
                  </li>
                  <li>Copiez l&apos;URL Webhook obtenue et collez-la dans GoCab !</li>
                </ol>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-gray-700">Code du Script (Prêt à l&apos;emploi) :</span>
                  <button
                    type="button"
                    onClick={() => {
                      const code = `function doPost(e) {
  try {
    var rawData = e.postData.contents;
    var data = JSON.parse(rawData);
    var folderId = "1rpJPDuKMo8Tej0lk8LUAJxeGK4p4-wtr";
    var folder = DriveApp.getFolderById(folderId);

    var savedFiles = [];

    if (data.files && Array.isArray(data.files)) {
      data.files.forEach(function(item) {
        var blob;
        if (item.contentBase64) {
          var decoded = Utilities.base64Decode(item.contentBase64);
          blob = Utilities.newBlob(decoded, item.mimeType || "application/octet-stream", item.filename);
        } else if (item.content) {
          blob = Utilities.newBlob(item.content, item.mimeType || "text/plain", item.filename);
        }

        if (blob) {
          var existing = folder.getFilesByName(item.filename);
          while (existing.hasNext()) {
            existing.next().setTrashed(true);
          }
          var newFile = folder.createFile(blob);
          savedFiles.push({ name: item.filename, id: newFile.getId(), size: newFile.getSize() });
        }
      });
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      message: "Sauvegarde GoCab synchronisée avec succès dans Google Drive !",
      timestamp: new Date().toISOString(),
      savedFiles: savedFiles
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({
    status: "active",
    folderId: "1rpJPDuKMo8Tej0lk8LUAJxeGK4p4-wtr",
    name: "GoCab Google Drive Backup Webhook"
  })).setMimeType(ContentService.MimeType.JSON);
}`;
                      navigator.clipboard.writeText(code);
                      toast.success("Script copié dans le presse-papier !");
                    }}
                    className="px-3 py-1 bg-navy text-white text-[11px] font-bold rounded-lg hover:bg-navy/90 shadow-2xs"
                  >
                    Copier le Script 📋
                  </button>
                </div>
                <pre className="bg-gray-900 text-gray-100 p-3.5 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed max-h-60">
{`function doPost(e) {
  try {
    var rawData = e.postData.contents;
    var data = JSON.parse(rawData);
    var folderId = "1rpJPDuKMo8Tej0lk8LUAJxeGK4p4-wtr";
    var folder = DriveApp.getFolderById(folderId);

    var savedFiles = [];

    if (data.files && Array.isArray(data.files)) {
      data.files.forEach(function(item) {
        var blob;
        if (item.contentBase64) {
          var decoded = Utilities.base64Decode(item.contentBase64);
          blob = Utilities.newBlob(decoded, item.mimeType || "application/octet-stream", item.filename);
        } else if (item.content) {
          blob = Utilities.newBlob(item.content, item.mimeType || "text/plain", item.filename);
        }

        if (blob) {
          var existing = folder.getFilesByName(item.filename);
          while (existing.hasNext()) {
            existing.next().setTrashed(true);
          }
          var newFile = folder.createFile(blob);
          savedFiles.push({ name: item.filename, id: newFile.getId(), size: newFile.getSize() });
        }
      });
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      message: "Sauvegarde GoCab synchronisée avec succès dans Google Drive !",
      timestamp: new Date().toISOString(),
      savedFiles: savedFiles
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({
    status: "active",
    folderId: "1rpJPDuKMo8Tej0lk8LUAJxeGK4p4-wtr",
    name: "GoCab Google Drive Backup Webhook"
  })).setMimeType(ContentService.MimeType.JSON);
}`}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                className="px-5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
      {isNewRoleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>➕</span> Create New Custom Role
              </h3>
              <button
                onClick={() => setIsNewRoleModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Display Label
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Regional Inspector, Growth Specialist"
                  value={newRoleLabel}
                  onChange={(e) => {
                    setNewRoleLabel(e.target.value);
                    if (!newRoleKey) {
                      setNewRoleKey(e.target.value.toUpperCase().replace(/\s+/g, "_"));
                    }
                  }}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Role Key (System Identifier)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. REGIONAL_INSPECTOR"
                  value={newRoleKey}
                  onChange={(e) => setNewRoleKey(e.target.value.toUpperCase().replace(/\s+/g, "_"))}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Assign Accessible Tabs
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ALL_TABS.map((tab) => {
                    const isChecked = newRoleTabs.includes(tab.id);
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setNewRoleTabs((prev) =>
                            prev.includes(tab.id)
                              ? prev.filter((t) => t !== tab.id)
                              : [...prev, tab.id]
                          );
                        }}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-left ${
                          isChecked
                            ? "bg-navy text-white border-navy"
                            : "bg-gray-50 text-gray-600 border-gray-200"
                        }`}
                      >
                        <span>{tab.icon}</span>
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsNewRoleModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  Create Role
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE NEW USER */}
      {isNewUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>➕</span> Add New Team Member
              </h3>
              <button
                onClick={() => setIsNewUserModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Yassine Benali"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. yassine@gocab.io"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Initial Password</label>
                <input
                  type="text"
                  required
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Assign Role</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30 font-medium"
                >
                  {Object.keys(permissions).map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {roleLabels[roleKey] || roleKey}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsNewUserModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-navy hover:bg-navy/90 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT USER PROFILE & CHANGE PASSWORD */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>✏️</span> Modifier le profil & Mot de passe
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateUserProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nom d&apos;affichage
                  </label>
                  <input
                    type="text"
                    required
                    value={editUserName}
                    onChange={(e) => setEditUserName(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    required
                    value={editUserFullName}
                    onChange={(e) => setEditUserFullName(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Adresse Email
                </label>
                <input
                  type="email"
                  required
                  disabled={editingUser.email === "mouad.koudia@gocab.io"}
                  value={editUserEmail}
                  onChange={(e) => setEditUserEmail(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy/30 disabled:bg-gray-100 disabled:text-gray-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Région / Ville
                  </label>
                  <input
                    type="text"
                    required
                    value={editUserRegion}
                    onChange={(e) => setEditUserRegion(e.target.value)}
                    placeholder="CASABLANCA"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Rôle
                  </label>
                  <select
                    value={editUserRole}
                    disabled={editingUser.email === "mouad.koudia@gocab.io"}
                    onChange={(e) => setEditUserRole(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy/30 font-medium disabled:bg-gray-100 disabled:text-gray-500"
                  >
                    {Object.keys(permissions).map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {roleLabels[roleKey] || roleKey}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-amber-900">
                    🔑 Nouveau mot de passe (optionnel)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#!";
                      let generated = "GoCab@";
                      for (let i = 0; i < 6; i++) {
                        generated += chars[Math.floor(Math.random() * chars.length)];
                      }
                      setEditUserPassword(generated);
                      setShowEditPassword(true);
                    }}
                    className="text-[11px] font-semibold text-navy hover:underline cursor-pointer"
                  >
                    ✨ Générer
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showEditPassword ? "text" : "password"}
                    value={editUserPassword}
                    onChange={(e) => setEditUserPassword(e.target.value)}
                    placeholder="Laisser vide pour ne pas changer"
                    className="w-full border border-amber-300 bg-white rounded-xl px-3 py-2 pr-10 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-800 cursor-pointer"
                    title={showEditPassword ? "Masquer" : "Afficher"}
                  >
                    {showEditPassword ? "🙈" : "👁️"}
                  </button>
                </div>
                <p className="text-[10px] text-amber-800/80">
                  Minimum 6 caractères. Le mot de passe sera chiffré en bcrypt et actif immédiatement.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSavingEditUser}
                  className="px-5 py-2 bg-navy hover:bg-navy/90 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                >
                  {isSavingEditUser ? "Enregistrement..." : "💾 Enregistrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

