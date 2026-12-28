import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSyncState } from "@/lib/sync";
import { getMoroccanWorkingDays, getWorkingDaysInFullMonth } from "@/lib/moroccoCalendar";
import { getTargetsForRange, parseTargetHistory, getTargetForDate } from "@/lib/target-history";
import { resolveVehicleFleetManager } from "@/lib/fleet-managers";
import { computeWeeklyCollectionMetrics, toUtcDateKey } from "@/lib/collection-logic";

export const dynamic = "force-dynamic";

const gKpiCache = globalThis as unknown as {
  __kpiPerfResponseCache?: Map<
    string,
    { payload: any; syncUpdatedAt: number; expiresAt: number }
  >;
};

interface DepartmentTargets {
  target_daily_calls: number;
  target_daily_training_fixed: number;
  target_weekly_leads: number;
  target_daily_preorders: number;
  target_daily_attended: number;
  target_training_showup_rate: number;
  target_kyc_completion_rate: number;
  target_lead_conversion_rate: number;
  target_preorder_conversion_rate: number;
  target_active_fleet_rate: number;
  target_max_downtime_days: number;
  target_weekly_churn_limit: number;
  target_monthly_churn_rate: number;
  target_max_waived_days: number;
  target_monthly_inspection_rate: number;
  target_gps_connectivity_rate: number;
  target_asset_recovery_rate: number;
  target_sla_resolution_rate: number;
  target_max_open_tickets: number;
  target_min_collection_rate: number;
  target_collection_rate: number;
  target_max_vidange_hours: number;
  target_max_field_mission_hours: number;
  target_max_missing_docs_days: number;
  target_weekly_revenue_mad: number;
  target_daily_tasks: number;
  target_fleet_uptime: number;
  target_ticket_resolution_rate: number;
  target_avg_available_days: number;
  monthly_bonus_amount_mad: number;

  // 🎯 Dynamic Objective Weights (%)
  weight_traffic_calls: number;
  weight_traffic_training: number;
  weight_traffic_conversion: number;

  weight_onboarding_attended: number;
  weight_onboarding_preorders: number;
  weight_onboarding_velocity: number;

  weight_fleet_cash: number;
  weight_fleet_churn: number;
  weight_fleet_maintenance: number;
  weight_fleet_vidange: number;
  weight_fleet_mission: number;

  weight_field_mission: number;
  weight_field_attestation: number;
  weight_field_tickets: number;
  weight_field_missing_docs: number;
}

