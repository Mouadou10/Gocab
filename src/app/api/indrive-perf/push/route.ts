import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { touchSyncState } from "@/lib/sync";
import {
  createInDriveBinding,
  createInDriveDriver,
  createInDriveVehicle,
  deleteInDriveBinding,
  getInDriveDriverBindings,
  isInDriveM2mConfigured,
} from "@/lib/services/indriveM2mClient";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type PushActionBody =
  | {
      action: "create_vehicle";
      vehicleId?: string;
      license_plate: string;
      vin: string;
    }
  | {
      action: "create_driver";
      driverName?: string;
      phone_number: string;
      driver_license: string;
      vehicleIdToBind?: string | null;
    }
  | {
      action: "bind";
      driver_id: string;
      vehicle_id: string;
      unbindOtherActive?: boolean;
    }
  | {
      action: "unbind";
      driver_id: string;
      binding_id: string;
    }
  | {
      action: "bulk_sync";
      createMissingVehicles?: boolean;
      fixBindings?: boolean;
      items: Array<{
        plate: string;
        vin?: string | null;
        inDriveVehicleId?: string | null;
        inDriveDriverId?: string | null;
        status: string;
      }>;
    };

/**
 * POST /api/indrive-perf/push
 * Explicit authenticated write actions to inDrive Fleet M2M API v1
 * (create vehicle, create driver with license, bind/re-bind, unbind, bulk sync cars & bindings).
 */
