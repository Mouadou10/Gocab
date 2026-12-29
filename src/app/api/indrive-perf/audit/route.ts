import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import {
  extractPhoneKey,
  loadInDrivePhoneAliases,
  normalizeName,
  normalizePlate,
  resolveManagerLabel,
} from "@/lib/indrive-perf";
import {
  getInDriveFleetInfo,
  isInDriveM2mConfigured,
  listInDriveDrivers,
  listInDriveVehicles,
  type InDriveM2mDriver,
  type InDriveM2mVehicle,
} from "@/lib/services/indriveM2mClient";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type AuditRowStatus =
  | "SYNCED_OK"
  | "WRONG_BINDING"
  | "UNBOUND"
  | "MISSING_VEHICLE"
  | "MISSING_DRIVER"
  | "MISSING_BOTH";

function normVin(raw: string | null | undefined): string {
  return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").trim();
}

/**
 * GET /api/indrive-perf/audit
 * Real-time cross-check between active GoCab CRM vehicles/drivers and inDrive Fleet M2M API.
 * Upgrades:
 *  - Multi-vehicle matching: collects ALL inDrive vehicles sharing current Y-plate, VIN, or Ancien N°
 *    (eliminating false WRONG_BINDING flags caused by duplicate WW + Y records in inDrive).
 *  - Multi-profile driver matching: collects ALL candidate profiles (direct phone, aliases, name)
 *    and prefers the profile already bound to a matched vehicle.
 *  - Reverse-lookup: surfaces any driver bound to the car in inDrive when CRM driver is unmatched.
 */
