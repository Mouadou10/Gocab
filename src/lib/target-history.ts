/**
 * target-history.ts
 *
 * Manages date-effective daily & department targets across GoCab operations.
 * Allows targets, thresholds, and KPI weights to change on a daily basis
 * depending on operational needs, ensuring every single day in any selected
 * period is evaluated against the exact objective fixed for that specific day.
 */

import { isMoroccanHoliday } from "@/lib/moroccoCalendar";

export interface TargetSnapshot {
  effective_date: string; // "YYYY-MM-DD"
  target_daily_calls: number;
  target_daily_training_fixed: number;
  target_daily_attended: number;
  target_daily_preorders: number;
  target_daily_tasks?: number;
  target_lead_conversion_rate?: number;
  target_training_showup_rate?: number;
  target_preorder_conversion_rate?: number;
  target_min_collection_rate?: number;
  target_collection_rate?: number;
  target_monthly_churn_rate?: number;
  target_max_downtime_days?: number;
  target_avg_available_days?: number;
  target_max_missing_docs_days?: number;
  target_max_vidange_hours?: number;
  target_max_field_mission_hours?: number;
  target_sla_resolution_rate?: number;
  target_monthly_inspection_rate?: number;
  target_active_fleet_rate?: number;
  monthly_bonus_amount_mad?: number;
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
  weight_field_missing_docs?: number;
  [key: string]: any;
}

export interface TargetSegment {
  effectiveDate: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  dailyCalls: number;
  dailyTrainingFixed: number;
  dailyAttended: number;
  dailyPreorders: number;
  dailyTasks: number;
  totalCalls: number;
  totalTrainingFixed: number;
  totalAttended: number;
  totalPreorders: number;
  totalTasks: number;
}

export interface FieldRegimeSegment {
  startDate: string;
  endDate: string;
  workingDays: number;
  value: number;
  subtotal: number;
}

export interface FieldRegimeSummary {
  value: number;
  changed: boolean;
  regimeCount: number;
  segments: FieldRegimeSegment[];
  formula?: string;
}

export interface TargetRegimeTimelineEntry {
  effectiveDate: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  signature: string;
  snapshot: TargetSnapshot;
}

export interface DailyTargetEntry {
  date: string;
  isWorkingDay: boolean;
  effectiveDate: string;
  target_daily_calls: number;
  target_daily_training_fixed: number;
  target_daily_attended: number;
  target_daily_preorders: number;
  target_daily_tasks: number;
  target_lead_conversion_rate: number;
  target_training_showup_rate: number;
  target_preorder_conversion_rate: number;
}

export const TRACKED_TARGET_KEYS = [
  "target_daily_calls",
  "target_daily_training_fixed",
  "target_daily_attended",
  "target_daily_preorders",
  "target_daily_tasks",
  "target_lead_conversion_rate",
  "target_training_showup_rate",
  "target_preorder_conversion_rate",
  "target_min_collection_rate",
  "target_collection_rate",
  "target_monthly_churn_rate",
  "target_max_downtime_days",
  "target_avg_available_days",
  "target_max_missing_docs_days",
  "target_max_vidange_hours",
  "target_max_field_mission_hours",
  "target_sla_resolution_rate",
  "target_monthly_inspection_rate",
  "target_active_fleet_rate",
  "monthly_bonus_amount_mad",
  "weight_traffic_calls",
  "weight_traffic_training",
  "weight_traffic_conversion",
  "weight_onboarding_attended",
  "weight_onboarding_preorders",
  "weight_onboarding_velocity",
  "weight_fleet_cash",
  "weight_fleet_churn",
  "weight_fleet_maintenance",
  "weight_fleet_vidange",
  "weight_fleet_mission",
  "weight_field_mission",
  "weight_field_attestation",
  "weight_field_tickets",
  "weight_field_missing_docs",
] as const;