export async function POST(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const role = (authResult.user.role || "").toUpperCase();
    if (!["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER"].includes(role)) {
      return NextResponse.json(
        { error: "Seuls les managers Flotte / Ops / Admin peuvent modifier inDrive." },
        { status: 403 }
      );
    }

    if (!isInDriveM2mConfigured()) {
      return NextResponse.json(
        { error: "API inDrive M2M non configurée sur ce serveur." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as PushActionBody;
    const actor = authResult.user.email || authResult.user.id || "crm-user";

    if (body.action === "create_vehicle") {
      const plate = (body.license_plate || "").trim();
      const vin = (body.vin || "").trim().toUpperCase();
      if (!plate || !vin) {
        return NextResponse.json(
          { error: "Matricule (license_plate) et VIN requis pour créer un véhicule sur inDrive." },
          { status: 400 }
        );
      }
      const created = await createInDriveVehicle({ license_plate: plate, vin });
      await prisma.auditLog
        .create({
          data: {
            user_id: actor,
            action: "INDRIVE_M2M_CREATE_VEHICLE",
            entity_type: "Vehicle",
            entity_id: body.vehicleId || plate,
            changes: JSON.stringify({ license_plate: plate, vin, result: created }),
          },
        })
        .catch((err) => console.warn("AuditLog warning (create_vehicle):", err));
      await touchSyncState("collections").catch((err) =>
        console.warn("touchSyncState warning:", err)
      );
      return NextResponse.json({ success: true, result: created });
    }

    if (body.action === "create_driver") {
      const phone = (body.phone_number || "").trim();
      const license = (body.driver_license || "").trim();
      if (!phone || !license) {
        return NextResponse.json(
          { error: "Téléphone et numéro de permis (driver_license) requis." },
          { status: 400 }
        );
      }
      const created = await createInDriveDriver({
        phone_number: phone,
        driver_license: license,
      });
      const newDriverId =
        typeof created.driver_id === "string" ? created.driver_id : null;
      let bindResult: Record<string, unknown> | null = null;
      if (newDriverId && body.vehicleIdToBind) {
        bindResult = await createInDriveBinding({
          driver_id: newDriverId,
          vehicle_id: body.vehicleIdToBind,
        });
      }
      await prisma.auditLog
        .create({
          data: {
            user_id: actor,
            action: "INDRIVE_M2M_CREATE_DRIVER",
            entity_type: "DriverProfile",
            entity_id: newDriverId || phone,
            changes: JSON.stringify({
              driverName: body.driverName || null,
              phone_number: phone,
              driver_license: license,
              vehicleIdToBind: body.vehicleIdToBind || null,
              bound: Boolean(bindResult),
            }),
          },
        })
        .catch((err) => console.warn("AuditLog warning (create_driver):", err));
      await touchSyncState("collections").catch((err) =>
        console.warn("touchSyncState warning:", err)
      );
      return NextResponse.json({ success: true, result: created, bindResult });
    }

    if (body.action === "bind") {
      const driverId = (body.driver_id || "").trim();
      const vehicleId = (body.vehicle_id || "").trim();
      if (!driverId || !vehicleId) {
        return NextResponse.json(
          { error: "driver_id et vehicle_id requis." },
          { status: 400 }
        );
      }
      const removedBindings: string[] = [];
      if (body.unbindOtherActive) {
        const existingBindings = await getInDriveDriverBindings(driverId);
        for (const b of existingBindings) {
          if (b.period?.is_active && b.vehicle_id !== vehicleId) {
            await deleteInDriveBinding(b.binding_id);
            removedBindings.push(b.binding_id);
          }
        }
      }
      const result = await createInDriveBinding({ driver_id: driverId, vehicle_id: vehicleId });
      await prisma.auditLog
        .create({
          data: {
            user_id: actor,
            action: "INDRIVE_M2M_BIND",
            entity_type: "InDriveBinding",
            entity_id: `${driverId}:${vehicleId}`,
            changes: JSON.stringify({ driverId, vehicleId, removedBindings, result }),
          },
        })
        .catch((err) => console.warn("AuditLog warning (bind):", err));
      await touchSyncState("collections").catch((err) =>
        console.warn("touchSyncState warning:", err)
      );
      return NextResponse.json({ success: true, result, removedBindings });
    }

    if (body.action === "unbind") {
      const bindingId = (body.binding_id || "").trim();
      if (!bindingId) {
        return NextResponse.json({ error: "binding_id requis." }, { status: 400 });
      }
      await deleteInDriveBinding(bindingId);
      await prisma.auditLog
        .create({
          data: {
            user_id: actor,
            action: "INDRIVE_M2M_UNBIND",
            entity_type: "InDriveBinding",
            entity_id: bindingId,
            changes: JSON.stringify({ driver_id: body.driver_id, binding_id: bindingId }),
          },
        })
        .catch((err) => console.warn("AuditLog warning (unbind):", err));
      await touchSyncState("collections").catch((err) =>
        console.warn("touchSyncState warning:", err)
      );
      return NextResponse.json({ success: true, unbound: bindingId });
    }

    if (body.action === "bulk_sync") {
      const results: Array<{ plate: string; action: string; status: "ok" | "skipped" | "error"; detail: string }> = [];
      const items = Array.isArray(body.items) ? body.items : [];

      for (const item of items) {
        try {
          if (
            body.createMissingVehicles &&
            (item.status === "MISSING_VEHICLE" || item.status === "MISSING_BOTH")
          ) {
            if (!item.vin) {
              results.push({ plate: item.plate, action: "create_vehicle", status: "skipped", detail: "VIN manquant" });
              continue;
            }
            const created = await createInDriveVehicle({
              license_plate: item.plate,
              vin: item.vin,
            });
            const createdVid = typeof created.vehicle_id === "string" ? created.vehicle_id : null;
            results.push({
              plate: item.plate,
              action: "create_vehicle",
              status: "ok",
              detail: createdVid || "created",
            });
            if (body.fixBindings && createdVid && item.inDriveDriverId) {
              await createInDriveBinding({
                driver_id: item.inDriveDriverId,
                vehicle_id: createdVid,
              });
              results.push({
                plate: item.plate,
                action: "bind",
                status: "ok",
                detail: "lié au véhicule créé",
              });
            }
          } else if (
            body.fixBindings &&
            (item.status === "UNBOUND" || item.status === "WRONG_BINDING") &&
            item.inDriveDriverId &&
            item.inDriveVehicleId
          ) {
            if (item.status === "WRONG_BINDING") {
              const existingBindings = await getInDriveDriverBindings(item.inDriveDriverId);
              for (const b of existingBindings) {
                if (b.period?.is_active && b.vehicle_id !== item.inDriveVehicleId) {
                  await deleteInDriveBinding(b.binding_id);
                }
              }
            }
            await createInDriveBinding({
              driver_id: item.inDriveDriverId,
              vehicle_id: item.inDriveVehicleId,
            });
            results.push({
              plate: item.plate,
              action: item.status === "WRONG_BINDING" ? "rebind" : "bind",
              status: "ok",
              detail: "liaison mise à jour",
            });
          }
        } catch (err: any) {
          results.push({
            plate: item.plate,
            action: item.status,
            status: "error",
            detail: err?.message || "Erreur inconnue",
          });
        }
      }

      await prisma.auditLog
        .create({
          data: {
            user_id: actor,
            action: "INDRIVE_M2M_BULK_SYNC",
            entity_type: "InDriveFleet",
            entity_id: "MA",
            changes: JSON.stringify({
              total: results.length,
              ok: results.filter((r) => r.status === "ok").length,
              errors: results.filter((r) => r.status === "error").length,
              skipped: results.filter((r) => r.status === "skipped").length,
            }),
          },
        })
        .catch((err) => console.warn("AuditLog warning (bulk_sync):", err));
      await touchSyncState("collections").catch((err) =>
        console.warn("touchSyncState warning:", err)
      );

      return NextResponse.json({
        success: true,
        summary: {
          ok: results.filter((r) => r.status === "ok").length,
          skipped: results.filter((r) => r.status === "skipped").length,
          errors: results.filter((r) => r.status === "error").length,
        },
        results,
      });
    }

    return NextResponse.json({ error: "Action inDrive invalide." }, { status: 400 });
  } catch (error: any) {
    console.error("POST /api/indrive-perf/push error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de l'envoi vers inDrive" },
      { status: 500 }
    );
  }
}
