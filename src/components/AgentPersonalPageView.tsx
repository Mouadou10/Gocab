"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import {
  ChevronRight,
  Sparkles,
  TrendingUp,
  Award,
  Activity,
  PhoneCall,
  GraduationCap,
  Wallet,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import InteractiveAgentAvatar, { AvatarMood } from "./InteractiveAgentAvatar";
import type { SidebarTabType } from "./GlassySidebar";

interface AgentPersonalPageViewProps {
  onNavigateTab: (tab: SidebarTabType) => void;
  language?: "fr" | "ar" | "en" | "ru";
}

interface HeroStatItem {
  label: string;
  value: string;
  dotColor: string;
  progressPct: number;
}

interface KpiRowItem {
  title: string;
  subtitle: string;
  actualLabel: string;
  targetLabel: string;
  attainmentPct: number;
  weightPct?: number;
  sparkValues: number[];
}

function buildSmoothSvgPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function AgentPersonalPageView({
  onNavigateTab,
  language = "fr",
}: AgentPersonalPageViewProps) {
  const { data: session } = useSession() || {};
  const sessionEmail = (session?.user?.email || "").toLowerCase();
  const sessionName = session?.user?.name || "Agent GoCab";
  const sessionRole = (session?.user as any)?.role || "LEAD_ACQUISITION_JR";

  const isMouad =
    sessionEmail === "mouad.koudia@gocab.io" ||
    sessionName.trim().toLowerCase() === "mouad koudia";

  const [periodPreset, setPeriodPreset] = useState<"7D" | "MONTH" | "30D">(() =>
    new Date().getDate() <= 4 ? "30D" : "MONTH"
  );
  const [previewEmail, setPreviewEmail] = useState<string>("");
  const [kpiData, setKpiData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [bottomFilter, setBottomFilter] = useState<"KPIS" | "DAILY">("KPIS");

  useEffect(() => {
    if (!isMouad && previewEmail !== "") {
      setPreviewEmail("");
    }
  }, [isMouad, previewEmail]);

  const { startDate, endDate } = useMemo(() => {
    const now = new Date();
    const end = now.toISOString().split("T")[0];
    if (periodPreset === "7D") {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      return { startDate: s.toISOString().split("T")[0], endDate: end };
    }
    if (periodPreset === "30D") {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      return { startDate: s.toISOString().split("T")[0], endDate: end };
    }
    const firstOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    return { startDate: firstOfMonth, endDate: end };
  }, [periodPreset]);

  const activeUserObj = useMemo(() => {
    const usersList: any[] = kpiData?.users || [];
    if (isMouad && previewEmail) {
      const found = usersList.find(
        (u) => (u.email || "").toLowerCase() === previewEmail.toLowerCase()
      );
      if (found) return found;
    }
    const selfMatch = usersList.find(
      (u) =>
        (sessionEmail && (u.email || "").toLowerCase() === sessionEmail) ||
        (u.name || "").toLowerCase() === sessionName.toLowerCase()
    );
    return (
      selfMatch || {
        id: (session?.user as any)?.id || "",
        name: sessionName,
        email: sessionEmail,
        role: sessionRole,
      }
    );
  }, [kpiData?.users, isMouad, previewEmail, sessionEmail, sessionName, sessionRole, session?.user]);

  const fetchPersonalKpis = useCallback(async () => {
    const cacheKey = `gocab_personal_kpi_v2_${startDate}_${endDate}`;
    let hasHydratedCache = false;
    if (typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.agentProfiles) {
            setKpiData(parsed);
            setIsLoading(false);
            hasHydratedCache = true;
          }
        }
      } catch {}
    }

    if (!hasHydratedCache) {
      setIsLoading(true);
    }

    try {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(`/api/kpis/performance?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setKpiData(json);
        if (typeof window !== "undefined") {
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(json));
          } catch {}
        }
      }
    } catch (err) {
      console.error("Failed to fetch personal KPI analytics:", err);
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchPersonalKpis();
  }, [fetchPersonalKpis]);

  // Match agent's leaderboard entry
  const leaderboardEntry = useMemo(() => {
    const list: any[] = kpiData?.leaderboard || [];
    return (
      list.find(
        (item) =>
          (activeUserObj?.email &&
            (item.email || "").toLowerCase() ===
              activeUserObj.email.toLowerCase()) ||
          (item.name || "").toLowerCase() ===
            (activeUserObj?.name || "").toLowerCase()
      ) || null
    );
  }, [kpiData?.leaderboard, activeUserObj]);

  const agentRank = useMemo(() => {
    const list: any[] = kpiData?.leaderboard || [];
    const idx = list.findIndex(
      (item) =>
        (activeUserObj?.email &&
          (item.email || "").toLowerCase() ===
            activeUserObj.email.toLowerCase()) ||
        (item.name || "").toLowerCase() ===
          (activeUserObj?.name || "").toLowerCase()
    );
    return idx >= 0 ? idx + 1 : 1;
  }, [kpiData?.leaderboard, activeUserObj]);

  const effectiveRole = activeUserObj?.role || sessionRole;
  const effectiveName = activeUserObj?.name || sessionName;
  const effectiveEmail = activeUserObj?.email || sessionEmail;
  const firstName = effectiveName.split(" ")[0] || effectiveName;

  // Compute agent's primary workspace tab, 4 hero dock metrics, weighted KPI rows, and daily curve
  const profileMetrics = useMemo(() => {
    const nameLower = `${effectiveName} ${effectiveEmail}`.toLowerCase();
    const traffic = kpiData?.trafficAcquisitionTeam;
    const onboarding = kpiData?.onboardingSpecialistTeam;
    const fleet = kpiData?.fleetPerformanceTeam;
    const field = kpiData?.fieldSupervisorTeam;
    const timeline: any[] = kpiData?.dailyTimeline || [];

    // 0. Exact per-agent individual profile computed server-side (9 avatars)
    const personaKey = nameLower.includes("kaoutar")
      ? "kaoutar"
      : nameLower.includes("nour")
      ? "nour"
      : nameLower.includes("salma")
      ? "salma"
      : nameLower.includes("gsaib")
      ? "ayoub_gsaib"
      : nameLower.includes("aziz")
      ? "aziz"
      : nameLower.includes("mehdi")
      ? "mehdi"
      : nameLower.includes("hamza")
      ? "hamza"
      : nameLower.includes("ayoub") && nameLower.includes("rassid")
      ? "ayoub_rassid"
      : nameLower.includes("mouad")
      ? "mouad"
      : null;
    const serverProfile = personaKey ? kpiData?.agentProfiles?.[personaKey] : null;
    if (serverProfile) {
      const iconMap: Record<string, any> = {
        kaoutar: PhoneCall,
        nour: TrendingUp,
        salma: ShieldCheck,
        ayoub_gsaib: GraduationCap,
        aziz: Wallet,
        mehdi: Wallet,
        hamza: ShieldCheck,
        ayoub_rassid: ShieldCheck,
        mouad: Award,
      };
      const series: {
        date: string;
        actual: number;
        target: number;
        secondary: number;
        unit: string;
      }[] = Array.isArray(serverProfile.series)
        ? serverProfile.series.map((s: any) => ({
            date: String(s.date || ""),
            actual: Number(s.actual || 0),
            target: Number(s.target || 0),
            secondary: Number(s.secondary || 0),
            unit: String(s.unit || ""),
          }))
        : [];
      const details: KpiRowItem[] = Array.isArray(serverProfile.details)
        ? serverProfile.details.map((d: any) => ({
            title: String(d.title || ""),
            subtitle: String(d.subtitle || ""),
            actualLabel: String(d.actualLabel || ""),
            targetLabel: String(d.targetLabel || ""),
            attainmentPct: Number(d.attainmentPct || 0),
            weightPct: d.weightPct !== undefined ? Number(d.weightPct) : undefined,
            sparkValues: series.slice(-8).map((s) => s.actual),
          }))
        : [];
      return {
        departmentTag: serverProfile.departmentTag,
        actionTab: serverProfile.actionTab as SidebarTabType,
        actionLabel: serverProfile.actionLabel,
        attainmentPct: Number(serverProfile.attainmentPct || 0),
        bonusMAD: Number(serverProfile.bonusMAD || 0),
        emblemTitle: serverProfile.emblemTitle,
        emblemIcon: iconMap[personaKey as string] || Award,
        heroStats: (serverProfile.heroStats || []) as HeroStatItem[],
        series,
        details,
        rank: Number(serverProfile.rank || 0) || undefined,
      };
    }

    // 1. Acquisition (Nour, Kaoutar, Salma if LEAD_ACQUISITION_JR)
    if (
      effectiveRole === "LEAD_ACQUISITION_JR" ||
      effectiveRole === "BRAND_MANAGER" ||
      nameLower.includes("nour") ||
      nameLower.includes("kaoutar") ||
      (nameLower.includes("salma") && effectiveRole !== "FLEET_PERF_MANAGER")
    ) {
      const attainment =
        leaderboardEntry?.individualAttainmentPct ??
        traffic?.teamAttainmentPct ??
        75;
      const callsDone = traffic?.callsDone ?? 0;
      const callsTarget = traffic?.callsTarget || 1;
      const fixedDone = leaderboardEntry?.actual ?? traffic?.trainingFixed ?? 0;
      const fixedTarget = traffic?.trainingFixedTarget || 1;
      const convRate = traffic?.trainingFixedRate ?? 0;
      const attended = traffic?.attendedPersons ?? 0;

      const heroStats: HeroStatItem[] = [
        {
          label: "Appels Réalisés",
          value: String(callsDone),
          dotColor: "#6EA2F5",
          progressPct: Math.min(100, (callsDone / callsTarget) * 100),
        },
        {
          label: "Formations Fixées",
          value: String(fixedDone),
          dotColor: "#C8DF66",
          progressPct: Math.min(100, (fixedDone / fixedTarget) * 100),
        },
        {
          label: "Conversion",
          value: `${convRate}%`,
          dotColor: "#34D399",
          progressPct: Math.min(100, (convRate / 30) * 100),
        },
        {
          label: "Présents",
          value: String(attended),
          dotColor: "#F59E0B",
          progressPct: Math.min(100, (attended / Math.max(1, fixedDone)) * 100),
        },
      ];

      const series = timeline.map((d) => ({
        date: d.date,
        actual: Number(d.calls || 0),
        target: Number(d.targetCalls || 80),
        secondary: Number(d.trainings || 0),
        unit: "appels",
      }));

      const details: KpiRowItem[] = (traffic?.calculationDetails || []).map(
        (c: any, idx: number) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Acquisition`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: Number(c.rawAttainmentPct || 0),
          weightPct: c.weightPct,
          sparkValues: series
            .slice(-8)
            .map((s) => (idx === 1 ? s.secondary : s.actual)),
        })
      );

      return {
        departmentTag: "Prospection & Croissance",
        actionTab: "leads" as SidebarTabType,
        actionLabel: "Ouvrir mes Prospects",
        attainmentPct: Number(attainment),
        bonusMAD: leaderboardEntry?.bonusEarnedMAD ?? traffic?.bonusEarnedMAD ?? 0,
        emblemTitle: "Acquisition Pro",
        emblemIcon: PhoneCall,
        heroStats,
        series,
        details,
      };
    }

    // 2. Onboarding / Formation (Ayoub Gsaib)
    if (
      effectiveRole === "ONBOARDING_SPECIALIST" ||
      nameLower.includes("gsaib")
    ) {
      const attainment =
        onboarding?.teamAttainmentPct ?? leaderboardEntry?.attainmentPct ?? 78;
      const attended = onboarding?.attendedCount ?? 0;
      const attendedTarget = onboarding?.attendedTarget || 1;
      const preorders = onboarding?.preordersAssignedTotal ?? 0;
      const preordersTarget = onboarding?.preordersTarget || 1;
      const showup = onboarding?.showupRate ?? 0;
      const avgWait = onboarding?.avgDaysCarAvailable ?? 0;

      const heroStats: HeroStatItem[] = [
        {
          label: "Présents",
          value: String(attended),
          dotColor: "#6EA2F5",
          progressPct: Math.min(100, (attended / attendedTarget) * 100),
        },
        {
          label: "Affectations",
          value: String(preorders),
          dotColor: "#C8DF66",
          progressPct: Math.min(100, (preorders / preordersTarget) * 100),
        },
        {
          label: "Show-up",
          value: `${showup}%`,
          dotColor: "#34D399",
          progressPct: Math.min(100, (showup / 65) * 100),
        },
        {
          label: "Délai Véhicule",
          value: `${avgWait}j`,
          dotColor: "#F59E0B",
          progressPct: Math.max(15, Math.min(100, 100 - avgWait * 20)),
        },
      ];

      const series = timeline.map((d) => ({
        date: d.date,
        actual: Number(d.trainings || 0),
        target: Number(d.targetTrainings || 20),
        secondary: Number(d.calls || 0),
        unit: "formations",
      }));

      const details: KpiRowItem[] = (onboarding?.calculationDetails || []).map(
        (c: any) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Formation & KYC`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: Number(c.rawAttainmentPct || 0),
          weightPct: c.weightPct,
          sparkValues: series.slice(-8).map((s) => s.actual),
        })
      );

      return {
        departmentTag: "Formation & Onboarding KYC",
        actionTab: "training" as SidebarTabType,
        actionLabel: "Ouvrir la Formation",
        attainmentPct: Number(attainment),
        bonusMAD: onboarding?.bonusEarnedMAD ?? 0,
        emblemTitle: "Coach Onboarding",
        emblemIcon: GraduationCap,
        heroStats,
        series,
        details,
      };
    }

    // 3. Fleet Performance (Mohamed Aziz, Mehdi Elyattouti, Salma)
    if (
      effectiveRole === "FLEET_PERF_MANAGER" ||
      nameLower.includes("aziz") ||
      nameLower.includes("mehdi") ||
      nameLower.includes("salma")
    ) {
      const portfolio = nameLower.includes("mehdi")
        ? fleet?.managers?.mehdi
        : nameLower.includes("aziz")
        ? fleet?.managers?.aziz
        : fleet?.managers?.all || fleet;

      const attainment =
        portfolio?.teamAttainmentPct ??
        fleet?.teamAttainmentPct ??
        leaderboardEntry?.attainmentPct ??
        76;
      const cashRate =
        portfolio?.collectionRecoveryRate ?? fleet?.collectionRecoveryRate ?? 0;
      const collectedMAD =
        portfolio?.totalEveningCollectedMAD ??
        fleet?.totalEveningCollectedMAD ??
        0;
      const carsCount = portfolio?.vehiclesCount ?? 50;
      const maintDays = fleet?.avgDaysInMaintenance ?? 0;

      const heroStats: HeroStatItem[] = [
        {
          label: "Recouvrement",
          value: `${cashRate}%`,
          dotColor: "#C8DF66",
          progressPct: Math.min(100, (cashRate / 60) * 100),
        },
        {
          label: "Encaissé",
          value: `${Math.round(collectedMAD / 1000)}k DH`,
          dotColor: "#34D399",
          progressPct: Math.min(100, cashRate),
        },
        {
          label: "Portefeuille",
          value: `${carsCount} véh.`,
          dotColor: "#6EA2F5",
          progressPct: 100,
        },
        {
          label: "Arrêt Garage",
          value: `${maintDays}j`,
          dotColor: "#F59E0B",
          progressPct: Math.max(20, Math.min(100, 100 - maintDays * 8)),
        },
      ];

      const series = timeline.map((d) => ({
        date: d.date,
        actual: Math.round(Number(d.collectedMAD || 0) / 100),
        target: 150,
        secondary: Number(d.tasksDone || 0),
        unit: "×100 DH",
      }));

      const rawDetails =
        portfolio?.calculationDetails || fleet?.calculationDetails || [];
      const details: KpiRowItem[] = rawDetails.map((c: any) => ({
        title: c.kpi,
        subtitle: `Pondération ${c.weightPct}% · Performance Flotte`,
        actualLabel: c.actual,
        targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
        attainmentPct: Number(c.rawAttainmentPct || 0),
        weightPct: c.weightPct,
        sparkValues: series.slice(-8).map((s) => s.actual),
      }));

      return {
        departmentTag: "Performance Flotte & Recouvrement",
        actionTab: "performance" as SidebarTabType,
        actionLabel: "Ouvrir Encaissements",
        attainmentPct: Number(attainment),
        bonusMAD:
          portfolio?.bonusEarnedMAD ??
          fleet?.bonusEarnedMAD ??
          leaderboardEntry?.bonusEarnedMAD ??
          0,
        emblemTitle: "Fleet Portfolio",
        emblemIcon: Wallet,
        heroStats,
        series,
        details,
      };
    }

    // 4. Field Supervisors (Hamza Rassid, Ayoub Rassid)
    if (
      effectiveRole === "FIELD_SUPERVISOR" ||
      nameLower.includes("hamza") ||
      nameLower.includes("rassid")
    ) {
      const attainment =
        field?.teamAttainmentPct ?? leaderboardEntry?.attainmentPct ?? 82;
      const missionsDone = field?.missionsCompletedCount ?? 0;
      const avgHours = field?.avgHoursMissionCompletion ?? 0;
      const ticketRate = field?.ticketResolutionRate ?? 0;
      const attestRate = field?.attestationOnTimeRate ?? 0;

      const heroStats: HeroStatItem[] = [
        {
          label: "Missions Finies",
          value: String(missionsDone),
          dotColor: "#C8DF66",
          progressPct: Math.min(100, Math.max(25, missionsDone * 10)),
        },
        {
          label: "Délai Moyen",
          value: `${avgHours}h`,
          dotColor: "#6EA2F5",
          progressPct: Math.max(20, Math.min(100, (3 / Math.max(0.5, avgHours)) * 100)),
        },
        {
          label: "Tickets Résolus",
          value: `${ticketRate}%`,
          dotColor: "#34D399",
          progressPct: Math.min(100, ticketRate),
        },
        {
          label: "Attestations",
          value: `${attestRate}%`,
          dotColor: "#F59E0B",
          progressPct: Math.min(100, attestRate),
        },
      ];

      const series = timeline.map((d) => ({
        date: d.date,
        actual: Number(d.tasksDone || 0),
        target: 3,
        secondary: Number(d.trainings || 0),
        unit: "missions",
      }));

      const details: KpiRowItem[] = (field?.calculationDetails || []).map(
        (c: any) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Opérations Terrain`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: Number(c.rawAttainmentPct || 0),
          weightPct: c.weightPct,
          sparkValues: series.slice(-8).map((s) => s.actual),
        })
      );

      return {
        departmentTag: "Supervision & Interventions Terrain",
        actionTab: "field" as SidebarTabType,
        actionLabel: "Ouvrir Terrain",
        attainmentPct: Number(attainment),
        bonusMAD: field?.bonusEarnedMAD ?? 0,
        emblemTitle: "Unité Terrain",
        emblemIcon: ShieldCheck,
        heroStats,
        series,
        details,
      };
    }

    // 5. Executive / Ops Manager (Mouad Koudia, Admin)
    const execAttainment = Math.round(
      ((traffic?.teamAttainmentPct || 85) +
        (onboarding?.teamAttainmentPct || 85) +
        (fleet?.teamAttainmentPct || 85) +
        (field?.teamAttainmentPct || 85)) /
        4
    );
    const totalCollected = fleet?.totalEveningCollectedMAD ?? 0;
    const totalCalls = traffic?.callsDone ?? 0;
    const totalAssigned = onboarding?.preordersAssignedTotal ?? 0;
    const resolutionRate = field?.ticketResolutionRate ?? 95;

    const heroStats: HeroStatItem[] = [
      {
        label: "Appels Équipe",
        value: String(totalCalls),
        dotColor: "#6EA2F5",
        progressPct: Math.min(100, traffic?.callsAttainmentPct || 80),
      },
      {
        label: "Affectations",
        value: String(totalAssigned),
        dotColor: "#C8DF66",
        progressPct: Math.min(100, onboarding?.preordersAttainmentPct || 80),
      },
      {
        label: "Encaissements",
        value: `${Math.round(totalCollected / 1000)}k DH`,
        dotColor: "#34D399",
        progressPct: Math.min(100, fleet?.collectionAttainmentPct || 80),
      },
      {
        label: "SAV Résolu",
        value: `${resolutionRate}%`,
        dotColor: "#F59E0B",
        progressPct: Math.min(100, resolutionRate),
      },
    ];

    const series = timeline.map((d) => ({
      date: d.date,
      actual: Number(d.calls || 0),
      target: Number(d.targetCalls || 80),
      secondary: Math.round(Number(d.collectedMAD || 0) / 1000),
      unit: "appels",
    }));

    const details: KpiRowItem[] = [
      {
        title: "Acquisition & Prospection (Nour, Kaoutar, Salma)",
        subtitle: "Pôle Croissance · Objectif Appels & Formations",
        actualLabel: `${traffic?.trainingFixed ?? 0} fixées`,
        targetLabel: `Score Équipe : ${traffic?.teamAttainmentPct ?? 0}%`,
        attainmentPct: Number(traffic?.teamAttainmentPct || 0),
        sparkValues: series.slice(-8).map((s) => s.actual),
      },
      {
        title: "Formation & Onboarding KYC (Ayoub Gsaib)",
        subtitle: "Pôle Conversion · Show-up & Véhicules Affectés",
        actualLabel: `${onboarding?.preordersAssignedTotal ?? 0} affectés`,
        targetLabel: `Score Équipe : ${onboarding?.teamAttainmentPct ?? 0}%`,
        attainmentPct: Number(onboarding?.teamAttainmentPct || 0),
        sparkValues: timeline.slice(-8).map((d) => Number(d.trainings || 0)),
      },
      {
        title: "Performance Flotte & Cash (Aziz & Mehdi)",
        subtitle: "Pôle Recouvrement · Encaissements Journaliers",
        actualLabel: `${fleet?.collectionRecoveryRate ?? 0}% cash`,
        targetLabel: `Score Équipe : ${fleet?.teamAttainmentPct ?? 0}%`,
        attainmentPct: Number(fleet?.teamAttainmentPct || 0),
        sparkValues: timeline
          .slice(-8)
          .map((d) => Math.round(Number(d.collectedMAD || 0) / 1000)),
      },
      {
        title: "Supervision Terrain (Hamza & Ayoub Rassid)",
        subtitle: "Pôle Opérations · Missions, Attestations & SAV",
        actualLabel: `${field?.ticketResolutionRate ?? 0}% résolus`,
        targetLabel: `Score Équipe : ${field?.teamAttainmentPct ?? 0}%`,
        attainmentPct: Number(field?.teamAttainmentPct || 0),
        sparkValues: timeline.slice(-8).map((d) => Number(d.tasksDone || 0)),
      },
    ];

    return {
      departmentTag: "Direction Générale des Opérations",
      actionTab: "dashboard" as SidebarTabType,
      actionLabel: "Vue Exécutive Globale",
      attainmentPct: execAttainment,
      bonusMAD: 1000,
      emblemTitle: "Direction Ops",
      emblemIcon: Award,
      heroStats,
      series,
      details,
    };
  }, [effectiveRole, effectiveName, effectiveEmail, kpiData, leaderboardEntry]);

  // Derive live Avatar Facial Expression from KPI Attainment %
  const avatarMood: AvatarMood = useMemo(() => {
    const pct = profileMetrics.attainmentPct;
    if (pct >= 85) return "thriving";
    if (pct >= 60) return "good";
    if (pct >= 35) return "concerned";
    return "stressed";
  }, [profileMetrics.attainmentPct]);

  const moodMessage = useMemo(() => {
    if (avatarMood === "thriving") {
      return "Performance exceptionnelle — vos objectifs sont largement maîtrisés !";
    }
    if (avatarMood === "good") {
      return "Bon rythme opérationnel — continuez pour décrocher 100% de la prime.";
    }
    if (avatarMood === "concerned") {
      return "Attention — accélérez la cadence aujourd'hui pour remonter vers la cible.";
    }
    return "Alerte performance — écart important avec l'objectif, action immédiate requise.";
  }, [avatarMood]);

  // Build SVG Dual Spline Chart Coordinates (Top-Right Card)
  const chartGeometry = useMemo(() => {
    const raw = profileMetrics.series.slice(-10);
    if (raw.length === 0) return null;
    const width = 420;
    const height = 148;
    const padX = 24;
    const padY = 22;
    const maxVal = Math.max(
      10,
      ...raw.map((r) => Math.max(r.actual, r.target))
    );

    const actualPts = raw.map((r, i) => ({
      x:
        raw.length === 1
          ? width / 2
          : padX + (i / (raw.length - 1)) * (width - padX * 2),
      y: height - padY - (r.actual / maxVal) * (height - padY * 2),
      raw: r,
    }));

    const targetPts = raw.map((r, i) => ({
      x:
        raw.length === 1
          ? width / 2
          : padX + (i / (raw.length - 1)) * (width - padX * 2),
      y: height - padY - (r.target / maxVal) * (height - padY * 2),
    }));

    const activeIdx =
      hoveredDayIdx !== null && hoveredDayIdx < actualPts.length
        ? hoveredDayIdx
        : actualPts.length - 1;

    return {
      width,
      height,
      maxVal,
      actualPts,
      targetPts,
      actualPath: buildSmoothSvgPath(actualPts),
      targetPath: buildSmoothSvgPath(targetPts),
      activeIdx,
      activePt: actualPts[activeIdx],
    };
  }, [profileMetrics.series, hoveredDayIdx]);

  const EmblemIcon = profileMetrics.emblemIcon;

  // Roster exclusively for Mouad's preview switcher
  const teamRoster = [
    { label: "Nour", email: "nour.abouri@gocab.io" },
    { label: "Kaoutar", email: "kaoutar.ouardi@gocab.io" },
    { label: "Salma", email: "salma.abouri@gocab.io" },
    { label: "Ayoub Gsaib", email: "ayoub.gsaib@gocab.io" },
    { label: "Mohamed Aziz", email: "mohamed.aziz@gocab.io" },
    { label: "Mehdi", email: "mehdi.elyattouti@gocab.io" },
    { label: "Hamza", email: "hamza.rassid@gocab.io" },
    { label: "Ayoub Rassid", email: "ayoub.rassid@gocab.io" },
  ];

  return (
    <div className="rounded-[32px] bg-gradient-to-br from-[#1E2028] via-[#252832] to-[#1A1D24] text-white p-5 sm:p-7 shadow-[0_28px_70px_-15px_rgba(15,23,42,0.55)] border border-white/10">
      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-7">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {language === "fr"
                ? `Espace Performance · ${firstName}`
                : `Performance Studio · ${firstName}`}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-[#C8DF66] border border-white/15">
              Live KPI
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {moodMessage}
          </p>
        </div>

        {/* Right Controls: Period Slicer + Mouad-only Agent Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isMouad && (
            <select
              value={previewEmail}
              onChange={(e) => setPreviewEmail(e.target.value)}
              style={{ color: "#ffffff", backgroundColor: "#2C303C" }}
              className="px-3.5 py-2 rounded-full text-xs font-semibold bg-[#2C303C] text-white border border-white/15 focus:outline-none focus:border-[#C8DF66] cursor-pointer"
              title="Aperçu de l'espace personnel d'un membre de l'équipe"
            >
              <option value="">👤 Mon Espace ({sessionName})</option>
              {teamRoster.map((member) => (
                <option key={member.email} value={member.email}>
                  👁️ Voir : {member.label}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex items-center bg-white/[0.06] p-1 rounded-full border border-white/10">
            {(
              [
                { id: "7D", label: "7 Jours" },
                { id: "MONTH", label: "Ce Mois" },
                { id: "30D", label: "30 Jours" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodPreset(p.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  periodPreset === p.id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchPersonalKpis}
            className="p-2 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Actualiser mes KPIs"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoading ? "animate-spin text-[#C8DF66]" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Main Bento Grid (Mirrors the Channel Analytics Layout) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* ─── 1. HERO CHARACTER & GLASS KPI DOCK CARD (7 COLS) ─── */}
        <div
          style={{
            backgroundImage: [
              "radial-gradient(90% 80% at 72% 38%, rgba(53, 88, 143, 0.36) 0%, rgba(93, 107, 45, 0.22) 48%, transparent 80%)",
              "linear-gradient(145deg, rgba(52, 56, 68, 0.88) 0%, rgba(36, 39, 49, 0.94) 100%)",
            ].join(", "),
          }}
          className="xl:col-span-7 relative rounded-[28px] border border-white/12 p-6 sm:p-8 flex flex-col justify-between min-h-[385px] overflow-visible"
        >
          {/* Top-Left Editorial Copy + CTA */}
          <div className="relative z-20 max-w-[270px] sm:max-w-[300px] space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300/90">
              <Sparkles className="w-3.5 h-3.5 text-[#C8DF66]" />
              <span>{profileMetrics.departmentTag}</span>
            </span>

            <h2 className="text-3xl sm:text-[38px] font-bold tracking-tight leading-[1.08] text-white">
              Pilotez Vos
              <br />
              Performances
            </h2>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onNavigateTab(profileMetrics.actionTab)}
                className="px-6 py-3 rounded-full bg-white hover:bg-slate-100 text-slate-950 font-bold text-xs sm:text-sm shadow-[0_10px_25px_rgba(0,0,0,0.28)] hover:scale-[1.02] active:scale-[0.99] transition-all cursor-pointer"
              >
                {profileMetrics.actionLabel}
              </button>
            </div>
          </div>

          {/* Interactive Mouse-Tracking Character Avatar (Pop-out Right/Center) */}
          <div className="relative sm:absolute sm:right-3 sm:-top-7 sm:bottom-[72px] sm:w-[325px] z-10 flex items-end justify-center mt-2 sm:mt-0">
            <InteractiveAgentAvatar
              agentName={effectiveName}
              agentEmail={effectiveEmail}
              role={effectiveRole}
              mood={avatarMood}
              attainmentPct={profileMetrics.attainmentPct}
            />
          </div>

          {/* Overlapping Frosted Glass Bottom Metrics Strip (Exact match to 76k / 1.5m / $3,6k / 47 / >) */}
          <div className="relative z-30 mt-4 sm:mt-14 rounded-2xl bg-white/[0.10] backdrop-blur-xl border border-white/20 px-4 sm:px-6 py-4 shadow-[0_16px_36px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.28)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 flex-1">
              {profileMetrics.heroStats.map((stat) => (
                <div key={stat.label} className="space-y-1.5 min-w-0">
                  <div className="text-xl sm:text-[26px] font-bold tracking-tight text-white font-mono leading-none truncate">
                    {stat.value}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-200/85 truncate">
                    <span
                      style={{ backgroundColor: stat.dotColor }}
                      className="w-2 h-2 rounded-full shrink-0 shadow-xs"
                    />
                    <span className="truncate">{stat.label}</span>
                  </div>
                  <div className="h-[2.5px] w-full bg-white/15 rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${Math.max(8, Math.min(100, stat.progressPct))}%`,
                        backgroundColor: stat.dotColor,
                      }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab("kpi-dashboard")}
              title="Voir l'analyse complète KPI Analytics"
              className="w-9 h-9 rounded-full bg-black/80 hover:bg-black text-white flex items-center justify-center shrink-0 border border-white/15 transition-transform hover:scale-105 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ─── RIGHT COLUMN STACK (5 COLS): PROGRESS OVER TIME + BONUS SHOWCASE ─── */}
        <div className="xl:col-span-5 flex flex-col gap-5">
          {/* 2. TOP-RIGHT CARD: PROGRESS OVER TIME SPLINE CHART */}
          <div className="rounded-[28px] bg-[#2A2E39]/90 border border-white/10 p-6 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-[15px] font-semibold text-white">
                  Progression dans le temps
                </h3>
                <span className="w-2 h-2 rounded-full bg-[#C8DF66] animate-pulse" />
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#C8DF66]" /> Réalisé
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-slate-400" /> Cible
                </span>
              </div>
            </div>

            {chartGeometry ? (
              <div className="relative pt-2">
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="w-full h-[150px] overflow-visible"
                >
                  <defs>
                    <linearGradient id="spotlightPill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(255,255,255,0.18)" />
                      <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Subtle Grid Guides */}
                  {[0.25, 0.6, 0.9].map((ratio, idx) => (
                    <line
                      key={idx}
                      x1="20"
                      x2={chartGeometry.width - 16}
                      y1={chartGeometry.height * ratio}
                      y2={chartGeometry.height * ratio}
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 5"
                    />
                  ))}

                  {/* Vertical Spotlight Column on Active/Hovered Day (matches reference photo!) */}
                  {chartGeometry.activePt && (
                    <g>
                      <rect
                        x={chartGeometry.activePt.x - 16}
                        y={Math.max(8, chartGeometry.activePt.y - 6)}
                        width="32"
                        height={
                          chartGeometry.height -
                          16 -
                          Math.max(8, chartGeometry.activePt.y - 6)
                        }
                        rx="16"
                        fill="url(#spotlightPill)"
                      />
                      {/* Floating Black Value Badge above Spotlight */}
                      <rect
                        x={chartGeometry.activePt.x - 22}
                        y={Math.max(0, chartGeometry.activePt.y - 30)}
                        width="44"
                        height="20"
                        rx="10"
                        fill="#090B10"
                        stroke="rgba(255,255,255,0.2)"
                      />
                      <text
                        x={chartGeometry.activePt.x}
                        y={Math.max(0, chartGeometry.activePt.y - 30) + 13.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="10.5"
                        fontWeight="700"
                      >
                        {chartGeometry.activePt.raw.actual}
                      </text>
                    </g>
                  )}

                  {/* Target Curve (Subtle Silver) */}
                  <path
                    d={chartGeometry.targetPath}
                    fill="none"
                    stroke="rgba(226,232,240,0.42)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {/* Actual Curve (Luminous GoCab Lime-Olive) */}
                  <path
                    d={chartGeometry.actualPath}
                    fill="none"
                    stroke="#C8DF66"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />

                  {/* Interactive Hover Targets */}
                  {chartGeometry.actualPts.map((pt, idx) => (
                    <g
                      key={pt.raw.date}
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === chartGeometry.activeIdx ? 5 : 3}
                        fill={
                          idx === chartGeometry.activeIdx ? "#C8DF66" : "#2A2E39"
                        }
                        stroke="#C8DF66"
                        strokeWidth="2"
                      />
                      <rect
                        x={pt.x - 16}
                        y="0"
                        width="32"
                        height={chartGeometry.height}
                        fill="transparent"
                      />
                    </g>
                  ))}
                </svg>

                {/* X-Axis Date Labels */}
                <div className="flex items-center justify-between text-[10.5px] text-slate-400 px-2 mt-1">
                  {chartGeometry.actualPts
                    .filter(
                      (_, i, arr) =>
                        i === 0 ||
                        i === Math.floor(arr.length / 3) ||
                        i === Math.floor((arr.length * 2) / 3) ||
                        i === arr.length - 1
                    )
                    .map((pt) => (
                      <span key={pt.raw.date}>
                        {new Date(pt.raw.date + "T12:00:00").toLocaleDateString(
                          "fr-FR",
                          { day: "2-digit", month: "short" }
                        )}
                      </span>
                    ))}
                </div>
              </div>
            ) : (
              <div className="h-[150px] flex items-center justify-center text-xs text-slate-400">
                Chargement de l&apos;historique...
              </div>
            )}
          </div>

          {/* 3. MIDDLE-RIGHT CARD: BONUS & SCORE SHOWCASE (Matches "$ 586 + Synthetics backpack" card) */}
          <div className="rounded-[28px] bg-[#2A2E39]/90 border border-white/10 p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-6 space-y-2.5 pl-1">
              <p className="text-xs font-medium text-slate-300">
                Prime & Score Période
              </p>

              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#C8DF66]" />
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-white">
                  {Math.round(profileMetrics.attainmentPct)}% atteint
                </span>
              </div>

              <div className="text-3xl sm:text-[34px] font-bold tracking-tight text-[#C8DF66] font-mono leading-none pt-0.5">
                {profileMetrics.bonusMAD} DH
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
                <span className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center text-xs">
                  🏆
                </span>
                <span>Prime mensuelle estimée (sur 1 000 DH)</span>
              </div>
            </div>

            {/* Right Inset Showcase Card */}
            <div className="sm:col-span-6 rounded-2xl bg-gradient-to-br from-[#373C4A] to-[#232732] border border-white/12 p-4 flex flex-col items-center justify-center text-center min-h-[148px] shadow-inner">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#35588F] to-[#5D6B2D] flex items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.35)] border border-white/25 mb-2.5">
                <EmblemIcon className="w-7 h-7 text-white" />
              </div>
              <p className="text-xs font-bold text-white">
                {profileMetrics.emblemTitle}
              </p>
              <p className="text-[11px] text-slate-300/80 mt-0.5">
                Rang Équipe #{(profileMetrics as any).rank ?? agentRank} / 9 ·{" "}
                {avatarMood === "thriving"
                  ? "Excellent 🔥"
                  : avatarMood === "good"
                  ? "Solide ✅"
                  : avatarMood === "concerned"
                  ? "En effort ⚡"
                  : "En alerte 🚨"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 4. BOTTOM FULL-WIDTH BENTO CARD: DETAILED KPIS & DAILY PROGRESSION ─── */}
      <div className="mt-5 rounded-[28px] bg-[#2A2E39]/90 border border-white/10 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-base font-semibold text-white">
              {bottomFilter === "KPIS"
                ? "Vos Indicateurs de Performance (KPIs Pondérés)"
                : "Historique Journalier sur la Période"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Suivi détaillé du réalisé face aux objectifs GoCab ({startDate} →{" "}
              {endDate})
            </p>
          </div>

          <select
            value={bottomFilter}
            onChange={(e) =>
              setBottomFilter(e.target.value as "KPIS" | "DAILY")
            }
            style={{ color: "#ffffff", backgroundColor: "#363B48" }}
            className="px-4 py-2 rounded-2xl text-xs font-semibold bg-[#363B48] text-white border border-white/12 focus:outline-none cursor-pointer"
          >
            <option value="KPIS">Vue par KPI Pondéré</option>
            <option value="DAILY">Progression Jour par Jour</option>
          </select>
        </div>

        {bottomFilter === "KPIS" ? (
          <div className="divide-y divide-white/[0.07] mt-2">
            {profileMetrics.details.map((row, idx) => {
              const maxSpark = Math.max(1, ...row.sparkValues);
              const sparkPts = row.sparkValues.map((v, i) => ({
                x:
                  row.sparkValues.length <= 1
                    ? 45
                    : (i / (row.sparkValues.length - 1)) * 90,
                y: 26 - (v / maxSpark) * 20,
              }));
              const sparkPath = buildSmoothSvgPath(sparkPts);
              const isHealthy = row.attainmentPct >= 80;

              return (
                <div
                  key={idx}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/[0.03] px-3 rounded-2xl transition-colors"
                >
                  {/* Left Thumbnail + Title */}
                  <div className="flex items-center gap-3.5 min-w-0 md:w-[38%]">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#35588F]/50 to-[#5D6B2D]/50 border border-white/15 flex items-center justify-center shrink-0">
                      <Activity className="w-5 h-5 text-[#C8DF66]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {row.title}
                      </p>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {row.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Middle Metric 1: Actual */}
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 md:w-[20%]">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                    <span>{row.actualLabel}</span>
                  </div>

                  {/* Middle Metric 2: Target & Attainment */}
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 md:w-[24%]">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isHealthy ? "bg-emerald-400" : "bg-rose-400"
                      }`}
                    />
                    <span>{row.targetLabel}</span>
                  </div>

                  {/* Right Mini Sparkline */}
                  <div className="md:w-[14%] flex items-center justify-end">
                    <svg
                      viewBox="0 0 92 30"
                      className="w-24 h-7 overflow-visible"
                    >
                      <path
                        d={sparkPath}
                        fill="none"
                        stroke={isHealthy ? "#C8DF66" : "#F59E0B"}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07] mt-2 max-h-[320px] overflow-y-auto glass-scrollbar">
            {[...profileMetrics.series]
              .reverse()
              .slice(0, 14)
              .map((day) => {
                const ratio =
                  day.target > 0
                    ? Math.round((day.actual / day.target) * 100)
                    : 100;
                return (
                  <div
                    key={day.date}
                    className="py-3.5 px-3 flex items-center justify-between gap-4 hover:bg-white/[0.03] rounded-xl"
                  >
                    <div className="text-xs font-semibold text-white">
                      {new Date(day.date + "T12:00:00").toLocaleDateString(
                        "fr-FR",
                        {
                          weekday: "short",
                          day: "2-digit",
                          month: "long",
                        }
                      )}
                    </div>
                    <div className="text-xs text-slate-300 font-mono">
                      Réalisé :{" "}
                      <strong className="text-[#C8DF66]">
                        {day.actual} {day.unit}
                      </strong>
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      Cible : {day.target} {day.unit}
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                        ratio >= 85
                          ? "bg-emerald-500/20 text-emerald-300"
                          : ratio >= 50
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {ratio}%
                    </span>
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