export const DEFAULT_TARGET_HISTORY: TargetSnapshot[] = [
  {
    effective_date: "2026-10-01",
    target_daily_calls: 50,
    target_daily_training_fixed: 15,
    target_daily_attended: 10,
    target_daily_preorders: 4,
    target_daily_tasks: 10,
    target_lead_conversion_rate: 30,
    target_training_showup_rate: 65,
    target_preorder_conversion_rate: 25,
    target_min_collection_rate: 50,
    target_collection_rate: 60,
    target_monthly_churn_rate: 20,
    target_max_downtime_days: 10,
    target_avg_available_days: 1.0,
    target_max_missing_docs_days: 3.0,
    target_max_vidange_hours: 1.0,
    target_max_field_mission_hours: 3.0,
    target_sla_resolution_rate: 95,
    target_monthly_inspection_rate: 90,
    target_active_fleet_rate: 85,
    monthly_bonus_amount_mad: 1000,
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
    weight_field_missing_docs: 0,
  },
  {
    effective_date: "2026-10-21",
    target_daily_calls: 80,
    target_daily_training_fixed: 24,
    target_daily_attended: 16,
    target_daily_preorders: 6,
    target_daily_tasks: 10,
    target_lead_conversion_rate: 30,
    target_training_showup_rate: 65,
    target_preorder_conversion_rate: 25,
    target_min_collection_rate: 50,
    target_collection_rate: 60,
    target_monthly_churn_rate: 20,
    target_max_downtime_days: 10,
    target_avg_available_days: 1.0,
    target_max_missing_docs_days: 3.0,
    target_max_vidange_hours: 1.0,
    target_max_field_mission_hours: 3.0,
    target_sla_resolution_rate: 95,
    target_monthly_inspection_rate: 90,
    target_active_fleet_rate: 85,
  },
  {
    effective_date: "2026-10-22",
    target_daily_calls: 133,
    target_daily_training_fixed: 40,
    target_daily_attended: 26,
    target_daily_preorders: 10,
    target_daily_tasks: 10,
    target_lead_conversion_rate: 30,
    target_training_showup_rate: 65,
    target_preorder_conversion_rate: 25,
    target_min_collection_rate: 50,
    target_collection_rate: 60,
    target_monthly_churn_rate: 20,
    target_max_downtime_days: 10,
    target_avg_available_days: 1.0,
    target_max_missing_docs_days: 3.0,
    target_max_vidange_hours: 1.0,
    target_max_field_mission_hours: 3.0,
    target_sla_resolution_rate: 95,
    target_monthly_inspection_rate: 90,
    target_active_fleet_rate: 85,
  },
  {
    effective_date: "2026-11-02",
    target_daily_calls: 153,
    target_daily_training_fixed: 46,
    target_daily_attended: 30,
    target_daily_preorders: 12,
    target_daily_tasks: 10,
    target_lead_conversion_rate: 30,
    target_training_showup_rate: 65,
    target_preorder_conversion_rate: 25,
    target_min_collection_rate: 50,
    target_collection_rate: 60,
    target_monthly_churn_rate: 20,
    target_max_downtime_days: 10,
    target_avg_available_days: 1.0,
    target_max_missing_docs_days: 3.0,
    target_max_vidange_hours: 1.0,
    target_max_field_mission_hours: 3.0,
    target_sla_resolution_rate: 95,
    target_monthly_inspection_rate: 90,
    target_active_fleet_rate: 85,
  },
];

function isFiniteNumeric(val: any): boolean {
  return val !== undefined && val !== null && val !== "" && Number.isFinite(Number(val));
}