export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const myEmail = (authResult.user.email || "").toLowerCase();
    const myRole = (authResult.user.role || "").toUpperCase();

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

    if (!isInDriveM2mConfigured()) {
      return NextResponse.json(
        { error: "API inDrive M2M non configurée sur ce serveur." },
        { status: 503 }
      );
    }

    const [fleet, inDriveDrivers, inDriveVehicles, vehicles, driverProfiles, phoneAliases] =
      await Promise.all([
        getInDriveFleetInfo(),
        listInDriveDrivers(),
        listInDriveVehicles(),
        prisma.vehicle.findMany({
          where: { is_archived: false },
          select: {
            id: true,
            plate_number: true,
            vin: true,
            make_model: true,
            status: true,
            assigned_driver_name: true,
            assigned_driver_phone: true,
            assigned_supervisor: true,
            assigned_collector: true,
            notes: true,
          },
        }),
        prisma.driverProfile.findMany({
          where: { is_archived: false },
          select: {
            id: true,
            fullName: true,
            phoneSanitized: true,
            cinNumber: true,
            assignedVehicleId: true,
          },
        }),
        loadInDrivePhoneAliases(),
      ]);

    // Index inDrive vehicles & reverse map vehicle_id -> bound drivers
    const indVehicleById = new Map<string, InDriveM2mVehicle>();
    for (const iv of inDriveVehicles) {
      indVehicleById.set(iv.vehicle_id, iv);
    }

    const indDriversByPhone = new Map<string, InDriveM2mDriver[]>();
    const indDriversByName = new Map<string, InDriveM2mDriver[]>();
    const indDriversByBoundVid = new Map<string, InDriveM2mDriver[]>();
    for (const idrv of inDriveDrivers) {
      const pk = extractPhoneKey(idrv.phone_number);
      if (pk) {
        const list = indDriversByPhone.get(pk) || [];
        list.push(idrv);
        indDriversByPhone.set(pk, list);
      }
      const nm = normalizeName(idrv.name);
      if (nm) {
        const list = indDriversByName.get(nm) || [];
        list.push(idrv);
        indDriversByName.set(nm, list);
      }
      for (const b of idrv.bound_vehicles || []) {
        const list = indDriversByBoundVid.get(b.vehicle_id) || [];
        list.push(idrv);
        indDriversByBoundVid.set(b.vehicle_id, list);
      }
    }

    // Map GoCab phoneKey & plate -> inFleet alias phoneKey(s)
    const aliasInFleetByGocabPhone = new Map<string, string[]>();
    const aliasInFleetByPlate = new Map<string, string[]>();
    for (const alias of Object.values(phoneAliases)) {
      const inKey = extractPhoneKey(alias.inFleetPhoneKey);
      const goKey = extractPhoneKey(alias.gocabPhoneKey);
      if (inKey && goKey) {
        const list = aliasInFleetByGocabPhone.get(goKey) || [];
        if (!list.includes(inKey)) list.push(inKey);
        aliasInFleetByGocabPhone.set(goKey, list);
      }
      if (inKey && alias.plateNumber) {
        const np = normalizePlate(alias.plateNumber);
        const list = aliasInFleetByPlate.get(np) || [];
        if (!list.includes(inKey)) list.push(inKey);
        aliasInFleetByPlate.set(np, list);
      }
    }

    const profileByVehicleId = new Map<string, (typeof driverProfiles)[0]>();
    for (const dp of driverProfiles) {
      if (dp.assignedVehicleId) profileByVehicleId.set(dp.assignedVehicleId, dp);
    }

    const activeVehicles = vehicles.filter((v) => {
      const s = (v.status || "").trim().toLowerCase();
      return s === "actif" || s === "working";
    });

    const rows = activeVehicles
      .filter((v) => {
        if (!scopedManager) return true;
        return resolveManagerLabel(v) === scopedManager;
      })
      .map((v) => {
        const fleetManager = resolveManagerLabel(v);
        const dp = profileByVehicleId.get(v.id) || null;
        const crmDriverName = v.assigned_driver_name || dp?.fullName || "";
        const crmDriverPhone = v.assigned_driver_phone || dp?.phoneSanitized || "";
        const crmVin = normVin(v.vin);
        const crmPlateNorm = normalizePlate(v.plate_number);

        // 1. Collect ALL matching inDrive vehicles (current Y plate, VIN, Ancien N°/Enreg)
        const oldPlates = (
          (v.notes || "").match(/(?:Ancien N°|Enreg):\s*([A-Za-z0-9\u0600-\u06FF-]+)/gi) || []
        )
          .map((m) => normalizePlate(m.split(":")[1]?.trim()))
          .filter(Boolean);

        const matchedVehicleMap = new Map<
          string,
          { vehicle: InDriveM2mVehicle; matchType: "PLATE" | "VIN" | "OLD_PLATE"; rank: number }
        >();
        for (const iv of inDriveVehicles) {
          const ivPlate = normalizePlate(iv.license_plate);
          const ivVin = normVin(iv.vin);
          if (crmPlateNorm && ivPlate === crmPlateNorm) {
            matchedVehicleMap.set(iv.vehicle_id, { vehicle: iv, matchType: "PLATE", rank: 0 });
          } else if (crmVin && ivVin && ivVin === crmVin) {
            matchedVehicleMap.set(iv.vehicle_id, { vehicle: iv, matchType: "VIN", rank: 1 });
          } else if (oldPlates.includes(ivPlate)) {
            matchedVehicleMap.set(iv.vehicle_id, { vehicle: iv, matchType: "OLD_PLATE", rank: 2 });
          }
        }
        const matchedEntries = Array.from(matchedVehicleMap.values()).sort(
          (a, b) => a.rank - b.rank
        );
        const matchedVehicleIds = new Set(matchedEntries.map((e) => e.vehicle.vehicle_id));
        const preferredVehicleEntry = matchedEntries[0] || null;
        const matchedVehicle = preferredVehicleEntry?.vehicle || null;
        const vehicleMatchType = preferredVehicleEntry?.matchType || null;

        // Only flag plateMismatch if NO matched inDrive vehicle carries the current CRM plate
        const hasExactCurrentPlate = matchedEntries.some((e) => e.matchType === "PLATE");
        const plateMismatch = Boolean(matchedVehicle && crmPlateNorm && !hasExactCurrentPlate);

        // 2. Collect ALL candidate inDrive driver profiles (direct phone, aliases, exact name)
        const candidatesMap = new Map<
          string,
          { driver: InDriveM2mDriver; matchType: "PHONE" | "ALIAS" | "NAME"; rank: number }
        >();
        const addCandidates = (
          list: InDriveM2mDriver[] | undefined,
          matchType: "PHONE" | "ALIAS" | "NAME",
          rank: number
        ) => {
          if (!list) return;
          for (const d of list) {
            const existing = candidatesMap.get(d.driver_id);
            if (!existing || rank < existing.rank) {
              candidatesMap.set(d.driver_id, { driver: d, matchType, rank });
            }
          }
        };

        const phoneKey = extractPhoneKey(crmDriverPhone);
        if (phoneKey) addCandidates(indDriversByPhone.get(phoneKey), "PHONE", 0);

        const aliasKeys = [
          ...(phoneKey ? aliasInFleetByGocabPhone.get(phoneKey) || [] : []),
          ...(crmPlateNorm ? aliasInFleetByPlate.get(crmPlateNorm) || [] : []),
        ];
        for (const ak of aliasKeys) {
          addCandidates(indDriversByPhone.get(ak), "ALIAS", 1);
        }

        if (crmDriverName) {
          const nm = normalizeName(crmDriverName);
          if (nm) addCandidates(indDriversByName.get(nm), "NAME", 2);
        }

        // Prefer any candidate profile that is ALREADY bound to one of the car's matched vehicle_ids!
        const candidates = Array.from(candidatesMap.values()).sort((a, b) => {
          const aBoundOk = (a.driver.bound_vehicles || []).some((bv) =>
            matchedVehicleIds.has(bv.vehicle_id)
          )
            ? 0
            : 1;
          const bBoundOk = (b.driver.bound_vehicles || []).some((bv) =>
            matchedVehicleIds.has(bv.vehicle_id)
          )
            ? 0
            : 1;
          if (aBoundOk !== bBoundOk) return aBoundOk - bBoundOk;
          if (a.rank !== b.rank) return a.rank - b.rank;
          const aAnyBound = (a.driver.bound_vehicles || []).length > 0 ? 0 : 1;
          const bAnyBound = (b.driver.bound_vehicles || []).length > 0 ? 0 : 1;
          return aAnyBound - bAnyBound;
        });

        const chosenDriver = candidates[0] || null;
        const matchedDriver = chosenDriver?.driver || null;
        const driverMatchType = chosenDriver?.matchType || null;

        const boundVehicles = (matchedDriver?.bound_vehicles || []).map((b) => {
          const bv = indVehicleById.get(b.vehicle_id);
          return {
            vehicle_id: b.vehicle_id,
            license_plate: bv?.license_plate || b.vehicle_id,
            binding_end_date: b.binding_end_date || null,
          };
        });

        // Reverse-lookup clue when CRM driver is unmatched: who is currently bound to this car in inDrive?
        let suggestedInDriveDriver: {
          driver_id: string;
          name: string;
          phone_number: string;
          bound_plate: string;
        } | null = null;
        if (!matchedDriver && matchedEntries.length > 0) {
          for (const e of matchedEntries) {
            const boundDrivers = indDriversByBoundVid.get(e.vehicle.vehicle_id) || [];
            if (boundDrivers.length > 0) {
              suggestedInDriveDriver = {
                driver_id: boundDrivers[0].driver_id,
                name: boundDrivers[0].name,
                phone_number: boundDrivers[0].phone_number,
                bound_plate: e.vehicle.license_plate,
              };
              break;
            }
          }
        }

        let status: AuditRowStatus;
        if (!matchedVehicle && !matchedDriver) {
          status = "MISSING_BOTH";
        } else if (!matchedVehicle) {
          status = "MISSING_VEHICLE";
        } else if (!matchedDriver) {
          status = "MISSING_DRIVER";
        } else {
          const isBoundToTarget = boundVehicles.some((b) =>
            matchedVehicleIds.has(b.vehicle_id)
          );
          if (isBoundToTarget) {
            status = "SYNCED_OK";
          } else if (boundVehicles.length > 0) {
            status = "WRONG_BINDING";
          } else {
            status = "UNBOUND";
          }
        }

        return {
          vehicleId: v.id,
          crmPlate: v.plate_number,
          crmVin: v.vin || null,
          makeModel: v.make_model,
          fleetManager,
          crmDriverName: crmDriverName || "—",
          crmDriverPhone: crmDriverPhone || "",
          status,
          plateMismatch,
          vehicleMatchType,
          driverMatchType,
          matchedVehicleCount: matchedEntries.length,
          inDriveVehicle: matchedVehicle
            ? {
                vehicle_id: matchedVehicle.vehicle_id,
                license_plate: matchedVehicle.license_plate,
                vin: matchedVehicle.vin,
              }
            : null,
          inDriveDriver: matchedDriver
            ? {
                driver_id: matchedDriver.driver_id,
                name: matchedDriver.name,
                phone_number: matchedDriver.phone_number,
                bound_vehicles: boundVehicles,
              }
            : null,
          suggestedInDriveDriver,
        };
      })
      .sort((a, b) => {
        const rank: Record<AuditRowStatus, number> = {
          WRONG_BINDING: 0,
          UNBOUND: 1,
          MISSING_BOTH: 2,
          MISSING_VEHICLE: 3,
          MISSING_DRIVER: 4,
          SYNCED_OK: 5,
        };
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return a.crmPlate.localeCompare(b.crmPlate);
      });

    const stats = {
      totalActiveCrm: rows.length,
      syncedOk: rows.filter((r) => r.status === "SYNCED_OK").length,
      wrongBinding: rows.filter((r) => r.status === "WRONG_BINDING").length,
      unbound: rows.filter((r) => r.status === "UNBOUND").length,
      missingVehicle: rows.filter((r) => r.status === "MISSING_VEHICLE").length,
      missingDriver: rows.filter((r) => r.status === "MISSING_DRIVER").length,
      missingBoth: rows.filter((r) => r.status === "MISSING_BOTH").length,
      plateMismatches: rows.filter((r) => r.plateMismatch).length,
      inDriveTotalVehicles: inDriveVehicles.length,
      inDriveTotalDrivers: inDriveDrivers.length,
    };

    return NextResponse.json(
      {
        success: true,
        fleet,
        fetchedAt: new Date().toISOString(),
        stats,
        rows,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error: any) {
    console.error("GET /api/indrive-perf/audit error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de l'audit CRM ↔ inDrive" },
      { status: 500 }
    );
  }
}
