import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import {
  INDRIVE_PERF_LAST_SYNC_KEY,
  extractPhoneKey,
  formatSupplyMinutes,
  loadInDrivePhoneAliases,
  normalizeName,
  normalizePlate,
  resolveManagerLabel,
} from "@/lib/indrive-perf";
import { isInDriveM2mConfigured } from "@/lib/services/indriveM2mClient";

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

    // First fetch global metadata, active vehicles & phone aliases in parallel
    const [bounds, lastSyncSetting, vehicles, phoneAliases] = await Promise.all([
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
          notes: true,
        },
      }),
      loadInDrivePhoneAliases(),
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

    // Scope strictly to ACTIVE GoCab vehicles ("Actif" / "Working") — excludes garage, available, maintenance, total_loss, ex-drivers & "Non assigné"
    const activeVehicles = vehicles.filter((v) => {
      const s = (v.status || "").trim().toLowerCase();
      return s === "actif" || s === "working";
    });

    const activeByPhone = new Map<string, (typeof activeVehicles)[0]>();
    const activeByName = new Map<string, (typeof activeVehicles)[0]>();
    const activeByPlate = new Map<string, (typeof activeVehicles)[0]>();
    const managersSet = new Set<string>();

    for (const v of activeVehicles) {
      const mgr = resolveManagerLabel(v);
      managersSet.add(mgr);

      const pk = extractPhoneKey(v.assigned_driver_phone);
      if (pk) activeByPhone.set(pk, v);

      const nm = normalizeName(v.assigned_driver_name);
      if (nm) activeByName.set(nm, v);

      const np = normalizePlate(v.plate_number);
      if (np) activeByPlate.set(np, v);

      const oldMatches = (v.notes || "").match(/(?:Ancien N°|Enreg):\s*([A-Za-z0-9\u0600-\u06FF-]+)/gi) || [];
      for (const m of oldMatches) {
        const alias = m.split(":")[1]?.trim();
        const na = normalizePlate(alias);
        if (na) activeByPlate.set(na, v);
      }
    }

    // Map stored inFleet phone aliases onto active GoCab vehicles
    const aliasPhonesByVehicleId = new Map<string, string[]>();
    for (const alias of Object.values(phoneAliases)) {
      const aliasKey = extractPhoneKey(alias.inFleetPhoneKey);
      if (!aliasKey) continue;
      const matched =
        (alias.gocabPhoneKey ? activeByPhone.get(alias.gocabPhoneKey) : undefined) ||
        (alias.plateNumber ? activeByPlate.get(normalizePlate(alias.plateNumber)) : undefined) ||
        activeByName.get(normalizeName(alias.driverName));
      if (!matched) continue;
      if (!activeByPhone.has(aliasKey)) {
        activeByPhone.set(aliasKey, matched);
      }
      const list = aliasPhonesByVehicleId.get(matched.id) || [];
      if (!list.includes(alias.inFleetPhone)) {
        list.push(alias.inFleetPhone);
        aliasPhonesByVehicleId.set(matched.id, list);
      }
    }

    type DailyItem = {
      dateKey: string;
      trips: number;
      orders: number;
      tenders: number;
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
      inFleetPhoneAliases: string[];
      trips: number;
      orders: number;
      tenders: number;
      gmvMad: number;
      netGmvMad: number;
      supplyMinutes: number;
      distanceKm: number;
      activeDays: number;
      dailyByDate: Map<string, DailyItem>;
    };

    // Pre-seed strictly one row per ACTIVE GoCab car in scope (keyed by vehicle.id)
    const driverMap = new Map<string, DriverAgg>();
    for (const v of activeVehicles) {
      const mgr = resolveManagerLabel(v);
      if (effectiveManagerFilter && mgr !== effectiveManagerFilter) continue;

      driverMap.set(v.id, {
        key: v.id,
        driverName: v.assigned_driver_name || "Chauffeur non renseigné",
        phone: v.assigned_driver_phone || "",
        plateNumber: v.plate_number,
        vehicleModel: v.make_model,
        fleetManager: mgr,
        gocabStatus: v.status,
        inFleetPhoneAliases: aliasPhonesByVehicleId.get(v.id) || [],
        trips: 0,
        orders: 0,
        tenders: 0,
        gmvMad: 0,
        netGmvMad: 0,
        supplyMinutes: 0,
        distanceKm: 0,
        activeDays: 0,
        dailyByDate: new Map<string, DailyItem>(),
      });
    }

    // Seed daily buckets for every day in [safeFrom, safeTo]
    const dateKeys = buildDateRangeKeys(safeFrom, safeTo);
    const dailyMap = new Map<
      string,
      {
        dateKey: string;
        trips: number;
        orders: number;
        tenders: number;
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
        tenders: 0,
        gmvMad: 0,
        netGmvMad: 0,
        supplyMinutes: 0,
        distanceKm: 0,
        activeDrivers: new Set<string>(),
      });
    }

    // Aggregate ONLY inDrive rows belonging to an active GoCab car in scope
    for (const row of perfRows) {
      const matchedVehicle =
        activeByPhone.get(row.phoneKey) ||
        activeByName.get(normalizeName(row.driverName)) ||
        (row.plateNumber ? activeByPlate.get(normalizePlate(row.plateNumber)) : undefined) ||
        null;

      if (!matchedVehicle) continue;
      const agg = driverMap.get(matchedVehicle.id);
      if (!agg) continue;

      agg.trips += row.trips;
      agg.orders += row.orders;
      agg.tenders += row.tenders ?? 0;
      agg.gmvMad = Math.round((agg.gmvMad + row.gmvMad) * 100) / 100;
      agg.netGmvMad = Math.round((agg.netGmvMad + row.netGmvMad) * 100) / 100;
      agg.supplyMinutes += row.supplyMinutes;
      agg.distanceKm = Math.round((agg.distanceKm + row.distanceKm) * 100) / 100;

      const existingDay = agg.dailyByDate.get(row.dateKey);
      if (!existingDay) {
        agg.dailyByDate.set(row.dateKey, {
          dateKey: row.dateKey,
          trips: row.trips,
          orders: row.orders,
          tenders: row.tenders ?? 0,
          gmvMad: Math.round(row.gmvMad * 100) / 100,
          netGmvMad: Math.round(row.netGmvMad * 100) / 100,
          supplyMinutes: row.supplyMinutes,
          supplyHoursFormatted: formatSupplyMinutes(row.supplyMinutes),
          distanceKm: Math.round(row.distanceKm * 100) / 100,
          plateNumber: row.plateNumber,
        });
      } else {
        existingDay.trips += row.trips;
        existingDay.orders += row.orders;
        existingDay.tenders += row.tenders ?? 0;
        existingDay.gmvMad = Math.round((existingDay.gmvMad + row.gmvMad) * 100) / 100;
        existingDay.netGmvMad = Math.round((existingDay.netGmvMad + row.netGmvMad) * 100) / 100;
        existingDay.supplyMinutes += row.supplyMinutes;
        existingDay.supplyHoursFormatted = formatSupplyMinutes(existingDay.supplyMinutes);
        existingDay.distanceKm = Math.round((existingDay.distanceKm + row.distanceKm) * 100) / 100;
      }

      const dayBucket = dailyMap.get(row.dateKey);
      if (dayBucket) {
        dayBucket.trips += row.trips;
        dayBucket.orders += row.orders;
        dayBucket.tenders += row.tenders ?? 0;
        dayBucket.gmvMad = Math.round((dayBucket.gmvMad + row.gmvMad) * 100) / 100;
        dayBucket.netGmvMad = Math.round((dayBucket.netGmvMad + row.netGmvMad) * 100) / 100;
        dayBucket.supplyMinutes += row.supplyMinutes;
        dayBucket.distanceKm = Math.round((dayBucket.distanceKm + row.distanceKm) * 100) / 100;
        if (row.trips > 0 || row.supplyMinutes > 0 || row.netGmvMad > 0) {
          dayBucket.activeDrivers.add(matchedVehicle.id);
        }
      }
    }

    const allDrivers = Array.from(driverMap.values()).map((d) => {
      const supplyHours = d.supplyMinutes / 60;
      const isInactive = d.trips === 0 && d.supplyMinutes === 0 && d.netGmvMad === 0 && d.distanceKm === 0;
      const dailyBreakdown = Array.from(d.dailyByDate.values()).sort((a, b) =>
        b.dateKey.localeCompare(a.dateKey)
      );
      const activeDays = dailyBreakdown.filter(
        (day) => day.trips > 0 || day.supplyMinutes > 0 || day.distanceKm > 0 || day.netGmvMad > 0
      ).length;
      const { dailyByDate: _ignored, ...rest } = d;
      return {
        ...rest,
        activeDays,
        isInactive,
        completionRatePct: d.orders > 0 ? Math.round((d.trips / d.orders) * 1000) / 10 : 0,
        tenderConversionPct: d.tenders > 0 ? Math.round((d.trips / d.tenders) * 1000) / 10 : 0,
        supplyHours: Math.round(supplyHours * 100) / 100,
        supplyHoursFormatted: formatSupplyMinutes(d.supplyMinutes),
        avgNetGmvPerTrip: d.trips > 0 ? Math.round((d.netGmvMad / d.trips) * 100) / 100 : 0,
        avgNetGmvPerHour: supplyHours > 0 ? Math.round((d.netGmvMad / supplyHours) * 100) / 100 : 0,
        avgNetGmvPerKm: d.distanceKm > 0 ? Math.round((d.netGmvMad / d.distanceKm) * 100) / 100 : 0,
        dailyBreakdown,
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
          const hay = `${d.driverName} ${d.phone} ${(d.inFleetPhoneAliases || []).join(" ")} ${d.plateNumber} ${d.vehicleModel} ${d.fleetManager}`.toLowerCase();
          if (!hay.includes(reqSearch)) return false;
        }
        return true;
      })
      .sort((a, b) => b.netGmvMad - a.netGmvMad || b.trips - a.trips || a.driverName.localeCompare(b.driverName));

    // Summary totals over filteredDrivers (so KPI cards respond dynamically to manager/search/status filters too!)
    let totalTrips = 0;
    let totalOrders = 0;
    let totalTenders = 0;
    let totalGmvMad = 0;
    let totalNetGmvMad = 0;
    let totalSupplyMinutes = 0;
    let totalDistanceKm = 0;
    for (const d of filteredDrivers) {
      totalTrips += d.trips;
      totalOrders += d.orders;
      totalTenders += d.tenders;
      totalGmvMad += d.gmvMad;
      totalNetGmvMad += d.netGmvMad;
      totalSupplyMinutes += d.supplyMinutes;
      totalDistanceKm += d.distanceKm;
    }

    const totalSupplyHours = totalSupplyMinutes / 60;
    const summary = {
      totalTrips,
      totalOrders,
      totalTenders,
      completionRatePct: totalOrders > 0 ? Math.round((totalTrips / totalOrders) * 1000) / 10 : 0,
      tenderConversionPct: totalTenders > 0 ? Math.round((totalTrips / totalTenders) * 1000) / 10 : 0,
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
      tenders: b.tenders,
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
          m2mConfigured: isInDriveM2mConfigured(),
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