function pickNum(rawVal: any, prevVal: any, defaultVal: number): number {
  if (isFiniteNumeric(rawVal)) return Number(rawVal);
  if (isFiniteNumeric(prevVal)) return Number(prevVal);
  return defaultVal;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function normalizeSnapshot(raw: any, prevSnapshot?: TargetSnapshot): TargetSnapshot {
  const calls = pickNum(raw?.target_daily_calls, prevSnapshot?.target_daily_calls, 50);
  const fixed = isFiniteNumeric(raw?.target_daily_training_fixed)
    ? Number(raw.target_daily_training_fixed)
    : isFiniteNumeric(prevSnapshot?.target_daily_training_fixed)
    ? Number(prevSnapshot!.target_daily_training_fixed)
    : Math.round(calls * 0.3);
  const attended = isFiniteNumeric(raw?.target_daily_attended)
    ? Number(raw.target_daily_attended)
    : isFiniteNumeric(prevSnapshot?.target_daily_attended)
    ? Number(prevSnapshot!.target_daily_attended)
    : Math.round(fixed * 0.65);
  const preorders = isFiniteNumeric(raw?.target_daily_preorders)
    ? Number(raw.target_daily_preorders)
    : isFiniteNumeric(prevSnapshot?.target_daily_preorders)
    ? Number(prevSnapshot!.target_daily_preorders)
    : Math.round(fixed * 0.25);

  const wFieldMission = pickNum(
    raw?.weight_field_mission,
    prevSnapshot?.weight_field_mission,
    33.3
  );
  const wFieldAttestation = pickNum(
    raw?.weight_field_attestation,
    prevSnapshot?.weight_field_attestation,
    33.3
  );
  const wFieldTickets = pickNum(
    raw?.weight_field_tickets,
    prevSnapshot?.weight_field_tickets,
    33.4
  );
  const fieldThreeSum = wFieldMission + wFieldAttestation + wFieldTickets;
  const wFieldMissingDocs = isFiniteNumeric(raw?.weight_field_missing_docs)
    ? Number(raw.weight_field_missing_docs)
    : isFiniteNumeric(prevSnapshot?.weight_field_missing_docs)
    ? Number(prevSnapshot!.weight_field_missing_docs)
    : fieldThreeSum >= 99.5
    ? 0
    : 25;

  return {
    ...(prevSnapshot || {}),
    ...(raw || {}),
    effective_date: String(raw?.effective_date || new Date().toISOString().split("T")[0]).split("T")[0],
    target_daily_calls: calls,
    target_daily_training_fixed: fixed,
    target_daily_attended: attended,
    target_daily_preorders: preorders,
    target_daily_tasks: pickNum(raw?.target_daily_tasks, prevSnapshot?.target_daily_tasks, 10),
    target_lead_conversion_rate: pickNum(
      raw?.target_lead_conversion_rate,
      prevSnapshot?.target_lead_conversion_rate,
      30
    ),
    target_training_showup_rate: pickNum(
      raw?.target_training_showup_rate,
      prevSnapshot?.target_training_showup_rate,
      65
    ),
    target_preorder_conversion_rate: pickNum(
      raw?.target_preorder_conversion_rate,
      prevSnapshot?.target_preorder_conversion_rate,
      25
    ),
    target_min_collection_rate: pickNum(
      raw?.target_min_collection_rate,
      prevSnapshot?.target_min_collection_rate,
      50
    ),
    target_collection_rate: pickNum(
      raw?.target_collection_rate,
      prevSnapshot?.target_collection_rate,
      60
    ),
    target_monthly_churn_rate: pickNum(
      raw?.target_monthly_churn_rate,
      prevSnapshot?.target_monthly_churn_rate,
      20
    ),
    target_max_downtime_days: pickNum(
      raw?.target_max_downtime_days,
      prevSnapshot?.target_max_downtime_days,
      10
    ),
    target_avg_available_days: pickNum(
      raw?.target_avg_available_days,
      prevSnapshot?.target_avg_available_days,
      1.0
    ),
    target_max_missing_docs_days: pickNum(
      raw?.target_max_missing_docs_days,
      prevSnapshot?.target_max_missing_docs_days,
      3.0
    ),
    target_max_vidange_hours: pickNum(
      raw?.target_max_vidange_hours,
      prevSnapshot?.target_max_vidange_hours,
      1.0
    ),
    target_max_field_mission_hours: pickNum(
      raw?.target_max_field_mission_hours,
      prevSnapshot?.target_max_field_mission_hours,
      3.0
    ),
    target_sla_resolution_rate: pickNum(
      raw?.target_sla_resolution_rate,
      prevSnapshot?.target_sla_resolution_rate,
      95
    ),
    target_monthly_inspection_rate: pickNum(
      raw?.target_monthly_inspection_rate,
      prevSnapshot?.target_monthly_inspection_rate,
      90
    ),
    target_active_fleet_rate: pickNum(
      raw?.target_active_fleet_rate,
      prevSnapshot?.target_active_fleet_rate,
      85
    ),
    monthly_bonus_amount_mad: pickNum(
      raw?.monthly_bonus_amount_mad,
      prevSnapshot?.monthly_bonus_amount_mad,
      1000
    ),
    weight_traffic_calls: pickNum(
      raw?.weight_traffic_calls,
      prevSnapshot?.weight_traffic_calls,
      40
    ),
    weight_traffic_training: pickNum(
      raw?.weight_traffic_training,
      prevSnapshot?.weight_traffic_training,
      40
    ),
    weight_traffic_conversion: pickNum(
      raw?.weight_traffic_conversion,
      prevSnapshot?.weight_traffic_conversion,
      20
    ),
    weight_onboarding_attended: pickNum(
      raw?.weight_onboarding_attended,
      prevSnapshot?.weight_onboarding_attended,
      40
    ),
    weight_onboarding_preorders: pickNum(
      raw?.weight_onboarding_preorders,
      prevSnapshot?.weight_onboarding_preorders,
      40
    ),
    weight_onboarding_velocity: pickNum(
      raw?.weight_onboarding_velocity,
      prevSnapshot?.weight_onboarding_velocity,
      20
    ),
    weight_fleet_cash: pickNum(raw?.weight_fleet_cash, prevSnapshot?.weight_fleet_cash, 20),
    weight_fleet_churn: pickNum(raw?.weight_fleet_churn, prevSnapshot?.weight_fleet_churn, 20),
    weight_fleet_maintenance: pickNum(
      raw?.weight_fleet_maintenance,
      prevSnapshot?.weight_fleet_maintenance,
      20
    ),
    weight_fleet_vidange: pickNum(
      raw?.weight_fleet_vidange,
      prevSnapshot?.weight_fleet_vidange,
      20
    ),
    weight_fleet_mission: pickNum(
      raw?.weight_fleet_mission,
      prevSnapshot?.weight_fleet_mission,
      20
    ),
    weight_field_mission: wFieldMission,
    weight_field_attestation: wFieldAttestation,
    weight_field_tickets: wFieldTickets,
    weight_field_missing_docs: wFieldMissingDocs,
  };
}

/**
 * Parses target history from raw DB setting or fallback, merging baseline history
 * and normalizing chronologically so older days NEVER get overwritten by today's targets.
 */
export function parseTargetHistory(
  rawHistory: any,
  fallbackCurrentTargets?: any
): TargetSnapshot[] {
  let list: any[] = [];
  if (typeof rawHistory === "string") {
    try {
      const parsed = JSON.parse(rawHistory);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  } else if (Array.isArray(rawHistory)) {
    list = rawHistory;
  }

  const rawByDate = new Map<string, any>();

  // Seed baseline history first so historical dates before custom changes are preserved
  for (const base of DEFAULT_TARGET_HISTORY) {
    rawByDate.set(base.effective_date, { ...base });
  }

  // Overlay saved history snapshots (without mutating earlier dates from fallback)
  for (const item of list) {
    if (item && item.effective_date) {
      const d = String(item.effective_date).split("T")[0];
      const existing = rawByDate.get(d);
      rawByDate.set(d, { ...(existing || {}), ...item, effective_date: d });
    }
  }

  // Normalize strictly in chronological order so each snapshot inherits missing fields
  // from the immediately preceding snapshot (never retroactively from today).
  const sortedDates = Array.from(rawByDate.keys()).sort((a, b) => a.localeCompare(b));
  const normalizedByDate = new Map<string, TargetSnapshot>();
  let prevSnapshot: TargetSnapshot | undefined = undefined;

  for (const d of sortedDates) {
    const normalized = normalizeSnapshot(rawByDate.get(d), prevSnapshot);
    normalizedByDate.set(d, normalized);
    prevSnapshot = normalized;
  }

  // If fallbackCurrentTargets differs from the latest snapshot on ANY tracked key
  // (volumes, rates, thresholds, or weights), append/upsert its snapshot on its effective_date.
  if (fallbackCurrentTargets && typeof fallbackCurrentTargets === "object") {
    const sortedSoFar = Array.from(normalizedByDate.values()).sort((a, b) =>
      a.effective_date.localeCompare(b.effective_date)
    );
    const latest = sortedSoFar[sortedSoFar.length - 1];

    const hasTrackedDifference =
      !latest ||
      TRACKED_TARGET_KEYS.some((key) => {
        const incoming = fallbackCurrentTargets[key];
        if (!isFiniteNumeric(incoming)) return false;
        const latestVal = latest[key];
        return !isFiniteNumeric(latestVal) || Number(incoming) !== Number(latestVal);
      });

    if (hasTrackedDifference) {
      const effDate = String(
        fallbackCurrentTargets.effective_date || new Date().toISOString().split("T")[0]
      ).split("T")[0];
      const prevForEff =
        Array.from(normalizedByDate.values())
          .filter((s) => s.effective_date < effDate)
          .sort((a, b) => a.effective_date.localeCompare(b.effective_date))
          .pop() || latest;

      normalizedByDate.set(
        effDate,
        normalizeSnapshot({ ...fallbackCurrentTargets, effective_date: effDate }, prevForEff)
      );
    }
  }

  return Array.from(normalizedByDate.values()).sort((a, b) =>
    a.effective_date.localeCompare(b.effective_date)
  );
}

/**
 * Finds the active target snapshot for a specific date (YYYY-MM-DD).
 */
export function getTargetForDate(
  dateInput: Date | string,
  history: TargetSnapshot[],
  fallback?: any
): TargetSnapshot {
  const dateStr =
    typeof dateInput === "string"
      ? dateInput.split("T")[0]
      : dateInput.toISOString().split("T")[0];

  const sorted = parseTargetHistory(history, fallback);

  // Look for the latest snapshot that was effective on or before dateStr
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].effective_date <= dateStr) {
      return sorted[i];
    }
  }

  return sorted[0] || normalizeSnapshot(DEFAULT_TARGET_HISTORY[0]);
}

