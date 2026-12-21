"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  LayoutGrid,
  BarChart3,
  Briefcase,
  GraduationCap,
  Handshake,
  Users,
  Flag,
  Car,
  ClipboardList,
  Wrench,
  Wallet,
  Shield,
  Send,
  ShieldCheck,
  MessageCircle,
  Settings,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  FolderKanban,
  LogOut,
  X,
  Globe,
  Sparkles,
  Receipt,
} from "lucide-react";
import GoCabLogo from "./GoCabLogo";
import GarageIcon from "./icons/GarageIcon";
import WhatsAppIcon from "./icons/WhatsAppIcon";
import InDriveIcon from "./icons/InDriveIcon";

export type SidebarTabType =
  | "my-space"
  | "dashboard"
  | "kpi-dashboard"
  | "leads"
  | "training"
  | "zakaria-onboarding"
  | "drivers"
  | "flagged-drivers"
  | "fleet"
  | "vehicle-ops"
  | "tickets"
  | "ticket-chats"
  | "garages"
  | "performance"
  | "indrive-perf"
  | "invoices"
  | "field"
  | "field-missions"
  | "insurance"
  | "whatsapp"
  | "settings";

interface GlassySidebarProps {
  activeTab: SidebarTabType;
  allowedTabs: SidebarTabType[];
  onSelectTab: (tab: SidebarTabType) => void;
  leadsCount: number;
  trainingCount: number;
  zakariaCount: number;
  unreadWhatsAppCount: number;
  openTicketChatsCount?: number;
  language: "fr" | "ar" | "en" | "ru";
  onChangeLanguage: (lang: "fr" | "ar" | "en" | "ru") => void;
  dir?: "ltr" | "rtl";
  t: Record<string, any>;
  userName: string;
  userEmail?: string;
  userRoleLabel: string;
  userInitials: string;
  effectiveAvatar?: string | null;
  isCustomAvatar?: boolean;
  isPresetAvatar?: boolean;
  onOpenProfile: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItemDef {
  id: SidebarTabType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  badgeTone?: "neutral" | "accent" | "olive";
  dotColor?: string;
}

export default function GlassySidebar({
  activeTab,
  allowedTabs,
  onSelectTab,
  leadsCount,
  trainingCount,
  zakariaCount,
  unreadWhatsAppCount,
  openTicketChatsCount = 0,
  language,
  onChangeLanguage,
  dir = "ltr",
  t,
  userName,
  userEmail,
  userRoleLabel,
  userInitials,
  effectiveAvatar,
  isCustomAvatar,
  isPresetAvatar,
  onOpenProfile,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: GlassySidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isGroupOpen, setIsGroupOpen] = useState(true);
  const [navSearch, setNavSearch] = useState("");
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    label: string;
    badge?: number;
    top: number;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Restore collapsed preference on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("gocab_glassy_sidebar_collapsed");
      if (saved === "1") setIsCollapsed(true);
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gocab_glassy_sidebar_collapsed", next ? "1" : "0");
      } catch {}
      setHoveredTooltip(null);
      return next;
    });
  };

  // Cmd+K / Ctrl+K shortcut to focus sidebar page search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isCollapsed) {
          setIsCollapsed(false);
          setTimeout(() => searchInputRef.current?.focus(), 180);
        } else {
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCollapsed]);

  const activeModuleSubtitle = useMemo(() => {
    const map: Record<
      SidebarTabType,
      { fr: string; ar: string; en: string; ru: string }
    > = {
      "my-space": {
        fr: "Mon Espace & KPIs",
        ar: "مساحتي وأدائي",
        en: "Personal Performance",
        ru: "Моё Пространство",
      },
      dashboard: {
        fr: "Pilotage Exécutif",
        ar: "القيادة التنفيذية",
        en: "Executive Workspace",
        ru: "Панель Управления",
      },
      "kpi-dashboard": {
        fr: "Performance & Primes",
        ar: "الأداء والمكافآت",
        en: "KPIs & Bonuses",
        ru: "KPI и Бонусы",
      },
      leads: {
        fr: "Prospection & Acquisition",
        ar: "استقطاب المرشحين",
        en: "Lead Acquisition",
        ru: "Привлечение Лидов",
      },
      training: {
        fr: "Formation & KYC",
        ar: "التكوين والتحقق",
        en: "Training & KYC",
        ru: "Обучение и KYC",
      },
      "zakaria-onboarding": {
        fr: "Partenaires & Réseau",
        ar: "الشركاء والإحالات",
        en: "Partner Onboarding",
        ru: "Партнёрская Сеть",
      },
      drivers: {
        fr: "Répertoire Chauffeurs",
        ar: "سجل السائقين",
        en: "Drivers Directory",
        ru: "Реестр Водителей",
      },
      "flagged-drivers": {
        fr: "Conformité & Vigilance",
        ar: "المراقبة والتنبيهات",
        en: "Risk & Compliance",
        ru: "Контроль Рисков",
      },
      fleet: {
        fr: "Parc Automobile",
        ar: "إدارة الأسطول",
        en: "Fleet Management",
        ru: "Управление Флотом",
      },
      "vehicle-ops": {
        fr: "Exploitation Flotte",
        ar: "عمليات المركبات",
        en: "Vehicle Operations",
        ru: "Журнал Автопарка",
      },
      tickets: {
        fr: "Maintenance & Support",
        ar: "الصيانة والدعم",
        en: "Maintenance & Support",
        ru: "ТО и Поддержка",
      },
      "ticket-chats": {
        fr: "Messenger Tickets (Immat)",
        ar: "محادثات التذاكر",
        en: "Ticket Messenger",
        ru: "Чат Заявок",
      },
      garages: {
        fr: "Annuaire Garages (Salma)",
        ar: "دليل الورشات",
        en: "Garages Directory",
        ru: "Справочник СТО",
      },
      performance: {
        fr: "Encaissements & Soldes",
        ar: "التحصيل والأرصدة",
        en: "Collections & Ledgers",
        ru: "Сборы и Балансы",
      },
      "indrive-perf": {
        fr: "Performance inDrive",
        ar: "أداء إندرايف",
        en: "inDrive Performance",
        ru: "Эффективность inDrive",
      },
      invoices: {
        fr: "Facturation & Dépenses",
        ar: "الفواتير والمصاريف",
        en: "Invoices & Billing",
        ru: "Счета и Расходы",
      },
      field: {
        fr: "Supervision Terrain",
        ar: "الإشراف الميداني",
        en: "Field Supervision",
        ru: "Полевой Контроль",
      },
      "field-missions": {
        fr: "Missions Terrain",
        ar: "المهام الميدانية",
        en: "Field Missions",
        ru: "Полевые Миссии",
      },
      insurance: {
        fr: "Assurance & Sinistres",
        ar: "التأمين والحوادث",
        en: "Insurance & Claims",
        ru: "Страхование и ДТП",
      },
      whatsapp: {
        fr: "Messagerie Client",
        ar: "مراسلة واتساب",
        en: "WhatsApp Workspace",
        ru: "WhatsApp Центр",
      },
      settings: {
        fr: "Administration & Accès",
        ar: "الإعدادات والصلاحيات",
        en: "System & Access",
        ru: "Настройки и Доступ",
      },
    };
    const entry = map[activeTab];
    if (!entry) return t.appSubtitle || "Growth & Fleet Workspace";
    return entry[language] || entry.fr;
  }, [activeTab, language, t]);

  const mainItems = useMemo<NavItemDef[]>(() => {
    const raw: NavItemDef[] = [
      {
        id: "my-space",
        label:
          language === "fr"
            ? "Mon Espace"
            : language === "ar"
            ? "مساحتي"
            : language === "ru"
            ? "Моё Пространство"
            : "My Space",
        icon: Sparkles,
      },
      {
        id: "dashboard",
        label: t.dashboard || t.executiveDashboard || "Tableau de Bord Exécutif",
        icon: LayoutGrid,
      },
      {
        id: "kpi-dashboard",
        label: "KPI Analytics",
        icon: BarChart3,
      },
      {
        id: "leads",
        label: t.leads || "Prospects",
        icon: Briefcase,
        badge: leadsCount,
        badgeTone: "neutral",
      },
      {
        id: "training",
        label: t.training || "Formation",
        icon: GraduationCap,
        badge: trainingCount,
        badgeTone: "neutral",
      },
    ];
    return raw.filter((item) => allowedTabs.includes(item.id));
  }, [allowedTabs, language, leadsCount, trainingCount, t]);

  const fleetWorkspaceItems = useMemo<NavItemDef[]>(() => {
    const raw: NavItemDef[] = [
      {
        id: "performance",
        label: t.perf || "Encaissements & Perf",
        icon: Wallet,
      },
      {
        id: "indrive-perf",
        label: "inDrive Perf",
        icon: InDriveIcon,
      },
      {
        id: "invoices",
        label:
          language === "ar"
            ? "الفواتير"
            : language === "en"
            ? "Invoices"
            : language === "ru"
            ? "Счета"
            : "Facturation",
        icon: Receipt,
      },
      {
        id: "fleet",
        label: t.fleet || "Flotte",
        icon: Car,
      },
      {
        id: "vehicle-ops",
        label: t.vehicleOps || "Journal Flotte",
        icon: ClipboardList,
      },
      {
        id: "tickets",
        label: t.support || "Support",
        icon: Wrench,
      },
      {
        id: "ticket-chats",
        label: "Ticket Chat",
        icon: MessageCircle,
        badge: openTicketChatsCount > 0 ? openTicketChatsCount : undefined,
        badgeTone: "accent",
      },
      {
        id: "garages",
        label: "Garages (Salma)",
        icon: GarageIcon,
      },
      {
        id: "insurance",
        label: t.insurance || "Assurance",
        icon: ShieldCheck,
      },
    ];
    return raw.filter((item) => allowedTabs.includes(item.id));
  }, [allowedTabs, t]);

  // Tree sub-items (mirrors the "Projects" sub-tree with colored dots in Glassy SideBar V5)
  const driverAndFieldSubItems = useMemo<NavItemDef[]>(() => {
    const raw: NavItemDef[] = [
      {
        id: "drivers",
        label: t.drivers || "Chauffeurs",
        icon: Users,
        dotColor: "bg-[#7BA6E8] shadow-[0_0_8px_rgba(123,166,232,0.85)]",
      },
      {
        id: "flagged-drivers",
        label: t.flaggedDrivers || "Chauffeurs Signalés",
        icon: Flag,
        dotColor: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.85)]",
      },
      {
        id: "zakaria-onboarding",
        label: t.zakariaOnboarding || "Candidats Zakaria",
        icon: Handshake,
        badge: zakariaCount > 0 ? zakariaCount : undefined,
        badgeTone: "olive",
        dotColor: "bg-[#A3BE4C] shadow-[0_0_8px_rgba(163,190,76,0.85)]",
      },
      {
        id: "field",
        label: t.field || "Terrain",
        icon: Shield,
        dotColor: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]",
      },
      {
        id: "field-missions",
        label: t.fieldMissions || "Missions Telegram",
        icon: Send,
        dotColor: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]",
      },
    ];
    return raw.filter((item) => allowedTabs.includes(item.id));
  }, [allowedTabs, zakariaCount, t]);

  const systemItems = useMemo<NavItemDef[]>(() => {
    const raw: NavItemDef[] = [
      {
        id: "whatsapp",
        label: "WhatsApp CRM",
        icon: WhatsAppIcon,
        badge: unreadWhatsAppCount > 0 ? unreadWhatsAppCount : undefined,
        badgeTone: "accent",
      },
      {
        id: "settings",
        label: t.settings || "Paramètres",
        icon: Settings,
      },
    ];
    return raw.filter((item) => allowedTabs.includes(item.id));
  }, [allowedTabs, unreadWhatsAppCount, t]);

  const query = navSearch.trim().toLowerCase();
  const filterFn = (items: NavItemDef[]) =>
    !query ? items : items.filter((i) => i.label.toLowerCase().includes(query));

  const visibleMain = filterFn(mainItems);
  const visibleWorkspace = filterFn(fleetWorkspaceItems);
  const visibleTree = filterFn(driverAndFieldSubItems);
  const visibleSystem = filterFn(systemItems);

  const allCollapsedFlat = useMemo(
    () => [
      ...mainItems,
      ...fleetWorkspaceItems,
      ...driverAndFieldSubItems,
      ...systemItems,
    ],
    [mainItems, fleetWorkspaceItems, driverAndFieldSubItems, systemItems]
  );

  const handleItemClick = (id: SidebarTabType) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const handleIconMouseEnter = (
    e: React.MouseEvent<HTMLElement>,
    label: string,
    badge?: number
  ) => {
    if (!isCollapsed || !sidebarRef.current) return;
    const sidebarRect = sidebarRef.current.getBoundingClientRect();
    const itemRect = e.currentTarget.getBoundingClientRect();
    const centerTop = itemRect.top - sidebarRect.top + itemRect.height / 2;
    setHoveredTooltip({ label, badge, top: centerTop });
  };

  const cycleLanguage = () => {
    const order: Array<"fr" | "ar" | "en" | "ru"> = ["fr", "ar", "en", "ru"];
    const next = order[(order.indexOf(language) + 1) % order.length];
    onChangeLanguage(next);
  };

  const renderBadge = (item: NavItemDef, isActive: boolean) => {
    if (item.badge === undefined) return null;
    if (item.badgeTone === "accent") {
      return (
        <span className="ml-auto px-2 py-0.5 text-[10px] font-mono font-bold rounded-full bg-gradient-to-r from-[#6E8034] to-[#5D6B2D] text-white border border-white/25 shadow-[0_2px_10px_rgba(93,107,45,0.55)]">
          {item.badge}
        </span>
      );
    }
    if (item.badgeTone === "olive") {
      return (
        <span className="ml-auto px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full bg-[#5D6B2D]/45 text-[#E9F2C7] border border-[#A3BE4C]/35">
          {item.badge}
        </span>
      );
    }
    return (
      <span
        className={`ml-auto px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full transition-colors ${
          isActive
            ? "bg-white/22 text-white border border-white/30"
            : "bg-white/10 text-slate-200/90 border border-white/12"
        }`}
      >
        {item.badge}
      </span>
    );
  };

  const renderNavRow = (item: NavItemDef, compact = false) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleItemClick(item.id)}
        className={`w-full flex items-center gap-3 px-3.5 ${
          compact ? "py-2" : "py-2.5"
        } rounded-2xl text-[13px] transition-all duration-200 cursor-pointer group relative ${
          isActive
            ? "bg-white/[0.16] text-white font-semibold border border-white/32 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_8px_20px_-6px_rgba(9,18,36,0.45)]"
            : "text-slate-200/80 hover:text-white hover:bg-white/[0.08] border border-transparent font-medium"
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            isActive
              ? "text-white scale-105"
              : "text-slate-300/80 group-hover:text-white"
          }`}
        />
        <span className="truncate text-left">{item.label}</span>
        {renderBadge(item, isActive)}
      </button>
    );
  };

  // Shared inner glassy panel (used both on desktop sticky rail & mobile drawer)
  const renderSidebarBody = (forceExpanded = false) => {
    const collapsed = forceExpanded ? false : isCollapsed;

    return (
      <div
        ref={forceExpanded ? undefined : sidebarRef}
        onMouseLeave={() => setHoveredTooltip(null)}
        style={{
          backgroundImage: [
            "radial-gradient(110% 42% at 20% 0%, rgba(255, 255, 255, 0.20) 0%, transparent 70%)",
            "radial-gradient(125% 58% at 50% 72%, rgba(93, 107, 45, 0.50) 0%, rgba(53, 88, 143, 0.22) 56%, transparent 100%)",
            "linear-gradient(165deg, rgba(41, 71, 118, 0.90) 0%, rgba(26, 46, 79, 0.92) 52%, rgba(22, 36, 58, 0.95) 100%)",
          ].join(", "),
        }}
        className={`relative flex flex-col h-full backdrop-blur-2xl text-white border border-white/25 shadow-[0_26px_65px_-12px_rgba(15,23,42,0.52),inset_0_1px_1px_rgba(255,255,255,0.42),inset_0_-1px_1px_rgba(255,255,255,0.12)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] select-none ${
          collapsed
            ? "w-[68px] rounded-[999px] py-3.5 px-2 items-center"
            : "w-[268px] rounded-[28px] py-4 px-3.5"
        }`}
      >
        {/* Floating Collapse / Expand Toggle Pill (Desktop only) */}
        {!forceExpanded && (
          <button
            type="button"
            onClick={toggleCollapsed}
            title={
              collapsed
                ? language === "fr"
                  ? "Développer le menu"
                  : "Expand sidebar"
                : language === "fr"
                ? "Réduire le menu"
                : "Collapse sidebar"
            }
            className={`hidden lg:flex items-center justify-center w-7 h-7 rounded-full bg-white text-[#233B63] hover:bg-slate-50 hover:scale-105 active:scale-95 shadow-[0_6px_18px_rgba(15,23,42,0.32)] ring-1 ring-white/90 transition-all cursor-pointer z-50 absolute top-6 ${
              dir === "rtl" ? "-left-3.5" : "-right-3.5"
            }`}
          >
            {collapsed ? (
              dir === "rtl" ? (
                <ChevronLeft className="w-3.5 h-3.5 stroke-[2.6]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.6]" />
              )
            ) : dir === "rtl" ? (
              <ChevronRight className="w-3.5 h-3.5 stroke-[2.6]" />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5 stroke-[2.6]" />
            )}
          </button>
        )}

        {/* Mobile Close Button */}
        {forceExpanded && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden absolute top-4 right-4 w-8 h-8 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 flex items-center justify-center text-white cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Brand Header */}
        {collapsed ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            onMouseEnter={(e) =>
              handleIconMouseEnter(
                e,
                `${t.appName || "GoCab CRM"} — ${activeModuleSubtitle}`
              )
            }
            className="w-11 h-11 rounded-full bg-white/95 flex items-center justify-center shadow-[0_6px_16px_rgba(15,23,42,0.28)] ring-2 ring-white/40 shrink-0 cursor-pointer hover:scale-105 transition-transform"
          >
            <GoCabLogo className="w-7 h-7" />
          </button>
        ) : (
          <div className="flex items-center gap-3 px-1.5 pt-0.5 pb-3.5">
            <div className="w-10 h-10 rounded-2xl bg-white/95 flex items-center justify-center shadow-[0_6px_16px_rgba(15,23,42,0.25)] ring-1 ring-white/50 shrink-0">
              <GoCabLogo className="w-7 h-7" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-[15px] font-bold tracking-tight text-white truncate leading-tight">
                {t.appName || "GoCab CRM"}
              </h1>
              <p className="text-[11px] text-slate-300/85 truncate font-medium mt-0.5 transition-all">
                {activeModuleSubtitle}
              </p>
            </div>
          </div>
        )}

        {/* Search Input / Collapsed Search Icon */}
        {collapsed ? (
          <button
            type="button"
            onClick={() => {
              setIsCollapsed(false);
              setTimeout(() => searchInputRef.current?.focus(), 180);
            }}
            onMouseEnter={(e) =>
              handleIconMouseEnter(
                e,
                language === "fr" ? "Rechercher (⌘K)" : "Search pages (⌘K)"
              )
            }
            className="mt-3 mb-2 w-10 h-10 rounded-full flex items-center justify-center text-slate-200/85 hover:text-white hover:bg-white/12 transition-all cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>
        ) : (
          <div className="relative mb-3.5">
            <Search className="w-3.5 h-3.5 text-slate-300/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder={
                language === "fr"
                  ? "Rechercher une page"
                  : language === "ar"
                  ? "بحث عن صفحة..."
                  : language === "ru"
                  ? "Поиск страницы..."
                  : "Search pages"
              }
              style={{ color: "#ffffff" }}
              className="w-full pl-9 pr-12 py-2 rounded-full text-xs font-medium bg-white/[0.09] hover:bg-white/[0.13] focus:bg-white/[0.16] border border-white/18 focus:border-white/38 text-white !placeholder-slate-300/65 focus:outline-none shadow-[inset_0_1px_2px_rgba(15,23,42,0.22)] transition-all"
            />
            {navSearch ? (
              <button
                type="button"
                onClick={() => setNavSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            ) : (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold text-slate-200/75 bg-white/10 border border-white/12 pointer-events-none">
                ⌘K
              </span>
            )}
          </div>
        )}

        {/* Navigation Scrollable Body */}
        {collapsed ? (
          <div className="flex-1 w-full overflow-y-auto glass-scrollbar flex flex-col items-center gap-1.5 py-1">
            {allCollapsedFlat.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const showDividerAfter =
                idx === mainItems.length - 1 ||
                idx === mainItems.length + fleetWorkspaceItems.length + driverAndFieldSubItems.length - 1;

              return (
                <React.Fragment key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleItemClick(item.id)}
                    onMouseEnter={(e) =>
                      handleIconMouseEnter(e, item.label, item.badge)
                    }
                    className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 ${
                      isActive
                        ? "bg-white/20 text-white border border-white/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_rgba(9,18,36,0.38)]"
                        : "text-slate-200/80 hover:text-white hover:bg-white/10 border border-transparent"
                    }`}
                  >
                    <Icon className="w-[17px] h-[17px]" />
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center border border-[#1E3557] ${
                          item.badgeTone === "accent"
                            ? "bg-rose-500 text-white"
                            : "bg-[#6E8034] text-white"
                        }`}
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </button>
                  {showDividerAfter && idx < allCollapsedFlat.length - 1 && (
                    <div className="w-6 h-px bg-white/14 my-1 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto glass-scrollbar space-y-4 pr-0.5">
            {/* Section 1: MAIN */}
            {visibleMain.length > 0 && (
              <div>
                <p className="px-3 mb-1.5 text-[10px] font-semibold tracking-[0.14em] text-slate-300/65 uppercase">
                  {language === "fr"
                    ? "Pilotage"
                    : language === "ar"
                    ? "القيادة"
                    : language === "ru"
                    ? "Главное"
                    : "Main"}
                </p>
                <div className="space-y-0.5">
                  {visibleMain.map((item) => renderNavRow(item))}
                </div>
              </div>
            )}

            {/* Section 2: WORKSPACE & FLEET */}
            {(visibleWorkspace.length > 0 || visibleTree.length > 0) && (
              <div>
                <p className="px-3 mb-1.5 text-[10px] font-semibold tracking-[0.14em] text-slate-300/65 uppercase">
                  {language === "fr"
                    ? "Opérations & Flotte"
                    : language === "ar"
                    ? "الأسطول والعمليات"
                    : language === "ru"
                    ? "Операции и Флот"
                    : "Workspace"}
                </p>

                <div className="space-y-0.5">
                  {visibleWorkspace.map((item) => renderNavRow(item))}

                  {/* Collapsible Tree Sub-Menu (like "Projects" in Glassy SideBar V5) */}
                  {visibleTree.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setIsGroupOpen((prev) => !prev)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl text-[13px] font-semibold text-slate-100/90 hover:text-white hover:bg-white/[0.07] transition-all cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-300/80 transition-transform duration-200 ${
                            isGroupOpen || query ? "rotate-0" : "-rotate-90"
                          }`}
                        />
                        <FolderKanban className="w-4 h-4 text-[#C6D870]" />
                        <span className="truncate">
                          {language === "fr"
                            ? "Chauffeurs & Terrain"
                            : language === "ar"
                            ? "السائقون والميدان"
                            : language === "ru"
                            ? "Водители и Поле"
                            : "Drivers & Field"}
                        </span>
                      </button>

                      {(isGroupOpen || Boolean(query)) && (
                        <div className="mt-1 ml-5 pl-3 border-l border-white/16 space-y-0.5">
                          {visibleTree.map((sub) => {
                            const isSubActive = activeTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => handleItemClick(sub.id)}
                                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] transition-all duration-200 cursor-pointer ${
                                  isSubActive
                                    ? "bg-white/[0.16] text-white font-semibold border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.32)]"
                                    : "text-slate-200/80 hover:text-white hover:bg-white/[0.07] border border-transparent font-medium"
                                }`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    sub.dotColor || "bg-sky-400"
                                  }`}
                                />
                                <span className="truncate text-left">
                                  {sub.label}
                                </span>
                                {renderBadge(sub, isSubActive)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Section 3: COMMUNICATION & SYSTEM */}
            {visibleSystem.length > 0 && (
              <div className="pt-2 border-t border-white/12">
                <div className="space-y-0.5">
                  {visibleSystem.map((item) => renderNavRow(item))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer: Language Switcher + User Profile */}
        <div
          className={`mt-3 pt-3 border-t border-white/14 ${
            collapsed ? "w-full flex flex-col items-center gap-2.5" : "space-y-2.5"
          }`}
        >
          {/* Language Switcher */}
          {collapsed ? (
            <button
              type="button"
              onClick={cycleLanguage}
              onMouseEnter={(e) =>
                handleIconMouseEnter(
                  e,
                  `Langue : ${language.toUpperCase()}`
                )
              }
              className="w-9 h-9 rounded-full bg-white/[0.09] hover:bg-white/18 border border-white/15 flex items-center justify-center text-[10px] font-bold uppercase tracking-wider text-slate-100 transition-all cursor-pointer"
            >
              {language}
            </button>
          ) : (
            <div className="flex items-center justify-between bg-white/[0.08] p-1 rounded-full border border-white/14">
              <span className="pl-2.5 pr-1 flex items-center gap-1 text-[10px] font-medium text-slate-300/80">
                <Globe className="w-3 h-3" />
              </span>
              <div className="flex items-center gap-0.5 flex-1 justify-end">
                {(
                  [
                    { code: "fr", label: "FR" },
                    { code: "ar", label: "عربي" },
                    { code: "en", label: "EN" },
                    { code: "ru", label: "RU" },
                  ] as const
                ).map((langOpt) => (
                  <button
                    key={langOpt.code}
                    type="button"
                    onClick={() => onChangeLanguage(langOpt.code)}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition-all cursor-pointer ${
                      language === langOpt.code
                        ? "bg-white text-[#1E3557] shadow-xs font-bold"
                        : "text-slate-200/75 hover:text-white"
                    }`}
                  >
                    {langOpt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* User Profile Card */}
          {userName &&
            (collapsed ? (
              <button
                type="button"
                onClick={onOpenProfile}
                onMouseEnter={(e) =>
                  handleIconMouseEnter(e, `${userName} (${userRoleLabel})`)
                }
                className="relative w-10 h-10 rounded-full p-0.5 bg-white/20 border border-white/35 hover:scale-105 transition-transform cursor-pointer"
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-tr from-[#35588F] to-[#5D6B2D] flex items-center justify-center text-xs font-bold text-white">
                  {isCustomAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={effectiveAvatar!}
                      alt={userName}
                      className="w-full h-full object-cover"
                    />
                  ) : isPresetAvatar ? (
                    <span className="text-sm">{effectiveAvatar}</span>
                  ) : (
                    <span>{userInitials}</span>
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#1B2F50]" />
              </button>
            ) : (
              <div className="flex items-center gap-2.5 p-1.5 rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/16 transition-all">
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <div className="w-9 h-9 rounded-full overflow-hidden bg-gradient-to-tr from-[#35588F] to-[#5D6B2D] text-white flex items-center justify-center font-bold text-xs ring-2 ring-white/25 shadow-xs">
                      {isCustomAvatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={effectiveAvatar!}
                          alt={userName}
                          className="w-full h-full object-cover"
                        />
                      ) : isPresetAvatar ? (
                        <span className="text-base">{effectiveAvatar}</span>
                      ) : (
                        <span>{userInitials}</span>
                      )}
                    </div>
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#1F3457]" />
                  </div>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="text-xs font-semibold text-white truncate">
                      {userName}
                    </p>
                    <p className="text-[10.5px] text-slate-300/80 truncate mt-0.5">
                      {userEmail || userRoleLabel}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  title={t.signOut || "Déconnexion"}
                  className="p-2 rounded-xl text-slate-300/80 hover:text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
        </div>

        {/* Floating Glass Tooltip for Collapsed Capsule Mode (matches video 00:05–00:06) */}
        {collapsed && hoveredTooltip && !forceExpanded && (
          <div
            style={{ top: hoveredTooltip.top }}
            className={`hidden lg:flex items-center gap-2 -translate-y-1/2 px-3.5 py-1.5 rounded-full backdrop-blur-xl bg-[#1E3557]/92 text-white text-xs font-semibold border border-white/30 shadow-[0_10px_28px_rgba(15,23,42,0.38)] whitespace-nowrap pointer-events-none z-50 absolute ${
              dir === "rtl"
                ? "right-[calc(100%+14px)]"
                : "left-[calc(100%+14px)]"
            }`}
          >
            <span>{hoveredTooltip.label}</span>
            {hoveredTooltip.badge !== undefined && (
              <span className="px-1.5 py-0.2 rounded-full bg-white/18 text-[10px] font-mono">
                {hoveredTooltip.badge}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Floating Glassy Sidebar */}
      <aside
        className={`hidden lg:block sticky top-3 h-[calc(100vh-1.5rem)] shrink-0 z-40 ${
          dir === "rtl" ? "mr-3 ml-1" : "ml-3 mr-1"
        } my-3`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Slide-Over Glassy Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs animate-fade-in"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 p-3 h-full max-w-[90vw]">
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
}
