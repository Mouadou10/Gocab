import fs from "node:fs";
import { Prisma } from "@prisma/client";
import { parseSpreadsheetFile } from "../src/lib/spreadsheet";
import { prisma, flushDatabaseSync } from "../src/lib/prisma";
import { flushTouchSyncState, touchSyncState } from "../src/lib/sync";

/**
 * Syncs GoCab Fleet `/finances/transactions` export (.xlsx) into PaymentLedger.
 * - Filters real rent cash-in (`Type = credit`, `Category = cashin`, excluding `bail`)
 * - Captures exact rent charges (`Type = debit`, `Category` in rent_payment / rent_leasing_payment / leasing_payment)
 * - Captures bail/caution payments separately (`Category = bail_payment` or `Label ~ bail`)
 *
 * Usage:
 *   node --env-file=.env.local --import tsx scripts/sync-transactions-xlsx.ts <xlsx> [fromDate] [toDate]
 *   Defaults: last 7 days up to today (UTC)
 */
async function main() {
  const filePath = process.argv[2];
  if (!filePath || !fs.existsSync(filePath)) {
    console.error(
      "Usage: node --env-file=.env.local --import tsx scripts/sync-transactions-xlsx.ts <xlsx> [fromDate] [toDate]"
    );
    process.exit(1);
  }

  const todayStr = new Date().toISOString().split("T")[0];
  const defaultFrom = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  const fromDate = process.argv[3] || defaultFrom;
  const toDate = process.argv[4] || todayStr;

  const buffer = fs.readFileSync(filePath);
  const file = new File([buffer], "transactions.xlsx");
  const { rows } = await parseSpreadsheetFile(file);

  const startRange = new Date(`${fromDate}T00:00:00.000Z`);
  const endRange = new Date(`${toDate}T23:59:59.999Z`);

  const [drivers, existingLedgers] = await Promise.all([
    prisma.driverProfile.findMany({
      select: {
        id: true,
        fullName: true,
        phoneSanitized: true,
        contractType: true,
        assignedVehicleId: true,
        is_archived: true,
      },
    }),
    prisma.paymentLedger.findMany({
      where: { paymentDate: { gte: startRange, lte: endRange } },
    }),
  ]);

  // Sort ascending by priority so the highest-priority profile ALWAYS wins in lookup maps:
  //   0 = archived, 1 = active without vehicle, 2 = active with assigned vehicle
  const driverPriority = (d: (typeof drivers)[0]) =>
    d.is_archived ? 0 : d.assignedVehicleId ? 2 : 1;

  const sortedDrivers = [...drivers].sort((a, b) => driverPriority(a) - driverPriority(b));
  const driverById = new Map<string, (typeof drivers)[0]>();
  const byName = new Map<string, (typeof drivers)[0]>();
  const byPhone = new Map<string, (typeof drivers)[0]>();
  for (const d of sortedDrivers) {
    driverById.set(d.id, d);
    const normN = d.fullName.toLowerCase().replace(/\s+/g, " ").trim();
    if (normN) byName.set(normN, d);
    const p = (d.phoneSanitized || "").replace(/\D/g, "").slice(-9);
    if (p) byPhone.set(p, d);
  }

  const ledgerByKey = new Map<string, (typeof existingLedgers)[0]>();
  const ledgerDriverByNameDate = new Map<string, (typeof drivers)[0]>();
  const ledgerDriverByPhoneDate = new Map<string, (typeof drivers)[0]>();
  for (const l of existingLedgers) {
    const dKey = new Date(l.paymentDate).toISOString().split("T")[0];
    ledgerByKey.set(`${l.driverId}|${dKey}`, l);
    const drv = driverById.get(l.driverId);
    if (!drv) continue;
    const normN = drv.fullName.toLowerCase().replace(/\s+/g, " ").trim();
    const ph = (drv.phoneSanitized || "").replace(/\D/g, "").slice(-9);
    if (normN) {
      const prev = ledgerDriverByNameDate.get(`${normN}|${dKey}`);
      if (!prev || driverPriority(drv) >= driverPriority(prev)) {
        ledgerDriverByNameDate.set(`${normN}|${dKey}`, drv);
      }
    }
    if (ph) {
      const prev = ledgerDriverByPhoneDate.get(`${ph}|${dKey}`);
      if (!prev || driverPriority(drv) >= driverPriority(prev)) {
        ledgerDriverByPhoneDate.set(`${ph}|${dKey}`, drv);
      }
    }
  }

  // Group by driverId|dateKey
  type DayAgg = {
    driverId: string;
    driverName: string;
    dateKey: string;
    cashinMAD: number;
    cashinCount: number;
    debitRentMAD: number;
    bailMAD: number;
    lastBalance: number | null;
  };
  const aggMap = new Map<string, DayAgg>();
  const datesWithTx = new Set<string>();

  const RENT_DEBIT_CATS = new Set(["rent_payment", "rent_leasing_payment", "leasing_payment"]);

  for (const r of rows) {
    const createdAt = String(r["Created at"] || r["Created At"] || "").trim();
    const dateKey = createdAt.slice(0, 10);
    if (!dateKey || dateKey < fromDate || dateKey > toDate) continue;
    datesWithTx.add(dateKey);

    const type = String(r["Type"] || "").toLowerCase().trim();
    const cat = String(r["Category"] || "").toLowerCase().trim();
    const lbl = String(r["Label"] || "");
    const amt = Number(String(r["Amount"] || 0).replace(/[^0-9.-]/g, "")) || 0;
    const rawBal = r["Balance"] !== undefined && r["Balance"] !== null && String(r["Balance"]).trim() !== ""
      ? Number(String(r["Balance"]).replace(/[^0-9.-]/g, ""))
      : null;
    const driverName = String(r["Driver"] || "").replace(/\s+/g, " ").trim();
    const normName = driverName.toLowerCase();
    const phone = String(r["Phone Number"] || "").replace(/\D/g, "").slice(-9);

    // Prefer phone-first matching to avoid collisions across duplicate driver names
    const activeMatch = (phone ? byPhone.get(phone) : undefined) || byName.get(normName);
    const ledgerMatch =
      (phone ? ledgerDriverByPhoneDate.get(`${phone}|${dateKey}`) : undefined) ||
      ledgerDriverByNameDate.get(`${normName}|${dateKey}`);
    const driver =
      activeMatch && driverPriority(activeMatch) === 2
        ? activeMatch
        : ledgerMatch || activeMatch;
    if (!driver) continue;

    const key = `${driver.id}|${dateKey}`;
    const entry: DayAgg = aggMap.get(key) || {
      driverId: driver.id,
      driverName: driver.fullName,
      dateKey,
      cashinMAD: 0,
      cashinCount: 0,
      debitRentMAD: 0,
      bailMAD: 0,
      lastBalance: null,
    };

    if (type === "credit") {
      if (cat === "cashin" && !/bail|caution/i.test(lbl)) {
        entry.cashinMAD += amt;
        entry.cashinCount += 1;
      } else if (cat === "bail_payment" || /bail|caution/i.test(lbl)) {
        entry.bailMAD += amt;
      }
    } else if (type === "debit" && RENT_DEBIT_CATS.has(cat)) {
      entry.debitRentMAD += Math.abs(amt);
    }

    if (rawBal !== null && !isNaN(rawBal) && entry.lastBalance === null) {
      // Rows are ordered newest-first in GoCab export, so first seen is latest balance of the day
      entry.lastBalance = rawBal;
    }

    aggMap.set(key, entry);
  }

  let updatedCount = 0;
  let unchangedCount = 0;
  let createdCount = 0;
  let skippedNonRentCount = 0;
  let reconciledZeroCount = 0;
  let totalCashinMAD = 0;
  let totalDebitRentMAD = 0;
  let totalBailMAD = 0;
  const paidDriversByDate: Record<string, { paidDrivers: number; cashinMAD: number }> = {};

  const writeOps: Prisma.PrismaPromise<unknown>[] = [];

  for (const agg of aggMap.values()) {
    totalCashinMAD += agg.cashinMAD;
    totalDebitRentMAD += agg.debitRentMAD;
    totalBailMAD += agg.bailMAD;

    if (!paidDriversByDate[agg.dateKey]) {
      paidDriversByDate[agg.dateKey] = { paidDrivers: 0, cashinMAD: 0 };
    }
    if (agg.cashinMAD > 0) {
      paidDriversByDate[agg.dateKey].paidDrivers += 1;
      paidDriversByDate[agg.dateKey].cashinMAD += Math.round(agg.cashinMAD);
    }

    const existing = ledgerByKey.get(`${agg.driverId}|${agg.dateKey}`);
    if (existing) {
      const nextExpected = agg.debitRentMAD > 0 ? agg.debitRentMAD : existing.expectedMAD;
      // Preserve exact evening export balance if present; otherwise fill from transaction snapshot
      const nextEvening =
        existing.eveningBalance !== null && existing.eveningBalance !== undefined
          ? existing.eveningBalance
          : agg.lastBalance;
      const nextNotes = `Transactions Flotte (${agg.cashinCount} cashin = ${agg.cashinMAD} MAD${
        agg.debitRentMAD > 0 ? `, loyer = ${agg.debitRentMAD} MAD` : ""
      }${agg.bailMAD > 0 ? `, caution = ${agg.bailMAD} MAD` : ""})`;
      const isUnchanged =
        existing.expectedMAD === nextExpected &&
        existing.clearedMAD === agg.cashinMAD &&
        existing.calculatedDelta === agg.cashinMAD &&
        (existing.eveningBalance ?? null) === (nextEvening ?? null) &&
        (existing.notes ?? "") === nextNotes;
      if (isUnchanged) {
        unchangedCount++;
      } else {
        writeOps.push(
          prisma.paymentLedger.update({
            where: { id: existing.id },
            data: {
              expectedMAD: nextExpected,
              clearedMAD: agg.cashinMAD,
              calculatedDelta: agg.cashinMAD,
              eveningBalance: nextEvening,
              notes: nextNotes,
            },
            select: { id: true },
          })
        );
        updatedCount++;
      }
    } else if (agg.cashinMAD > 0 || agg.debitRentMAD > 0) {
      writeOps.push(
        prisma.paymentLedger.create({
          data: {
            driverId: agg.driverId,
            paymentDate: new Date(`${agg.dateKey}T12:00:00.000Z`),
            expectedMAD: agg.debitRentMAD > 0 ? agg.debitRentMAD : 300,
            clearedMAD: agg.cashinMAD,
            calculatedDelta: agg.cashinMAD,
            arrearsMAD: agg.lastBalance !== null && agg.lastBalance < 0 ? Math.abs(agg.lastBalance) : 0,
            morningBalance:
              agg.lastBalance !== null ? agg.lastBalance - agg.cashinMAD + agg.debitRentMAD : null,
            eveningBalance: agg.lastBalance,
            notes: `Transactions Flotte (${agg.cashinCount} cashin = ${agg.cashinMAD} MAD)`,
          },
          select: { id: true },
        })
      );
      createdCount++;
    } else {
      skippedNonRentCount++;
    }
  }

  // Reconcile unpaid drivers on every date covered by transactions export to exactly 0 cashin
  const AUTO_NOTES_RE = /^(Solde initial|Rapprochement|Transactions Flotte|Recovered from|Ajusté via)/i;
  for (const existing of existingLedgers) {
    const dKey = new Date(existing.paymentDate).toISOString().split("T")[0];
    if (!datesWithTx.has(dKey)) continue;
    if (aggMap.has(`${existing.driverId}|${dKey}`)) continue;
    if (existing.notes && !AUTO_NOTES_RE.test(existing.notes.trim())) continue;
    if (
      existing.clearedMAD !== 0 ||
      existing.calculatedDelta !== 0 ||
      existing.notes !== "Transactions Flotte (0 cashin = 0 MAD)"
    ) {
      writeOps.push(
        prisma.paymentLedger.update({
          where: { id: existing.id },
          data: {
            clearedMAD: 0,
            calculatedDelta: 0,
            notes: "Transactions Flotte (0 cashin = 0 MAD)",
          },
          select: { id: true },
        })
      );
      reconciledZeroCount++;
    }
  }

  // Execute in chunked non-interactive $transaction array batches for fast Turso sync
  const CHUNK_SIZE = 25;
  for (let i = 0; i < writeOps.length; i += CHUNK_SIZE) {
    const chunk = writeOps.slice(i, i + CHUNK_SIZE);
    try {
      await prisma.$transaction(chunk, { timeout: 25000 });
    } catch (err) {
      console.warn(`Transactions batch $transaction fallback (offset ${i}):`, err);
      for (let j = 0; j < chunk.length; j += 5) {
        await Promise.all(chunk.slice(j, j + 5));
      }
    }
  }

  await touchSyncState("collections");
  await flushDatabaseSync().catch((err) => console.warn("Transactions flushDatabaseSync warn:", err));

  console.log(
    JSON.stringify(
      {
        success: true,
        fromDate,
        toDate,
        matchedDriverDays: aggMap.size,
        updatedCount,
        unchangedCount,
        createdCount,
        skippedNonRentCount,
        reconciledZeroCount,
        totalCashinMAD: Math.round(totalCashinMAD),
        totalDebitRentMAD: Math.round(totalDebitRentMAD),
        totalBailMAD: Math.round(totalBailMAD),
        paidDriversByDate,
      },
      null,
      2
    )
  );
}

let exitCode = 0;
main()
  .catch((e) => {
    exitCode = 1;
    console.error(e);
  })
  .finally(async () => {
    await flushTouchSyncState().catch((err) => console.warn("Transactions flushTouchSyncState warn:", err));
    await prisma.$disconnect().catch((err) => console.warn("Transactions prisma.$disconnect warn:", err));
    process.exit(exitCode);
  });
