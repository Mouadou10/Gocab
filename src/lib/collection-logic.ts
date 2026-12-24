/**
 * Shared GoCab Cash Collection Logic (Single Source of Truth — Option 2 + Positive/Negative Separation)
 *
 * 1. Target (Single Day & Range — Weekly 1,800 vs Daily 300 aware):
 *    - Day 1 Opening Arrears: |min(0, firstMorningBalance)| (if 0 and working day: +300 Daily or +1800 Mon Weekly).
 *    - Day 2..N New Charges:
 *        * DAILY: +300 MAD per working day (Mon–Sat).
 *        * WEEKLY: +1,800 MAD on each new Monday (0 on Tue–Sat, already charged Monday).
 *
 * 2. Collection Separation:
 *    - Main Collection (morningBalance <= 0, 0 included):
 *        Counts negative -> 0, negative -> positive, and 0 -> positive (e.g. 0 -> 1000 = +1000).
 *    - Positive-Start Collection (morningBalance >= 1):
 *        Tracked apart in positiveStartBalanceMAD & positiveStartCollectedMAD.
 *    - Consolidated Total:
 *        consolidatedCollectedMAD = totalCollectedMAD + positiveStartCollectedMAD.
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

export function toUtcDateKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toISOString().split("T")[0];
}

export function isTransactionVerifiedRow(row: { notes?: string | null }): boolean {
  return (
    typeof row.notes === "string" &&
    /^(Transactions Flotte|Recovered from Fleet Transactions|Ajusté via Transactions Flotte)/i.test(
      row.notes.trim()
    )
  );
}

export interface LedgerRowLike {
  driverId: string;
  paymentDate: Date | string;
  expectedMAD?: number | null;
  clearedMAD?: number | null;
  morningBalance?: number | null;
  eveningBalance?: number | null;
  calculatedDelta?: number | null;
  notes?: string | null;
}

export interface DriverLike {
  id: string;
  contractType?: string | null;
  firstLedgerDateKey?: string | null;
}

export function isNewDriver1800Advance(
  row: LedgerRowLike,
  delta: number,
  firstLedgerDateKey?: string | null
): boolean {
  const hasMb = row.morningBalance !== null && row.morningBalance !== undefined;
  if (!hasMb || Number(row.morningBalance) !== 0) return false;
  if (delta < 1800) return false;

  const notes = (row.notes || "").trim();
  if (isTransactionVerifiedRow(row)) {
    const hasRentDebit = /loyer\s*=/i.test(notes);
    const hasCaution = /caution\s*=/i.test(notes);
    if (!hasRentDebit || hasCaution) return true;
  }

  if (firstLedgerDateKey) {
    const rowDateKey = toUtcDateKey(row.paymentDate);
    if (rowDateKey === firstLedgerDateKey && Number(row.eveningBalance ?? 0) >= 1800) {
      return true;
    }
  }

  return false;
}

export function computeDriverRangeTargetAndCollection<T extends LedgerRowLike>(params: {
  rows: T[];
  contractType?: string | null;
  isMultiDay: boolean;
  firstLedgerDateKey?: string | null;
}) {
  const { rows, contractType, isMultiDay, firstLedgerDateKey } = params;
  const contract = (contractType || "DAILY").toUpperCase();

  if (rows.length === 0) {
    return {
      targetMAD: 0,
      mainCollectedMAD: 0,
      positiveStartBalanceMAD: 0,
      positiveStartCollectedMAD: 0,
      hasPositiveStart: false,
    };
  }

  const sorted = [...rows].sort(
    (a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
  );

  const rowDelta = (r: T) => {
    if (isTransactionVerifiedRow(r)) {
      return Math.max(0, Math.round((Number(r.clearedMAD) || 0) * 100) / 100);
    }
    return r.morningBalance !== null &&
      r.morningBalance !== undefined &&
      r.eveningBalance !== null &&
      r.eveningBalance !== undefined
      ? computePositiveCollectionDelta(r.morningBalance, r.eveningBalance, Number(r.clearedMAD) || 0)
      : Number(r.clearedMAD) ||
          (Number(r.calculatedDelta) && Number(r.calculatedDelta) > 0 ? Number(r.calculatedDelta) : 0);
  };

  if (!isMultiDay) {
    const r = sorted[0];
    const hasMorningBal = r.morningBalance !== null && r.morningBalance !== undefined;
    const mb = hasMorningBal ? Number(r.morningBalance) : 0;
    const dow = new Date(r.paymentDate).getUTCDay();
    const delta = rowDelta(r);

    if (hasMorningBal && mb > 0) {
      return {
        targetMAD: 0,
        mainCollectedMAD: 0,
        positiveStartBalanceMAD: mb,
        positiveStartCollectedMAD: delta,
        hasPositiveStart: true,
      };
    }

    if (isNewDriver1800Advance(r, delta, firstLedgerDateKey)) {
      return {
        targetMAD: 0,
        mainCollectedMAD: 0,
        positiveStartBalanceMAD: 0,
        positiveStartCollectedMAD: delta,
        hasPositiveStart: true,
      };
    }

    const dayFallback =
      contract === "WEEKLY"
        ? dow === 1
          ? 1800
          : 0
        : dow >= 1 && dow <= 6
        ? Number(r.expectedMAD) || 300
        : 0;

    return {
      targetMAD: hasMorningBal ? (mb < 0 ? Math.abs(mb) : 0) : dayFallback,
      mainCollectedMAD: delta,
      positiveStartBalanceMAD: 0,
      positiveStartCollectedMAD: 0,
      hasPositiveStart: false,
    };
  }

  // Multi-day / Range mode (Option 2):
  let targetMAD = 0;
  let mainCollectedMAD = 0;
  let positiveStartBalanceMAD = 0;
  let positiveStartCollectedMAD = 0;
  let hasPositiveStart = false;

  const firstRow = sorted[0];
  const firstDateKey = toUtcDateKey(firstRow.paymentDate);
  const hasFirstMb = firstRow.morningBalance !== null && firstRow.morningBalance !== undefined;
  const firstMb = hasFirstMb ? Number(firstRow.morningBalance) : 0;
  const firstDow = new Date(firstRow.paymentDate).getUTCDay();

  if (hasFirstMb) {
    if (firstMb > 0) {
      hasPositiveStart = true;
      positiveStartBalanceMAD = firstMb;
    } else if (firstMb < 0) {
      // Opening arrears / Monday charge already reflected in Day 1 morningBalance
      targetMAD += Math.abs(firstMb);
    }
    // When firstMb === 0, opening debt is strictly 0 (no synthetic fallback added)
  } else {
    // Only use contract fallback when Day 1 morningBalance is completely missing
    if (contract === "WEEKLY") {
      if (firstDow === 1) targetMAD += 1800;
    } else if (firstDow >= 1 && firstDow <= 6) {
      targetMAD += Number(firstRow.expectedMAD) || 300;
    }
  }

  const seenDates = new Set<string>();
  for (const r of sorted) {
    const dKey = toUtcDateKey(r.paymentDate);
    const dow = new Date(r.paymentDate).getUTCDay();
    const rowMb = Number(r.morningBalance) || 0;
    const delta = rowDelta(r);

    // Collection separation:
    // - morningBalance <= 0 (including 0): Main Collection
    // - morningBalance >= 1 (> 0) OR new-driver 1,800 MAD onboarding advance: Positive-Start Collection (kept apart)
    const isNewDriverAdv = isNewDriver1800Advance(r, delta, firstLedgerDateKey);
    if (rowMb > 0 || isNewDriverAdv) {
      hasPositiveStart = true;
      positiveStartCollectedMAD += delta;
    } else {
      mainCollectedMAD += delta;
    }

    if (!seenDates.has(dKey)) {
      seenDates.add(dKey);
      if (dKey !== firstDateKey) {
        // Subsequent working days in range:
        // - DAILY: +300 MAD/day (Mon-Sat)
        // - WEEKLY: +1800 MAD only on a new Monday (0 on Tue-Sat)
        if (contract === "WEEKLY") {
          if (dow === 1) targetMAD += 1800;
        } else if (dow >= 1 && dow <= 6) {
          targetMAD += Number(r.expectedMAD) || 300;
        }
      }
    }
  }

  return {
    targetMAD: Math.round(targetMAD),
    mainCollectedMAD: Math.round(mainCollectedMAD),
    positiveStartBalanceMAD: Math.round(positiveStartBalanceMAD),
    positiveStartCollectedMAD: Math.round(positiveStartCollectedMAD),
    hasPositiveStart,
  };
}

export function computeWeeklyCollectionMetrics<T extends LedgerRowLike>(params: {
  ledgers: T[];
  driversById: Map<string, DriverLike>;
  isMultiDay: boolean;
}) {
  const { ledgers, driversById, isMultiDay } = params;

  let totalTargetMAD = 0;
  let totalCollectedMAD = 0;
  let positiveStartBalanceMAD = 0;
  let positiveStartCollectedMAD = 0;
  let positiveStartDriversCount = 0;

  const byDriver = new Map<string, T[]>();
  for (const row of ledgers) {
    const arr = byDriver.get(row.driverId) || [];
    arr.push(row);
    byDriver.set(row.driverId, arr);
  }

  for (const [driverId, rows] of byDriver.entries()) {
    const driver = driversById.get(driverId);
    const res = computeDriverRangeTargetAndCollection({
      rows,
      contractType: driver?.contractType,
      isMultiDay,
      firstLedgerDateKey: driver?.firstLedgerDateKey,
    });
    totalTargetMAD += res.targetMAD;
    totalCollectedMAD += res.mainCollectedMAD;
    positiveStartBalanceMAD += res.positiveStartBalanceMAD;
    positiveStartCollectedMAD += res.positiveStartCollectedMAD;
    if (res.hasPositiveStart) positiveStartDriversCount++;
  }

  const consolidatedCollectedMAD = Math.round(totalCollectedMAD + positiveStartCollectedMAD);

  return {
    totalTargetMAD: Math.round(totalTargetMAD),
    totalCollectedMAD: Math.round(totalCollectedMAD),
    positiveStartBalanceMAD: Math.round(positiveStartBalanceMAD),
    positiveStartCollectedMAD: Math.round(positiveStartCollectedMAD),
    positiveStartDriversCount,
    consolidatedCollectedMAD,
    excludedDriversCount: 0,
    excludedDriverIds: new Set<string>(),
  };
}
