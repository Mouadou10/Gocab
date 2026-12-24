/**
 * Driver Daily Collections API — /api/collections/driver-daily
 *
 * Implements GoCab Driver Collection Logic:
 * 1. Contract Types:
 *    - WEEKLY: 1,800 MAD charged every Monday
 *    - DAILY: 300 MAD charged every day from Monday to Saturday (Sunday off)
 * 2. Daily Clearing:
 *    - Logs amount paid by driver each day (clearedMAD).
 * 3. 3rd-Day Critical Red Alert:
 *    - If a driver fails to pay for 2 consecutive days, on the 3rd day he is flagged in RED (isCriticalRed = true).
 * 4. Automatic Arrears Additions:
 *    - Unpaid daily/weekly amounts accumulate into currentArrearsMAD.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { touchSyncState, getSyncState, getCachedSyncStateFast } from "@/lib/sync";
import { invalidateDriverCache } from "@/lib/driverCache";
import { buildRedFlagsLookupFromDrivers } from "@/lib/services/redFlagService";
import { resolveVehicleFleetManager, resolveVehicleFleetManagerDisplay } from "@/lib/fleet-managers";
import {
  computePositiveCollectionDelta,
  computeDriverRangeTargetAndCollection,
  computeWeeklyCollectionMetrics,
  isTransactionVerifiedRow,
  toUtcDateKey,
} from "@/lib/collection-logic";

const gDriverDailyCache = globalThis as unknown as {
  __driverDailyCache?: Map<string, { payload: any; syncTs: number; expiresAt: number }>;
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    let startDateStr = searchParams.get("startDate") || dateParam || new Date().toISOString().split("T")[0];
    let endDateStr = searchParams.get("endDate") || dateParam || startDateStr;

    // Ensure startDateStr <= endDateStr
    if (startDateStr > endDateStr) {
      const temp = startDateStr;
      startDateStr = endDateStr;
      endDateStr = temp;
    }

    const managerQueryParam = searchParams.get("manager") || "ALL";
    const cacheKey = `${startDateStr}|${endDateStr}|${managerQueryParam}`;
    if (!gDriverDailyCache.__driverDailyCache) {
      gDriverDailyCache.__driverDailyCache = new Map();
    }

    // Fast cache path (0 DB round-trips) when sync state is already warm
    const fastSync = getCachedSyncStateFast();
    const cachedDaily = gDriverDailyCache.__driverDailyCache.get(cacheKey);
    if (
      fastSync &&
      cachedDaily &&
      cachedDaily.syncTs === fastSync.collections &&
      cachedDaily.expiresAt > Date.now()
    ) {
      return NextResponse.json(cachedDaily.payload);
    }

    const isRange = startDateStr !== endDateStr;

    // Target boundaries for ledger querying
    const startOfRange = new Date(`${startDateStr}T00:00:00.000Z`);
    const endOfRange = new Date(`${endDateStr}T23:59:59.999Z`);

    // Build list of calendar days in range for expected contract calculation
    const daysInRange: { dateStr: string; dayOfWeek: number }[] = [];
    const cur = new Date(startOfRange);
    while (cur <= endOfRange) {
      const y = cur.getUTCFullYear();
      const m = String(cur.getUTCMonth() + 1).padStart(2, "0");
      const d = String(cur.getUTCDate()).padStart(2, "0");
      daysInRange.push({
        dateStr: `${y}-${m}-${d}`,
        dayOfWeek: cur.getUTCDay(),
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    const daysCount = daysInRange.length;

    // Single parallel Turso round-trip (eliminates sequential waterfall)
    const [syncState, allDrivers, rangePayments, allVehicles, allComments, unassignedDebtAgg, firstLedgerGroups] =
      await Promise.all([
        getSyncState(),
        prisma.driverProfile.findMany({
          where: { is_archived: false },
          select: {
            id: true,
            fullName: true,
            phoneSanitized: true,
            cinNumber: true,
            contractType: true,
            assignedVehicleId: true,
            currentArrearsMAD: true,
            consecutiveUnpaidDays: true,
            isRedFlagged: true,
            redFlagReason: true,
            redFlaggedAt: true,
            redFlaggedBy: true,
          },
          orderBy: { fullName: "asc" },
        }),
        prisma.paymentLedger.findMany({
          where: {
            paymentDate: {
              gte: startOfRange,
              lte: endOfRange,
            },
          },
          orderBy: { paymentDate: "asc" },
        }),
        prisma.vehicle.findMany({
          where: { is_archived: false },
          select: {
            id: true,
            plate_number: true,
            make_model: true,
            status: true,
            assigned_driver_name: true,
            assigned_driver_phone: true,
            assigned_supervisor: true,
            assigned_collector: true,
          },
        }),
        prisma.driverComment.findMany({
          orderBy: { createdAt: "desc" },
          take: 400,
        }),
        prisma.driverProfile.aggregate({
          where: { assignedVehicleId: null },
          _sum: { currentArrearsMAD: true },
          _count: { id: true },
        }),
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

    // Check cache again against resolved syncState (in case fastSync was cold)
    if (
      cachedDaily &&
      cachedDaily.syncTs === syncState.collections &&
      cachedDaily.expiresAt > Date.now()
    ) {
      return NextResponse.json(cachedDaily.payload);
    }

    const vehicleById = new Map<string, typeof allVehicles[0]>();
    for (const v of allVehicles) {
      vehicleById.set(v.id, v);
    }

    const paymentsByDriver = new Map<string, typeof rangePayments>();
    for (const p of rangePayments) {
      const list = paymentsByDriver.get(p.driverId);
      if (list) list.push(p);
      else paymentsByDriver.set(p.driverId, [p]);
    }

    const commentsByDriver = new Map<string, typeof allComments>();
    for (const c of allComments) {
      const list = commentsByDriver.get(c.driverId);
      if (list) list.push(c);
      else commentsByDriver.set(c.driverId, [c]);
    }

    const drivers = allDrivers
      .filter((d) => Boolean(d.assignedVehicleId) || (paymentsByDriver.get(d.id)?.length ?? 0) > 0)
      .map((d) => ({
        ...d,
        assignedVehicle: d.assignedVehicleId ? vehicleById.get(d.assignedVehicleId) || null : null,
        payments: paymentsByDriver.get(d.id) || [],
        comments: commentsByDriver.get(d.id) || [],
      }));

    const redFlagsLookup = buildRedFlagsLookupFromDrivers(
      allDrivers.filter((d) => d.isRedFlagged)
    );

    // Build fallback lookup maps for vehicles by driver phone and name
    const alreadyAssignedVehicleIds = new Set<string>();
    for (const d of drivers) {
      if (d.assignedVehicleId) {
        alreadyAssignedVehicleIds.add(d.assignedVehicleId);
      }
    }

    const vehicleByDriverPhone = new Map<string, typeof allVehicles[0]>();
    const vehicleByDriverName = new Map<string, typeof allVehicles[0]>();
    for (const v of allVehicles) {
      if (v.assigned_driver_phone) {
        const cleanP = v.assigned_driver_phone.replace(/\D/g, "").slice(-9);
        if (cleanP) vehicleByDriverPhone.set(cleanP, v);
      }
      if (v.assigned_driver_name) {
        const cleanN = v.assigned_driver_name.toLowerCase().replace(/\s+/g, " ").trim();
        if (cleanN) vehicleByDriverName.set(cleanN, v);
      }
    }

    // Check if morning or evening CSV was uploaded in this target date range
    const hasMorningCsv = drivers.some((d) =>
      d.payments.some((p) => p.morningBalance !== null && p.morningBalance !== undefined)
    );
    const hasEveningCsv = drivers.some((d) =>
      d.payments.some((p) => p.eveningBalance !== null && p.eveningBalance !== undefined)
    );

    let totalMorningTargetMAD = 0;
    let totalExpectedContractMAD = 0;
    let totalClearedTodayMAD = 0;
    let totalArrearsAllMAD = 0;
    let criticalRedCount = 0;

    // Precompute weekly baseline exclusions (mid-week new drivers / 1,800 MAD deposits count starting next week)
    const allRangeLedgers = drivers.flatMap((d) => d.payments);
    const driversByIdMap = new Map(
      drivers.map((d) => [d.id, { id: d.id, contractType: d.contractType }])
    );
    const weeklyCollectionSummary = computeWeeklyCollectionMetrics({
      ledgers: allRangeLedgers,
      driversById: driversByIdMap,
      isMultiDay: isRange,
    });

    const driverList: any[] = [];

    for (const driver of drivers) {
      let resolvedVehicle = driver.assignedVehicle
        ? {
            id: driver.assignedVehicle.id,
            plate_number: driver.assignedVehicle.plate_number,
            make_model: driver.assignedVehicle.make_model,
            status: driver.assignedVehicle.status,
            assigned_supervisor: driver.assignedVehicle.assigned_supervisor,
            assigned_collector: driver.assignedVehicle.assigned_collector,
          }
        : null;

      if (!resolvedVehicle) {
        const cleanP = driver.phoneSanitized?.replace(/\D/g, "").slice(-9);
        let fbV = cleanP ? vehicleByDriverPhone.get(cleanP) : null;
        if (!fbV && driver.fullName) {
          const cleanN = driver.fullName.toLowerCase().replace(/\s+/g, " ").trim();
          fbV = vehicleByDriverName.get(cleanN) || null;
        }
        if (fbV && !alreadyAssignedVehicleIds.has(fbV.id)) {
          const vDriverName = (fbV.assigned_driver_name || "").toLowerCase().replace(/\s+/g, " ").trim();
          const dName = (driver.fullName || "").toLowerCase().replace(/\s+/g, " ").trim();
          const vPhone = (fbV.assigned_driver_phone || "").replace(/\D/g, "").slice(-9);
          if (vDriverName === dName || (cleanP && vPhone && vPhone === cleanP)) {
            alreadyAssignedVehicleIds.add(fbV.id);
            resolvedVehicle = {
              id: fbV.id,
              plate_number: fbV.plate_number,
              make_model: fbV.make_model,
              status: fbV.status,
              assigned_supervisor: fbV.assigned_supervisor,
              assigned_collector: fbV.assigned_collector,
            };
          }
        }
      }

      // Skip drivers without an active working car assigned unless they have a ledger entry in range
      if (!resolvedVehicle) {
        if (driver.payments.length > 0) {
          resolvedVehicle = {
            id: `assigned-${driver.id}`,
            plate_number: "Flotte GoCab",
            make_model: "Véhicule Flotte",
            status: "Actif",
            assigned_supervisor: "Mohamed Aziz",
            assigned_collector: "Mohamed Aziz",
          };
        } else {
          continue;
        }
      }
      const vStatusLower = (resolvedVehicle.status || "").toLowerCase();
      if (
        vStatusLower.includes("police") ||
        vStatusLower.includes("impound") ||
        vStatusLower.includes("garage") ||
        vStatusLower.includes("maintenance") ||
        vStatusLower.includes("accident") ||
        vStatusLower.includes("avail") ||
        vStatusLower.includes("missing")
      ) {
        if (driver.payments.length === 0) {
          continue;
        }
      }

      const contract = (driver.contractType || "DAILY").toUpperCase();
      let expectedTodayMAD = 0;

      if (!isRange) {
        // Single day logic: 1800 on Monday for weekly, 300 on Mon-Sat for daily
        const dayOfWeek = startOfRange.getUTCDay();
        if (contract === "WEEKLY") {
          if (dayOfWeek === 1) {
            expectedTodayMAD = 1800;
          }
        } else {
          if (dayOfWeek >= 1 && dayOfWeek <= 6) {
            expectedTodayMAD = 300;
          }
        }
      } else {
        // Range logic: sum across days in range
        const workingDays = daysInRange.filter((d) => d.dayOfWeek >= 1 && d.dayOfWeek <= 6).length;
        if (contract === "WEEKLY") {
          const mondayCount = daysInRange.filter((d) => d.dayOfWeek === 1).length;
          if (mondayCount > 0 && (daysCount % 7 === 0 || workingDays >= 5 || daysCount >= 5)) {
            expectedTodayMAD = mondayCount * 1800;
          } else {
            expectedTodayMAD = workingDays * 300;
          }
        } else {
          expectedTodayMAD = workingDays * 300;
        }
      }

      // Option 2 Target & Main vs Positive-Start Separation (single source of truth):
      const driverColRes = computeDriverRangeTargetAndCollection({
        rows: driver.payments,
        contractType: contract,
        isMultiDay: isRange,
        firstLedgerDateKey: firstLedgerDateByDriverId.get(driver.id) || null,
      });

      const actualPaidMAD =
        driver.payments.length > 0
          ? Math.round((driverColRes.mainCollectedMAD + driverColRes.positiveStartCollectedMAD) * 100) / 100
          : 0;
      const mainClearedForDriver =
        driver.payments.length > 0 ? driverColRes.mainCollectedMAD : 0;
      const morningDebt = isRange
        ? driver.payments.length > 0
          ? driverColRes.targetMAD
          : expectedTodayMAD
        : hasMorningCsv
        ? driver.payments.length > 0
          ? driverColRes.targetMAD
          : 0
        : expectedTodayMAD;
      const isPaidToday =
        actualPaidMAD > 0 && (expectedTodayMAD > 0 ? actualPaidMAD >= expectedTodayMAD : true);

      // Current arrears: reflects latest balance (evening if uploaded, morning if uploaded, else driver profile)
      let currentArrears = driver.currentArrearsMAD;
      const latestPayment = driver.payments[driver.payments.length - 1];
      const rawExcelBalance =
        latestPayment?.eveningBalance !== null && latestPayment?.eveningBalance !== undefined
          ? latestPayment.eveningBalance
          : latestPayment?.morningBalance !== null && latestPayment?.morningBalance !== undefined
          ? latestPayment.morningBalance
          : null;

      if (rawExcelBalance !== null) {
        currentArrears = rawExcelBalance < 0 ? Math.abs(rawExcelBalance) : 0;
      }

      totalMorningTargetMAD += morningDebt;
      totalExpectedContractMAD += isRange ? morningDebt : expectedTodayMAD;
      totalClearedTodayMAD += mainClearedForDriver;
      totalArrearsAllMAD += currentArrears;

      // 3rd Day Red Rule: Evaluated when morning or evening CSV has been uploaded
      let isCriticalRed = false;
      const unpaidDays =
        driver.consecutiveUnpaidDays > 0
          ? driver.consecutiveUnpaidDays
          : currentArrears > 0
          ? Math.max(1, Math.ceil(currentArrears / 300))
          : 0;

      if (hasMorningCsv || hasEveningCsv) {
        isCriticalRed = unpaidDays >= 3 || currentArrears >= 900;
        if (isCriticalRed) criticalRedCount++;
      }

      const firstPayment = driver.payments[0];
      const totalDelta = driver.payments.reduce((sum, p) => sum + (p.calculatedDelta || 0), 0);
      const manager = resolvedVehicle
        ? resolveVehicleFleetManagerDisplay(resolvedVehicle)
        : "Mohamed Aziz";

      // Comments for this driver (linked to specific date + full history)
      const targetDateKey = endDateStr || startDateStr;
      const driverComments = (driver.comments || []).map((c) => ({
        id: c.id,
        authorName: c.authorName,
        authorRole: c.authorRole,
        content: c.content,
        commentDate: c.commentDate || c.createdAt.toISOString().split("T")[0],
        createdAt: c.createdAt.toISOString(),
      }));

      const todayComments = driverComments.filter((c) => c.commentDate === targetDateKey);
      const todayComment = todayComments[0] || null;

      const rfCheck = redFlagsLookup.checkDriver({
        id: driver.id,
        name: driver.fullName,
        phone: driver.phoneSanitized,
        cin: driver.cinNumber,
      });
      const isRedFlagged = Boolean(driver.isRedFlagged || rfCheck.isRedFlagged);
      const redFlagReason = driver.redFlagReason || rfCheck.reason || null;

      driverList.push({
        id: driver.id,
        fullName: driver.fullName,
        phoneSanitized: driver.phoneSanitized,
        cinNumber: driver.cinNumber,
        contractType: contract,
        vehicle: {
          ...resolvedVehicle,
          manager,
        },
        manager,
        currentArrearsMAD: currentArrears,
        excelBalance: rawExcelBalance,
        consecutiveUnpaidDays: (hasMorningCsv || hasEveningCsv) ? unpaidDays : 0,
        isCriticalRed,
        isRedFlagged,
        redFlagReason,
        expectedTodayMAD: isRange ? morningDebt : expectedTodayMAD,
        morningTargetMAD: morningDebt,
        clearedTodayMAD: mainClearedForDriver,
        paidAmountMAD: actualPaidMAD,
        positiveStartBalanceMAD: driverColRes.positiveStartBalanceMAD,
        positiveStartCollectedMAD: driverColRes.positiveStartCollectedMAD,
        isTransactionVerified: driver.payments.some((p) => isTransactionVerifiedRow(p)),
        isPaidToday,
        isExcludedFromMainCollection: false,
        morningBalance: (latestPayment?.morningBalance ?? firstPayment?.morningBalance) ?? null,
        eveningBalance: latestPayment?.eveningBalance ?? null,
        calculatedDelta: driver.payments.length > 1 ? totalDelta : (firstPayment?.calculatedDelta ?? null),
        paymentNote: latestPayment?.notes || null,
        paymentLedgerId: latestPayment?.id || null,
        todayComment: todayComment ? todayComment.content : null,
        todayCommentAuthor: todayComment ? todayComment.authorName : null,
        todayCommentDate: todayComment ? todayComment.commentDate : null,
        commentsCount: driverComments.length,
        comments: driverComments,
      });
    }

    // Count total vehicles per manager from all active vehicles (live GoCab Fleet assignment)
    let azizVehiclesCount = 0;
    let mehdiVehiclesCount = 0;
    let ahmedVehiclesCount = 0;
    for (const v of allVehicles) {
      const mgr = resolveVehicleFleetManagerDisplay(v).toLowerCase();
      if (mgr.includes("mehdi")) {
        mehdiVehiclesCount++;
      } else if (mgr.includes("elkabba") || mgr.includes("kabba") || mgr.includes("ahmed")) {
        ahmedVehiclesCount++;
      } else {
        azizVehiclesCount++;
      }
    }

    // Collect all managers present in active driver list
    const managerCounts = new Map<string, { name: string; count: number; vehicleCount: number; arrears: number }>();
    for (const d of driverList) {
      if (d.manager) {
        const rawM = d.manager.trim();
        const key = rawM.toLowerCase();
        const isAziz = key.includes("aziz");
        const isMehdi = key.includes("mehdi");
        const isAhmed = key.includes("elkabba") || key.includes("kabba") || key.includes("ahmed");
        const formattedName = isMehdi
          ? "Mehdi Elyattouti"
          : isAhmed
          ? "Ahmed Elkabba"
          : isAziz
          ? "Mohamed Aziz"
          : rawM
              .split(" ")
              .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
              .join(" ");
        const mapKey = isMehdi
          ? "mehdi elyattouti"
          : isAhmed
          ? "ahmed elkabba"
          : isAziz
          ? "mohamed aziz"
          : key;
        const curr = managerCounts.get(mapKey) || {
          name: formattedName,
          count: 0,
          vehicleCount: isAziz
            ? azizVehiclesCount
            : isMehdi
            ? mehdiVehiclesCount
            : isAhmed
            ? ahmedVehiclesCount
            : 0,
          arrears: 0,
        };
        curr.count += 1;
        curr.arrears += d.currentArrearsMAD || 0;
        managerCounts.set(mapKey, curr);
      }
    }
    if (ahmedVehiclesCount > 0 && !managerCounts.has("ahmed elkabba")) {
      managerCounts.set("ahmed elkabba", {
        name: "Ahmed Elkabba",
        count: 0,
        vehicleCount: ahmedVehiclesCount,
        arrears: 0,
      });
    }
    const managers = Array.from(managerCounts.values()).sort((a, b) => b.count - a.count);

    // Filter by manager strictly from live GoCab Fleet DB assignment (d.manager)
    const managerParam = searchParams.get("manager");
    let targetDriverSet = driverList;
    if (managerParam && managerParam !== "ALL") {
      const targetM = managerParam.trim().toLowerCase();
      if (targetM.includes("mehdi")) {
        targetDriverSet = driverList.filter((d) => (d.manager || "").toLowerCase().includes("mehdi"));
      } else if (targetM.includes("elkabba") || targetM.includes("kabba") || targetM.includes("ahmed")) {
        targetDriverSet = driverList.filter((d) => {
          const m = (d.manager || "").toLowerCase();
          return m.includes("elkabba") || m.includes("kabba") || m.includes("ahmed");
        });
      } else if (targetM.includes("aziz")) {
        targetDriverSet = driverList.filter((d) => (d.manager || "").toLowerCase().includes("aziz"));
      } else {
        targetDriverSet = driverList.filter((d) => (d.manager || "").toLowerCase().includes(targetM));
      }
    }

    // Calculate individual portfolio stats for Aziz, Mehdi, and Ahmed strictly from live GoCab Fleet assignment
    const azizDrivers = driverList.filter((d) => (d.manager || "").toLowerCase().includes("aziz"));
    const mehdiDrivers = driverList.filter((d) => (d.manager || "").toLowerCase().includes("mehdi"));
    const ahmedDrivers = driverList.filter((d) => {
      const m = (d.manager || "").toLowerCase();
      return m.includes("elkabba") || m.includes("kabba") || m.includes("ahmed");
    });

    const calcPortfolioMetrics = (subset: typeof driverList, totalVehicles: number) => {
      let mDebt = 0;
      let expMAD = 0;
      let clrMAD = 0;
      let posClrMAD = 0;
      let arrMAD = 0;
      let redCount = 0;
      let paidDriversCount = 0;
      for (const d of subset) {
        if (!d.isExcludedFromMainCollection) {
          mDebt += d.morningTargetMAD ?? 0;
          expMAD += d.expectedTodayMAD || 0;
          clrMAD += d.clearedTodayMAD || 0;
        }
        posClrMAD += d.positiveStartCollectedMAD || 0;
        arrMAD += d.currentArrearsMAD || 0;
        if (d.isCriticalRed) redCount++;
        if ((d.paidAmountMAD ?? 0) > 0) paidDriversCount++;
      }
      // Single-day with morning CSV: strictly the sum of every driver's morning debt
      const effTarget = isRange ? expMAD : hasMorningCsv ? mDebt : expMAD;
      return {
        vehicleCount: totalVehicles,
        driverCount: subset.length,
        paidDriversCount,
        targetMAD: effTarget,
        clearedMAD: clrMAD,
        positiveStartCollectedMAD: Math.round(posClrMAD),
        consolidatedCollectedMAD: Math.round(clrMAD + posClrMAD),
        remainingMAD: Math.max(0, effTarget - clrMAD),
        target50PercentMAD: Math.round(effTarget * 0.5),
        target60PercentMAD: Math.round(effTarget * 0.6),
        target85PercentMAD: Math.round(effTarget * 0.85),
        remainingFor85PercentMAD: Math.max(0, Math.round(effTarget * 0.85) - clrMAD),
        is85PercentWeeklyAchieved: effTarget > 0 ? (clrMAD / effTarget) >= 0.85 : false,
        target95PercentMAD: Math.round(effTarget * 0.95),
        remainingFor95PercentMAD: Math.max(0, Math.round(effTarget * 0.95) - clrMAD),
        is95PercentMonthlyAchieved: effTarget > 0 ? (clrMAD / effTarget) >= 0.95 : false,
        arrearsMAD: arrMAD,
        criticalRedCount: redCount,
        collectionPercentage: effTarget > 0 ? (clrMAD / effTarget) * 100 : 0,
      };
    };

    const portfolios = {
      aziz: calcPortfolioMetrics(azizDrivers, azizVehiclesCount),
      mehdi: calcPortfolioMetrics(mehdiDrivers, mehdiVehiclesCount),
      ahmed: calcPortfolioMetrics(ahmedDrivers, ahmedVehiclesCount),
    };

    // Calculate metrics for target set (filtered or global)
    let subMorningTargetMAD = 0;
    let subExpectedContractMAD = 0;
    let subClearedTodayMAD = 0;
    let subPositiveStartBalanceMAD = 0;
    let subPositiveStartCollectedMAD = 0;
    let subPositiveStartDriversCount = 0;
    let subPaidDriversCount = 0;
    let subArrearsAllMAD = 0;
    let subCriticalRedCount = 0;

    for (const d of targetDriverSet) {
      if (!d.isExcludedFromMainCollection) {
        subMorningTargetMAD += d.morningTargetMAD ?? 0;
        subExpectedContractMAD += d.expectedTodayMAD || 0;
        subClearedTodayMAD += d.clearedTodayMAD || 0;
      }
      const posBal = d.positiveStartBalanceMAD || 0;
      const posClr = d.positiveStartCollectedMAD || 0;
      if (posBal > 0 || posClr > 0) {
        subPositiveStartBalanceMAD += posBal;
        subPositiveStartCollectedMAD += posClr;
        subPositiveStartDriversCount++;
      }
      if ((d.paidAmountMAD ?? 0) > 0) {
        subPaidDriversCount++;
      }
      subArrearsAllMAD += d.currentArrearsMAD || 0;
      if (d.isCriticalRed) subCriticalRedCount++;
    }

    // Single-day with morning CSV: strictly the sum of every driver's morning debt
    const effectiveTargetMAD = isRange
      ? subExpectedContractMAD
      : hasMorningCsv
      ? subMorningTargetMAD
      : subExpectedContractMAD;
    const remainingToCollectMAD = Math.max(0, effectiveTargetMAD - subClearedTodayMAD);
    const target60PercentMAD = Math.round(effectiveTargetMAD * 0.6);
    const collectionPercentage =
      effectiveTargetMAD > 0 ? (subClearedTodayMAD / effectiveTargetMAD) * 100 : 0;

    // Aggregation of unassigned drivers debt (already fetched in parallel above)
    const unassignedArrearsMAD = unassignedDebtAgg._sum.currentArrearsMAD || 0;
    const unassignedCount = unassignedDebtAgg._count.id || 0;
    const globalSystemArrearsMAD = subArrearsAllMAD + unassignedArrearsMAD;

    const responsePayload = {
      date: startDateStr,
      startDate: startDateStr,
      endDate: endDateStr,
      isRange,
      daysCount,
      dayOfWeek: startOfRange.getUTCDay(),
      hasMorningCsv,
      hasEveningCsv,
      managers,
      portfolios,
      selectedManager: managerParam || "ALL",
      summary: {
        totalDrivers: targetDriverSet.length,
        totalExpectedTodayMAD: effectiveTargetMAD,
        totalMorningTargetMAD: effectiveTargetMAD,
        totalClearedTodayMAD: subClearedTodayMAD,
        paidDriversCount: subPaidDriversCount,
        positiveStartBalanceMAD: Math.round(subPositiveStartBalanceMAD),
        positiveStartCollectedMAD: Math.round(subPositiveStartCollectedMAD),
        positiveStartDriversCount: subPositiveStartDriversCount,
        consolidatedCollectedMAD: Math.round(subClearedTodayMAD + subPositiveStartCollectedMAD),
        remainingToCollectMAD,
        totalArrearsAllMAD: subArrearsAllMAD,
        unassignedArrearsMAD,
        unassignedCount,
        globalSystemArrearsMAD,
        target50PercentMAD: Math.round(effectiveTargetMAD * 0.5),
        target60PercentMAD,
        target85PercentMAD: Math.round(effectiveTargetMAD * 0.85),
        remainingFor85PercentMAD: Math.max(0, Math.round(effectiveTargetMAD * 0.85) - subClearedTodayMAD),
        is85PercentWeeklyAchieved: effectiveTargetMAD > 0 ? (subClearedTodayMAD / effectiveTargetMAD) >= 0.85 : false,
        target95PercentMAD: Math.round(effectiveTargetMAD * 0.95),
        remainingFor95PercentMAD: Math.max(0, Math.round(effectiveTargetMAD * 0.95) - subClearedTodayMAD),
        is95PercentMonthlyAchieved: effectiveTargetMAD > 0 ? (subClearedTodayMAD / effectiveTargetMAD) >= 0.95 : false,
        collectionPercentage,
        criticalRedCount: subCriticalRedCount,
        hasMorningCsv: !isRange && hasMorningCsv,
        hasEveningCsv: !isRange && hasEveningCsv,
        isRange,
        daysCount,
        startDate: startDateStr,
        endDate: endDateStr,
      },
      drivers: targetDriverSet,
    };

    if (gDriverDailyCache.__driverDailyCache.size > 20) {
      gDriverDailyCache.__driverDailyCache.clear();
    }
    gDriverDailyCache.__driverDailyCache.set(cacheKey, {
      payload: responsePayload,
      syncTs: syncState.collections,
      expiresAt: Date.now() + 45_000,
    });

    return NextResponse.json(responsePayload);
  } catch (error: any) {
    console.error("GET /api/collections/driver-daily error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch driver daily collections" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { driverId, date, clearedMAD, notes } = body;

    if (!driverId) {
      return NextResponse.json({ error: "Driver ID is required" }, { status: 400 });
    }

    const driver = await prisma.driverProfile.findUnique({
      where: { id: driverId },
      include: { assignedVehicle: true },
    });

    if (!driver) {
      return NextResponse.json({ error: "Chauffeur introuvable" }, { status: 404 });
    }

    const targetDate = date ? new Date(`${date}T12:00:00.000Z`) : new Date();
    const dayOfWeek = targetDate.getUTCDay();

    // Determine expected amount for that day
    const contract = (driver.contractType || "DAILY").toUpperCase();
    let expectedMAD = 0;
    if (contract === "WEEKLY") {
      if (dayOfWeek === 1) expectedMAD = 1800;
    } else {
      if (dayOfWeek >= 1 && dayOfWeek <= 6) expectedMAD = 300;
    }

    const paidAmount = Number(clearedMAD) || 0;
    const startOfDay = new Date(targetDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    // Check existing payment ledger for that day
    const existingLedger = await prisma.paymentLedger.findFirst({
      where: {
        driverId,
        paymentDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
    });

    const previousPaid = existingLedger ? existingLedger.clearedMAD : 0;
    const paidDelta = paidAmount - previousPaid;

    // Arrears adjustment: paying reduces arrears, underpaying increases arrears
    let newArrears = Math.max(0, driver.currentArrearsMAD - paidDelta);

    // Consecutive unpaid days logic
    let newUnpaidDays = driver.consecutiveUnpaidDays;
    if (paidAmount >= expectedMAD && expectedMAD > 0) {
      newUnpaidDays = 0; // Reset streak
    } else if (paidAmount < expectedMAD && expectedMAD > 0) {
      if (!existingLedger || previousPaid === 0) {
        newUnpaidDays += 1;
      }
    }

    // Upsert PaymentLedger record
    if (existingLedger) {
      await prisma.paymentLedger.update({
        where: { id: existingLedger.id },
        data: {
          clearedMAD: paidAmount,
          expectedMAD,
          arrearsMAD: newArrears,
          notes: notes || existingLedger.notes,
        },
      });
    } else {
      await prisma.paymentLedger.create({
        data: {
          driverId,
          paymentDate: targetDate,
          expectedMAD,
          clearedMAD: paidAmount,
          arrearsMAD: newArrears,
          notes,
        },
      });
    }

    // Update DriverProfile
    const updatedDriver = await prisma.driverProfile.update({
      where: { id: driverId },
      data: {
        currentArrearsMAD: newArrears,
        consecutiveUnpaidDays: newUnpaidDays,
        lastPaymentDate: paidAmount > 0 ? new Date() : driver.lastPaymentDate,
        defaultStage: newArrears >= 1500 ? "DAY_3_BLOCK" : newArrears >= 600 ? "DAY_2_ACTION" : "NOMINAL",
      },
    });

    // Invalidate driver cache, touch sync state and flush to cloud replica immediately
    invalidateDriverCache();
    await touchSyncState("collections");
    await flushDatabaseSync();

    return NextResponse.json({
      success: true,
      driver: updatedDriver,
      paidAmount,
      newArrears,
      newUnpaidDays,
      isCriticalRed: newUnpaidDays >= 2 || newArrears >= 600,
    });
  } catch (error: any) {
    console.error("POST /api/collections/driver-daily error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to record driver payment" },
      { status: 500 }
    );
  }
}
