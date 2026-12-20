import fs from "node:fs";
import { parseSpreadsheetFile } from "../src/lib/spreadsheet";
import { prisma, flushDatabaseSync } from "../src/lib/prisma";
import { touchSyncState } from "../src/lib/sync";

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

  const drivers = await prisma.driverProfile.findMany({
    select: { id: true, fullName: true, phoneSanitized: true, contractType: true },
  });

  const byName = new Map<string, (typeof drivers)[0]>();
  const byPhone = new Map<string, (typeof drivers)[0]>();
  for (const d of drivers) {
    byName.set(d.fullName.toLowerCase().replace(/\s+/g, " ").trim(), d);
    const p = (d.phoneSanitized || "").replace(/\D/g, "").slice(-9);
    if (p) byPhone.set(p, d);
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

  const RENT_DEBIT_CATS = new Set(["rent_payment", "rent_leasing_payment", "leasing_payment"]);

  for (const r of rows) {
    const createdAt = String(r["Created at"] || r["Created At"] || "").trim();
    const dateKey = createdAt.slice(0, 10);
    if (!dateKey || dateKey < fromDate || dateKey > toDate) continue;

    const type = String(r["Type"] || "").toLowerCase().trim();
    const cat = String(r["Category"] || "").toLowerCase().trim();
    const lbl = String(r["Label"] || "");
    const amt = Number(String(r["Amount"] || 0).replace(/[^0-9.-]/g, "")) || 0;
    const rawBal = r["Balance"] !== undefined && r["Balance"] !== null && String(r["Balance"]).trim() !== ""
      ? Number(String(r["Balance"]).replace(/[^0-9.-]/g, ""))
      : null;
    const driverName = String(r["Driver"] || "").replace(/\s+/g, " ").trim();
    const phone = String(r["Phone Number"] || "").replace(/\D/g, "").slice(-9);

    const driver = byName.get(driverName.toLowerCase()) || (phone ? byPhone.get(phone) : undefined);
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
      if (cat === "cashin" && !/bail/i.test(lbl)) {
        entry.cashinMAD += amt;
        entry.cashinCount += 1;
      } else if (cat === "bail_payment" || /bail/i.test(lbl)) {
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

  const startRange = new Date(`${fromDate}T00:00:00.000Z`);
  const endRange = new Date(`${toDate}T23:59:59.999Z`);
  const existingLedgers = await prisma.paymentLedger.findMany({
    where: { paymentDate: { gte: startRange, lte: endRange } },
  });

  const ledgerByKey = new Map<string, (typeof existingLedgers)[0]>();
  for (const l of existingLedgers) {
    const dKey = new Date(l.paymentDate).toISOString().split("T")[0];
    ledgerByKey.set(`${l.driverId}|${dKey}`, l);
  }

  let updatedCount = 0;
  let createdCount = 0;
  let totalCashinMAD = 0;
  let totalDebitRentMAD = 0;
  let totalBailMAD = 0;

  for (const agg of aggMap.values()) {
    totalCashinMAD += agg.cashinMAD;
    totalDebitRentMAD += agg.debitRentMAD;
    totalBailMAD += agg.bailMAD;

    const existing = ledgerByKey.get(`${agg.driverId}|${agg.dateKey}`);
    if (existing) {
      const nextExpected = agg.debitRentMAD > 0 ? agg.debitRentMAD : existing.expectedMAD;
      const nextEvening = agg.lastBalance !== null ? agg.lastBalance : existing.eveningBalance;
      await prisma.paymentLedger.update({
        where: { id: existing.id },
        data: {
          expectedMAD: nextExpected,
          clearedMAD: agg.cashinMAD,
          calculatedDelta: agg.cashinMAD,
          eveningBalance: nextEvening,
          notes: `Transactions Flotte (${agg.cashinCount} cashin = ${agg.cashinMAD} MAD${
            agg.debitRentMAD > 0 ? `, loyer = ${agg.debitRentMAD} MAD` : ""
          }${agg.bailMAD > 0 ? `, caution = ${agg.bailMAD} MAD` : ""})`,
        },
      });
      updatedCount++;
    } else if (agg.cashinMAD > 0 || agg.debitRentMAD > 0) {
      await prisma.paymentLedger.create({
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
      });
      createdCount++;
    }
  }

  await touchSyncState("collections");
  await flushDatabaseSync().catch(() => {});

  console.log(
    JSON.stringify(
      {
        success: true,
        fromDate,
        toDate,
        matchedDriverDays: aggMap.size,
        updatedCount,
        createdCount,
        totalCashinMAD: Math.round(totalCashinMAD),
        totalDebitRentMAD: Math.round(totalDebitRentMAD),
        totalBailMAD: Math.round(totalBailMAD),
      },
      null,
      2
    )
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
