/**
 * Shared GoCab Cash Collection Logic (Single Source of Truth)
 *
 * Rules:
 * 1. Real Collection (Daily & Range):
 *    Every day, real collection = max(0, eveningBalance - morningBalance)
 *    (or stored clearedMAD). Total in range = sum of daily collections.
 * 2. Target:
 *    - Single Day: Morning CSV negative balance (|min(0, morningBalance)|) if available,
 *      else 300 MAD (Mon-Sat).
 *    - Range / Multi-Day: Sum across all drivers of (days worked with car Mon-Sat × 300 MAD/day, 6D/week).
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
}

/**
 * Computes Cash Collection totals:
 * - Single day: Morning negative balance target + real (evening - morning) collected.
 * - Range: Target = sum of (days driver worked with car Mon-Sat * 300 MAD);
 *          Collected = sum of daily (evening - morning > 0) across the range.
 */
export function computeWeeklyCollectionMetrics<T extends LedgerRowLike>(params: {
  ledgers: T[];
  driversById: Map<string, DriverLike>;
  isMultiDay: boolean;
}) {
  const { ledgers, isMultiDay } = params;

  let totalTargetMAD = 0;
  let totalCollectedMAD = 0;

  // Group ledgers by driverId
  const byDriver = new Map<string, T[]>();
  for (const row of ledgers) {
    const arr = byDriver.get(row.driverId) || [];
    arr.push(row);
    byDriver.set(row.driverId, arr);
  }

  for (const [, rows] of byDriver.entries()) {
    if (!isMultiDay) {
      const r = rows[0];
      const mb = Number(r.morningBalance) || 0;
      const dayOfWeek = new Date(r.paymentDate).getUTCDay();
      const target =
        mb < 0
          ? Math.abs(mb)
          : dayOfWeek >= 1 && dayOfWeek <= 6
          ? Number(r.expectedMAD) || 300
          : 0;

      const delta =
        r.morningBalance !== null &&
        r.morningBalance !== undefined &&
        r.eveningBalance !== null &&
        r.eveningBalance !== undefined
          ? computePositiveCollectionDelta(r.morningBalance, r.eveningBalance, Number(r.clearedMAD) || 0)
          : Number(r.clearedMAD) ||
            (Number(r.calculatedDelta) && Number(r.calculatedDelta) > 0 ? Number(r.calculatedDelta) : 0);

      totalTargetMAD += target;
      totalCollectedMAD += delta;
    } else {
      const workedDates = new Set<string>();
      for (const r of rows) {
        const dKey = toUtcDateKey(r.paymentDate);
        const dayOfWeek = new Date(r.paymentDate).getUTCDay();
        if (dayOfWeek >= 1 && dayOfWeek <= 6) {
          workedDates.add(dKey);
        }

        const delta =
          r.morningBalance !== null &&
          r.morningBalance !== undefined &&
          r.eveningBalance !== null &&
          r.eveningBalance !== undefined
            ? computePositiveCollectionDelta(r.morningBalance, r.eveningBalance, Number(r.clearedMAD) || 0)
            : Number(r.clearedMAD) ||
              (Number(r.calculatedDelta) && Number(r.calculatedDelta) > 0 ? Number(r.calculatedDelta) : 0);

        totalCollectedMAD += delta;
      }

      // Target = how many days driver worked with the car (Mon-Sat, 6D/week) × 300 MAD
      totalTargetMAD += workedDates.size * 300;
    }
  }

  return {
    totalTargetMAD: Math.round(totalTargetMAD),
    totalCollectedMAD: Math.round(totalCollectedMAD),
    positiveStartBalanceMAD: 0,
    positiveStartCollectedMAD: 0,
    positiveStartDriversCount: 0,
    excludedDriversCount: 0,
    excludedDriverIds: new Set<string>(),
  };
}
