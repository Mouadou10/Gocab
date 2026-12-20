/**
 * Shared GoCab Cash Collection Logic (Single Source of Truth)
 *
 * Rules:
 * 1. Positive Cash Delta:
 *    Morning start cash -> End of day new cash: count ALL positive increases
 *    (`eveningBalance - morningBalance > 0`), whether starting from negative arrears
 *    or positive surplus.
 * 2. Weekly Baseline (Monday CSV) + Daily Plan (+300 MAD/day Mon-Sat):
 *    Weekly Target = Monday Morning Target (initial negative balances on Monday CSV)
 *                  + 300 MAD/day for each working day (Mon-Sat) per active Daily driver.
 * 3. Mid-Week New Driver Exclusion (1,800 MAD Deposit Rule):
 *    New drivers who join mid-week (after Monday) or deposit >= 1,800 MAD on onboarding
 *    are excluded from the current week's collection target & collected totals, and
 *    start counting from next Monday.
 */

export function computePositiveCollectionDelta(
  morningBal: number,
  eveningBal: number,
  directPayment = 0
): number {
  const delta = eveningBal - morningBal;
  const positiveDelta = delta > 0 ? delta : 0;
  const best = directPayment > 0 ? Math.max(directPayment, positiveDelta) : positiveDelta;
  return Math.max(0, Math.round(best * 100) / 100);
}

export function getWeekMondayUtc(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
  const day = d.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d;
}

export function toUtcDateKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toISOString().split("T")[0];
}

export interface LedgerRowLike {
  driverId: string;
  paymentDate: Date | string;
  expectedMAD?: number | null;
  clearedMAD?: number | null;
  morningBalance?: number | null;
  eveningBalance?: number | null;
  calculatedDelta?: number | null;
}

export interface DriverLike {
  id: string;
  contractType?: string | null;
  createdAt?: Date | string | null;
}

/**
 * Determines whether a driver should be excluded from a given week's collection
 * because they are a new mid-week driver (e.g. deposited 1,800 MAD) who will start
 * counting next Monday.
 */
