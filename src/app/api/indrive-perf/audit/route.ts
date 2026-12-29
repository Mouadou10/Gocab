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
 * Matches vehicles by VIN first, then normalized plate (+ WW/Y aliases); drivers by phone, alias, then name.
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

    // Index inDrive vehicles by vehicle_id, VIN, and normalized plate
    const indVehicleById = new Map<string, InDriveM2mVehicle>();
    const indVehicleByVin = new Map<string, InDriveM2mVehicle>();
    const indVehicleByPlate = new Map<string, InDriveM2mVehicle>();
    for (const iv of inDriveVehicles) {
      indVehicleById.set(iv.vehicle_id, iv);
      const vKey = normVin(iv.vin);
      if (vKey) indVehicleByVin.set(vKey, iv);
      const pKey = normalizePlate(iv.license_plate);
      if (pKey) indVehicleByPlate.set(pKey, iv);
    }

    // Index inDrive drivers by phoneKey and normalized name
    const indDriverByPhone = new Map<string, (typeof inDriveDrivers)[0]>();
    const indDriverByName = new Map<string, (typeof inDriveDrivers)[0]>();
    for (const idrv of inDriveDrivers) {
      const pk = extractPhoneKey(idrv.phone_number);
      if (pk) indDriverByPhone.set(pk, idrv);
      const nm = normalizeName(idrv.name);
      if (nm) indDriverByName.set(nm, idrv);
    }

    // Map GoCab phoneKey -> inFleet alias phoneKey(s)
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

        // 1. Match vehicle: VIN first, then current plate, then Ancien N° / Enreg aliases
        let matchedVehicle = crmVin ? indVehicleByVin.get(crmVin) || null : null;
        let vehicleMatchType: "VIN" | "PLATE" | "OLD_PLATE" | null = matchedVehicle ? "VIN" : null;
        if (!matchedVehicle && crmPlateNorm) {
          matchedVehicle = indVehicleByPlate.get(crmPlateNorm) || null;
          if (matchedVehicle) vehicleMatchType = "PLATE";
        }
        if (!matchedVehicle) {
          const oldMatches =
            (v.notes || "").match(/(?:Ancien N°|Enreg):\s*([A-Za-z0-9\u0600-\u06FF-]+)/gi) || [];
          for (const m of oldMatches) {
            const aliasNorm = normalizePlate(m.split(":")[1]?.trim());
            if (aliasNorm && indVehicleByPlate.has(aliasNorm)) {
              matchedVehicle = indVehicleByPlate.get(aliasNorm)!;
              vehicleMatchType = "OLD_PLATE";
              break;
            }
          }
        }

        const plateMismatch = Boolean(
          matchedVehicle &&
            crmPlateNorm &&
            normalizePlate(matchedVehicle.license_plate) !== crmPlateNorm
        );

        // 2. Match driver: direct phone -> inFleet alias phone -> normalized name
        const phoneKey = extractPhoneKey(crmDriverPhone);
        let matchedDriver = phoneKey ? indDriverByPhone.get(phoneKey) || null : null;
        let driverMatchType: "PHONE" | "ALIAS" | "NAME" | null = matchedDriver ? "PHONE" : null;

        if (!matchedDriver) {
          const candidateKeys = [
            ...(phoneKey ? aliasInFleetByGocabPhone.get(phoneKey) || [] : []),
            ...(crmPlateNorm ? aliasInFleetByPlate.get(crmPlateNorm) || [] : []),
          ];
          for (const ck of candidateKeys) {
            if (indDriverByPhone.has(ck)) {
              matchedDriver = indDriverByPhone.get(ck)!;
              driverMatchType = "ALIAS";
              break;
            }
          }
        }
        if (!matchedDriver && crmDriverName) {
          const nm = normalizeName(crmDriverName);
          if (nm && indDriverByName.has(nm)) {
            matchedDriver = indDriverByName.get(nm)!;
            driverMatchType = "NAME";
          }
        }

        const boundVehicles = (matchedDriver?.bound_vehicles || []).map((b) => {
          const bv = indVehicleById.get(b.vehicle_id);
          return {
            vehicle_id: b.vehicle_id,
            license_plate: bv?.license_plate || b.vehicle_id,
            binding_end_date: b.binding_end_date || null,
          };
        });

        let status: AuditRowStatus;
        if (!matchedVehicle && !matchedDriver) {
          status = "MISSING_BOTH";
        } else if (!matchedVehicle) {
          status = "MISSING_VEHICLE";
        } else if (!matchedDriver) {
          status = "MISSING_DRIVER";
        } else {
          const isBoundToTarget = boundVehicles.some(
            (b) => b.vehicle_id === matchedVehicle!.vehicle_id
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