function summarizeFieldRegimes(
  workingDaysList: { date: string; snapshot: TargetSnapshot }[],
  getter: (snap: TargetSnapshot) => number,
  mode: "sum" | "avg",
  unitSuffix = ""
): FieldRegimeSummary {
  if (workingDaysList.length === 0) {
    return { value: 0, changed: false, regimeCount: 0, segments: [] };
  }

  const segments: FieldRegimeSegment[] = [];
  let sumTotal = 0;

  for (const entry of workingDaysList) {
    const val = Number(getter(entry.snapshot));
    sumTotal += val;
    const last = segments[segments.length - 1];
    if (last && last.value === val) {
      last.endDate = entry.date;
      last.workingDays += 1;
      last.subtotal = round1(last.subtotal + val);
    } else {
      segments.push({
        startDate: entry.date,
        endDate: entry.date,
        workingDays: 1,
        value: val,
        subtotal: val,
      });
    }
  }

  const changed = segments.length > 1;
  const computedValue =
    mode === "sum" ? Math.round(sumTotal * 100) / 100 : round1(sumTotal / workingDaysList.length);

  let formula: string | undefined;
  if (changed) {
    if (mode === "sum") {
      formula = segments.map((s) => `${s.workingDays}j×${s.value}`).join(" + ");
    } else {
      const parts = segments.map((s) => `${s.workingDays}j×${s.value}${unitSuffix}`).join(" + ");
      formula = `${parts} → moy. ${computedValue}${unitSuffix}`;
    }
  }

  return {
    value: computedValue,
    changed,
    regimeCount: segments.length,
    segments,
    formula,
  };
}