export function isMidWeekNewDriverExcluded(params: {
  driver: DriverLike;
  driverLedgersInWeek: LedgerRowLike[];
  mondayDriverIdsInFleet: Set<string>;
  weekMondayStart: Date;
}): boolean {
  const { driver, driverLedgersInWeek, mondayDriverIdsInFleet, weekMondayStart } = params;
  const mondayEnd = new Date(weekMondayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
  const createdAt = driver.createdAt ? new Date(driver.createdAt) : null;
  const hadMondayLedger = mondayDriverIdsInFleet.has(driver.id);
  const fleetHasMondayBaseline = mondayDriverIdsInFleet.size > 0;

  // Created strictly after Monday of this week
  if (createdAt && !isNaN(createdAt.getTime()) && createdAt > mondayEnd) {
    return true;
  }

  // Fleet has Monday CSV baseline, and this driver was NOT on Monday's CSV
  if (fleetHasMondayBaseline && !hadMondayLedger) {
    return true;
  }

  // New onboarding deposit >= 1,800 MAD on a non-WEEKLY (or brand-new this week) driver
  const isNewThisWeek = createdAt && !isNaN(createdAt.getTime()) && createdAt >= weekMondayStart;
  if (isNewThisWeek) {
    const has1800Deposit = driverLedgersInWeek.some((l) => {
      const paid = Number(l.clearedMAD) || Number(l.calculatedDelta) || 0;
      const delta =
        l.morningBalance !== null &&
        l.morningBalance !== undefined &&
        l.eveningBalance !== null &&
        l.eveningBalance !== undefined
          ? l.eveningBalance - l.morningBalance
          : 0;
      return paid >= 1800 || delta >= 1800;
    });
    if (has1800Deposit) return true;
  }

  return false;
}

/**
 * Computes accurate Weekly/Multi-Day Cash Collection totals:
 * - Groups ledgers by ISO week (starting Monday).
 * - Excludes mid-week new drivers (1,800 MAD deposits) for that week.
 * - Target = Monday Morning Target (negative morning balances) + 300 MAD/day for Daily plan days.
 * - Collected = Sum of all positive collection deltas (evening - morning > 0).
 */
export function computeWeeklyCollectionMetrics<T extends LedgerRowLike>(params: {
  ledgers: T[];
  driversById: Map<string, DriverLike>;
  isMultiDay: boolean;
}) {
  const { ledgers, driversById, isMultiDay } = params;

  // Group ledgers by ISO week Monday key ("YYYY-MM-DD")
  const ledgersByWeek = new Map<string, T[]>();
  for (const row of ledgers) {
    const d = new Date(row.paymentDate);
    if (isNaN(d.getTime())) continue;
    const mon = getWeekMondayUtc(d);
    const weekKey = toUtcDateKey(mon);
    const arr = ledgersByWeek.get(weekKey) || [];
    arr.push(row);
    ledgersByWeek.set(weekKey, arr);
  }

  let totalTargetMAD = 0;
  let totalCollectedMAD = 0;
  let positiveStartBalanceMAD = 0;
  let positiveStartCollectedMAD = 0;
  const positiveStartDriverIds = new Set<string>();
  let excludedDriversCount = 0;
  const excludedDriverIds = new Set<string>();

  for (const [weekKey, weekRows] of ledgersByWeek.entries()) {
    const weekMondayStart = new Date(`${weekKey}T00:00:00.000Z`);

    // Identify all drivers present on Monday's CSV for this week
    const mondayDriverIds = new Set<string>();
    const driverWeekRows = new Map<string, T[]>();

    for (const r of weekRows) {
      const dStr = toUtcDateKey(r.paymentDate);
      if (dStr === weekKey) {
        mondayDriverIds.add(r.driverId);
      }
      const list = driverWeekRows.get(r.driverId) || [];
      list.push(r);
      driverWeekRows.set(r.driverId, list);
    }

    for (const [driverId, dRows] of driverWeekRows.entries()) {
      const driver = driversById.get(driverId) || { id: driverId, contractType: "DAILY" };

      if (
        isMidWeekNewDriverExcluded({
          driver,
          driverLedgersInWeek: dRows,
          mondayDriverIdsInFleet: mondayDriverIds,
          weekMondayStart,
        })
      ) {
        excludedDriverIds.add(driverId);
        excludedDriversCount++;
        continue;
      }

      // Sort driver's rows chronologically within the week
      dRows.sort(
        (a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
      );

      let driverWeekTarget = 0;
      let driverWeekCollected = 0;

      if (!isMultiDay) {
        // Single day mode:
        // - Main Target & Main Collected: ONLY morningBalance <= 0 (0 included! e.g. 0 -> 1000 = +1000)
        // - Positive morningBalance > 0: kept apart in positiveStartBalanceMAD / positiveStartCollectedMAD
        const r = dRows[0];
        const mb = Number(r.morningBalance) || 0;
        const delta =
          r.morningBalance !== null &&
          r.morningBalance !== undefined &&
          r.eveningBalance !== null &&
          r.eveningBalance !== undefined
            ? computePositiveCollectionDelta(r.morningBalance, r.eveningBalance, Number(r.clearedMAD) || 0)
            : Number(r.clearedMAD) ||
              (Number(r.calculatedDelta) && Number(r.calculatedDelta) > 0 ? Number(r.calculatedDelta) : 0);

        if (mb > 0) {
          positiveStartDriverIds.add(driverId);
          positiveStartBalanceMAD += mb;
          positiveStartCollectedMAD += delta;
          continue;
        }

        driverWeekTarget = mb < 0 ? Math.abs(mb) : Number(r.expectedMAD) || 300;
        driverWeekCollected = delta;
      } else {
        // Multi-day / Weekly mode:
        // If driver starts the week with positive morningBalance > 0, put it apart from main target/collected
        const firstRow = dRows[0];
        const firstDateKey = toUtcDateKey(firstRow.paymentDate);
        const firstMb = Number(firstRow.morningBalance) || 0;

        if (firstMb > 0) {
          positiveStartDriverIds.add(driverId);
          positiveStartBalanceMAD += firstMb;
          for (const r of dRows) {
            const delta =
              r.morningBalance !== null &&
              r.morningBalance !== undefined &&
              r.eveningBalance !== null &&
              r.eveningBalance !== undefined
                ? computePositiveCollectionDelta(r.morningBalance, r.eveningBalance, Number(r.clearedMAD) || 0)
                : Number(r.clearedMAD) ||
                  (Number(r.calculatedDelta) && Number(r.calculatedDelta) > 0 ? Number(r.calculatedDelta) : 0);
            positiveStartCollectedMAD += delta;
          }
          continue;
        }

        // Main Pool (morningBalance <= 0, 0 included):
        // Monday CSV starting target (negative morning balance on earliest day of the week)
        // + 300 MAD/day for each subsequent working day (Tue-Sat) on Daily plan
        const mondayBaseTarget = firstMb < 0 ? Math.abs(firstMb) : 0;
        driverWeekTarget += mondayBaseTarget;

        const seenDates = new Set<string>();
        for (const r of dRows) {
          const dKey = toUtcDateKey(r.paymentDate);
          const dayOfWeek = new Date(r.paymentDate).getUTCDay();
          const rowMb = Number(r.morningBalance) || 0;
          const delta =
            r.morningBalance !== null &&
            r.morningBalance !== undefined &&
            r.eveningBalance !== null &&
            r.eveningBalance !== undefined
              ? computePositiveCollectionDelta(r.morningBalance, r.eveningBalance, Number(r.clearedMAD) || 0)
              : Number(r.clearedMAD) ||
                (Number(r.calculatedDelta) && Number(r.calculatedDelta) > 0 ? Number(r.calculatedDelta) : 0);

          if (rowMb > 0) {
            // Driver moved into positive balance mid-week: put positive-day collection apart
            positiveStartDriverIds.add(driverId);
            positiveStartCollectedMAD += delta;
          } else {
            driverWeekCollected += delta;
          }

          if (!seenDates.has(dKey)) {
            seenDates.add(dKey);
            if (dayOfWeek >= 1 && dayOfWeek <= 6) {
              if (dKey === firstDateKey && mondayBaseTarget > 0) {
                // Monday starting arrears/target already captured in mondayBaseTarget
              } else {
                driverWeekTarget += Number(r.expectedMAD) || 300;
              }
            }
          }
        }
      }

      totalTargetMAD += driverWeekTarget;
      totalCollectedMAD += driverWeekCollected;
    }
  }

  return {
    totalTargetMAD: Math.round(totalTargetMAD),
    totalCollectedMAD: Math.round(totalCollectedMAD),
    positiveStartBalanceMAD: Math.round(positiveStartBalanceMAD),
    positiveStartCollectedMAD: Math.round(positiveStartCollectedMAD),
    positiveStartDriversCount: positiveStartDriverIds.size,
    excludedDriversCount,
    excludedDriverIds,
  };
}
