import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import {
  INDRIVE_PERF_LAST_SYNC_KEY,
  extractPhoneKey,
  formatSupplyMinutes,
  resolveManagerLabel,
} from "@/lib/indrive-perf";

export const dynamic = "force-dynamic";

function addDaysUtc(dateKey: string, delta: number): string {
  const dt = new Date(`${dateKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function buildDateRangeKeys(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  let guard = 0;
  while (cur <= to && guard < 400) {
    out.push(cur);
    cur = addDaysUtc(cur, 1);
    guard++;
  }
  return out;
}

/**
 * GET /api/indrive-perf
 * Interactive query endpoint for inDrive Driver Performance (Trips, Net GMV, Supply Hours, Distance).
 * Supports ?from=YYYY-MM-DD&to=YYYY-MM-DD&manager=...&status=ALL|ACTIVE|ZERO&search=...
 */
export async function GET(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const myEmail = (authResult.user.email || "").toLowerCase();
    const myRole = (authResult.user.role || "").toUpperCase();

    // Enforce Fleet Manager portfolio scoping
    let scopedManager: string | null = null;
    if (myEmail === "mehdi.elyattouti@gocab.io") scopedManager = "Mehdi Elyattouti";
    else if (myEmail === "mohamed.aziz@gocab.io") scopedManager = "Mohamed Aziz";
    else if (myEmail === "ahmed.elkabba@gocab.io") scopedManager = "Ahmed Elkabba";

    const canViewAll =
      !scopedManager &&
      ["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER", "FIELD_SUPERVISOR"].includes(myRole);

    if (!scopedManager && !canViewAll) {
      return NextResponse.json({ error: "Accès non autorisé" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const reqFrom = (searchParams.get("from") || "").trim();
    const reqTo = (searchParams.get("to") || "").trim();
    const reqManager = (searchParams.get("manager") || "ALL").trim();
    const reqStatus = (searchParams.get("status") || "ALL").trim().toUpperCase();
    const reqSearch = (searchParams.get("search") || "").trim().toLowerCase();

    // First fetch global metadata & active vehicles in parallel
    const [bounds, lastSyncSetting, vehicles] = await Promise.all([
      prisma.inDriveDailyPerf.aggregate({
        _min: { dateKey: true },
        _max: { dateKey: true },
        _count: { id: true },
      }),
      prisma.setting.findUnique({ where: { key: INDRIVE_PERF_LAST_SYNC_KEY } }).catch(() => null),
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
    ]);

    const yesterday = addDaysUtc(new Date().toISOString().slice(0, 10), -1);
    const availableDateMin = bounds._min.dateKey || null;
    const availableDateMax = bounds._max.dateKey || null;

    const toDate = /^\d{4}-\d{2}-\d{2}$/.test(reqTo)
      ? reqTo
      : availableDateMax || yesterday;
    const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(reqFrom)
      ? reqFrom
      : addDaysUtc(toDate, -6);
    const safeFrom = fromDate <= toDate ? fromDate : toDate;
    const safeTo = fromDate <= toDate ? toDate : fromDate;

    const effectiveManagerFilter =
      scopedManager || (reqManager && reqManager !== "ALL" ? reqManager : null);

    const perfRows = await prisma.inDriveDailyPerf.findMany({
      where: {
        dateKey: { gte: safeFrom, lte: safeTo },
      },
      orderBy: [{ dateKey: "asc" }],
    });

    // Build lookup of active assigned GoCab vehicles for live status & 0-activity detection
    const vehicleByPhone = new Map<string, (typeof vehicles)[0]>();
    const vehicleById = new Map<string, (typeof vehicles)[0]>();
    const managersSet = new Set<string>();

    for (const v of vehicles) {
      vehicleById.set(v.id, v);
      const mgr = resolveManagerLabel(v);
      managersSet.add(mgr);
      const pk = extractPhoneKey(v.assigned_driver_phone);
      if (pk) vehicleByPhone.set(pk, v);
    }

    type DailyItem = {
      dateKey: string;
      trips: number;
      orders: number;
      gmvMad: number;
      netGmvMad: number;
      supplyMinutes: number;
      supplyHoursFormatted: string;
      distanceKm: number;
      plateNumber: string | null;
    };

    type DriverAgg = {
      key: string;
      driverName: string;
      phone: string;
      plateNumber: string;
      vehicleModel: string;
      fleetManager: string;
      gocabStatus: string;
      trips: number;
      orders: number;
      gmvMad: number;
      netGmvMad: number;
      supplyMinutes: number;
      distanceKm: number;
      activeDays: number;
      dailyBreakdown: DailyItem[];
    };

    const driverMap = new Map<string, DriverAgg>();

    // Seed daily buckets for every day in [safeFrom, safeTo]
    const dateKeys = buildDateRangeKeys(safeFrom, safeTo);
    const dailyMap = new Map<
      string,
      {
        dateKey: string;
        trips: number;
        orders: number;
        gmvMad: number;
        netGmvMad: number;
        supplyMinutes: number;
        distanceKm: number;
        activeDrivers: Set<string>;
      }
    >();
    for (const dk of dateKeys) {
      dailyMap.set(dk, {
        dateKey: dk,
        trips: 0,
        orders: 0,
        gmvMad: 0,
        netGmvMad: 0,
        supplyMinutes: 0,
        distanceKm: 0,
        activeDrivers: new Set<string>(),
      });
    }

    // Aggregate inDrive daily performance rows
    for (const row of perfRows) {
      const matchedVehicle =
        (row.vehicleId ? vehicleById.get(row.vehicleId) : undefined) ||
        vehicleByPhone.get(row.phoneKey) ||
        null;
      const resolvedMgr = matchedVehicle
        ? resolveManagerLabel(matchedVehicle)
        : row.fleetManager || "Non assigné";
      managersSet.add(resolvedMgr);

      if (effectiveManagerFilter && resolvedMgr !== effectiveManagerFilter) {
        continue;
      }

      let agg = driverMap.get(row.phoneKey);
      if (!agg) {
        agg = {
          key: row.phoneKey,
          driverName: matchedVehicle?.assigned_driver_name || row.driverName,
          phone: row.phoneSanitized || matchedVehicle?.assigned_driver_phone || "",
          plateNumber: matchedVehicle?.plate_number || row.plateNumber || "—",
          vehicleModel: matchedVehicle?.make_model || row.vehicleModel || "—",
          fleetManager: resolvedMgr,
          gocabStatus: matchedVehicle?.status || "Hors parc GoCab",
          trips: 0,
          orders: 0,
          gmvMad: 0,
          netGmvMad: 0,
          supplyMinutes: 0,
          distanceKm: 0,
          activeDays: 0,
          dailyBreakdown: [],
        };
        driverMap.set(row.phoneKey, agg);
      }

      agg.trips += row.trips;
      agg.orders += row.orders;
      agg.gmvMad = Math.round((agg.gmvMad + row.gmvMad) * 100) / 100;
      agg.netGmvMad = Math.round((agg.netGmvMad + row.netGmvMad) * 100) / 100;
      agg.supplyMinutes += row.supplyMinutes;
      agg.distanceKm = Math.round((agg.distanceKm + row.distanceKm) * 100) / 100;
      if (row.trips > 0 || row.supplyMinutes > 0 || row.distanceKm > 0 || row.netGmvMad > 0) {
        agg.activeDays += 1;
      }
      agg.dailyBreakdown.push({
        dateKey: row.dateKey,
        trips: row.trips,
        orders: row.orders,
        gmvMad: Math.round(row.gmvMad * 100) / 100,
        netGmvMad: Math.round(row.netGmvMad * 100) / 100,
        supplyMinutes: row.supplyMinutes,
        supplyHoursFormatted: formatSupplyMinutes(row.supplyMinutes),
        distanceKm: Math.round(row.distanceKm * 100) / 100,
        plateNumber: row.plateNumber,
      });

      const dayBucket = dailyMap.get(row.dateKey);
      if (dayBucket) {
        dayBucket.trips += row.trips;
        dayBucket.orders += row.orders;
        dayBucket.gmvMad = Math.round((dayBucket.gmvMad + row.gmvMad) * 100) / 100;
        dayBucket.netGmvMad = Math.round((dayBucket.netGmvMad + row.netGmvMad) * 100) / 100;
        dayBucket.supplyMinutes += row.supplyMinutes;
        dayBucket.distanceKm = Math.round((dayBucket.distanceKm + row.distanceKm) * 100) / 100;
        if (row.trips > 0 || row.supplyMinutes > 0 || row.netGmvMad > 0) {
          dayBucket.activeDrivers.add(row.phoneKey);
        }
      }
    }

    // Add active assigned GoCab drivers with 0 activity in range so Fleet Managers can spot them immediately
    for (const v of vehicles) {
      if (!v.assigned_driver_name || !v.assigned_driver_phone) continue;
      if (v.status !== "Actif" && v.status !== "Working") continue;
      const mgr = resolveManagerLabel(v);
      if (effectiveManagerFilter && mgr !== effectiveManagerFilter) continue;

      const pk = extractPhoneKey(v.assigned_driver_phone);
      if (!pk || driverMap.has(pk)) continue;

      driverMap.set(pk, {
        key: pk,
        driverName: v.assigned_driver_name,
        phone: v.assigned_driver_phone,
        plateNumber: v.plate_number,
        vehicleModel: v.make_model,
        fleetManager: mgr,
        gocabStatus: v.status,
        trips: 0,
        orders: 0,
        gmvMad: 0,
        netGmvMad: 0,
        supplyMinutes: 0,
        distanceKm: 0,
        activeDays: 0,
        dailyBreakdown: [],
      });
    }

    const allDrivers = Array.from(driverMap.values()).map((d) => {
      const supplyHours = d.supplyMinutes / 60;
      const isInactive = d.trips === 0 && d.supplyMinutes === 0 && d.netGmvMad === 0 && d.distanceKm === 0;
      return {
        ...d,
        isInactive,
        completionRatePct: d.orders > 0 ? Math.round((d.trips / d.orders) * 1000) / 10 : 0,
        supplyHours: Math.round(supplyHours * 100) / 100,
        supplyHoursFormatted: formatSupplyMinutes(d.supplyMinutes),
        avgNetGmvPerTrip: d.trips > 0 ? Math.round((d.netGmvMad / d.trips) * 100) / 100 : 0,
        avgNetGmvPerHour: supplyHours > 0 ? Math.round((d.netGmvMad / supplyHours) * 100) / 100 : 0,
        avgNetGmvPerKm: d.distanceKm > 0 ? Math.round((d.netGmvMad / d.distanceKm) * 100) / 100 : 0,
        dailyBreakdown: [...d.dailyBreakdown].sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
      };
    });

    // Global counts for status pills before status/search filter
    const activeDriversCount = allDrivers.filter((d) => !d.isInactive).length;
    const inactiveDriversCount = allDrivers.filter((d) => d.isInactive).length;

    const filteredDrivers = allDrivers
      .filter((d) => {
        if (reqStatus === "ACTIVE" && d.isInactive) return false;
        if (reqStatus === "ZERO" && !d.isInactive) return false;
        if (reqSearch) {
          const hay = `${d.driverName} ${d.phone} ${d.plateNumber} ${d.vehicleModel} ${d.fleetManager}`.toLowerCase();
          if (!hay.includes(reqSearch)) return false;
        }
        return true;
      })
      .sort((a, b) => b.netGmvMad - a.netGmvMad || b.trips - a.trips || a.driverName.localeCompare(b.driverName));

    // Summary totals over filteredDrivers (so KPI cards respond dynamically to manager/search/status filters too!)
    let totalTrips = 0;
    let totalOrders = 0;
    let totalGmvMad = 0;
    let totalNetGmvMad = 0;
    let totalSupplyMinutes = 0;
    let totalDistanceKm = 0;
    for (const d of filteredDrivers) {
      totalTrips += d.trips;
      totalOrders += d.orders;
      totalGmvMad += d.gmvMad;
      totalNetGmvMad += d.netGmvMad;
      totalSupplyMinutes += d.supplyMinutes;
      totalDistanceKm += d.distanceKm;
    }

    const totalSupplyHours = totalSupplyMinutes / 60;
    const summary = {
      totalTrips,
      totalOrders,
      completionRatePct: totalOrders > 0 ? Math.round((totalTrips / totalOrders) * 1000) / 10 : 0,
      totalGmvMad: Math.round(totalGmvMad * 100) / 100,
      totalNetGmvMad: Math.round(totalNetGmvMad * 100) / 100,
      totalSupplyMinutes,
      totalSupplyHours: Math.round(totalSupplyHours * 10) / 10,
      totalSupplyHoursFormatted: formatSupplyMinutes(totalSupplyMinutes),
      totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
      activeDriversCount,
      inactiveDriversCount,
      avgNetGmvPerTrip: totalTrips > 0 ? Math.round((totalNetGmvMad / totalTrips) * 100) / 100 : 0,
      avgNetGmvPerHour: totalSupplyHours > 0 ? Math.round((totalNetGmvMad / totalSupplyHours) * 100) / 100 : 0,
      avgNetGmvPerKm: totalDistanceKm > 0 ? Math.round((totalNetGmvMad / totalDistanceKm) * 100) / 100 : 0,
    };

    const dailySeries = Array.from(dailyMap.values()).map((b) => ({
      dateKey: b.dateKey,
      trips: b.trips,
      orders: b.orders,
      gmvMad: b.gmvMad,
      netGmvMad: b.netGmvMad,
      supplyMinutes: b.supplyMinutes,
      supplyHours: Math.round((b.supplyMinutes / 60) * 100) / 100,
      supplyHoursFormatted: formatSupplyMinutes(b.supplyMinutes),
      distanceKm: b.distanceKm,
      activeDrivers: b.activeDrivers.size,
    }));

    let lastSyncedAt: string | null = null;
    if (lastSyncSetting?.value) {
      try {
        lastSyncedAt = JSON.parse(lastSyncSetting.value).lastSyncedAt || null;
      } catch {}
    }

    return NextResponse.json(
      {
        success: true,
        summary,
        dailySeries,
        drivers: filteredDrivers,
        meta: {
          from: safeFrom,
          to: safeTo,
          availableDateMin,
          availableDateMax,
          totalStoredRows: bounds._count.id,
          lastSyncedAt,
          scopedManager,
          managersList: Array.from(managersSet).sort(),
        },
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error: any) {
    console.error("GET /api/indrive-perf error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des performances inDrive", details: error?.message },
      { status: 500 }
    );
  }
}