/**
 * Resolves aggregated targets, thresholds, and KPI weights across a date range
 * [startDate, endDate], properly weighting each Moroccan working day by its active
 * daily target snapshot.
 */
export function getTargetsForRange(
  startInput: Date | string,
  endInput: Date | string,
  history: TargetSnapshot[],
  fallback?: any
) {
  const sDate =
    typeof startInput === "string"
      ? new Date(startInput.split("T")[0] + "T00:00:00.000Z")
      : new Date(startInput);
  const eDate =
    typeof endInput === "string"
      ? new Date(endInput.split("T")[0] + "T23:59:59.999Z")
      : new Date(endInput);

  const startYMD = sDate.toISOString().split("T")[0];
  const endYMD = eDate.toISOString().split("T")[0];

  const parsedHistory = parseTargetHistory(history, fallback);

  const segmentsMap: TargetSegment[] = [];
  const regimeTimeline: TargetRegimeTimelineEntry[] = [];
  const dailySchedule: DailyTargetEntry[] = [];
  const workingDaysList: { date: string; snapshot: TargetSnapshot }[] = [];

  const cur = new Date(sDate);
  cur.setUTCHours(12, 0, 0, 0);

  const endUtc = new Date(eDate);
  endUtc.setUTCHours(12, 0, 0, 0);

  while (cur <= endUtc) {
    const curYMD = cur.toISOString().split("T")[0];
    const dayOfWeek = cur.getUTCDay(); // 0 = Sun, 6 = Sat
    const holidayCheck = isMoroccanHoliday(cur);
    const isWorkingDay = dayOfWeek >= 1 && dayOfWeek <= 5 && !holidayCheck.isHoliday;

    const dayTarget = getTargetForDate(curYMD, parsedHistory, fallback);

    dailySchedule.push({
      date: curYMD,
      isWorkingDay,
      effectiveDate: dayTarget.effective_date,
      target_daily_calls: dayTarget.target_daily_calls,
      target_daily_training_fixed: dayTarget.target_daily_training_fixed,
      target_daily_attended: dayTarget.target_daily_attended,
      target_daily_preorders: dayTarget.target_daily_preorders,
      target_daily_tasks: dayTarget.target_daily_tasks ?? 10,
      target_lead_conversion_rate: dayTarget.target_lead_conversion_rate ?? 30,
      target_training_showup_rate: dayTarget.target_training_showup_rate ?? 65,
      target_preorder_conversion_rate: dayTarget.target_preorder_conversion_rate ?? 25,
    });

    if (isWorkingDay) {
      workingDaysList.push({ date: curYMD, snapshot: dayTarget });

      const dCalls = dayTarget.target_daily_calls;
      const dFixed = dayTarget.target_daily_training_fixed;
      const dAttended = dayTarget.target_daily_attended;
      const dPreorders = dayTarget.target_daily_preorders;
      const dTasks = dayTarget.target_daily_tasks ?? 10;

      const lastSeg = segmentsMap[segmentsMap.length - 1];
      if (
        lastSeg &&
        lastSeg.dailyCalls === dCalls &&
        lastSeg.dailyTrainingFixed === dFixed &&
        lastSeg.dailyAttended === dAttended &&
        lastSeg.dailyPreorders === dPreorders
      ) {
        lastSeg.endDate = curYMD;
        lastSeg.workingDays += 1;
        lastSeg.totalCalls += dCalls;
        lastSeg.totalTrainingFixed += dFixed;
        lastSeg.totalAttended += dAttended;
        lastSeg.totalPreorders += dPreorders;
        lastSeg.totalTasks += dTasks;
      } else {
        segmentsMap.push({
          effectiveDate: dayTarget.effective_date,
          startDate: curYMD,
          endDate: curYMD,
          workingDays: 1,
          dailyCalls: dCalls,
          dailyTrainingFixed: dFixed,
          dailyAttended: dAttended,
          dailyPreorders: dPreorders,
          dailyTasks: dTasks,
          totalCalls: dCalls,
          totalTrainingFixed: dFixed,
          totalAttended: dAttended,
          totalPreorders: dPreorders,
          totalTasks: dTasks,
        });
      }

      const signature = TRACKED_TARGET_KEYS.map((k) => String(dayTarget[k] ?? "")).join("|");
      const lastRegime = regimeTimeline[regimeTimeline.length - 1];
      if (lastRegime && lastRegime.signature === signature) {
        lastRegime.endDate = curYMD;
        lastRegime.workingDays += 1;
      } else {
        regimeTimeline.push({
          effectiveDate: dayTarget.effective_date,
          startDate: curYMD,
          endDate: curYMD,
          workingDays: 1,
          signature,
          snapshot: dayTarget,
        });
      }
    }

    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  // Fallback if no working days were counted (e.g. weekend single day selected)
  if (workingDaysList.length === 0) {
    const fallbackTarget = getTargetForDate(endYMD, parsedHistory, fallback);
    workingDaysList.push({ date: endYMD, snapshot: fallbackTarget });

    const totalCalls = fallbackTarget.target_daily_calls;
    const totalTraining = fallbackTarget.target_daily_training_fixed;
    const totalAttended = fallbackTarget.target_daily_attended;
    const totalPreorders = fallbackTarget.target_daily_preorders;
    const totalTasks = fallbackTarget.target_daily_tasks ?? 10;

    segmentsMap.push({
      effectiveDate: fallbackTarget.effective_date,
      startDate: startYMD,
      endDate: endYMD,
      workingDays: 1,
      dailyCalls: totalCalls,
      dailyTrainingFixed: totalTraining,
      dailyAttended: totalAttended,
      dailyPreorders: totalPreorders,
      dailyTasks: totalTasks,
      totalCalls,
      totalTrainingFixed: totalTraining,
      totalAttended,
      totalPreorders,
      totalTasks,
    });

    const signature = TRACKED_TARGET_KEYS.map((k) => String(fallbackTarget[k] ?? "")).join("|");
    regimeTimeline.push({
      effectiveDate: fallbackTarget.effective_date,
      startDate: startYMD,
      endDate: endYMD,
      workingDays: 1,
      signature,
      snapshot: fallbackTarget,
    });
  }

  const workDayCount = workingDaysList.length;

  // Summarize every volume target (sum) and rate/threshold target (weighted avg)
  const callsSum = summarizeFieldRegimes(workingDaysList, (s) => s.target_daily_calls, "sum");
  const trainingSum = summarizeFieldRegimes(workingDaysList, (s) => s.target_daily_training_fixed, "sum");
  const attendedSum = summarizeFieldRegimes(workingDaysList, (s) => s.target_daily_attended, "sum");
  const preordersSum = summarizeFieldRegimes(workingDaysList, (s) => s.target_daily_preorders, "sum");
  const tasksSum = summarizeFieldRegimes(workingDaysList, (s) => s.target_daily_tasks ?? 10, "sum");

  const leadConvRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_lead_conversion_rate ?? 30,
    "avg",
    "%"
  );
  const showupRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_training_showup_rate ?? 65,
    "avg",
    "%"
  );
  const preorderConvRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_preorder_conversion_rate ?? 25,
    "avg",
    "%"
  );
  const minCollectionRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_min_collection_rate ?? 50,
    "avg",
    "%"
  );
  const maxCollectionRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_collection_rate ?? 60,
    "avg",
    "%"
  );
  const maxChurnRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_monthly_churn_rate ?? 20,
    "avg",
    "%"
  );
  const maxMaintenanceDays = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_max_downtime_days ?? 10,
    "avg",
    "j"
  );
  const maxAvailableDays = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_avg_available_days ?? 1.0,
    "avg",
    "j"
  );
  const maxMissingDocsDays = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_max_missing_docs_days ?? 3.0,
    "avg",
    "j"
  );
  const maxVidangeHours = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_max_vidange_hours ?? 1.0,
    "avg",
    "h"
  );
  const maxFieldMissionHours = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_max_field_mission_hours ?? 3.0,
    "avg",
    "h"
  );
  const slaResolutionRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_sla_resolution_rate ?? 95,
    "avg",
    "%"
  );
  const attestationRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_monthly_inspection_rate ?? 90,
    "avg",
    "%"
  );
  const activeFleetRate = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.target_active_fleet_rate ?? 85,
    "avg",
    "%"
  );

  // Summarize working-day-weighted KPI weights (preserving exact 0 weights)
  const wTrafficCalls = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_traffic_calls ?? 40,
    "avg",
    "%"
  );
  const wTrafficTraining = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_traffic_training ?? 40,
    "avg",
    "%"
  );
  const wTrafficConversion = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_traffic_conversion ?? 20,
    "avg",
    "%"
  );

  const wOnboardingAttended = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_onboarding_attended ?? 40,
    "avg",
    "%"
  );
  const wOnboardingPreorders = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_onboarding_preorders ?? 40,
    "avg",
    "%"
  );
  const wOnboardingVelocity = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_onboarding_velocity ?? 20,
    "avg",
    "%"
  );

  const wFleetCash = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_fleet_cash ?? 20,
    "avg",
    "%"
  );
  const wFleetChurn = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_fleet_churn ?? 20,
    "avg",
    "%"
  );
  const wFleetMaintenance = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_fleet_maintenance ?? 20,
    "avg",
    "%"
  );
  const wFleetVidange = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_fleet_vidange ?? 20,
    "avg",
    "%"
  );
  const wFleetMission = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_fleet_mission ?? 20,
    "avg",
    "%"
  );

  const wFieldMission = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_field_mission ?? 33.3,
    "avg",
    "%"
  );
  const wFieldAttestation = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_field_attestation ?? 33.3,
    "avg",
    "%"
  );
  const wFieldTickets = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_field_tickets ?? 33.4,
    "avg",
    "%"
  );
  const wFieldMissingDocs = summarizeFieldRegimes(
    workingDaysList,
    (s) => s.weight_field_missing_docs ?? 0,
    "avg",
    "%"
  );

  const totalCalls = Math.round(callsSum.value);
  const totalTraining = Math.round(trainingSum.value);
  const totalAttended = Math.round(attendedSum.value);
  const totalPreorders = Math.round(preordersSum.value);
  const totalTasks = Math.round(tasksSum.value);

  const latestTarget = getTargetForDate(endYMD, parsedHistory, fallback);
  const hasMultipleTargetRegimes = regimeTimeline.length > 1;
  const hasMultipleVolumeRegimes = segmentsMap.length > 1;

  const formatSegmentFormula = (
    getter: (seg: TargetSegment) => number,
    avgDaily: number
  ) => {
    if (!hasMultipleVolumeRegimes) {
      return `${avgDaily}/j`;
    }
    const parts = segmentsMap.map((s) => `${s.workingDays}j×${getter(s)}`);
    return `moy. ${avgDaily}/j (${parts.join(" + ")})`;
  };

  const avgDailyCalls = round1(totalCalls / workDayCount);
  const avgDailyTraining = round1(totalTraining / workDayCount);
  const avgDailyAttended = round1(totalAttended / workDayCount);
  const avgDailyPreorders = round1(totalPreorders / workDayCount);

  return {
    workingDays: workDayCount,
    dailyCallsTarget: Math.round(totalCalls / workDayCount),
    dailyTrainingTarget: Math.round(totalTraining / workDayCount),
    dailyAttendedTarget: Math.round(totalAttended / workDayCount),
    dailyPreordersTarget: Math.round(totalPreorders / workDayCount),
    avgDailyCalls,
    avgDailyTraining,
    avgDailyAttended,
    avgDailyPreorders,
    scaledCallsTarget: totalCalls,
    scaledTrainingTarget: totalTraining,
    scaledAttendedTarget: totalAttended,
    scaledPreordersTarget: totalPreorders,
    scaledTasksTarget: totalTasks,
    targetLeadConversionRate: leadConvRate.value,
    targetTrainingShowupRate: showupRate.value,
    targetPreorderConversionRate: preorderConvRate.value,
    targetMinCollectionRate: minCollectionRate.value,
    targetMaxCollectionRate: maxCollectionRate.value,
    targetMaxChurnRate: maxChurnRate.value,
    targetMaxMaintenanceDays: maxMaintenanceDays.value,
    targetMaxAvailableDays: maxAvailableDays.value,
    targetMaxMissingDocsDays: maxMissingDocsDays.value,
    targetMaxVidangeHours: maxVidangeHours.value,
    targetMaxFieldMissionHours: maxFieldMissionHours.value,
    targetSlaResolutionRate: slaResolutionRate.value,
    targetAttestationRate: attestationRate.value,
    targetActiveFleetRate: activeFleetRate.value,
    weights: {
      traffic: {
        calls: wTrafficCalls.value,
        training: wTrafficTraining.value,
        conversion: wTrafficConversion.value,
        total: round1(wTrafficCalls.value + wTrafficTraining.value + wTrafficConversion.value),
      },
      onboarding: {
        attended: wOnboardingAttended.value,
        preorders: wOnboardingPreorders.value,
        velocity: wOnboardingVelocity.value,
        total: round1(
          wOnboardingAttended.value + wOnboardingPreorders.value + wOnboardingVelocity.value
        ),
      },
      fleet: {
        cash: wFleetCash.value,
        churn: wFleetChurn.value,
        maintenance: wFleetMaintenance.value,
        vidange: wFleetVidange.value,
        mission: wFleetMission.value,
        total: round1(
          wFleetCash.value +
            wFleetChurn.value +
            wFleetMaintenance.value +
            wFleetVidange.value +
            wFleetMission.value
        ),
      },
      field: {
        mission: wFieldMission.value,
        attestation: wFieldAttestation.value,
        tickets: wFieldTickets.value,
        missingDocs: wFieldMissingDocs.value,
        total: round1(
          wFieldMission.value +
            wFieldAttestation.value +
            wFieldTickets.value +
            wFieldMissingDocs.value
        ),
      },
    },
    kpiFormulas: {
      calls: callsSum.formula,
      trainingFixed: trainingSum.formula,
      attended: attendedSum.formula,
      preorders: preordersSum.formula,
      tasks: tasksSum.formula,
      leadConversionRate: leadConvRate.formula,
      showupRate: showupRate.formula,
      preorderConversionRate: preorderConvRate.formula,
      minCollectionRate: minCollectionRate.formula,
      maxCollectionRate: maxCollectionRate.formula,
      maxChurnRate: maxChurnRate.formula,
      maxMaintenanceDays: maxMaintenanceDays.formula,
      maxAvailableDays: maxAvailableDays.formula,
      maxMissingDocsDays: maxMissingDocsDays.formula,
      maxVidangeHours: maxVidangeHours.formula,
      maxFieldMissionHours: maxFieldMissionHours.formula,
      attestationRate: attestationRate.formula,
      slaResolutionRate: slaResolutionRate.formula,
      activeFleetRate: activeFleetRate.formula,
    },
    weightFormulas: {
      trafficCalls: wTrafficCalls.formula,
      trafficTraining: wTrafficTraining.formula,
      trafficConversion: wTrafficConversion.formula,
      onboardingAttended: wOnboardingAttended.formula,
      onboardingPreorders: wOnboardingPreorders.formula,
      onboardingVelocity: wOnboardingVelocity.formula,
      fleetCash: wFleetCash.formula,
      fleetChurn: wFleetChurn.formula,
      fleetMaintenance: wFleetMaintenance.formula,
      fleetVidange: wFleetVidange.formula,
      fleetMission: wFleetMission.formula,
      fieldMission: wFieldMission.formula,
      fieldAttestation: wFieldAttestation.formula,
      fieldTickets: wFieldTickets.formula,
      fieldMissingDocs: wFieldMissingDocs.formula,
    },
    activeSnapshot: latestTarget,
    hasMultipleTargetRegimes,
    segments: segmentsMap,
    regimeTimeline,
    dailySchedule,
    formulas: {
      calls: formatSegmentFormula((s) => s.dailyCalls, avgDailyCalls),
      trainingFixed: formatSegmentFormula((s) => s.dailyTrainingFixed, avgDailyTraining),
      attended: formatSegmentFormula((s) => s.dailyAttended, avgDailyAttended),
      preorders: formatSegmentFormula((s) => s.dailyPreorders, avgDailyPreorders),
    },
  };
}