const DEFAULT_TARGETS: DepartmentTargets = {
  target_daily_calls: 50,
  target_daily_training_fixed: 15, // 30% of calls
  target_weekly_leads: 100,
  target_daily_preorders: 2, // 30% of attended (15% of training fixed)
  target_daily_attended: 8, // 50% of training fixed
  target_training_showup_rate: 50, // 50% show-up rate
  target_kyc_completion_rate: 25,
  target_lead_conversion_rate: 30, // 30% conversion rate
  target_preorder_conversion_rate: 30, // 30% of presence rate
  target_active_fleet_rate: 85,
  target_max_downtime_days: 10, // AVG of cars staying in maintenance <= 10 days
  target_weekly_churn_limit: 2,
  target_monthly_churn_rate: 20, // Monthly churn rate <= 20% of total fleet drivers
  target_max_waived_days: 10,
  target_monthly_inspection_rate: 90,
  target_gps_connectivity_rate: 100,
  target_asset_recovery_rate: 100,
  target_sla_resolution_rate: 95,
  target_max_open_tickets: 5,
  target_min_collection_rate: 50, // 50%-60% of daily collection amount by end of day
  target_collection_rate: 60,
  target_max_vidange_hours: 1.0, // Timing to deal with Vidange/AdBleu AVG <= 1H
  target_max_field_mission_hours: 3.0, // Timing to execute field mission AVG <= 3H
  target_max_missing_docs_days: 3.0, // AVG number of days car can stay as missing documents <= 3 days
  target_weekly_revenue_mad: 50000,
  target_daily_tasks: 10,
  target_fleet_uptime: 95,
  target_ticket_resolution_rate: 95, // % of tickets resolved >= 95%
  target_avg_available_days: 1.0,
  monthly_bonus_amount_mad: 1000,

  // Weights defaults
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

  weight_field_mission: 25,
  weight_field_attestation: 25,
  weight_field_tickets: 25,
  weight_field_missing_docs: 25,
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");
    const userId = searchParams.get("userId");
    const role = searchParams.get("role");
    const hubCity = searchParams.get("hubCity");

    const now = new Date();

    // Default to current month or last 7 days
    const startDate = startDateParam
      ? new Date(`${startDateParam}T00:00:00.000Z`)
      : new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0));

    const endDate = endDateParam
      ? new Date(`${endDateParam}T23:59:59.999Z`)
      : new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999));

    const syncState = await getSyncState();
    const cacheKey = `${startDate.toISOString()}|${endDate.toISOString()}|${hubCity || "ALL"}|${role || ""}|${userId || "ALL"}`;
    if (!gKpiCache.__kpiPerfResponseCache) {
      gKpiCache.__kpiPerfResponseCache = new Map();
    }
    const cachedKpi = gKpiCache.__kpiPerfResponseCache.get(cacheKey);
    if (
      cachedKpi &&
      cachedKpi.syncUpdatedAt === syncState.updatedAt &&
      cachedKpi.expiresAt > Date.now()
    ) {
      return NextResponse.json(cachedKpi.payload, {
        headers: {
          "Cache-Control": "private, max-age=10, stale-while-revalidate=30",
        },
      });
    }

    // Moroccan business calendar calculation (Mon-Fri, excluding statutory holidays)
    const moroccanDaysInfo = getMoroccanWorkingDays(startDate, endDate);
    const workingDays = moroccanDaysInfo.workingDays;
    const fullMonthInfo = getWorkingDaysInFullMonth(endDate.getFullYear(), endDate.getMonth());
    const workingDaysInMonth = fullMonthInfo.workingDays;

    // 1. Fetch system targets from Weekly Department Goals & Thresholds and Target History
    let targets = { ...DEFAULT_TARGETS };
    let targetHistorySetting: any = null;
    try {
      const [setting, historySetting] = await Promise.all([
        prisma.setting.findUnique({
          where: { key: "department_weekly_targets" },
        }),
        prisma.setting.findUnique({
          where: { key: "department_target_history" },
        }),
      ]);
      targetHistorySetting = historySetting;
      if (setting?.value) {
        const parsed = JSON.parse(setting.value);
        const isNum = (v: any) =>
          v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v));
        const calls = isNum(parsed.target_daily_calls)
          ? Number(parsed.target_daily_calls)
          : DEFAULT_TARGETS.target_daily_calls;
        const fixed = isNum(parsed.target_daily_training_fixed)
          ? Number(parsed.target_daily_training_fixed)
          : Math.round(calls * 0.30);
        const wFieldMission = isNum(parsed.weight_field_mission)
          ? Number(parsed.weight_field_mission)
          : DEFAULT_TARGETS.weight_field_mission;
        const wFieldAttestation = isNum(parsed.weight_field_attestation)
          ? Number(parsed.weight_field_attestation)
          : DEFAULT_TARGETS.weight_field_attestation;
        const wFieldTickets = isNum(parsed.weight_field_tickets)
          ? Number(parsed.weight_field_tickets)
          : DEFAULT_TARGETS.weight_field_tickets;
        const fieldThreeSum = wFieldMission + wFieldAttestation + wFieldTickets;
        const wFieldMissingDocs = isNum(parsed.weight_field_missing_docs)
          ? Number(parsed.weight_field_missing_docs)
          : fieldThreeSum >= 99.5
          ? 0
          : DEFAULT_TARGETS.weight_field_missing_docs;

        const parsedAttended = isNum(parsed.target_daily_attended)
          ? Number(parsed.target_daily_attended)
          : Math.round(fixed * 0.5);

        targets = {
          ...DEFAULT_TARGETS,
          ...parsed,
          target_daily_calls: calls,
          target_daily_training_fixed: fixed,
          target_daily_attended: parsedAttended,
          target_daily_preorders: isNum(parsed.target_daily_preorders)
            ? Number(parsed.target_daily_preorders)
            : Math.round(parsedAttended * 0.3),
          target_training_showup_rate: isNum(parsed.target_training_showup_rate)
            ? Number(parsed.target_training_showup_rate)
            : 50,
          target_lead_conversion_rate: isNum(parsed.target_lead_conversion_rate)
            ? Number(parsed.target_lead_conversion_rate)
            : 30,
          target_preorder_conversion_rate: isNum(parsed.target_preorder_conversion_rate)
            ? Number(parsed.target_preorder_conversion_rate)
            : 30,
          target_avg_available_days: isNum(parsed.target_avg_available_days)
            ? Number(parsed.target_avg_available_days)
            : 1.0,
          monthly_bonus_amount_mad: isNum(parsed.monthly_bonus_amount_mad)
            ? Number(parsed.monthly_bonus_amount_mad)
            : 1000,
          target_min_collection_rate: isNum(parsed.target_min_collection_rate)
            ? Number(parsed.target_min_collection_rate)
            : 50,
          target_collection_rate:
            isNum(parsed.target_collection_rate) &&
            Number(parsed.target_collection_rate) > 0 &&
            Number(parsed.target_collection_rate) <= 100
              ? Number(parsed.target_collection_rate)
              : 60,
          target_max_downtime_days: isNum(parsed.target_max_downtime_days)
            ? Number(parsed.target_max_downtime_days)
            : 10,
          target_weekly_churn_limit: isNum(parsed.target_weekly_churn_limit)
            ? Number(parsed.target_weekly_churn_limit)
            : DEFAULT_TARGETS.target_weekly_churn_limit,
          target_monthly_churn_rate: isNum(parsed.target_monthly_churn_rate)
            ? Number(parsed.target_monthly_churn_rate)
            : 20,
          target_max_vidange_hours: isNum(parsed.target_max_vidange_hours)
            ? Number(parsed.target_max_vidange_hours)
            : 1.0,
          target_max_field_mission_hours: isNum(parsed.target_max_field_mission_hours)
            ? Number(parsed.target_max_field_mission_hours)
            : 3.0,
          target_monthly_inspection_rate: isNum(parsed.target_monthly_inspection_rate)
            ? Number(parsed.target_monthly_inspection_rate)
            : 90,
          target_sla_resolution_rate: isNum(parsed.target_sla_resolution_rate)
            ? Number(parsed.target_sla_resolution_rate)
            : 95,
          target_daily_tasks: isNum(parsed.target_daily_tasks)
            ? Number(parsed.target_daily_tasks)
            : DEFAULT_TARGETS.target_daily_tasks,
          target_fleet_uptime: isNum(parsed.target_fleet_uptime)
            ? Number(parsed.target_fleet_uptime)
            : DEFAULT_TARGETS.target_fleet_uptime,
          target_ticket_resolution_rate: isNum(parsed.target_ticket_resolution_rate)
            ? Number(parsed.target_ticket_resolution_rate)
            : isNum(parsed.target_sla_resolution_rate)
            ? Number(parsed.target_sla_resolution_rate)
            : 95,

          // Dynamic Weights Parsing (preserving explicit 0 values)
          weight_traffic_calls: isNum(parsed.weight_traffic_calls)
            ? Number(parsed.weight_traffic_calls)
            : DEFAULT_TARGETS.weight_traffic_calls,
          weight_traffic_training: isNum(parsed.weight_traffic_training)
            ? Number(parsed.weight_traffic_training)
            : DEFAULT_TARGETS.weight_traffic_training,
          weight_traffic_conversion: isNum(parsed.weight_traffic_conversion)
            ? Number(parsed.weight_traffic_conversion)
            : DEFAULT_TARGETS.weight_traffic_conversion,

          weight_onboarding_attended: isNum(parsed.weight_onboarding_attended)
            ? Number(parsed.weight_onboarding_attended)
            : DEFAULT_TARGETS.weight_onboarding_attended,
          weight_onboarding_preorders: isNum(parsed.weight_onboarding_preorders)
            ? Number(parsed.weight_onboarding_preorders)
            : DEFAULT_TARGETS.weight_onboarding_preorders,
          weight_onboarding_velocity: isNum(parsed.weight_onboarding_velocity)
            ? Number(parsed.weight_onboarding_velocity)
            : DEFAULT_TARGETS.weight_onboarding_velocity,

          weight_fleet_cash: isNum(parsed.weight_fleet_cash)
            ? Number(parsed.weight_fleet_cash)
            : DEFAULT_TARGETS.weight_fleet_cash,
          weight_fleet_churn: isNum(parsed.weight_fleet_churn)
            ? Number(parsed.weight_fleet_churn)
            : DEFAULT_TARGETS.weight_fleet_churn,
          weight_fleet_maintenance: isNum(parsed.weight_fleet_maintenance)
            ? Number(parsed.weight_fleet_maintenance)
            : DEFAULT_TARGETS.weight_fleet_maintenance,
          weight_fleet_vidange: isNum(parsed.weight_fleet_vidange)
            ? Number(parsed.weight_fleet_vidange)
            : DEFAULT_TARGETS.weight_fleet_vidange,
          weight_fleet_mission: isNum(parsed.weight_fleet_mission)
            ? Number(parsed.weight_fleet_mission)
            : DEFAULT_TARGETS.weight_fleet_mission,

          target_max_missing_docs_days: isNum(parsed.target_max_missing_docs_days)
            ? Number(parsed.target_max_missing_docs_days)
            : 3.0,
          weight_field_mission: wFieldMission,
          weight_field_attestation: wFieldAttestation,
          weight_field_tickets: wFieldTickets,
          weight_field_missing_docs: wFieldMissingDocs,
        };
      }
    } catch (err) {
      console.warn("Using default KPI targets:", err);
    }

    // ── Date-Effective Targets & Weights Resolution (Moroccan Business Calendar) ─
    // Resolves exact operational targets, rates, thresholds, and weights active on each
    // working day inside [startDate, endDate] so mid-period changes adapt every KPI.
    const historyList = parseTargetHistory(targetHistorySetting?.value, targets);
    const targetRangeInfo = getTargetsForRange(startDate, endDate, historyList, targets);

    const dailyCallsTarget = targetRangeInfo.dailyCallsTarget;
    const dailyTrainingFixedTarget = targetRangeInfo.dailyTrainingTarget;
    const dailyAttendedTarget = targetRangeInfo.dailyAttendedTarget;
    const dailyPreordersTarget = targetRangeInfo.dailyPreordersTarget;

    const scaledCallsTarget = targetRangeInfo.scaledCallsTarget;
    const scaledTrainingTarget = targetRangeInfo.scaledTrainingTarget;
    const scaledAttendedTarget = targetRangeInfo.scaledAttendedTarget;
    const scaledPreordersTarget = targetRangeInfo.scaledPreordersTarget;
    const scaledTasksTarget = targetRangeInfo.scaledTasksTarget;

    const effectiveLeadConvRate = targetRangeInfo.targetLeadConversionRate || 30;
    const effectiveShowupRate = targetRangeInfo.targetTrainingShowupRate || 50;
    const effectivePreorderConvRate = targetRangeInfo.targetPreorderConversionRate || 30;
    const effectivePreorderOfScheduledRate = Number(
      ((effectiveShowupRate * effectivePreorderConvRate) / 100).toFixed(1)
    );
    const effectiveMaxAvailableDays = targetRangeInfo.targetMaxAvailableDays || 1.0;

    const wTrafficCalls = targetRangeInfo.weights.traffic.calls;
    const wTrafficTraining = targetRangeInfo.weights.traffic.training;
    const wTrafficConversion = targetRangeInfo.weights.traffic.conversion;
    const trafficWeightSum = targetRangeInfo.weights.traffic.total || 100;

    const wOnbAttended = targetRangeInfo.weights.onboarding.attended;
    const wOnbPreorders = targetRangeInfo.weights.onboarding.preorders;
    const wOnbVelocity = targetRangeInfo.weights.onboarding.velocity;
    const onboardingWeightSum = targetRangeInfo.weights.onboarding.total || 100;

    const wFleetCash = targetRangeInfo.weights.fleet.cash;
    const wFleetChurn = targetRangeInfo.weights.fleet.churn;
    const wFleetMaint = targetRangeInfo.weights.fleet.maintenance;
    const wFleetVidange = targetRangeInfo.weights.fleet.vidange;
    const wFleetMission = targetRangeInfo.weights.fleet.mission;
    const fleetWeightSum = targetRangeInfo.weights.fleet.total || 100;

    const wFieldMission = targetRangeInfo.weights.field.mission;
    const wFieldAttestation = targetRangeInfo.weights.field.attestation;
    const wFieldTickets = targetRangeInfo.weights.field.tickets;
    const wFieldMissingDocs = targetRangeInfo.weights.field.missingDocs;
    const fieldWeightSum = targetRangeInfo.weights.field.total || 100;

    const firstDayOfMonth = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1, 0, 0, 0));
    const lastDayOfMonth = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    const fullMonthTargetInfo = getTargetsForRange(firstDayOfMonth, lastDayOfMonth, historyList, targets);

    const monthlyCallsTarget = fullMonthTargetInfo.scaledCallsTarget;
    const monthlyTrainingTarget = fullMonthTargetInfo.scaledTrainingTarget;
    const monthlyAttendedTarget = fullMonthTargetInfo.scaledAttendedTarget;
    const monthlyPreordersTarget = fullMonthTargetInfo.scaledPreordersTarget;

    // 2. Fetch Users
    const users = await prisma.user.findMany({
      select: { id: true, name: true, fullName: true, role: true, email: true, region: true, isActive: true },
      where: { isActive: true },
      orderBy: { name: "asc" },
    });

    // 3. Query Leads in Date Range
    const leadWhere: any = {
      is_archived: false,
    };
    if (hubCity && hubCity !== "ALL") {
      leadWhere.city = hubCity;
    }

    const allLeads = await prisma.lead.findMany({
      where: leadWhere,
      select: {
        id: true,
        raw_name: true,
        sanitized_phone: true,
        board_column: true,
        brand_status: true,
        training_status: true,
        status_changed_at: true,
        reminder_date: true,
        preorder_amount: true,
        city: true,
        has_cin: true,
        has_fiche_anthropometrique: true,
        has_confirmation_adresse: true,
        has_permis: true,
        presence_confirmed: true,
        presence_confirmed_at: true,
        attended_at: true,
        handled_by: true,
        created_at: true,
        updated_at: true,
        notes: true,
      },
    });

    // Standardized set of training attendance statuses across GoCab (synchronized with TrainingScorecard)
    // Standardized set of training attendance statuses across GoCab (synchronized with TrainingScorecard)
    // Counting leads moved to "Pending" as physically present leads in the training session
    const ATTENDED_STATUSES = [
      "Attended",
      "Attended and not interested",
      "Pending",
      "Refused the offer",
      "Assign vehicle",
      "Preorder",
      "Accept offer",
    ];

    const isAttendedLead = (l: any) => {
      const ts = (l.training_status || "").trim().toLowerCase();
      // Never count absent, no-response, or still-scheduled candidates as physically present
      if (
        ts === "not attended" ||
        ts.includes("not attended") ||
        ts.includes("non présenté") ||
        ts.includes("non presente") ||
        ts.includes("absent") ||
        ts === "scheduled" ||
        ts === "no response"
      ) {
        return false;
      }
      // Strict rule: lead must be currently "Attended" OR previously marked "Attended" (attended_at set)
      // before moving to another status. Skipping "Attended" does NOT count as present.
      return ts === "attended" || Boolean(l.attended_at);
    };

    // ── Traffic Acquisition Activity in Date Range (Prospection Calls & Training Fixed) ──
    // Measured on the date the agent made the call and changed the lead status (status_changed_at)
    // Synchronized 1:1 with LeadsScorecard on the Leads page
    const isTrafficCallInRange = (l: any) => {
      if (l.board_column === "NEW_LEADS") return false;
      const ts = l.status_changed_at;
      if (!ts) return false;
      const d = new Date(ts);
      if (isNaN(d.getTime())) return false;
      return d >= startDate && d <= endDate;
    };

    const isLeadsWorkflowLead = (l: any) =>
      l.board_column === "BRAND_PRE_FILTER" || l.brand_status === "Training fixed";

    const allTrafficLeadsInRange = allLeads.filter(
      (l) => isTrafficCallInRange(l) && isLeadsWorkflowLead(l)
    );

    // Filter leads treated in date range or scheduled for training session in date range
    const isLeadInDateRange = (l: any) => {
      // 1. If reminder_date is set, the scheduled session date defines its period
      if (l.reminder_date) {
        const rd = new Date(l.reminder_date);
        if (!isNaN(rd.getTime()) && rd >= startDate && rd <= endDate) {
          return true;
        }
      }
      // 2. Presence confirmation or explicit Attended timestamp in range
      if (l.presence_confirmed_at) {
        const pd = new Date(l.presence_confirmed_at);
        if (!isNaN(pd.getTime()) && pd >= startDate && pd <= endDate) {
          return true;
        }
      }
      if (l.attended_at) {
        const ad = new Date(l.attended_at);
        if (!isNaN(ad.getTime()) && ad >= startDate && ad <= endDate) {
          return true;
        }
      }
      // 3. Fallback to status_changed_at or created_at
      const ts = l.status_changed_at || l.created_at;
      if (!ts) return false;
      const d = new Date(ts);
      return d >= startDate && d <= endDate;
    };

    const leadsTreatedInRange = allLeads.filter(isLeadInDateRange);

    // Apply user filter if a specific user is chosen in slicer
    let targetUser: any = null;
    let userFixedLeadIds = new Set<string>();
    if (userId && userId !== "ALL") {
      targetUser = users.find((u) => u.id === userId);
      if (targetUser) {
        const uName = (targetUser.fullName || targetUser.name || "").toLowerCase();
        try {
          const logs = await prisma.leadActivityLog.findMany({
            where: {
              OR: [
                { detail: { contains: "Training fixed" } },
                { detail: { contains: "TRAINING_PIPELINE" } },
              ],
            },
            select: { lead_id: true, agent: true },
          });
          logs.forEach((log) => {
            if ((log.agent || "").toLowerCase().includes(uName)) {
              userFixedLeadIds.add(log.lead_id);
            }
          });
        } catch {
          // Fallback gracefully
        }
      }
    }

    const filteredLeadsInRange = leadsTreatedInRange.filter((l) => {
      if (!targetUser) return true;
      const uName = (targetUser.fullName || targetUser.name || "").toLowerCase();
      const uEmail = (targetUser.email || "").toLowerCase();
      const h = (l.handled_by || "").toLowerCase();
      const n = (l.notes || "").toLowerCase();
      return (
        h.includes(uName) ||
        h.includes(uEmail) ||
        n.includes(uName) ||
        n.includes(uEmail) ||
        userFixedLeadIds.has(l.id)
      );
    });

    // ── Global Funnel Numbers ──────────────────────────────────────────
    // Synchronized with Traffic Acquisition activity
    const callsDone = allTrafficLeadsInRange.length > 0 ? allTrafficLeadsInRange.length : filteredLeadsInRange.filter((l) => l.board_column !== "NEW_LEADS").length;
    const trainingFixed = allTrafficLeadsInRange.length > 0
      ? allTrafficLeadsInRange.filter((l) => l.brand_status === "Training fixed").length
      : filteredLeadsInRange.filter(
          (l) => l.brand_status === "Training fixed" || l.board_column === "TRAINING_PIPELINE" || l.board_column === "VEHICLE_ASSIGNMENT"
        ).length;

    // Attended persons (candidates showing up at training, including leads moved to Pending)
    const attendedPersons = filteredLeadsInRange.filter(isAttendedLead).length;

    const leadConversionRate = callsDone > 0 ? Number(((trainingFixed / callsDone) * 100).toFixed(1)) : 0;

    // Training Pipeline in Date Range
    const isTrainingPipelineLead = (l: any) =>
      l.board_column === "TRAINING_PIPELINE" ||
      l.board_column === "VEHICLE_ASSIGNMENT" ||
      l.brand_status === "Training fixed";

    const trainingLeads = allLeads.filter((l) => {
      if (!isTrainingPipelineLead(l)) return false;
      // Scheduled session date in range
      if (l.reminder_date) {
        const rd = new Date(l.reminder_date);
        if (!isNaN(rd.getTime()) && rd >= startDate && rd <= endDate) return true;
      }
      // Presence recorded in range
      if (l.presence_confirmed_at) {
        const pd = new Date(l.presence_confirmed_at);
        if (!isNaN(pd.getTime()) && pd >= startDate && pd <= endDate) return true;
      }
      // Present in session (e.g. moved to Pending or Attended) during range
      if (isAttendedLead(l) && l.status_changed_at) {
        const sd = new Date(l.status_changed_at);
        if (!isNaN(sd.getTime()) && sd >= startDate && sd <= endDate) return true;
      }
      // Fallback: If no reminder_date, check created_at
      if (!l.reminder_date && l.created_at) {
        const cd = new Date(l.created_at);
        if (!isNaN(cd.getTime()) && cd >= startDate && cd <= endDate) return true;
      }
      return false;
    });

    const attendedCount = trainingLeads.filter(isAttendedLead).length;

    const isConversionDateInRange = (l: any) => {
      const convTs = l.status_changed_at || l.reminder_date || l.created_at;
      if (!convTs) return false;
      const d = new Date(convTs);
      return !isNaN(d.getTime()) && d >= startDate && d <= endDate;
    };
    const allTrainingPool = allLeads.filter(isTrainingPipelineLead);

    const assignedVehiclesCount = allTrainingPool.filter(
      (l) =>
        isConversionDateInRange(l) &&
        (l.board_column === "VEHICLE_ASSIGNMENT" || l.training_status === "Assign vehicle" || l.training_status === "Accept offer")
    ).length;

    const preorders = allTrainingPool.filter(
      (l) => isConversionDateInRange(l) && l.training_status === "Preorder"
    );
    const preordersCount = preorders.length;
    const totalPreorderMAD = preorders.reduce((acc, l) => acc + (Number(l.preorder_amount) || 0), 0);

    const attendanceRate = trainingFixed > 0 ? Number(((attendedPersons / trainingFixed) * 100).toFixed(1)) : 0;

    // ── Traffic Acquisition Team (Nour & Kaoutar) ─────────────────────
    // Synchronized with Leads Prospection scorecard: strictly counts calls and trainings fixed during period
    const allTreatedWorkflowLeads = allLeads.filter(
      (l) =>
        l.board_column !== "NEW_LEADS" &&
        (l.brand_status ||
          l.board_column === "BRAND_PRE_FILTER" ||
          l.board_column === "TRAINING_PIPELINE" ||
          l.board_column === "VEHICLE_ASSIGNMENT")
    );
    let activeTrafficLeads = allTrafficLeadsInRange.length > 0 ? allTrafficLeadsInRange : allTreatedWorkflowLeads;

    if (targetUser && (targetUser.role === "LEAD_ACQUISITION_JR" || targetUser.role === "BRAND_MANAGER")) {
      const uName = (targetUser.fullName || targetUser.name || "").toLowerCase();
      const uEmail = (targetUser.email || "").toLowerCase();
      const userFiltered = activeTrafficLeads.filter((l) => {
        const h = (l.handled_by || "").toLowerCase();
        const n = (l.notes || "").toLowerCase();
        return (
          h.includes(uName) ||
          h.includes(uEmail) ||
          n.includes(uName) ||
          n.includes(uEmail) ||
          userFixedLeadIds.has(l.id)
        );
      });
      if (userFiltered.length > 0) {
        activeTrafficLeads = userFiltered;
      }
    }

    const trafficCallsDone = activeTrafficLeads.length;
    const trafficTrainingFixed = activeTrafficLeads.filter(
      (l) => l.brand_status === "Training fixed"
    ).length;

    // ── Call Results Breakdown for Traffic Team (Nour & Kaoutar) ───────
    const callResults = {
      trainingFixed: 0,
      noResponse: 0,
      toRecall: 0,
      notInterested: 0,
      wrongNumber: 0,
      alreadyClient: 0,
      other: 0,
      total: 0,
    };

    activeTrafficLeads.forEach((l) => {
      callResults.total++;
      const s = (l.brand_status || "").toLowerCase();
      if (l.brand_status === "Training fixed") {
        callResults.trainingFixed++;
      } else if (s.includes("no response") || s.includes("pas de réponse")) {
        callResults.noResponse++;
      } else if (s.includes("recall") || s.includes("rappeler")) {
        callResults.toRecall++;
      } else if (s.includes("not interested") || s.includes("pas intéressé")) {
        callResults.notInterested++;
      } else if (s.includes("wrong number") || s.includes("faux numéro")) {
        callResults.wrongNumber++;
      } else if (s.includes("client")) {
        callResults.alreadyClient++;
      } else {
        callResults.other++;
      }
    });

    // Attended candidates from training fixed by the traffic team (sourced from the training pipeline)
    // Note: In GoCab's workflow, once a candidate arrives at training, Ayoub Gsaib conducts the session
    // and registers presence/preorders, which updates handled_by to 'ayoub gsaib'.
    // We credit the Traffic Acquisition team for all downstream attendees and conversions originating from their pipeline.
    const directTrafficAttended = activeTrafficLeads.filter(
      (l) =>
        (l.brand_status === "Training fixed" || l.board_column === "TRAINING_PIPELINE" || l.board_column === "VEHICLE_ASSIGNMENT") &&
        isAttendedLead(l)
    ).length;

    const directTrafficPreorders = activeTrafficLeads.filter(
      (l) =>
        (l.brand_status === "Training fixed" || l.board_column === "TRAINING_PIPELINE" || l.board_column === "VEHICLE_ASSIGNMENT") &&
        (l.training_status === "Preorder" ||
          l.training_status === "Assign vehicle" ||
          l.training_status === "Accept offer" ||
          l.board_column === "VEHICLE_ASSIGNMENT")
    ).length;

    const totalTrainingPreorders = preordersCount + assignedVehiclesCount;

    // Synchronized: Traffic team gets full credit for all candidates who attend the training sessions fixed by them
    const trafficAttendedPersons = targetUser
      ? directTrafficAttended
      : Math.max(directTrafficAttended, attendedCount);
    // Align with Onboarding conversions: Traffic team gets credit for all downstream conversions (preorders + assignments)
    const trafficPreordersAssigned = targetUser
      ? directTrafficPreorders
      : Math.max(directTrafficPreorders, totalTrainingPreorders);

    const trafficTrainingFixedRate = trafficCallsDone > 0 ? Number(((trafficTrainingFixed / trafficCallsDone) * 100).toFixed(1)) : 0;
    const trafficAttendedRate = trafficTrainingFixed > 0 ? Number(((trafficAttendedPersons / trafficTrainingFixed) * 100).toFixed(1)) : 0;
    const trafficPreorderAssignedRate = trafficTrainingFixed > 0 ? Number(((trafficPreordersAssigned / trafficTrainingFixed) * 100).toFixed(1)) : 0;

    // Traffic Team Composite Attainment %
    const callsAttainment = scaledCallsTarget > 0 ? (trafficCallsDone / scaledCallsTarget) * 100 : 0;
    const trainingAttainment = scaledTrainingTarget > 0 ? (trafficTrainingFixed / scaledTrainingTarget) * 100 : 0;
    const conversionAttainment = (trafficTrainingFixedRate / effectiveLeadConvRate) * 100;
    const trafficTeamAttainmentPct = Number(
      (
        (wTrafficCalls * Math.min(150, callsAttainment) +
          wTrafficTraining * Math.min(150, trainingAttainment) +
          wTrafficConversion * Math.min(150, conversionAttainment)) /
        trafficWeightSum
      ).toFixed(1)
    );

    // 1,000 MAD Bonus (Option 2: Proportionnel pur)
    const trafficTeamBonusEarnedMAD = Math.min(1000, Math.round(1000 * (trafficTeamAttainmentPct / 100)));

    // ── Onboarding Specialist Team (Ayoub Gsaib) ───────────────────────
    // Ayoub Gsaib conducts and manages the training sessions for all scheduled candidates
    const activeOnboardingLeads = targetUser && targetUser.role === "ONBOARDING_SPECIALIST"
      ? filteredLeadsInRange
      : trainingLeads;

    const onboardingAttendedCount = activeOnboardingLeads.filter(isAttendedLead).length;

    const onboardingConversionPool = targetUser && targetUser.role === "ONBOARDING_SPECIALIST"
      ? filteredLeadsInRange
      : allTrainingPool;

    const onboardingPreordersCount = onboardingConversionPool.filter(
      (l) => isConversionDateInRange(l) && l.training_status === "Preorder"
    ).length;
    const onboardingAssignedCount = onboardingConversionPool.filter(
      (l) =>
        isConversionDateInRange(l) &&
        (l.board_column === "VEHICLE_ASSIGNMENT" || l.training_status === "Assign vehicle" || l.training_status === "Accept offer")
    ).length;
    const onboardingPreorderAssignedTotal = onboardingPreordersCount + onboardingAssignedCount;

    const scheduledTrainingCount = activeOnboardingLeads.length > 0 ? activeOnboardingLeads.length : trainingFixed;
    const onboardingShowupRate = scheduledTrainingCount > 0 ? Number(((onboardingAttendedCount / scheduledTrainingCount) * 100).toFixed(1)) : 0;
    const onboardingConversionRate = scheduledTrainingCount > 0 ? Number(((onboardingPreorderAssignedTotal / scheduledTrainingCount) * 100).toFixed(1)) : 0;

    // Conversion rate specifically of attended candidates: % preorder-assign / attended (Target: >= effectivePreorderConvRate%)
    const onboardingAttendedConversionRate = onboardingAttendedCount > 0
      ? Number(((onboardingPreorderAssignedTotal / onboardingAttendedCount) * 100).toFixed(1))
      : 0;

    // Session-by-Session Performance Breakdown (reminder_date = scheduled training session date)
    const sessionMap = new Map<string, {
      date: string;
      convokedCount: number;
      scheduledCount: number;
      attendedCount: number;
      preordersCount: number;
      assignedCount: number;
    }>();

    activeOnboardingLeads.forEach((l) => {
      let sessionDate = "";
      // For candidates who attended or were moved to Pending, credit to the actual session attendance date
      if (isAttendedLead(l)) {
        if (l.presence_confirmed_at) {
          try {
            const d = new Date(l.presence_confirmed_at);
            if (!isNaN(d.getTime())) sessionDate = d.toISOString().split("T")[0];
          } catch {}
        }
        if (!sessionDate && l.status_changed_at) {
          try {
            const d = new Date(l.status_changed_at);
            if (!isNaN(d.getTime())) sessionDate = d.toISOString().split("T")[0];
          } catch {}
        }
      }
      if (!sessionDate && l.reminder_date) {
        try {
          const d = new Date(l.reminder_date);
          if (!isNaN(d.getTime())) sessionDate = d.toISOString().split("T")[0];
        } catch {}
      }
      if (!sessionDate && l.created_at) {
        try {
          const d = new Date(l.created_at);
          if (!isNaN(d.getTime())) sessionDate = d.toISOString().split("T")[0];
        } catch {}
      }
      if (!sessionDate) sessionDate = "Session non datée";

      if (!sessionMap.has(sessionDate)) {
        sessionMap.set(sessionDate, {
          date: sessionDate,
          convokedCount: 0,
          scheduledCount: 0,
          attendedCount: 0,
          preordersCount: 0,
          assignedCount: 0,
        });
      }

      const entry = sessionMap.get(sessionDate)!;
      entry.convokedCount++;

      // Count leads currently in "Scheduled" status (Training Fixed awaiting session)
      const isScheduled =
        l.training_status === "Scheduled" ||
        (!l.training_status && l.board_column === "TRAINING_PIPELINE");
      if (isScheduled) {
        entry.scheduledCount++;
      }

      const isAttended = isAttendedLead(l);

      if (isAttended) {
        entry.attendedCount++;
      }

      if (l.training_status === "Preorder") {
        entry.preordersCount++;
      }
      if (l.board_column === "VEHICLE_ASSIGNMENT" || l.training_status === "Assign vehicle" || l.training_status === "Accept offer") {
        entry.assignedCount++;
      }
    });

    const trainingSessionsList = Array.from(sessionMap.values())
      .map((s) => {
        const totalPreordersAssigned = s.preordersCount + s.assignedCount;
        const conversionPerAttendedPct = s.attendedCount > 0
          ? Number(((totalPreordersAssigned / s.attendedCount) * 100).toFixed(1))
          : 0;
        const isCompliant = s.attendedCount > 0 && conversionPerAttendedPct >= effectivePreorderConvRate;
        return {
          date: s.date,
          convokedCount: s.convokedCount,
          scheduledCount: s.scheduledCount,
          attendedCount: s.attendedCount,
          preordersCount: s.preordersCount,
          assignedCount: s.assignedCount,
          preordersAssignedTotal: totalPreordersAssigned,
          conversionPerAttendedPct,
          targetConversionPct: effectivePreorderConvRate,
          isCompliant,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const compliantSessionsCount = trainingSessionsList.filter((s) => s.attendedCount > 0 && s.isCompliant).length;
    const totalActiveSessionsCount = trainingSessionsList.filter((s) => s.attendedCount > 0).length;

    // AVG Days Cars Remain as "Available" status
    const availableCars = await prisma.vehicle.findMany({
      where: { status: "Available", is_archived: false },
      select: { id: true, total_downtime_days: true, updated_at: true },
    });
    let sumAvailableDays = 0;
    availableCars.forEach((c) => {
      if (c.total_downtime_days && c.total_downtime_days > 0) {
        sumAvailableDays += c.total_downtime_days;
      } else {
        const d = (now.getTime() - new Date(c.updated_at).getTime()) / (1000 * 60 * 60 * 24);
        sumAvailableDays += Math.max(0, d);
      }
    });
    const avgDaysCarAvailable = availableCars.length > 0
      ? Number((sumAvailableDays / availableCars.length).toFixed(1))
      : 0.8;

    // Fleet Velocity Score: Target <= effectiveMaxAvailableDays day(s)
    let velocityScorePct = 100;
    if (avgDaysCarAvailable <= effectiveMaxAvailableDays) {
      velocityScorePct = Math.min(
        120,
        Math.round(100 + (effectiveMaxAvailableDays - avgDaysCarAvailable) * 20)
      );
    } else {
      velocityScorePct = Math.max(
        0,
        Math.round(100 - (avgDaysCarAvailable - effectiveMaxAvailableDays) * 50)
      );
    }

    const attendedAttainment = scaledAttendedTarget > 0 ? (onboardingAttendedCount / scaledAttendedTarget) * 100 : 0;
    const preordersAttainment = scaledPreordersTarget > 0 ? (onboardingPreorderAssignedTotal / scaledPreordersTarget) * 100 : 0;
    const onboardingTeamAttainmentPct = Number(
      (
        (wOnbAttended * Math.min(150, attendedAttainment) +
          wOnbPreorders * Math.min(150, preordersAttainment) +
          wOnbVelocity * Math.min(150, velocityScorePct)) /
        onboardingWeightSum
      ).toFixed(1)
    );

    // 1,000 MAD Bonus (Option 2: Proportionnel pur)
    const onboardingBonusEarnedMAD = Math.min(1000, Math.round(1000 * (onboardingTeamAttainmentPct / 100)));

    // 4. Query Collections, Claims, Repair Reminders, Activity Logs & Daily Ledgers
    const [
      allFleetVehicles,
      paymentLedgers,
      dailyCollections,
      activeAccidents,
      garageVehicles,
      repairTickets,
      vidangeTickets,
      churnEvents,
      fieldTasks,
      allAccidentClaims,
      allRepairReminders,
      periodLeadActivityLogs,
      resolvedGarageTickets,
      firstLedgerGroups,
    ] = await Promise.all([
      prisma.vehicle.findMany({
        where: { is_archived: false },
        select: {
          id: true,
          plate_number: true,
          assigned_collector: true,
          assigned_driver_name: true,
          historical_driver_name: true,
          status: true,
          total_downtime_days: true,
          updated_at: true,
        },
      }),
      prisma.paymentLedger.findMany({
        where: {
          paymentDate: {
            gte: startDate,
            lte: endDate,
          },
        },
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              contractType: true,
              assignedVehicle: {
                select: {
                  id: true,
                  plate_number: true,
                  assigned_collector: true,
                  status: true,
                },
              },
            },
          },
        },
      }),
      prisma.dailyCollection.findMany({
        where: {
          date: {
            gte: startDate,
            lte: endDate,
          },
        },
      }),
      prisma.accidentClaim.findMany({
        where: { timeline_step: { not: "VEHICLE_BACK" } },
        select: {
          id: true,
          vehicle_id: true,
          driver_id: true,
          driver_name: true,
          driver_phone: true,
          severity: true,
          fault: true,
          timeline_step: true,
          step_updated_at: true,
          created_at: true,
          updated_at: true,
          vehicle: {
            select: {
              id: true,
              plate_number: true,
              assigned_collector: true,
              status: true,
              hub_city: true,
            },
          },
        },
      }),
      prisma.vehicle.findMany({
        where: {
          is_archived: false,
          status: { in: ["In garage", "Accident", "Maintenance"] },
        },
        select: { id: true, total_downtime_days: true, updated_at: true, assigned_collector: true },
      }),
      prisma.maintenanceTicket.findMany({
        where: {
          is_archived: false,
          ticket_type: { in: ["Repair", "Accident"] },
          OR: [
            { status: { in: ["OPEN", "IN_PROGRESS"] } },
            { created_at: { gte: startDate, lte: endDate } },
          ],
        },
      }),
      prisma.maintenanceTicket.findMany({
        where: {
          is_archived: false,
          ticket_type: { in: ["Vidange", "AdBleu", "AdBlue"] },
          OR: [
            { status: { in: ["OPEN", "IN_PROGRESS"] } },
            { created_at: { gte: startDate, lte: endDate } },
          ],
        },
      }),
      prisma.churnEvent.findMany({
        where: {
          churned_at: {
            gte: startDate,
            lte: endDate,
          },
        },
      }),
      prisma.fieldTask.findMany({
        where: {
          created_at: {
            gte: startDate,
            lte: endDate,
          },
        },
      }),
      prisma.accidentClaim.findMany({
        omit: { documents: true, comments: true },
      }),
      (prisma as any).repairReminder
        .findMany({
          omit: { photos: true, agent_notes: true },
        })
        .catch(() => []),
      prisma.leadActivityLog
        .findMany({
          where: {
            created_at: {
              gte: startDate,
              lte: endDate,
            },
          },
          select: {
            lead_id: true,
            agent: true,
            action: true,
            detail: true,
            created_at: true,
          },
        })
        .catch(() => []),
      prisma.maintenanceTicket
        .findMany({
          where: {
            is_archived: false,
            status: "RESOLVED",
          },
          select: {
            vehicle_id: true,
            ticket_type: true,
            resolved_at: true,
            updated_at: true,
          },
        })
        .catch(() => []),
      prisma.paymentLedger.groupBy({
        by: ["driverId"],
        _min: { paymentDate: true },
      }),
    ]);

    const firstLedgerDateByDriverId = new Map<string, string>();
    for (const grp of firstLedgerGroups) {
      if (grp._min?.paymentDate) {
        firstLedgerDateByDriverId.set(grp.driverId, toUtcDateKey(grp._min.paymentDate));
      }
    }

    // Map vehicles to assigned Fleet Performance Manager ("aziz" vs "mehdi", Mehdi has dedicated locked portfolio)
    const vehicleCollectorMap = new Map<string, string>();
    const plateCollectorMap = new Map<string, string>();
    allFleetVehicles.forEach((v) => {
      const isMehdi = resolveVehicleFleetManager(v as any) === "mehdi elyattouti";
      const col = isMehdi ? "mehdi" : "aziz";
      vehicleCollectorMap.set(v.id, col);
      plateCollectorMap.set(v.plate_number, col);
    });

    const dailyMinCollectionRate = targetRangeInfo.targetMinCollectionRate || 50; // 50%-60% daily target
    const dailyMaxCollectionRate = Math.max(
      dailyMinCollectionRate,
      targetRangeInfo.targetMaxCollectionRate || 60
    );
    const weeklyCollectionTarget = 85; // 85% weekly target
    const monthlyCollectionTarget = 95; // 95% monthly target

    const calendarDays = moroccanDaysInfo.totalCalendarDays || 1;
    const collectionPeriodType: "daily" | "weekly" | "monthly" =
      calendarDays <= 1 ? "daily" : calendarDays <= 14 ? "weekly" : "monthly";

    const targetMinCollectionRate =
      collectionPeriodType === "daily"
        ? dailyMinCollectionRate
        : collectionPeriodType === "weekly"
        ? weeklyCollectionTarget
        : monthlyCollectionTarget;
    const targetMaxCollectionRate =
      collectionPeriodType === "daily"
        ? dailyMaxCollectionRate
        : collectionPeriodType === "weekly"
        ? weeklyCollectionTarget
        : monthlyCollectionTarget;
    const collectionKpiLabel =
      collectionPeriodType === "daily"
        ? `Cash Collect Jour (${dailyMinCollectionRate}%–${dailyMaxCollectionRate}%)`
        : collectionPeriodType === "weekly"
        ? `Cash Collect Hebdo (${weeklyCollectionTarget}%)`
        : `Cash Collect Mensuel (${monthlyCollectionTarget}%)`;
    const collectionTargetDisplay =
      collectionPeriodType === "daily"
        ? `${dailyMinCollectionRate}% min / ${dailyMaxCollectionRate}% cible`
        : collectionPeriodType === "weekly"
        ? `${weeklyCollectionTarget}% cible hebdo`
        : `${monthlyCollectionTarget}% cible mensuelle`;
    const collectionTargetFormula =
      collectionPeriodType === "daily"
        ? [targetRangeInfo.kpiFormulas.minCollectionRate, targetRangeInfo.kpiFormulas.maxCollectionRate]
            .filter(Boolean)
            .join(" · ") || undefined
        : undefined;

    const maxMonthlyChurnRate = targetRangeInfo.targetMaxChurnRate || 20; // <= 20% monthly
    const maxDaysInMaintenance = targetRangeInfo.targetMaxMaintenanceDays || 10; // <= 10 days AVG
    const maxHoursVidangeAdBlue = targetRangeInfo.targetMaxVidangeHours || 1.0; // <= 1H AVG
    const maxHoursFieldMission = targetRangeInfo.targetMaxFieldMissionHours || 3.0; // <= 3H AVG

    const computeFleetKPIs = (mgrKey: "all" | "aziz" | "mehdi") => {
      const isMgr = (collector: string) => {
        if (mgrKey === "all") return true;
        return collector === mgrKey;
      };

      const mgrVehicles = allFleetVehicles.filter((v) => {
        const col = vehicleCollectorMap.get(v.id) || "unassigned";
        return isMgr(col);
      });
      const vehiclesCount = mgrVehicles.length;

      // 1. Cash Collection per assigned vehicles (Monday CSV baseline + 300 MAD/day daily plan, excluding mid-week 1800 MAD new drivers)
      const isMultiDayRange =
        startDate.toISOString().split("T")[0] !== endDate.toISOString().split("T")[0];
      const todayUtcKey = now.toISOString().split("T")[0];

      const mgrLedgers = paymentLedgers.filter((row) => {
        const vId = row.driver?.assignedVehicle?.id;
        const col = vId ? (vehicleCollectorMap.get(vId) || "unassigned") : "unassigned";
        if (!isMgr(col)) return false;
        const rowDateKey = row.paymentDate
          ? new Date(row.paymentDate).toISOString().split("T")[0]
          : "";
        const collected =
          Number(row.clearedMAD) ||
          (Number(row.calculatedDelta) && Number(row.calculatedDelta) > 0
            ? Number(row.calculatedDelta)
            : 0);
        const isUnclosedTodayMorningOnly =
          rowDateKey === todayUtcKey &&
          row.eveningBalance == null &&
          collected === 0;
        return !(isMultiDayRange && isUnclosedTodayMorningOnly);
      });

      const perfDriversById = new Map(
        mgrLedgers
          .filter((r) => r.driver)
          .map((r) => [
            r.driver.id,
            {
              id: r.driver.id,
              contractType: r.driver.contractType,
              firstLedgerDateKey: firstLedgerDateByDriverId.get(r.driver.id) || null,
            },
          ])
      );
      const colMetrics = computeWeeklyCollectionMetrics({
        ledgers: mgrLedgers,
        driversById: perfDriversById,
        isMultiDay: isMultiDayRange,
      });

      let mgrMorningTarget = colMetrics.totalTargetMAD;
      let mgrEveningCollected = colMetrics.totalCollectedMAD;

      if (mgrKey === "all" && mgrMorningTarget === 0 && dailyCollections.length > 0) {
        mgrMorningTarget = dailyCollections.reduce((acc, d) => acc + (Number(d.expected_total) || 0), 0);
        mgrEveningCollected = dailyCollections.reduce((acc, d) => acc + (Number(d.collected_total) || 0), 0);
      }

      const collectionRecoveryRate =
        mgrMorningTarget > 0 ? Number(((mgrEveningCollected / mgrMorningTarget) * 100).toFixed(1)) : 0;

      // 2. Maintenance Durations per assigned vehicles (deduplicated strictly by vehicle_id)
      const vehicleMaintDaysMap = new Map<string, number>();
      garageVehicles.forEach((v) => {
        const col = vehicleCollectorMap.get(v.id) || "unassigned";
        if (!isMgr(col)) return;
        const days =
          v.total_downtime_days && v.total_downtime_days > 0
            ? v.total_downtime_days
            : Math.max(0.5, (now.getTime() - new Date(v.updated_at).getTime()) / (1000 * 60 * 60 * 24));
        vehicleMaintDaysMap.set(v.id, days);
      });
      activeAccidents.forEach((claim) => {
        const vId = claim.vehicle?.id || claim.vehicle_id;
        if (!vId || vehicleMaintDaysMap.has(vId)) return;
        const col = vehicleCollectorMap.get(vId) || "unassigned";
        if (!isMgr(col)) return;
        const days = Math.max(0.5, (now.getTime() - new Date(claim.created_at).getTime()) / (1000 * 60 * 60 * 24));
        vehicleMaintDaysMap.set(vId, days);
      });
      const maintenanceDurations = Array.from(vehicleMaintDaysMap.values());
      const avgDaysInMaintenance =
        maintenanceDurations.length > 0
          ? Number((maintenanceDurations.reduce((a, b) => a + b, 0) / maintenanceDurations.length).toFixed(1))
          : 0;

      const carsInMaintenanceCount = maintenanceDurations.length;

      // 3. Vidange / AdBleu per assigned vehicles
      const vidangeHours: number[] = [];
      vidangeTickets.forEach((ticket) => {
        const col = vehicleCollectorMap.get(ticket.vehicle_id) || plateCollectorMap.get(ticket.plate_number) || "unassigned";
        if (!isMgr(col)) return;
        const start = new Date(ticket.started_at || ticket.created_at);
        const end = ticket.resolved_at ? new Date(ticket.resolved_at) : now;
        vidangeHours.push(Math.max(0.1, (end.getTime() - start.getTime()) / (1000 * 60 * 60)));
      });
      const avgHoursAdBlueVidange =
        vidangeHours.length > 0
          ? Number((vidangeHours.reduce((a, b) => a + b, 0) / vidangeHours.length).toFixed(1))
          : 0.8;

      // 4. Monthly Churn Rate per assigned vehicles (strictly exclude still-active drivers & maintenance transitions)
      const normName = (s?: string | null) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
      const activeNamesSet = new Set<string>();
      const maintPlateDrivers = new Set<string>();
      allFleetVehicles.forEach((v) => {
        const st = (v.status || "").toLowerCase();
        const isActif = ["actif", "in service", "en service", "working"].includes(st);
        const isMaint = ["in garage", "maintenance", "accident", "missing_document", "police_immobilization"].includes(st);
        const n1 = normName(v.assigned_driver_name);
        const n2 = normName(v.historical_driver_name);
        if (isActif && n1) activeNamesSet.add(n1);
        if (isMaint) {
          if (n1) maintPlateDrivers.add(`${n1}|${v.plate_number}`);
          if (n2) maintPlateDrivers.add(`${n2}|${v.plate_number}`);
        }
      });

      const garageReturnVehIds = new Set<string>();
      const windowStartMs = startDate.getTime() - 14 * 86400000;
      const windowEndMs = endDate.getTime() + 86400000;
      resolvedGarageTickets.forEach((t) => {
        const tt = (t.ticket_type || "").toLowerCase();
        if (tt.includes("recovery") || tt.includes("clé") || tt.includes("cle") || tt.includes("key")) return;
        const ts = (t.resolved_at || t.updated_at).getTime();
        if (ts >= windowStartMs && ts <= windowEndMs) {
          garageReturnVehIds.add(t.vehicle_id);
        }
      });

      const mgrChurnEvents = churnEvents.filter((c) => {
        const col = vehicleCollectorMap.get(c.vehicle_id) || plateCollectorMap.get(c.plate_number) || "unassigned";
        if (!isMgr(col)) return false;
        const dName = normName(c.driver_name);
        if (!dName || activeNamesSet.has(dName)) return false;
        if (maintPlateDrivers.has(`${dName}|${c.plate_number}`)) return false;
        const rLower = (c.reason || "").toLowerCase();
        if (
          rLower.includes("remplacement après immobilisation") ||
          rLower.includes("remplacement apres immobilisation") ||
          rLower.includes("après maintenance") ||
          rLower.includes("apres maintenance") ||
          rLower.includes("retour garage")
        ) {
          return false;
        }
        if (garageReturnVehIds.has(c.vehicle_id)) {
          const v = allFleetVehicles.find((fv) => fv.id === c.vehicle_id);
          const isActifNow = v && ["actif", "in service", "en service", "working"].includes((v.status || "").toLowerCase());
          if (isActifNow && normName(v.assigned_driver_name) !== dName) return false;
        }
        return true;
      });
      const churnCount = mgrChurnEvents.length;
      const activeMgrVehiclesCount = mgrVehicles.filter((v) =>
        ["actif", "in service", "en service", "working"].includes((v.status || "").toLowerCase())
      ).length;
      const totalDrivers = Math.max(activeMgrVehiclesCount, 1);
      const monthsInPeriod = moroccanDaysInfo.totalCalendarDays > 31 ? moroccanDaysInfo.totalCalendarDays / 30 : 1;
      const monthlyChurnRate =
        totalDrivers > 0 ? Number((((churnCount / monthsInPeriod) / totalDrivers) * 100).toFixed(1)) : 0;

      // 5. Field Missions per assigned vehicles
      const missionHours: number[] = [];
      const completedTasks = fieldTasks.filter((t) => t.status === "Completed" || t.status === "COMPLETED");
      completedTasks.forEach((task) => {
        const col = (task.vehicle_id && vehicleCollectorMap.get(task.vehicle_id)) || (task.plate_number && plateCollectorMap.get(task.plate_number)) || "unassigned";
        if (!isMgr(col)) return;
        if (task.recovery_duration_hours && task.recovery_duration_hours > 0) {
          missionHours.push(task.recovery_duration_hours);
        } else if (task.completed_at) {
          const h = Math.max(0.2, (new Date(task.completed_at).getTime() - new Date(task.created_at).getTime()) / (1000 * 60 * 60));
          missionHours.push(h);
        } else if (task.duration_hours) {
          missionHours.push(task.duration_hours);
        }
      });
      const avgHoursFieldMission =
        missionHours.length > 0 ? Number((missionHours.reduce((a, b) => a + b, 0) / missionHours.length).toFixed(1)) : 2.1;

      // ── Attainments ──
      const collectionAttainmentPct =
        collectionPeriodType === "daily"
          ? collectionRecoveryRate >= dailyMinCollectionRate
            ? Math.min(
                150,
                Number(
                  (
                    100 +
                    ((collectionRecoveryRate - dailyMinCollectionRate) /
                      Math.max(1, dailyMaxCollectionRate - dailyMinCollectionRate)) *
                      10
                  ).toFixed(1)
                )
              )
            : Number(((collectionRecoveryRate / dailyMinCollectionRate) * 100).toFixed(1))
          : Math.min(
              150,
              Number(((collectionRecoveryRate / targetMaxCollectionRate) * 100).toFixed(1))
            );

      const churnAttainmentPct =
        monthlyChurnRate <= maxMonthlyChurnRate
          ? Math.min(120, Number((100 + (maxMonthlyChurnRate - monthlyChurnRate) * 0.5).toFixed(1)))
          : Math.max(0, Number((100 - (monthlyChurnRate - maxMonthlyChurnRate) * 5).toFixed(1)));

      const maintenanceAttainmentPct =
        avgDaysInMaintenance <= maxDaysInMaintenance
          ? Math.min(120, Number((100 + (maxDaysInMaintenance - avgDaysInMaintenance) * 2).toFixed(1)))
          : Math.max(0, Number((100 - (avgDaysInMaintenance - maxDaysInMaintenance) * 10).toFixed(1)));

      const vidangeAttainmentPct =
        avgHoursAdBlueVidange <= maxHoursVidangeAdBlue
          ? Math.min(120, Number((100 + (maxHoursVidangeAdBlue - avgHoursAdBlueVidange) * 20).toFixed(1)))
          : Math.max(0, Number(((maxHoursVidangeAdBlue / avgHoursAdBlueVidange) * 100).toFixed(1)));

      const fieldMissionAttainmentPct =
        avgHoursFieldMission <= maxHoursFieldMission
          ? Math.min(120, Number((100 + (maxHoursFieldMission - avgHoursFieldMission) * 10).toFixed(1)))
          : Math.max(0, Number(((maxHoursFieldMission / avgHoursFieldMission) * 100).toFixed(1)));

      const teamAttainmentPct = Number(
        (
          (wFleetCash * Math.min(150, collectionAttainmentPct) +
            wFleetChurn * Math.min(150, churnAttainmentPct) +
            wFleetMaint * Math.min(150, maintenanceAttainmentPct) +
            wFleetVidange * Math.min(150, vidangeAttainmentPct) +
            wFleetMission * Math.min(150, fieldMissionAttainmentPct)) /
          fleetWeightSum
        ).toFixed(1)
      );

      const bonusEarnedMAD = Math.min(1000, Math.round(1000 * (teamAttainmentPct / 100)));

      const calculationDetails = [
        {
          kpi: collectionKpiLabel,
          actual: `${collectionRecoveryRate}%`,
          target: collectionTargetDisplay,
          targetFormula: collectionTargetFormula,
          rawAttainmentPct: Number(collectionAttainmentPct.toFixed(1)),
          cappedAttainmentPct: Number(Math.min(150, collectionAttainmentPct).toFixed(1)),
          weightPct: wFleetCash,
          weightFormula: targetRangeInfo.weightFormulas.fleetCash,
          contributionPct: Number(((wFleetCash * Math.min(150, collectionAttainmentPct)) / fleetWeightSum).toFixed(1)),
        },
        {
          kpi: `Churn Mensuel (≤ ${maxMonthlyChurnRate}%)`,
          actual: `${monthlyChurnRate}%`,
          target: `≤ ${maxMonthlyChurnRate}%`,
          targetFormula: targetRangeInfo.kpiFormulas.maxChurnRate,
          rawAttainmentPct: Number(churnAttainmentPct.toFixed(1)),
          cappedAttainmentPct: Number(Math.min(150, churnAttainmentPct).toFixed(1)),
          weightPct: wFleetChurn,
          weightFormula: targetRangeInfo.weightFormulas.fleetChurn,
          contributionPct: Number(((wFleetChurn * Math.min(150, churnAttainmentPct)) / fleetWeightSum).toFixed(1)),
        },
        {
          kpi: `Immobilisation Garage (≤ ${maxDaysInMaintenance}j)`,
          actual: `${avgDaysInMaintenance} jours`,
          target: `≤ ${maxDaysInMaintenance} jours`,
          targetFormula: targetRangeInfo.kpiFormulas.maxMaintenanceDays,
          rawAttainmentPct: Number(maintenanceAttainmentPct.toFixed(1)),
          cappedAttainmentPct: Number(Math.min(150, maintenanceAttainmentPct).toFixed(1)),
          weightPct: wFleetMaint,
          weightFormula: targetRangeInfo.weightFormulas.fleetMaintenance,
          contributionPct: Number(((wFleetMaint * Math.min(150, maintenanceAttainmentPct)) / fleetWeightSum).toFixed(1)),
        },
        {
          kpi: `SLA Vidange & AdBleu (≤ ${maxHoursVidangeAdBlue}h)`,
          actual: `${avgHoursAdBlueVidange} h`,
          target: `≤ ${maxHoursVidangeAdBlue} h`,
          targetFormula: targetRangeInfo.kpiFormulas.maxVidangeHours,
          rawAttainmentPct: Number(vidangeAttainmentPct.toFixed(1)),
          cappedAttainmentPct: Number(Math.min(150, vidangeAttainmentPct).toFixed(1)),
          weightPct: wFleetVidange,
          weightFormula: targetRangeInfo.weightFormulas.fleetVidange,
          contributionPct: Number(((wFleetVidange * Math.min(150, vidangeAttainmentPct)) / fleetWeightSum).toFixed(1)),
        },
        {
          kpi: `SLA Mission Terrain (≤ ${maxHoursFieldMission}h)`,
          actual: `${avgHoursFieldMission} h`,
          target: `≤ ${maxHoursFieldMission} h`,
          targetFormula: targetRangeInfo.kpiFormulas.maxFieldMissionHours,
          rawAttainmentPct: Number(fieldMissionAttainmentPct.toFixed(1)),
          cappedAttainmentPct: Number(Math.min(150, fieldMissionAttainmentPct).toFixed(1)),
          weightPct: wFleetMission,
          weightFormula: targetRangeInfo.weightFormulas.fleetMission,
          contributionPct: Number(((wFleetMission * Math.min(150, fieldMissionAttainmentPct)) / fleetWeightSum).toFixed(1)),
        },
      ];

      const remainingToCollectMAD = Math.max(0, mgrMorningTarget - mgrEveningCollected);
      const remainingOfPeriodTargetPct =
        mgrMorningTarget > 0
          ? Number(((remainingToCollectMAD / mgrMorningTarget) * 100).toFixed(1))
          : 0;

      return {
        managerKey: mgrKey,
        name: mgrKey === "mehdi" ? "Mehdi Elyattouti" : mgrKey === "aziz" ? "Mohamed Aziz" : "Flotte Globale",
        vehiclesCount,
        totalMorningTargetMAD: mgrMorningTarget,
        totalEveningCollectedMAD: mgrEveningCollected,
        remainingToCollectMAD,
        remainingOfPeriodTargetPct,
        remainingShareOfFleetPct: 100,
        collectedShareOfFleetPct: 100,
        collectionRecoveryRate,
        collectionPeriodType,
        collectionTargetDisplay,
        targetMinCollectionRate,
        targetMaxCollectionRate,
        collectionAttainmentPct,
        isCollectionCompliant: collectionRecoveryRate >= targetMinCollectionRate,
        monthlyChurnRate,
        maxMonthlyChurnRate,
        churnCount,
        totalFleetDrivers: totalDrivers,
        churnAttainmentPct,
        isChurnCompliant: monthlyChurnRate <= maxMonthlyChurnRate,
        avgDaysInMaintenance,
        maxDaysInMaintenance,
        carsInMaintenanceCount,
        maintenanceAttainmentPct,
        isMaintenanceCompliant: avgDaysInMaintenance <= maxDaysInMaintenance,
        avgHoursAdBlueVidange,
        maxHoursVidangeAdBlue,
        vidangeTicketsCount: vidangeHours.length,
        vidangeAttainmentPct,
        isVidangeCompliant: avgHoursAdBlueVidange <= maxHoursVidangeAdBlue,
        avgHoursFieldMission,
        maxHoursFieldMission,
        fieldMissionsCompletedCount: missionHours.length,
        fieldMissionAttainmentPct,
        isFieldMissionCompliant: avgHoursFieldMission <= maxHoursFieldMission,
        teamAttainmentPct,
        monthlyBonusBudgetMAD: 1000,
        bonusEarnedMAD,
        weights: {
          cash: wFleetCash,
          churn: wFleetChurn,
          maintenance: wFleetMaint,
          vidange: wFleetVidange,
          mission: wFleetMission,
          total: fleetWeightSum,
        },
        calculationDetails,
      };
    };

    const azizFleet = computeFleetKPIs("aziz");
    const mehdiFleet = computeFleetKPIs("mehdi");
    const allFleet = computeFleetKPIs("all");

    const fleetTotalRemaining = Math.max(1, allFleet.remainingToCollectMAD);
    const fleetTotalCollected = Math.max(1, allFleet.totalEveningCollectedMAD);
    for (const f of [azizFleet, mehdiFleet]) {
      f.remainingShareOfFleetPct =
        allFleet.remainingToCollectMAD > 0
          ? Number(((f.remainingToCollectMAD / fleetTotalRemaining) * 100).toFixed(1))
          : 0;
      f.collectedShareOfFleetPct =
        allFleet.totalEveningCollectedMAD > 0
          ? Number(((f.totalEveningCollectedMAD / fleetTotalCollected) * 100).toFixed(1))
          : 0;
    }

    let selectedFleet = allFleet;
    if (targetUser) {
      const tu = (targetUser.name || targetUser.fullName || "").toLowerCase();
      const te = (targetUser.email || "").toLowerCase();
      if (tu.includes("mehdi") || te.includes("mehdi")) {
        selectedFleet = mehdiFleet;
      } else if (tu.includes("aziz") || te.includes("aziz")) {
        selectedFleet = azizFleet;
      }
    }

    const totalMorningTargetMAD = selectedFleet.totalMorningTargetMAD;
    const totalEveningCollectedMAD = selectedFleet.totalEveningCollectedMAD;
    const collectionRecoveryRate = selectedFleet.collectionRecoveryRate;
    const collectionAttainmentPct = selectedFleet.collectionAttainmentPct;
    const monthlyChurnRate = selectedFleet.monthlyChurnRate;
    const churnCount = selectedFleet.churnCount;
    const totalFleetDrivers = selectedFleet.totalFleetDrivers;
    const churnAttainmentPct = selectedFleet.churnAttainmentPct;
    const avgDaysInsuranceRepair = selectedFleet.avgDaysInMaintenance;
    const carsInMaintenanceCount = selectedFleet.carsInMaintenanceCount;
    const maintenanceAttainmentPct = selectedFleet.maintenanceAttainmentPct;
    const avgHoursAdBlueVidange = selectedFleet.avgHoursAdBlueVidange;
    const vidangeAttainmentPct = selectedFleet.vidangeAttainmentPct;
    const tasksCompleted = selectedFleet.fieldMissionsCompletedCount;
    const avgHoursVehicleRecovery = selectedFleet.avgHoursFieldMission;
    const fieldMissionAttainmentPct = selectedFleet.fieldMissionAttainmentPct;
    const fleetPerfTeamAttainmentPct = selectedFleet.teamAttainmentPct;
    const fleetPerfBonusEarnedMAD = selectedFleet.bonusEarnedMAD;
    const tasksTotal = fieldTasks.length;
    const tasksFailed = fieldTasks.filter((t) => t.status === "Failed" || t.status === "FAILED").length;
    const taskCompletionRate = tasksTotal > 0 ? Number(((tasksCompleted / tasksTotal) * 100).toFixed(1)) : 0;
    const weeksInRange = Math.max(1, workingDays / 5);
    const weeklyChurnRate =
      totalFleetDrivers > 0 ? Number((((churnCount / weeksInRange) / totalFleetDrivers) * 100).toFixed(1)) : 0;

    const [inspections, attestationVehicles, allPeriodTickets] = await Promise.all([
      prisma.vehicleInspection.findMany({
        where: {
          inspection_date: {
            gte: startDate,
            lte: endDate,
          },
        },
      }),
      prisma.vehicle.findMany({
        where: {
          is_archived: false,
          OR: [
            { autorisation_expiry_date: { not: null } },
            { status: "Actif" },
          ],
        },
        select: {
          id: true,
          plate_number: true,
          status: true,
          assigned_driver_name: true,
          autorisation_expiry_date: true,
        },
      }),
      prisma.maintenanceTicket.findMany({
        where: {
          is_archived: false,
          status: { not: "CANCELLED" },
          OR: [
            { created_at: { gte: startDate, lte: endDate } },
            { resolved_at: { gte: startDate, lte: endDate } },
            { status: { in: ["OPEN", "IN_PROGRESS"] } },
          ],
        },
        select: {
          id: true,
          status: true,
          field_status: true,
          ticket_type: true,
          created_at: true,
          resolved_at: true,
        },
      }),
    ]);

    const monthlyChecksCount = inspections.length;

    const avgHealthScore =
      inspections.length > 0
        ? Number((inspections.reduce((acc, i) => acc + Number(i.health_score), 0) / inspections.length).toFixed(1))
        : 5.0;

    // ── Field Supervisor Team (Hamza Rassid & Ayoub Rassid) 3 KPIs & 1,000 MAD Bonus ──
    // KPI 1: AVG Time to Complete Missions (Target: <= effective max hours AVG)
    const avgHoursMissionCompletion = avgHoursVehicleRecovery;
    const targetMaxMissionHours = targetRangeInfo.targetMaxFieldMissionHours || 3.0;
    const missionTimeAttainmentPct = fieldMissionAttainmentPct;

    // KPI 2: % of Persons / Drivers Generated the Attestation de Location in Time (Target: >= 90%)
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const inspectedVehicleIdsInPeriod = new Set(inspections.map((i) => i.vehicle_id));
    const vehiclesWithConfiguredAttestation = attestationVehicles.filter(
      (v) => v.autorisation_expiry_date !== null || inspectedVehicleIdsInPeriod.has(v.id)
    );
    const attestationTrackedPool =
      vehiclesWithConfiguredAttestation.length > 0 ? vehiclesWithConfiguredAttestation : attestationVehicles;

    const attestationTotalPersons = attestationTrackedPool.length;
    const attestationOnTimeCount = attestationTrackedPool.filter((v) => {
      if (inspectedVehicleIdsInPeriod.has(v.id)) return true;
      if (v.autorisation_expiry_date) {
        const exp = new Date(v.autorisation_expiry_date);
        const expDay = new Date(exp.getFullYear(), exp.getMonth(), exp.getDate());
        return expDay.getTime() >= todayMidnight.getTime();
      }
      return false;
    }).length;

    const attestationOnTimeRate =
      attestationTotalPersons > 0
        ? Number(((attestationOnTimeCount / attestationTotalPersons) * 100).toFixed(1))
        : 100;
    const targetAttestationOnTimeRate = targetRangeInfo.targetAttestationRate || 90;
    const attestationAttainmentPct = Number(
      Math.min(150, (attestationOnTimeRate / targetAttestationOnTimeRate) * 100).toFixed(1)
    );

    // KPI 3: % of Tickets Resolved (Target: >= effective SLA resolution rate)
    const unlinkedFieldTasks = fieldTasks.filter(
      (ft) => !ft.linked_ticket_id && ft.status !== "FAILED" && ft.status !== "Failed"
    );
    const resolvedMaintenanceTickets = allPeriodTickets.filter(
      (t) =>
        t.status === "RESOLVED" ||
        t.field_status === "COMPLETED" ||
        t.field_status === "PICKED_UP"
    ).length;
    const resolvedUnlinkedTasks = unlinkedFieldTasks.filter(
      (ft) => ft.status === "COMPLETED" || ft.status === "Completed"
    ).length;

    const ticketsTotalCount = allPeriodTickets.length + unlinkedFieldTasks.length;
    const ticketsResolvedCount = resolvedMaintenanceTickets + resolvedUnlinkedTasks;
    const ticketResolutionRate =
      ticketsTotalCount > 0
        ? Number(((ticketsResolvedCount / ticketsTotalCount) * 100).toFixed(1))
        : 100;
    const targetTicketResolutionRate = targetRangeInfo.targetSlaResolutionRate || 95;
    const ticketResolutionAttainmentPct = Number(
      Math.min(150, (ticketResolutionRate / targetTicketResolutionRate) * 100).toFixed(1)
    );

    // KPI 4: AVG Number of Days Car Can Stay as Missing Documents (Target: <= effective days)
    const missingDocVehicles = allFleetVehicles.filter((v) => v.status === "missing_document");
    const activeMissingDocDurations = missingDocVehicles.map((v) =>
      v.total_downtime_days && v.total_downtime_days > 0
        ? v.total_downtime_days
        : Number(Math.max(0.1, (now.getTime() - new Date(v.updated_at).getTime()) / (1000 * 60 * 60 * 24)).toFixed(1))
    );

    const targetMaxMissingDocsDays = targetRangeInfo.targetMaxMissingDocsDays || 3.0;
    const avgDaysMissingDocs =
      activeMissingDocDurations.length > 0
        ? Number((activeMissingDocDurations.reduce((a, b) => a + b, 0) / activeMissingDocDurations.length).toFixed(1))
        : 3.0;

    const isMissingDocsCompliant = avgDaysMissingDocs <= targetMaxMissingDocsDays;
    const missingDocsAttainmentPct =
      avgDaysMissingDocs <= targetMaxMissingDocsDays
        ? Math.min(120, Number((100 + (targetMaxMissingDocsDays - avgDaysMissingDocs) * 5).toFixed(1)))
        : Math.max(0, Number(((targetMaxMissingDocsDays / avgDaysMissingDocs) * 100).toFixed(1)));

    // Composite Team Attainment % across all 4 KPIs (working-day-weighted)
    const fieldSupervisorTeamAttainmentPct = Number(
      (
        (wFieldMission * Math.min(150, missionTimeAttainmentPct) +
          wFieldAttestation * Math.min(150, attestationAttainmentPct) +
          wFieldTickets * Math.min(150, ticketResolutionAttainmentPct) +
          wFieldMissingDocs * Math.min(150, missingDocsAttainmentPct)) /
        fieldWeightSum
      ).toFixed(1)
    );
    const fieldSupervisorBonusEarnedMAD = Math.min(
      1000,
      Math.round(1000 * (fieldSupervisorTeamAttainmentPct / 100))
    );

    // 7. Build Team Leaderboard with individual & team attribution
    const leaderboard = users.map((u) => {
      let dept = "Operations";
      let keyMetric = "Tasks";
      let actual = 0;
      let target = scaledTasksTarget;
      let unit = "";
      let bonusEarnedMAD = 0;
      let teamName = "Opérations";
      let teamAttainmentPct = 100;

      const uName = (u.fullName || u.name || "").toLowerCase();
      const uEmail = (u.email || "").toLowerCase();

      const userHandledTraffic = allTrafficLeadsInRange.filter((l) => {
        const h = ((l as any).handled_by || "").toLowerCase();
        const n = (l.notes || "").toLowerCase();
        return h.includes(uName) || h.includes(uEmail) || n.includes(uName) || n.includes(uEmail) || userFixedLeadIds.has(l.id);
      });

      const userCalls = userHandledTraffic.length;
      const userTrainings = userHandledTraffic.filter(
        (l) => l.brand_status === "Training fixed"
      ).length;

      if (u.role === "LEAD_ACQUISITION_JR" || u.role === "BRAND_MANAGER" || uName.includes("nour") || uName.includes("kaoutar")) {
        dept = "Acquisition Prospects";
        teamName = "Traffic Acquisition (Nour & Kaoutar)";
        keyMetric = "Formations Fixées";
        actual = userTrainings > 0 ? userTrainings : trafficTrainingFixed;
        target = scaledTrainingTarget;
        unit = "leads";
        teamAttainmentPct = trafficTeamAttainmentPct;
        bonusEarnedMAD = trafficTeamBonusEarnedMAD;
      } else if (u.role === "ONBOARDING_SPECIALIST" || uName.includes("ayoub gsaib")) {
        dept = "Formation & Onboarding";
        teamName = "Onboarding Specialist (Ayoub Gsaib)";
        keyMetric = "Précommandes / Affect.";
        const userPreorders = trainingLeads.filter(
          (l: any) => l.training_status === "Assign vehicle" || l.training_status === "Accept offer" || l.training_status === "Preorder"
        ).length;
        actual = userPreorders > 0 ? userPreorders : onboardingPreorderAssignedTotal;
        target = scaledPreordersTarget;
        unit = "drivers";
        teamAttainmentPct = onboardingTeamAttainmentPct;
        bonusEarnedMAD = onboardingBonusEarnedMAD;
      } else if (u.role === "FLEET_PERF_MANAGER" || uName.includes("salma") || uName.includes("mohamed aziz") || uName.includes("mehdi")) {
        dept = "Performance Flotte & Recouvrement";
        if (uName.includes("mehdi") || u.email.includes("mehdi")) {
          teamName = `Fleet Performance (Mehdi Elyattouti · ${mehdiFleet.vehiclesCount} Véhicules)`;
          keyMetric = `Cash (${mehdiFleet.collectionRecoveryRate}%) · ${mehdiFleet.vehiclesCount} Véhicules`;
          actual = mehdiFleet.collectionRecoveryRate;
          target = targetMinCollectionRate;
          unit = "% (50%-60%)";
          teamAttainmentPct = mehdiFleet.teamAttainmentPct;
          bonusEarnedMAD = mehdiFleet.bonusEarnedMAD;
        } else if (uName.includes("aziz") || u.email.includes("aziz")) {
          teamName = `Fleet Performance (Mohamed Aziz · ${azizFleet.vehiclesCount} Véhicules)`;
          keyMetric = `Cash (${azizFleet.collectionRecoveryRate}%) · ${azizFleet.vehiclesCount} Véhicules`;
          actual = azizFleet.collectionRecoveryRate;
          target = targetMinCollectionRate;
          unit = "% (50%-60%)";
          teamAttainmentPct = azizFleet.teamAttainmentPct;
          bonusEarnedMAD = azizFleet.bonusEarnedMAD;
        } else {
          teamName = "Fleet Performance (Salma Abouri)";
          keyMetric = `Cash (${allFleet.collectionRecoveryRate}%) · Flotte Globale`;
          actual = allFleet.collectionRecoveryRate;
          target = targetMinCollectionRate;
          unit = "% (50%-60%)";
          teamAttainmentPct = allFleet.teamAttainmentPct;
          bonusEarnedMAD = allFleet.bonusEarnedMAD;
        }
      } else if (u.role === "FIELD_SUPERVISOR" || uName.includes("hamza") || uName.includes("ayoub rassid")) {
        dept = "Opérations Terrain";
        teamName = "Field Supervisor (Hamza & Ayoub Rassid)";
        keyMetric = "Missions (≤3h) · Attest. (90%) · Tickets (95%) · Docs (≤3j)";
        actual = ticketResolutionRate;
        target = targetTicketResolutionRate;
        unit = "% résolus";
        teamAttainmentPct = fieldSupervisorTeamAttainmentPct;
        bonusEarnedMAD = fieldSupervisorBonusEarnedMAD;
      } else if (u.role === "OPS_MANAGER" || u.role === "ADMIN") {
        dept = "Direction des Opérations";
        teamName = "Executive";
        keyMetric = "Disponibilité Flotte";
        actual = 95;
        target = targets.target_fleet_uptime;
        unit = "%";
        teamAttainmentPct = 100;
        bonusEarnedMAD = 1000;
      } else if (u.role === "FINANCE_OFFICER") {
        dept = "Finance & Assurance";
        teamName = "Finance";
        keyMetric = "Encaissements MAD";
        actual = totalEveningCollectedMAD;
        target = totalMorningTargetMAD * 0.6;
        unit = "MAD";
        teamAttainmentPct = 100;
        bonusEarnedMAD = 1000;
      }

      const individualAttainmentPct =
        uName.includes("mehdi") || u.email.includes("mehdi")
          ? mehdiFleet.collectionAttainmentPct
          : uName.includes("aziz") || u.email.includes("aziz")
          ? azizFleet.collectionAttainmentPct
          : u.role === "FLEET_PERF_MANAGER" || uName.includes("salma")
          ? collectionAttainmentPct
          : u.role === "FIELD_SUPERVISOR" || uName.includes("hamza") || uName.includes("ayoub rassid")
          ? fieldSupervisorTeamAttainmentPct
          : target > 0
          ? Number(((actual / target) * 100).toFixed(1))
          : 100;

      let status: "EXCEEDED" | "ON_TRACK" | "BEHIND" = "ON_TRACK";
      if (teamAttainmentPct >= 100) status = "EXCEEDED";
      else if (teamAttainmentPct < 80) status = "BEHIND";

      return {
        id: u.id,
        name: u.fullName || u.name,
        email: u.email,
        role: u.role,
        department: dept,
        teamName,
        keyMetric,
        actual,
        target,
        unit,
        attainmentPct: teamAttainmentPct,
        individualAttainmentPct,
        bonusEarnedMAD,
        bonusBudgetMAD: 1000,
        status,
      };
    }).sort((a, b) => b.attainmentPct - a.attainmentPct);

    // 8. Generate Daily Trends Array
    const dailyTimeline: any[] = [];
    const curr = new Date(startDate);
    while (curr <= endDate) {
      const dateKey = curr.toISOString().split("T")[0];

      const dayTrafficLeads = allTrafficLeadsInRange.filter((l) => {
        const ts = l.status_changed_at;
        return ts && new Date(ts).toISOString().split("T")[0] === dateKey;
      });

      const dayCalls = dayTrafficLeads.length;
      const dayTrainings = dayTrafficLeads.filter(
        (l) => l.brand_status === "Training fixed"
      ).length;

      const dayPaymentLedgers = paymentLedgers.filter(
        (p) => p.paymentDate && new Date(p.paymentDate).toISOString().split("T")[0] === dateKey
      );
      const dayDailyCols = dailyCollections.filter(
        (c) => c.date && new Date(c.date).toISOString().split("T")[0] === dateKey
      );
      const dayCollectedMAD =
        dayPaymentLedgers.reduce(
          (acc, row) =>
            acc +
            (Number(row.clearedMAD) ||
              (Number(row.calculatedDelta) && Number(row.calculatedDelta) > 0 ? Number(row.calculatedDelta) : 0)),
          0
        ) || dayDailyCols.reduce((acc, row) => acc + (Number(row.collected_total) || 0), 0);

      const dayTasks = fieldTasks.filter(
        (t) => t.created_at && new Date(t.created_at).toISOString().split("T")[0] === dateKey
      );
      const dayTasksDone = dayTasks.filter((t) => t.status === "Completed" || t.status === "COMPLETED").length;

      const dayTargetSnapshot = getTargetForDate(dateKey, historyList, targets);

      dailyTimeline.push({
        date: dateKey,
        calls: dayCalls,
        targetCalls: dayTargetSnapshot.target_daily_calls,
        trainings: dayTrainings,
        targetTrainings: dayTargetSnapshot.target_daily_training_fixed,
        targetAttended: dayTargetSnapshot.target_daily_attended,
        targetPreorders: dayTargetSnapshot.target_daily_preorders,
        collectedMAD: dayCollectedMAD,
        tasksDone: dayTasksDone,
      });

      curr.setDate(curr.getDate() + 1);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 9. INDIVIDUAL 9-AVATAR PERFORMANCE STUDIO ENGINE (`agentProfiles`)
    // Strictly aligned with confirmed GoCab role assignments:
    //  - Kaoutar Ouardi: Individual Outbound Calls, Trainings Fixed & Conversion
    //  - Nour Abouri: Brand & Traffic (Inbound Leads Generated + Global Team Conversion)
    //  - Salma Abouri: Assurance, Sinistres & Support Garage (Sinistres, Garage ≤10j, Rappels Réparations, SLA Tickets)
    //  - Ayoub Gsaib: Onboarding & Formation KYC (Présents, Précommandes/Affectations, Vélocité Parc ≤1j)
    //  - Mohamed Aziz: Fleet Performance — Aziz Portfolio (52 véh.)
    //  - Mehdi Elyattouti: Fleet Performance — Mehdi Portfolio (50 véh.)
    //  - Hamza Rassid: Field Supervisor (4 KPIs Terrain + Compteur Individuel Hamza)
    //  - Ayoub Rassid: Field Supervisor (4 KPIs Terrain + Compteur Individuel Ayoub)
    //  - Mouad Koudia: Director of Operations (Score Composite Global 5 Pôles)
    // ═══════════════════════════════════════════════════════════════════════
    const dateKeysList = dailyTimeline.map((d) => d.date as string);

    // A) Activity log attribution for Kaoutar vs Nour (preserves credit even after Ayoub Gsaib updates lead in Training)
    const kaoutarCallLeadIds = new Set<string>();
    const kaoutarFixedLeadIds = new Set<string>();
    const kaoutarCallsByDate = new Map<string, Set<string>>();
    const kaoutarFixedByDate = new Map<string, Set<string>>();

    const nourCallLeadIds = new Set<string>();
    const nourFixedLeadIds = new Set<string>();

    (periodLeadActivityLogs as any[]).forEach((log) => {
      const ag = (log.agent || "").toLowerCase();
      const det = (log.detail || "").toLowerCase();
      const dKey = log.created_at ? new Date(log.created_at).toISOString().split("T")[0] : "";
      const isFixedLog = det.includes("training fixed") || det.includes("training_pipeline");

      if (ag.includes("kaoutar")) {
        kaoutarCallLeadIds.add(log.lead_id);
        if (dKey) {
          if (!kaoutarCallsByDate.has(dKey)) kaoutarCallsByDate.set(dKey, new Set());
          kaoutarCallsByDate.get(dKey)!.add(log.lead_id);
        }
        if (isFixedLog) {
          kaoutarFixedLeadIds.add(log.lead_id);
          if (dKey) {
            if (!kaoutarFixedByDate.has(dKey)) kaoutarFixedByDate.set(dKey, new Set());
            kaoutarFixedByDate.get(dKey)!.add(log.lead_id);
          }
        }
      } else if (ag.includes("nour")) {
        nourCallLeadIds.add(log.lead_id);
        if (isFixedLog) nourFixedLeadIds.add(log.lead_id);
      }
    });

    // Kaoutar's individual calls & trainings fixed
    const kaoutarLeadsInRange = allTrafficLeadsInRange.filter((l) => {
      const h = (l.handled_by || "").toLowerCase();
      const n = (l.notes || "").toLowerCase();
      return (
        h.includes("kaoutar") ||
        n.includes("kaoutar") ||
        kaoutarCallLeadIds.has(l.id) ||
        kaoutarFixedLeadIds.has(l.id)
      );
    });
    // Include leads in Training/Vehicle Assignment credited to Kaoutar via LeadActivityLog
    const kaoutarExtraLogLeads = allLeads.filter(
      (l) =>
        (kaoutarCallLeadIds.has(l.id) || kaoutarFixedLeadIds.has(l.id)) &&
        !kaoutarLeadsInRange.some((kl) => kl.id === l.id)
    );
    const kaoutarAllPeriodLeads = [...kaoutarLeadsInRange, ...kaoutarExtraLogLeads];
    const kaoutarCallsCount = kaoutarAllPeriodLeads.length;
    const kaoutarFixedCount = kaoutarAllPeriodLeads.filter(
      (l) =>
        l.brand_status === "Training fixed" ||
        l.board_column === "TRAINING_PIPELINE" ||
        l.board_column === "VEHICLE_ASSIGNMENT" ||
        kaoutarFixedLeadIds.has(l.id)
    ).length;
    const kaoutarAttendedCount = kaoutarAllPeriodLeads.filter(isAttendedLead).length;
    const kaoutarConvRate =
      kaoutarCallsCount > 0 ? Number(((kaoutarFixedCount / kaoutarCallsCount) * 100).toFixed(1)) : 0;

    const kaoutarCallsAtt = scaledCallsTarget > 0 ? (kaoutarCallsCount / scaledCallsTarget) * 100 : 0;
    const kaoutarFixedAtt = scaledTrainingTarget > 0 ? (kaoutarFixedCount / scaledTrainingTarget) * 100 : 0;
    const kaoutarConvAtt = (kaoutarConvRate / effectiveLeadConvRate) * 100;
    const kaoutarAttainmentPct = Number(
      (
        (wTrafficCalls * Math.min(150, kaoutarCallsAtt) +
          wTrafficTraining * Math.min(150, kaoutarFixedAtt) +
          wTrafficConversion * Math.min(150, kaoutarConvAtt)) /
        trafficWeightSum
      ).toFixed(1)
    );
    const kaoutarBonusMAD = Math.min(1000, Math.round(1000 * (kaoutarAttainmentPct / 100)));

    const kaoutarSeries = dateKeysList.map((dKey) => {
      const snap = getTargetForDate(dKey, historyList, targets);
      const directSet = new Set<string>(kaoutarCallsByDate.get(dKey) || []);
      const fixedSet = new Set<string>(kaoutarFixedByDate.get(dKey) || []);
      allTrafficLeadsInRange.forEach((l) => {
        const ts = l.status_changed_at ? new Date(l.status_changed_at).toISOString().split("T")[0] : "";
        if (ts === dKey && ((l.handled_by || "").toLowerCase().includes("kaoutar") || kaoutarCallLeadIds.has(l.id))) {
          directSet.add(l.id);
          if (l.brand_status === "Training fixed") fixedSet.add(l.id);
        }
      });
      return {
        date: dKey,
        actual: directSet.size,
        target: snap.target_daily_calls,
        secondary: fixedSet.size,
        unit: "appels",
      };
    });

    // B) Nour Abouri — Brand & Traffic (Inbound Leads Generated + Global Team Conversion)
    const inboundLeadsInRange = allLeads.filter((l) => {
      if (!l.created_at) return false;
      const cd = new Date(l.created_at);
      return cd >= startDate && cd <= endDate;
    });
    const inboundLeadsCount = inboundLeadsInRange.length;
    const nourDirectLeads = allTrafficLeadsInRange.filter((l) => {
      const h = (l.handled_by || "").toLowerCase();
      return h.includes("nour") || nourCallLeadIds.has(l.id);
    });
    const nourDirectCalls = Math.max(nourDirectLeads.length, nourCallLeadIds.size);

    const inboundTarget = Math.max(1, scaledCallsTarget);
    const nourInboundAtt = (inboundLeadsCount / inboundTarget) * 100;
    const nourTeamFixedAtt = scaledTrainingTarget > 0 ? (trafficTrainingFixed / scaledTrainingTarget) * 100 : 0;
    const nourTeamConvAtt = (trafficTrainingFixedRate / effectiveLeadConvRate) * 100;
    const nourAttainmentPct = Number(
      (
        (wTrafficCalls * Math.min(150, nourInboundAtt) +
          wTrafficTraining * Math.min(150, nourTeamFixedAtt) +
          wTrafficConversion * Math.min(150, nourTeamConvAtt)) /
        trafficWeightSum
      ).toFixed(1)
    );
    const nourBonusMAD = Math.min(1000, Math.round(1000 * (nourAttainmentPct / 100)));

    const nourSeries = dateKeysList.map((dKey) => {
      const snap = getTargetForDate(dKey, historyList, targets);
      const dayInbound = inboundLeadsInRange.filter(
        (l) => l.created_at && new Date(l.created_at).toISOString().split("T")[0] === dKey
      ).length;
      const dayTeamFixed = allTrafficLeadsInRange.filter(
        (l) =>
          l.brand_status === "Training fixed" &&
          l.status_changed_at &&
          new Date(l.status_changed_at).toISOString().split("T")[0] === dKey
      ).length;
      return {
        date: dKey,
        actual: dayInbound,
        target: snap.target_daily_calls,
        secondary: dayTeamFixed,
        unit: "leads générés",
      };
    });

    // C) Salma Abouri — Assurance, Sinistres & Support Garage
    const todayDateStr = now.toISOString().split("T")[0];
    const totalClaimsCount = (allAccidentClaims as any[]).length;
    const closedClaimsCount = (allAccidentClaims as any[]).filter(
      (c) => c.timeline_step === "VEHICLE_BACK"
    ).length;
    const activeClaimsCount = totalClaimsCount - closedClaimsCount;
    // Active claims updated within <= 7 days OR closed claims count as on-schedule dossier management
    const claimsOnTrackCount = (allAccidentClaims as any[]).filter((c) => {
      if (c.timeline_step === "VEHICLE_BACK") return true;
      const upd = new Date(c.step_updated_at || c.updated_at || c.created_at);
      const daysSinceUpdate = (now.getTime() - upd.getTime()) / (1000 * 60 * 60 * 24);
      return daysSinceUpdate <= 7;
    }).length;
    const claimsFollowupRate =
      totalClaimsCount > 0 ? Number(((claimsOnTrackCount / totalClaimsCount) * 100).toFixed(1)) : 100;
    const claimsFollowupAtt = Math.min(150, Number(((claimsFollowupRate / 85) * 100).toFixed(1)));

    const totalRemindersCount = (allRepairReminders as any[]).length;
    const overdueRemindersCount = (allRepairReminders as any[]).filter(
      (r) => r.status === "PENDING" && r.reminder_date && r.reminder_date < todayDateStr
    ).length;
    const onTimeRemindersCount = Math.max(0, totalRemindersCount - overdueRemindersCount);
    const remindersOnTimeRate =
      totalRemindersCount > 0 ? Number(((onTimeRemindersCount / totalRemindersCount) * 100).toFixed(1)) : 100;
    const remindersAtt = Math.min(150, Number(((remindersOnTimeRate / 90) * 100).toFixed(1)));

    const salmaGarageAvgDays = allFleet.avgDaysInMaintenance;
    const salmaGarageAtt = allFleet.maintenanceAttainmentPct;
    const salmaTicketsRate = ticketResolutionRate;
    const salmaTicketsAtt = ticketResolutionAttainmentPct;

    const salmaAttainmentPct = Number(
      (
        0.30 * Math.min(150, claimsFollowupAtt) +
        0.25 * Math.min(150, salmaGarageAtt) +
        0.25 * Math.min(150, remindersAtt) +
        0.20 * Math.min(150, salmaTicketsAtt)
      ).toFixed(1)
    );
    const salmaBonusMAD = Math.min(1000, Math.round(1000 * (salmaAttainmentPct / 100)));

    const salmaSeries = dateKeysList.map((dKey) => {
      const dayClaimsMoved = (allAccidentClaims as any[]).filter((c) => {
        const uKey = c.updated_at ? new Date(c.updated_at).toISOString().split("T")[0] : "";
        const sKey = c.step_updated_at ? new Date(c.step_updated_at).toISOString().split("T")[0] : "";
        return uKey === dKey || sKey === dKey;
      }).length;
      const dayTicketsResolved = allPeriodTickets.filter((t) => {
        const rKey = t.resolved_at ? new Date(t.resolved_at).toISOString().split("T")[0] : "";
        const cKey = t.created_at ? new Date(t.created_at).toISOString().split("T")[0] : "";
        return rKey === dKey || (t.status === "RESOLVED" && cKey === dKey);
      }).length;
      return {
        date: dKey,
        actual: dayClaimsMoved + dayTicketsResolved,
        target: 4,
        secondary: dayClaimsMoved,
        unit: "dossiers & SAV",
      };
    });

    // D) Ayoub Gsaib — Onboarding Specialist (Daily Present & Assigned Timeline)
    const ayoubGsaibSeries = dateKeysList.map((dKey) => {
      const snap = getTargetForDate(dKey, historyList, targets);
      const dayAttended = trainingLeads.filter((l) => {
        if (!isAttendedLead(l)) return false;
        const pKey = l.presence_confirmed_at ? new Date(l.presence_confirmed_at).toISOString().split("T")[0] : "";
        const rKey = l.reminder_date ? new Date(l.reminder_date).toISOString().split("T")[0] : "";
        const sKey = l.status_changed_at ? new Date(l.status_changed_at).toISOString().split("T")[0] : "";
        return pKey === dKey || (!pKey && rKey === dKey) || (!pKey && !rKey && sKey === dKey);
      }).length;
      const dayAssignedPre = trainingLeads.filter((l) => {
        const isConv =
          l.board_column === "VEHICLE_ASSIGNMENT" ||
          l.training_status === "Assign vehicle" ||
          l.training_status === "Accept offer" ||
          l.training_status === "Preorder";
        if (!isConv) return false;
        const sKey = l.status_changed_at ? new Date(l.status_changed_at).toISOString().split("T")[0] : "";
        const uKey = l.updated_at ? new Date(l.updated_at).toISOString().split("T")[0] : "";
        return sKey === dKey || (!sKey && uKey === dKey);
      }).length;
      return {
        date: dKey,
        actual: dayAttended,
        target: snap.target_daily_attended,
        secondary: dayAssignedPre,
        unit: "présents",
      };
    });

    // E) Aziz & Mehdi Individual Daily Collection Curves
    const buildFleetManagerSeries = (mgrKey: "aziz" | "mehdi") =>
      dateKeysList.map((dKey) => {
        let dayExp = 0;
        let dayCol = 0;
        paymentLedgers.forEach((row) => {
          const rKey = row.paymentDate ? new Date(row.paymentDate).toISOString().split("T")[0] : "";
          if (rKey !== dKey) return;
          const vId = row.driver?.assignedVehicle?.id;
          const col = vId ? (vehicleCollectorMap.get(vId) || "aziz") : "aziz";
          if (col !== mgrKey) return;
          dayExp += Number(row.expectedMAD) || 300;
          dayCol +=
            Number(row.clearedMAD) ||
            (Number(row.calculatedDelta) && Number(row.calculatedDelta) > 0
              ? Number(row.calculatedDelta)
              : 0);
        });
        const pct = dayExp > 0 ? Math.min(120, Math.round((dayCol / dayExp) * 100)) : 0;
        const daySnap = getTargetForDate(dKey, historyList, targets);
        return {
          date: dKey,
          actual: pct,
          target: daySnap.target_collection_rate || targetMaxCollectionRate,
          secondary: Math.round(dayCol / 100),
          unit: "% cash",
        };
      });

    const azizSeries = buildFleetManagerSeries("aziz");
    const mehdiSeries = buildFleetManagerSeries("mehdi");

    // F) Hamza Rassid vs Ayoub Rassid Individual Field Supervisor Attribution
    const buildFieldSupervisorProfile = (supKey: "hamza" | "ayoub_rassid") => {
      const matchTask = (assignedTo: string | null | undefined) => {
        const a = (assignedTo || "").toLowerCase();
        return supKey === "hamza" ? a.includes("hamza") : a.includes("ayoub");
      };
      const matchInspector = (inspName: string | null | undefined) => {
        const a = (inspName || "").toLowerCase();
        return supKey === "hamza" ? a.includes("hamza") : a.includes("ayoub");
      };

      const myTasks = fieldTasks.filter((t) => matchTask(t.assigned_to));
      const myCompleted = myTasks.filter((t) => t.status === "Completed" || t.status === "COMPLETED");
      const myHoursList = myCompleted.map((task) => {
        if (task.recovery_duration_hours && task.recovery_duration_hours > 0) return task.recovery_duration_hours;
        if (task.completed_at) {
          return Math.max(0.2, (new Date(task.completed_at).getTime() - new Date(task.created_at).getTime()) / (1000 * 60 * 60));
        }
        return task.duration_hours || 2.0;
      });
      const myAvgHours =
        myHoursList.length > 0
          ? Number((myHoursList.reduce((a, b) => a + b, 0) / myHoursList.length).toFixed(1))
          : avgHoursMissionCompletion;

      const myMissionAtt =
        myAvgHours <= targetMaxMissionHours
          ? Math.min(120, Number((100 + (targetMaxMissionHours - myAvgHours) * 10).toFixed(1)))
          : Math.max(0, Number(((targetMaxMissionHours / myAvgHours) * 100).toFixed(1)));

      const myInspectionsCount = inspections.filter((i) => matchInspector(i.inspector_name)).length;

      const myCompositeAtt = Number(
        (
          (wFieldMission * Math.min(150, myMissionAtt) +
            wFieldAttestation * Math.min(150, attestationAttainmentPct) +
            wFieldTickets * Math.min(150, ticketResolutionAttainmentPct) +
            wFieldMissingDocs * Math.min(150, missingDocsAttainmentPct)) /
          fieldWeightSum
        ).toFixed(1)
      );
      const myBonusMAD = Math.min(1000, Math.round(1000 * (myCompositeAtt / 100)));

      const mySeries = dateKeysList.map((dKey) => {
        const dayDone = myCompleted.filter((t) => {
          const cKey = t.completed_at
            ? new Date(t.completed_at).toISOString().split("T")[0]
            : t.created_at
            ? new Date(t.created_at).toISOString().split("T")[0]
            : "";
          return cKey === dKey;
        }).length;
        const dayInsp = inspections.filter(
          (i) =>
            matchInspector(i.inspector_name) &&
            i.inspection_date &&
            new Date(i.inspection_date).toISOString().split("T")[0] === dKey
        ).length;
        return {
          date: dKey,
          actual: dayDone + dayInsp,
          target: 3,
          secondary: dayInsp,
          unit: "interventions",
        };
      });

      const supLabel = supKey === "hamza" ? "Hamza" : "Ayoub R.";
      return {
        missionsDone: myCompleted.length,
        missionsTotal: myTasks.length,
        inspectionsDone: myInspectionsCount,
        avgHours: myAvgHours,
        missionAtt: myMissionAtt,
        attainmentPct: myCompositeAtt,
        bonusMAD: myBonusMAD,
        series: mySeries,
        details: [
          {
            kpi: `Temps Moyen Mission ${supLabel} (≤ ${targetMaxMissionHours}h)`,
            actual: `${myAvgHours} h (${myCompleted.length} finies)`,
            target: `≤ ${targetMaxMissionHours} h`,
            rawAttainmentPct: Number(myMissionAtt.toFixed(1)),
            weightPct: wFieldMission,
          },
          {
            kpi: `Attestations Générées à Temps (≥ ${targetAttestationOnTimeRate}%)`,
            actual: `${attestationOnTimeRate}%`,
            target: `≥ ${targetAttestationOnTimeRate}%`,
            rawAttainmentPct: Number(attestationAttainmentPct.toFixed(1)),
            weightPct: wFieldAttestation,
          },
          {
            kpi: `Tickets Support Résolus (≥ ${targetTicketResolutionRate}%)`,
            actual: `${ticketResolutionRate}%`,
            target: `≥ ${targetTicketResolutionRate}%`,
            rawAttainmentPct: Number(ticketResolutionAttainmentPct.toFixed(1)),
            weightPct: wFieldTickets,
          },
          {
            kpi: `Véhicules Docs Manquants (≤ ${targetMaxMissingDocsDays}j)`,
            actual: `${avgDaysMissingDocs} jours`,
            target: `≤ ${targetMaxMissingDocsDays} jours`,
            rawAttainmentPct: Number(missingDocsAttainmentPct.toFixed(1)),
            weightPct: wFieldMissingDocs,
          },
        ],
      };
    };

    const hamzaSup = buildFieldSupervisorProfile("hamza");
    const ayoubRassidSup = buildFieldSupervisorProfile("ayoub_rassid");

    // G) Mouad Koudia — Director of Operations Composite across all 5 Poles
    const mouadAttainmentPct = Number(
      (
        (kaoutarAttainmentPct * 0.5 + nourAttainmentPct * 0.5) * 0.20 +
        onboardingTeamAttainmentPct * 0.20 +
        ((azizFleet.teamAttainmentPct + mehdiFleet.teamAttainmentPct) / 2) * 0.25 +
        salmaAttainmentPct * 0.15 +
        fieldSupervisorTeamAttainmentPct * 0.20
      ).toFixed(1)
    );
    const mouadBonusMAD = Math.min(1000, Math.round(1000 * (mouadAttainmentPct / 100)));

    const mouadSeries = dateKeysList.map((dKey, idx) => {
      const kPct = kaoutarSeries[idx]?.target > 0 ? Math.min(130, (kaoutarSeries[idx].actual / kaoutarSeries[idx].target) * 100) : 80;
      const oPct = ayoubGsaibSeries[idx]?.target > 0 ? Math.min(130, (ayoubGsaibSeries[idx].actual / ayoubGsaibSeries[idx].target) * 100) : 75;
      const fPct = ((azizSeries[idx]?.actual || 0) + (mehdiSeries[idx]?.actual || 0)) / 2;
      const scoreDay = Math.round(0.35 * kPct + 0.30 * oPct + 0.35 * (fPct > 0 ? Math.min(120, (fPct / 50) * 100) : 75));
      return {
        date: dKey,
        actual: scoreDay,
        target: 100,
        secondary: Math.round((dailyTimeline[idx]?.collectedMAD || 0) / 1000),
        unit: "pts ops",
      };
    });

    // Compute clean Rank #1..#9 strictly among the 9 GoCab team avatars
    const rawNineRoster = [
      { key: "nour", attainmentPct: nourAttainmentPct },
      { key: "kaoutar", attainmentPct: kaoutarAttainmentPct },
      { key: "salma", attainmentPct: salmaAttainmentPct },
      { key: "ayoub_gsaib", attainmentPct: onboardingTeamAttainmentPct },
      { key: "aziz", attainmentPct: azizFleet.teamAttainmentPct },
      { key: "mehdi", attainmentPct: mehdiFleet.teamAttainmentPct },
      { key: "hamza", attainmentPct: hamzaSup.attainmentPct },
      { key: "ayoub_rassid", attainmentPct: ayoubRassidSup.attainmentPct },
      { key: "mouad", attainmentPct: mouadAttainmentPct },
    ].sort((a, b) => b.attainmentPct - a.attainmentPct);

    const rankByKey: Record<string, number> = {};
    rawNineRoster.forEach((item, index) => {
      rankByKey[item.key] = index + 1;
    });

    const agentProfiles = {
      kaoutar: {
        personaId: "kaoutar",
        departmentTag: "Prospection & Qualification Téléphonique",
        actionTab: "leads",
        actionLabel: "Ouvrir mes Prospects",
        emblemTitle: "Acquisition Pro",
        attainmentPct: kaoutarAttainmentPct,
        bonusMAD: kaoutarBonusMAD,
        rank: rankByKey.kaoutar,
        heroStats: [
          {
            label: "Mes Appels",
            value: String(kaoutarCallsCount),
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, kaoutarCallsAtt),
          },
          {
            label: "Mes Fixées",
            value: String(kaoutarFixedCount),
            dotColor: "#C8DF66",
            progressPct: Math.min(100, kaoutarFixedAtt),
          },
          {
            label: "Ma Conversion",
            value: `${kaoutarConvRate}%`,
            dotColor: "#34D399",
            progressPct: Math.min(100, kaoutarConvAtt),
          },
          {
            label: "Présents Issus",
            value: String(kaoutarAttendedCount),
            dotColor: "#F59E0B",
            progressPct: Math.min(100, (kaoutarAttendedCount / Math.max(1, kaoutarFixedCount)) * 100),
          },
        ],
        series: kaoutarSeries,
        details: [
          {
            title: "Appels de Prospection Réalisés (Kaoutar)",
            subtitle: `Pondération ${wTrafficCalls}% · Acquisition Individuelle`,
            actualLabel: `${kaoutarCallsCount} appels`,
            targetLabel: `Cible ${scaledCallsTarget} appels (${Number(kaoutarCallsAtt.toFixed(1))}%)`,
            attainmentPct: Number(kaoutarCallsAtt.toFixed(1)),
            weightPct: wTrafficCalls,
          },
          {
            title: "Formations Fixées (Kaoutar)",
            subtitle: `Pondération ${wTrafficTraining}% · Acquisition Individuelle`,
            actualLabel: `${kaoutarFixedCount} fixées`,
            targetLabel: `Cible ${scaledTrainingTarget} fixées (${Number(kaoutarFixedAtt.toFixed(1))}%)`,
            attainmentPct: Number(kaoutarFixedAtt.toFixed(1)),
            weightPct: wTrafficTraining,
          },
          {
            title: `Taux de Conversion Appel → Formation (${effectiveLeadConvRate}%)`,
            subtitle: `Pondération ${wTrafficConversion}% · Qualité Qualification`,
            actualLabel: `${kaoutarConvRate}%`,
            targetLabel: `Cible ≥ ${effectiveLeadConvRate}% (${Number(kaoutarConvAtt.toFixed(1))}%)`,
            attainmentPct: Number(kaoutarConvAtt.toFixed(1)),
            weightPct: wTrafficConversion,
          },
        ],
      },
      nour: {
        personaId: "nour",
        departmentTag: "Brand Management & Génération de Trafic",
        actionTab: "leads",
        actionLabel: "Ouvrir Campagnes & Leads",
        emblemTitle: "Brand & Trafic",
        attainmentPct: nourAttainmentPct,
        bonusMAD: nourBonusMAD,
        rank: rankByKey.nour,
        heroStats: [
          {
            label: "Leads Générés",
            value: String(inboundLeadsCount),
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, nourInboundAtt),
          },
          {
            label: "Fixées Équipe",
            value: String(trafficTrainingFixed),
            dotColor: "#C8DF66",
            progressPct: Math.min(100, nourTeamFixedAtt),
          },
          {
            label: "Conv. Globale",
            value: `${trafficTrainingFixedRate}%`,
            dotColor: "#34D399",
            progressPct: Math.min(100, nourTeamConvAtt),
          },
          {
            label: "Appels Nour",
            value: String(nourDirectCalls),
            dotColor: "#F59E0B",
            progressPct: Math.min(100, Math.max(25, nourDirectCalls * 2)),
          },
        ],
        series: nourSeries,
        details: [
          {
            title: "Volume de Leads Générés (Inbound Campagnes)",
            subtitle: `Pondération ${wTrafficCalls}% · Brand & Acquisition Trafic`,
            actualLabel: `${inboundLeadsCount} leads`,
            targetLabel: `Cible ${inboundTarget} leads (${Number(nourInboundAtt.toFixed(1))}%)`,
            attainmentPct: Number(nourInboundAtt.toFixed(1)),
            weightPct: wTrafficCalls,
          },
          {
            title: "Formations Fixées Équipe (Funnel Global)",
            subtitle: `Pondération ${wTrafficTraining}% · Performance Équipe Acquisition`,
            actualLabel: `${trafficTrainingFixed} fixées`,
            targetLabel: `Cible ${scaledTrainingTarget} fixées (${Number(nourTeamFixedAtt.toFixed(1))}%)`,
            attainmentPct: Number(nourTeamFixedAtt.toFixed(1)),
            weightPct: wTrafficTraining,
          },
          {
            title: `Taux de Conversion Global Trafic → Formation (${effectiveLeadConvRate}%)`,
            subtitle: `Pondération ${wTrafficConversion}% · Qualité du Trafic & Campagnes`,
            actualLabel: `${trafficTrainingFixedRate}%`,
            targetLabel: `Cible ≥ ${effectiveLeadConvRate}% (${Number(nourTeamConvAtt.toFixed(1))}%)`,
            attainmentPct: Number(nourTeamConvAtt.toFixed(1)),
            weightPct: wTrafficConversion,
          },
        ],
      },
      salma: {
        personaId: "salma",
        departmentTag: "Assurance, Sinistres & Support Garage",
        actionTab: "insurance",
        actionLabel: "Ouvrir Sinistres & Assurance",
        emblemTitle: "Pôle Sinistres",
        attainmentPct: salmaAttainmentPct,
        bonusMAD: salmaBonusMAD,
        rank: rankByKey.salma,
        heroStats: [
          {
            label: "Sinistres Suivis",
            value: `${claimsFollowupRate}%`,
            dotColor: "#C8DF66",
            progressPct: Math.min(100, claimsFollowupRate),
          },
          {
            label: "Dossiers Actifs",
            value: `${activeClaimsCount} véh.`,
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, (closedClaimsCount / Math.max(1, totalClaimsCount)) * 100),
          },
          {
            label: "Rappels à Jour",
            value: `${remindersOnTimeRate}%`,
            dotColor: "#34D399",
            progressPct: Math.min(100, remindersOnTimeRate),
          },
          {
            label: "SLA Tickets",
            value: `${salmaTicketsRate}%`,
            dotColor: "#F59E0B",
            progressPct: Math.min(100, salmaTicketsRate),
          },
        ],
        series: salmaSeries,
        details: [
          {
            title: "Suivi & Avancement Dossiers Sinistres (≤ 7j / étape)",
            subtitle: "Pondération 30% · Assurance & Indemnisations",
            actualLabel: `${claimsFollowupRate}% (${closedClaimsCount} clôturés / ${activeClaimsCount} actifs)`,
            targetLabel: `Cible ≥ 85% (${claimsFollowupAtt}%)`,
            attainmentPct: claimsFollowupAtt,
            weightPct: 30,
          },
          {
            title: `Délai Moyen Immobilisation Garage (≤ ${maxDaysInMaintenance}j)`,
            subtitle: "Pondération 25% · Rotation Véhicules Sinistrés",
            actualLabel: `${salmaGarageAvgDays}j (${allFleet.carsInMaintenanceCount} véh. garage)`,
            targetLabel: `Cible ≤ ${maxDaysInMaintenance} jours (${salmaGarageAtt}%)`,
            attainmentPct: salmaGarageAtt,
            weightPct: 25,
          },
          {
            title: "Rappels Réparations Planifiés à Jour (≥ 90%)",
            subtitle: "Pondération 25% · Planification Carrosserie & Garage",
            actualLabel: `${remindersOnTimeRate}% (${onTimeRemindersCount}/${totalRemindersCount} à jour)`,
            targetLabel: `Cible ≥ 90% (${remindersAtt}%)`,
            attainmentPct: remindersAtt,
            weightPct: 25,
          },
          {
            title: `SLA Résolution Tickets Support & Garage (≥ ${targetTicketResolutionRate}%)`,
            subtitle: "Pondération 20% · Assistance Chauffeurs & Garage",
            actualLabel: `${salmaTicketsRate}% (${ticketsResolvedCount}/${ticketsTotalCount})`,
            targetLabel: `Cible ≥ ${targetTicketResolutionRate}% (${salmaTicketsAtt}%)`,
            attainmentPct: salmaTicketsAtt,
            weightPct: 20,
          },
        ],
      },
      ayoub_gsaib: {
        personaId: "ayoub_gsaib",
        departmentTag: "Formation, KYC & Affectation Véhicules",
        actionTab: "training",
        actionLabel: "Ouvrir la Formation",
        emblemTitle: "Coach Onboarding",
        attainmentPct: onboardingTeamAttainmentPct,
        bonusMAD: onboardingBonusEarnedMAD,
        rank: rankByKey.ayoub_gsaib,
        heroStats: [
          {
            label: "Présents",
            value: String(onboardingAttendedCount),
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, attendedAttainment),
          },
          {
            label: "Affectés & Préc.",
            value: String(onboardingPreorderAssignedTotal),
            dotColor: "#C8DF66",
            progressPct: Math.min(100, preordersAttainment),
          },
          {
            label: "Show-up",
            value: `${onboardingShowupRate}%`,
            dotColor: "#34D399",
            progressPct: Math.min(100, (onboardingShowupRate / effectiveShowupRate) * 100),
          },
          {
            label: "Vélocité Parc",
            value: `${avgDaysCarAvailable}j`,
            dotColor: "#F59E0B",
            progressPct: Math.min(100, velocityScorePct),
          },
        ],
        series: ayoubGsaibSeries,
        details: [
          {
            title: `Présents en Session de Formation (Show-up ${effectiveShowupRate}%)`,
            subtitle: `Pondération ${wOnbAttended}% · Formation & KYC`,
            actualLabel: `${onboardingAttendedCount} présents`,
            targetLabel: `Cible ${scaledAttendedTarget} présents (${Number(attendedAttainment.toFixed(1))}%)`,
            attainmentPct: Number(attendedAttainment.toFixed(1)),
            weightPct: wOnbAttended,
          },
          {
            title: `Précommandes & Véhicules Affectés (${effectivePreorderConvRate}% des présents)`,
            subtitle: `Pondération ${wOnbPreorders}% · Conversion Contrats`,
            actualLabel: `${onboardingPreorderAssignedTotal} (${onboardingAssignedCount} affect. + ${onboardingPreordersCount} précom.)`,
            targetLabel: `Cible ${scaledPreordersTarget} (${Number(preordersAttainment.toFixed(1))}%)`,
            attainmentPct: Number(preordersAttainment.toFixed(1)),
            weightPct: wOnbPreorders,
          },
          {
            title: `Vélocité Véhicule Disponible au Parc (≤ ${effectiveMaxAvailableDays}j)`,
            subtitle: `Pondération ${wOnbVelocity}% · Rotation Stock`,
            actualLabel: `${avgDaysCarAvailable} jour(s)`,
            targetLabel: `Cible ≤ ${effectiveMaxAvailableDays} jour(s) (${Number(velocityScorePct.toFixed(1))}%)`,
            attainmentPct: Number(velocityScorePct.toFixed(1)),
            weightPct: wOnbVelocity,
          },
        ],
      },
      aziz: {
        personaId: "aziz",
        departmentTag: `Performance Flotte · Portefeuille Mohamed Aziz (${azizFleet.vehiclesCount} véh.)`,
        actionTab: "performance",
        actionLabel: "Ouvrir Encaissements Aziz",
        emblemTitle: `Flotte Aziz (${azizFleet.vehiclesCount})`,
        attainmentPct: azizFleet.teamAttainmentPct,
        bonusMAD: azizFleet.bonusEarnedMAD,
        rank: rankByKey.aziz,
        heroStats: [
          {
            label: "Recouvrement",
            value: `${azizFleet.collectionRecoveryRate}%`,
            dotColor: "#C8DF66",
            progressPct: Math.min(100, azizFleet.collectionAttainmentPct),
          },
          {
            label: "Encaissé Aziz",
            value:
              azizFleet.totalEveningCollectedMAD >= 1000
                ? `${(azizFleet.totalEveningCollectedMAD / 1000).toFixed(1)}k DH`
                : `${Math.round(azizFleet.totalEveningCollectedMAD)} DH`,
            dotColor: "#34D399",
            progressPct: Math.min(100, azizFleet.collectionRecoveryRate * 1.5),
          },
          {
            label: "Portefeuille",
            value: `${azizFleet.vehiclesCount} véh.`,
            dotColor: "#6EA2F5",
            progressPct: 100,
          },
          {
            label: "Garage Aziz",
            value: `${azizFleet.carsInMaintenanceCount}v · ${azizFleet.avgDaysInMaintenance}j`,
            dotColor: "#F59E0B",
            progressPct: Math.max(15, Math.min(100, azizFleet.maintenanceAttainmentPct)),
          },
        ],
        series: azizSeries,
        details: azizFleet.calculationDetails.map((c: any) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Portefeuille Aziz (${azizFleet.vehiclesCount} véh.)`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: Number(c.rawAttainmentPct || 0),
          weightPct: c.weightPct,
        })),
      },
      mehdi: {
        personaId: "mehdi",
        departmentTag: `Performance Flotte · Portefeuille Mehdi Elyattouti (${mehdiFleet.vehiclesCount} véh.)`,
        actionTab: "performance",
        actionLabel: "Ouvrir Encaissements Mehdi",
        emblemTitle: `Flotte Mehdi (${mehdiFleet.vehiclesCount})`,
        attainmentPct: mehdiFleet.teamAttainmentPct,
        bonusMAD: mehdiFleet.bonusEarnedMAD,
        rank: rankByKey.mehdi,
        heroStats: [
          {
            label: "Recouvrement",
            value: `${mehdiFleet.collectionRecoveryRate}%`,
            dotColor: "#C8DF66",
            progressPct: Math.min(100, mehdiFleet.collectionAttainmentPct),
          },
          {
            label: "Encaissé Mehdi",
            value:
              mehdiFleet.totalEveningCollectedMAD >= 1000
                ? `${(mehdiFleet.totalEveningCollectedMAD / 1000).toFixed(1)}k DH`
                : `${Math.round(mehdiFleet.totalEveningCollectedMAD)} DH`,
            dotColor: "#34D399",
            progressPct: Math.min(100, mehdiFleet.collectionRecoveryRate * 1.5),
          },
          {
            label: "Portefeuille",
            value: `${mehdiFleet.vehiclesCount} véh.`,
            dotColor: "#6EA2F5",
            progressPct: 100,
          },
          {
            label: "Garage Mehdi",
            value: `${mehdiFleet.carsInMaintenanceCount}v · ${mehdiFleet.avgDaysInMaintenance}j`,
            dotColor: "#F59E0B",
            progressPct: Math.max(15, Math.min(100, mehdiFleet.maintenanceAttainmentPct)),
          },
        ],
        series: mehdiSeries,
        details: mehdiFleet.calculationDetails.map((c: any) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Portefeuille Mehdi (${mehdiFleet.vehiclesCount} véh.)`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: Number(c.rawAttainmentPct || 0),
          weightPct: c.weightPct,
        })),
      },
      hamza: {
        personaId: "hamza",
        departmentTag: "Supervision Terrain & Inspections Flotte (Hamza Rassid)",
        actionTab: "field",
        actionLabel: "Ouvrir Missions Terrain",
        emblemTitle: "Terrain · Hamza",
        attainmentPct: hamzaSup.attainmentPct,
        bonusMAD: hamzaSup.bonusMAD,
        rank: rankByKey.hamza,
        heroStats: [
          {
            label: "Mes Missions",
            value: `${hamzaSup.missionsDone}/${hamzaSup.missionsTotal}`,
            dotColor: "#C8DF66",
            progressPct: Math.min(100, Math.max(25, hamzaSup.missionAtt)),
          },
          {
            label: "Délai Hamza",
            value: `${hamzaSup.avgHours}h`,
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, hamzaSup.missionAtt),
          },
          {
            label: "Mes Inspections",
            value: String(hamzaSup.inspectionsDone),
            dotColor: "#34D399",
            progressPct: Math.min(100, attestationOnTimeRate),
          },
          {
            label: "Tickets SAV",
            value: `${ticketResolutionRate}%`,
            dotColor: "#F59E0B",
            progressPct: Math.min(100, ticketResolutionRate),
          },
        ],
        series: hamzaSup.series,
        details: hamzaSup.details.map((c) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Supervision Terrain`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: c.rawAttainmentPct,
          weightPct: c.weightPct,
        })),
      },
      ayoub_rassid: {
        personaId: "ayoub_rassid",
        departmentTag: "Supervision Terrain & Interventions Flotte (Ayoub Rassid)",
        actionTab: "field",
        actionLabel: "Ouvrir Missions Terrain",
        emblemTitle: "Terrain · Ayoub R.",
        attainmentPct: ayoubRassidSup.attainmentPct,
        bonusMAD: ayoubRassidSup.bonusMAD,
        rank: rankByKey.ayoub_rassid,
        heroStats: [
          {
            label: "Mes Missions",
            value: `${ayoubRassidSup.missionsDone}/${ayoubRassidSup.missionsTotal}`,
            dotColor: "#C8DF66",
            progressPct: Math.min(100, Math.max(25, ayoubRassidSup.missionAtt)),
          },
          {
            label: "Délai Ayoub",
            value: `${ayoubRassidSup.avgHours}h`,
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, ayoubRassidSup.missionAtt),
          },
          {
            label: "Attestations",
            value: `${attestationOnTimeRate}%`,
            dotColor: "#34D399",
            progressPct: Math.min(100, attestationOnTimeRate),
          },
          {
            label: "Tickets SAV",
            value: `${ticketResolutionRate}%`,
            dotColor: "#F59E0B",
            progressPct: Math.min(100, ticketResolutionRate),
          },
        ],
        series: ayoubRassidSup.series,
        details: ayoubRassidSup.details.map((c) => ({
          title: c.kpi,
          subtitle: `Pondération ${c.weightPct}% · Supervision Terrain`,
          actualLabel: c.actual,
          targetLabel: `Cible ${c.target} (${c.rawAttainmentPct}%)`,
          attainmentPct: c.rawAttainmentPct,
          weightPct: c.weightPct,
        })),
      },
      mouad: {
        personaId: "mouad",
        departmentTag: "Direction Générale des Opérations (5 Pôles GoCab)",
        actionTab: "dashboard",
        actionLabel: "Vue Exécutive Globale",
        emblemTitle: "Direction Ops",
        attainmentPct: mouadAttainmentPct,
        bonusMAD: mouadBonusMAD,
        rank: rankByKey.mouad,
        heroStats: [
          {
            label: "Appels Période",
            value: String(trafficCallsDone),
            dotColor: "#6EA2F5",
            progressPct: Math.min(100, callsAttainment),
          },
          {
            label: "Affectations",
            value: String(onboardingPreorderAssignedTotal),
            dotColor: "#C8DF66",
            progressPct: Math.min(100, preordersAttainment),
          },
          {
            label: "Cash Flotte",
            value: `${allFleet.collectionRecoveryRate}%`,
            dotColor: "#34D399",
            progressPct: Math.min(100, allFleet.collectionAttainmentPct),
          },
          {
            label: "SAV & Sinistres",
            value: `${salmaAttainmentPct}%`,
            dotColor: "#F59E0B",
            progressPct: Math.min(100, salmaAttainmentPct),
          },
        ],
        series: mouadSeries,
        details: [
          {
            title: "1. Pôle Acquisition & Brand (Kaoutar & Nour)",
            subtitle: "Pondération 20% · Prospection & Génération Leads",
            actualLabel: `${kaoutarCallsCount} appels · ${trafficTrainingFixed} fixées`,
            targetLabel: `Kaoutar ${kaoutarAttainmentPct}% · Nour ${nourAttainmentPct}%`,
            attainmentPct: Number(((kaoutarAttainmentPct + nourAttainmentPct) / 2).toFixed(1)),
            weightPct: 20,
          },
          {
            title: "2. Pôle Formation & Onboarding KYC (Ayoub Gsaib)",
            subtitle: "Pondération 20% · Show-up & Véhicules Affectés",
            actualLabel: `${onboardingAttendedCount} présents · ${onboardingPreorderAssignedTotal} affectés`,
            targetLabel: `Score Pôle : ${onboardingTeamAttainmentPct}%`,
            attainmentPct: onboardingTeamAttainmentPct,
            weightPct: 20,
          },
          {
            title: "3. Pôle Performance Flotte (Mohamed Aziz & Mehdi)",
            subtitle: "Pondération 25% · Recouvrement Cash & Churn",
            actualLabel: `Aziz ${azizFleet.collectionRecoveryRate}% · Mehdi ${mehdiFleet.collectionRecoveryRate}%`,
            targetLabel: `Aziz ${azizFleet.teamAttainmentPct}% · Mehdi ${mehdiFleet.teamAttainmentPct}%`,
            attainmentPct: Number(((azizFleet.teamAttainmentPct + mehdiFleet.teamAttainmentPct) / 2).toFixed(1)),
            weightPct: 25,
          },
          {
            title: "4. Pôle Assurance, Sinistres & Garage (Salma Abouri)",
            subtitle: "Pondération 15% · Dossiers Sinistres, Rappels & Garage",
            actualLabel: `${claimsFollowupRate}% dossiers · ${remindersOnTimeRate}% rappels`,
            targetLabel: `Score Pôle : ${salmaAttainmentPct}%`,
            attainmentPct: salmaAttainmentPct,
            weightPct: 15,
          },
          {
            title: "5. Pôle Supervision Terrain (Hamza & Ayoub Rassid)",
            subtitle: "Pondération 20% · Missions ≤3h, Attestations & SAV",
            actualLabel: `Hamza ${hamzaSup.missionsDone}m · Ayoub ${ayoubRassidSup.missionsDone}m`,
            targetLabel: `Score Pôle : ${fieldSupervisorTeamAttainmentPct}%`,
            attainmentPct: fieldSupervisorTeamAttainmentPct,
            weightPct: 20,
          },
        ],
      },
    };

    const responsePayload = {
      period: {
        startDate: startDate.toISOString().split("T")[0],
        endDate: endDate.toISOString().split("T")[0],
        dayCount: workingDays,
        calendarDays: moroccanDaysInfo.totalCalendarDays,
        workingDays,
        workingDaysInMonth,
        holidaysEncountered: moroccanDaysInfo.holidaysEncountered,
      },
      targets,
      targetHistoryMeta: {
        hasMultipleTargetRegimes: targetRangeInfo.hasMultipleTargetRegimes,
        workingDays: targetRangeInfo.workingDays,
        regimeCount: targetRangeInfo.regimeTimeline.length,
        regimes: targetRangeInfo.regimeTimeline.map((r) => ({
          effectiveDate: r.effectiveDate,
          startDate: r.startDate,
          endDate: r.endDate,
          workingDays: r.workingDays,
        })),
        formulas: targetRangeInfo.formulas,
      },
      callResultsBreakdown: callResults,
      trafficAcquisitionTeam: {
        callsDone: trafficCallsDone,
        callsTarget: scaledCallsTarget,
        callsAttainmentPct: Number(callsAttainment.toFixed(1)),
        trainingFixed: trafficTrainingFixed,
        trainingFixedTarget: scaledTrainingTarget,
        trainingFixedAttainmentPct: Number(trainingAttainment.toFixed(1)),
        trainingFixedRate: trafficTrainingFixedRate,
        targetTrainingFixedRate: effectiveLeadConvRate,
        attendedPersons: trafficAttendedPersons,
        attendedRate: trafficAttendedRate,
        targetAttendedRate: effectiveShowupRate,
        preordersAssigned: trafficPreordersAssigned,
        preorderAssignedRate: trafficPreorderAssignedRate,
        targetPreorderAssignedRate: effectivePreorderOfScheduledRate,
        teamAttainmentPct: trafficTeamAttainmentPct,
        monthlyBonusBudgetMAD: 1000,
        bonusEarnedMAD: trafficTeamBonusEarnedMAD,
        members: ["Nour Abouri", "Kaoutar Ouardi"],
        weights: {
          calls: wTrafficCalls,
          training: wTrafficTraining,
          conversion: wTrafficConversion,
          total: trafficWeightSum,
        },
        calculationDetails: [
          {
            kpi: "Appels Réalisés (Volume)",
            actual: `${trafficCallsDone} appels`,
            target: `${scaledCallsTarget} appels`,
            targetFormula: targetRangeInfo.kpiFormulas.calls,
            rawAttainmentPct: Number(callsAttainment.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, callsAttainment).toFixed(1)),
            weightPct: wTrafficCalls,
            weightFormula: targetRangeInfo.weightFormulas.trafficCalls,
            contributionPct: Number(((wTrafficCalls * Math.min(150, callsAttainment)) / trafficWeightSum).toFixed(1)),
          },
          {
            kpi: "Formations Fixées",
            actual: `${trafficTrainingFixed} fixées`,
            target: `${scaledTrainingTarget} fixées`,
            targetFormula: targetRangeInfo.kpiFormulas.trainingFixed,
            rawAttainmentPct: Number(trainingAttainment.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, trainingAttainment).toFixed(1)),
            weightPct: wTrafficTraining,
            weightFormula: targetRangeInfo.weightFormulas.trafficTraining,
            contributionPct: Number(((wTrafficTraining * Math.min(150, trainingAttainment)) / trafficWeightSum).toFixed(1)),
          },
          {
            kpi: `Taux de Conversion (${effectiveLeadConvRate}%)`,
            actual: `${trafficTrainingFixedRate}%`,
            target: `${effectiveLeadConvRate.toFixed(1)}%`,
            targetFormula: targetRangeInfo.kpiFormulas.leadConversionRate,
            rawAttainmentPct: Number(conversionAttainment.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, conversionAttainment).toFixed(1)),
            weightPct: wTrafficConversion,
            weightFormula: targetRangeInfo.weightFormulas.trafficConversion,
            contributionPct: Number(((wTrafficConversion * Math.min(150, conversionAttainment)) / trafficWeightSum).toFixed(1)),
          },
        ],
      },
      onboardingSpecialistTeam: {
        attendedCount: onboardingAttendedCount,
        attendedTarget: scaledAttendedTarget,
        attendedAttainmentPct: Number(attendedAttainment.toFixed(1)),
        preordersCount: onboardingPreordersCount,
        assignedCount: onboardingAssignedCount,
        preordersAssignedTotal: onboardingPreorderAssignedTotal,
        preordersTarget: scaledPreordersTarget,
        preordersAttainmentPct: Number(preordersAttainment.toFixed(1)),
        showupRate: onboardingShowupRate,
        targetShowupRate: effectiveShowupRate,
        preorderAssignedRate: onboardingConversionRate,
        targetPreorderAssignedRate: effectivePreorderOfScheduledRate,
        conversionPerAttendedRate: onboardingAttendedConversionRate,
        targetConversionPerAttendedRate: effectivePreorderConvRate,
        avgDaysCarAvailable,
        targetAvgDaysCarAvailable: effectiveMaxAvailableDays,
        velocityScorePct,
        teamAttainmentPct: onboardingTeamAttainmentPct,
        monthlyBonusBudgetMAD: 1000,
        bonusEarnedMAD: onboardingBonusEarnedMAD,
        members: ["Ayoub Gsaib"],
        trainingSessions: trainingSessionsList,
        compliantSessionsCount,
        totalActiveSessionsCount,
        weights: {
          attended: wOnbAttended,
          preorders: wOnbPreorders,
          velocity: wOnbVelocity,
          total: onboardingWeightSum,
        },
        calculationDetails: [
          {
            kpi: `Présents en Formation (${effectiveShowupRate}%)`,
            actual: `${onboardingAttendedCount} présents`,
            target: `${scaledAttendedTarget} présents`,
            targetFormula: targetRangeInfo.kpiFormulas.attended,
            rawAttainmentPct: Number(attendedAttainment.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, attendedAttainment).toFixed(1)),
            weightPct: wOnbAttended,
            weightFormula: targetRangeInfo.weightFormulas.onboardingAttended,
            contributionPct: Number(((wOnbAttended * Math.min(150, attendedAttainment)) / onboardingWeightSum).toFixed(1)),
          },
          {
            kpi: `Précommandes & Affectations (${effectivePreorderConvRate}% des présents)`,
            actual: `${onboardingPreorderAssignedTotal} précommandes`,
            target: `${scaledPreordersTarget} précommandes`,
            targetFormula: targetRangeInfo.kpiFormulas.preorders,
            rawAttainmentPct: Number(preordersAttainment.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, preordersAttainment).toFixed(1)),
            weightPct: wOnbPreorders,
            weightFormula: targetRangeInfo.weightFormulas.onboardingPreorders,
            contributionPct: Number(((wOnbPreorders * Math.min(150, preordersAttainment)) / onboardingWeightSum).toFixed(1)),
          },
          {
            kpi: `Vélocité Véhicule au Parc (≤ ${effectiveMaxAvailableDays}j)`,
            actual: `${avgDaysCarAvailable} jour(s)`,
            target: `≤ ${effectiveMaxAvailableDays.toFixed(1)} jour`,
            targetFormula: targetRangeInfo.kpiFormulas.maxAvailableDays,
            rawAttainmentPct: Number(velocityScorePct.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, velocityScorePct).toFixed(1)),
            weightPct: wOnbVelocity,
            weightFormula: targetRangeInfo.weightFormulas.onboardingVelocity,
            contributionPct: Number(((wOnbVelocity * Math.min(150, velocityScorePct)) / onboardingWeightSum).toFixed(1)),
          },
        ],
      },
      fleetPerformanceTeam: {
        totalMorningTargetMAD,
        totalEveningCollectedMAD,
        collectionRecoveryRate,
        collectionPeriodType,
        collectionTargetDisplay,
        targetMinCollectionRate,
        targetMaxCollectionRate,
        collectionAttainmentPct,
        isCollectionCompliant: collectionRecoveryRate >= targetMinCollectionRate,
        monthlyChurnRate,
        maxMonthlyChurnRate,
        churnCount,
        totalFleetDrivers,
        churnAttainmentPct,
        isChurnCompliant: monthlyChurnRate <= maxMonthlyChurnRate,
        avgDaysInMaintenance: avgDaysInsuranceRepair,
        maxDaysInMaintenance,
        carsInMaintenanceCount,
        maintenanceAttainmentPct,
        isMaintenanceCompliant: avgDaysInsuranceRepair <= maxDaysInMaintenance,
        avgHoursAdBlueVidange,
        maxHoursVidangeAdBlue,
        vidangeTicketsCount: vidangeTickets.length,
        vidangeAttainmentPct,
        isVidangeCompliant: avgHoursAdBlueVidange <= maxHoursVidangeAdBlue,
        avgHoursFieldMission: avgHoursVehicleRecovery,
        maxHoursFieldMission,
        fieldMissionsCompletedCount: tasksCompleted,
        fieldMissionAttainmentPct,
        isFieldMissionCompliant: avgHoursVehicleRecovery <= maxHoursFieldMission,
        teamAttainmentPct: fleetPerfTeamAttainmentPct,
        monthlyBonusBudgetMAD: 1000,
        bonusEarnedMAD: fleetPerfBonusEarnedMAD,
        members: ["Mohamed Aziz", "Mehdi Elyattouti"],
        weights: {
          cash: wFleetCash,
          churn: wFleetChurn,
          maintenance: wFleetMaint,
          vidange: wFleetVidange,
          mission: wFleetMission,
          total: fleetWeightSum,
        },
        calculationDetails: selectedFleet.calculationDetails,
        managers: {
          aziz: azizFleet,
          mehdi: mehdiFleet,
          all: allFleet,
        },
      },
      fieldSupervisorTeam: {
        avgHoursMissionCompletion,
        targetMaxMissionHours,
        missionsCompletedCount: tasksCompleted,
        missionsTotalCount: tasksTotal,
        missionTimeAttainmentPct,
        isMissionTimeCompliant: avgHoursMissionCompletion <= targetMaxMissionHours,
        attestationOnTimeRate,
        targetAttestationOnTimeRate,
        attestationOnTimeCount,
        attestationTotalPersons,
        attestationAttainmentPct,
        isAttestationCompliant: attestationOnTimeRate >= targetAttestationOnTimeRate,
        ticketResolutionRate,
        targetTicketResolutionRate,
        ticketsResolvedCount,
        ticketsTotalCount,
        ticketResolutionAttainmentPct,
        isTicketResolutionCompliant: ticketResolutionRate >= targetTicketResolutionRate,
        avgDaysMissingDocs,
        targetMaxMissingDocsDays,
        missingDocsVehiclesCount: missingDocVehicles.length,
        missingDocsAttainmentPct,
        isMissingDocsCompliant,
        teamAttainmentPct: fieldSupervisorTeamAttainmentPct,
        monthlyBonusBudgetMAD: 1000,
        bonusEarnedMAD: fieldSupervisorBonusEarnedMAD,
        members: ["Hamza Rassid", "Ayoub Rassid"],
        weights: {
          mission: wFieldMission,
          attestation: wFieldAttestation,
          tickets: wFieldTickets,
          missingDocs: wFieldMissingDocs,
          total: fieldWeightSum,
        },
        calculationDetails: [
          {
            kpi: `Temps Moyen Mission (≤ ${targetMaxMissionHours}h)`,
            actual: `${avgHoursMissionCompletion} h`,
            target: `≤ ${targetMaxMissionHours} h`,
            targetFormula: targetRangeInfo.kpiFormulas.maxFieldMissionHours,
            rawAttainmentPct: Number(missionTimeAttainmentPct.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, missionTimeAttainmentPct).toFixed(1)),
            weightPct: wFieldMission,
            weightFormula: targetRangeInfo.weightFormulas.fieldMission,
            contributionPct: Number(((wFieldMission * Math.min(150, missionTimeAttainmentPct)) / fieldWeightSum).toFixed(1)),
          },
          {
            kpi: `Attestations Générées à Temps (≥ ${targetAttestationOnTimeRate}%)`,
            actual: `${attestationOnTimeRate}%`,
            target: `≥ ${targetAttestationOnTimeRate}%`,
            targetFormula: targetRangeInfo.kpiFormulas.attestationRate,
            rawAttainmentPct: Number(attestationAttainmentPct.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, attestationAttainmentPct).toFixed(1)),
            weightPct: wFieldAttestation,
            weightFormula: targetRangeInfo.weightFormulas.fieldAttestation,
            contributionPct: Number(((wFieldAttestation * Math.min(150, attestationAttainmentPct)) / fieldWeightSum).toFixed(1)),
          },
          {
            kpi: `Tickets Résolus (≥ ${targetTicketResolutionRate}%)`,
            actual: `${ticketResolutionRate}%`,
            target: `≥ ${targetTicketResolutionRate}%`,
            targetFormula: targetRangeInfo.kpiFormulas.slaResolutionRate,
            rawAttainmentPct: Number(ticketResolutionAttainmentPct.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, ticketResolutionAttainmentPct).toFixed(1)),
            weightPct: wFieldTickets,
            weightFormula: targetRangeInfo.weightFormulas.fieldTickets,
            contributionPct: Number(((wFieldTickets * Math.min(150, ticketResolutionAttainmentPct)) / fieldWeightSum).toFixed(1)),
          },
          {
            kpi: `Véhicules Documents Manquants (≤ ${targetMaxMissingDocsDays}j)`,
            actual: `${avgDaysMissingDocs} jours`,
            target: `≤ ${targetMaxMissingDocsDays} jours`,
            targetFormula: targetRangeInfo.kpiFormulas.maxMissingDocsDays,
            rawAttainmentPct: Number(missingDocsAttainmentPct.toFixed(1)),
            cappedAttainmentPct: Number(Math.min(150, missingDocsAttainmentPct).toFixed(1)),
            weightPct: wFieldMissingDocs,
            weightFormula: targetRangeInfo.weightFormulas.fieldMissingDocs,
            contributionPct: Number(((wFieldMissingDocs * Math.min(150, missingDocsAttainmentPct)) / fieldWeightSum).toFixed(1)),
          },
        ],
      },
      monthlyTargets: {
        monthlyCallsTarget,
        monthlyTrainingTarget,
        monthlyAttendedTarget,
        monthlyPreordersTarget,
        workingDaysInMonth,
      },
      kpis: {
        leadAcquisition: {
          callsDone: trafficCallsDone || callsDone,
          callsTarget: scaledCallsTarget,
          callsAttainmentPct: scaledCallsTarget > 0 ? Number(((trafficCallsDone / scaledCallsTarget) * 100).toFixed(1)) : 0,
          trainingFixed: trafficTrainingFixed || trainingFixed,
          trainingTarget: scaledTrainingTarget,
          trainingAttainmentPct: scaledTrainingTarget > 0 ? Number(((trafficTrainingFixed / scaledTrainingTarget) * 100).toFixed(1)) : 0,
          attendedPersons: trafficAttendedPersons || attendedPersons,
          conversionRate: trafficTrainingFixedRate,
          targetConversionRate: effectiveLeadConvRate,
          bonusEarnedMAD: trafficTeamBonusEarnedMAD,
        },
        trainingOnboarding: {
          attendanceRate: onboardingShowupRate || attendanceRate,
          targetAttendanceRate: effectiveShowupRate,
          attendanceAttainmentPct: Number(attendedAttainment.toFixed(1)),
          assignedVehiclesCount: onboardingAssignedCount || assignedVehiclesCount,
          assignedVehiclesTarget: scaledPreordersTarget,
          preordersCount: onboardingPreordersCount || preordersCount,
          preordersTarget: scaledPreordersTarget,
          preordersAttainmentPct: Number(preordersAttainment.toFixed(1)),
          totalPreorderMAD,
          avgDaysCarAvailable,
          targetAvgDaysCarAvailable: effectiveMaxAvailableDays,
          bonusEarnedMAD: onboardingBonusEarnedMAD,
        },
        fleetCollections: {
          totalMorningTargetMAD,
          totalEveningCollectedMAD,
          collectionRecoveryRate,
          recoveryObjectiveMinPct: targetMinCollectionRate,
          recoveryObjectivePct: targetMaxCollectionRate,
          collectionAttainmentPct,
          isObjectiveMet: collectionRecoveryRate >= targetMinCollectionRate,
          avgDaysInsuranceRepair,
          maxDaysInsuranceRepair: maxDaysInMaintenance,
          avgHoursAdBlueVidange,
          maxHoursAdBlueVidange: maxHoursVidangeAdBlue,
          weeklyChurnRate,
          maxWeeklyChurnRate: targets.target_weekly_churn_limit,
          monthlyChurnRate,
          maxMonthlyChurnRate,
          avgHoursFieldMission: avgHoursVehicleRecovery,
          maxHoursFieldMission,
          bonusEarnedMAD: fleetPerfBonusEarnedMAD,
        },
        fieldOperations: {
          avgHoursVehicleRecovery,
          maxHoursFieldMission,
          monthlyChecksCount,
          monthlyChecksTarget: Math.max(1, Math.round((targets.target_monthly_inspection_rate / 30) * workingDays)),
          attestationOnTimeRate,
          targetAttestationOnTimeRate,
          attestationOnTimeCount,
          attestationTotalPersons,
          ticketResolutionRate,
          targetTicketResolutionRate,
          ticketsResolvedCount,
          ticketsTotalCount,
          avgDaysMissingDocs,
          targetMaxMissingDocsDays,
          missingDocsVehiclesCount: missingDocVehicles.length,
          tasksTotal,
          tasksCompleted,
          tasksFailed,
          tasksTarget: scaledTasksTarget,
          tasksAttainmentPct: scaledTasksTarget > 0 ? Number(((tasksCompleted / scaledTasksTarget) * 100).toFixed(1)) : 0,
          taskCompletionRate,
          avgHealthScore,
          bonusEarnedMAD: fieldSupervisorBonusEarnedMAD,
        },
      },
      leaderboard,
      dailyTimeline,
      agentProfiles,
      users,
    };

    if (gKpiCache.__kpiPerfResponseCache.size > 20) {
      gKpiCache.__kpiPerfResponseCache.clear();
    }
    gKpiCache.__kpiPerfResponseCache.set(cacheKey, {
      payload: responsePayload,
      syncUpdatedAt: syncState.updatedAt,
      expiresAt: Date.now() + 25_000,
    });

    return NextResponse.json(responsePayload, {
      headers: {
        "Cache-Control": "private, max-age=10, stale-while-revalidate=30",
      },
    });
  } catch (error: any) {
    console.error("GET /api/kpis/performance error:", error);
    return NextResponse.json(
      { error: "Failed to generate KPI performance analytics", details: error.message },
      { status: 500 }
    );
  }
}
