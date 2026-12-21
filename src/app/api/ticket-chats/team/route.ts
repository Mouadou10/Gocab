import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { resolveVehicleFleetManager } from "@/lib/fleet-managers";
import { getDefaultSignatureColorForAgent } from "@/lib/agent-avatar";

export const dynamic = "force-dynamic";

/**
 * GET /api/ticket-chats/team
 * Lists all active CRM team members (for adding colleagues to any ticket chat or Admin direct chats).
 * When ?withVehicles=1 is passed, also returns active vehicles with their resolved Fleet Manager (Mehdi vs Aziz).
 */
export async function GET(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const withVehicles = searchParams.get("withVehicles") === "1";
    const includeSelf = searchParams.get("includeSelf") === "1";
    const myEmail = (authResult.user.email || "").toLowerCase();

    const [users, vehicles, activeClaims] = await Promise.all([
      prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          fullName: true,
          email: true,
          role: true,
          avatarConfig: true,
        },
        orderBy: { name: "asc" },
      }),
      withVehicles
        ? prisma.vehicle.findMany({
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
            orderBy: { plate_number: "asc" },
          })
        : Promise.resolve([]),
      withVehicles
        ? prisma.accidentClaim.findMany({
            where: {
              timeline_step: { not: "VEHICLE_BACK" },
            },
            select: {
              vehicle_id: true,
              timeline_step: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const activeInsuranceByVehicleId = new Map<string, string>();
    for (const c of activeClaims) {
      if (c.vehicle_id && !activeInsuranceByVehicleId.has(c.vehicle_id)) {
        activeInsuranceByVehicleId.set(c.vehicle_id, c.timeline_step);
      }
    }

    const members = users
      .filter((u) => includeSelf || u.email.toLowerCase() !== myEmail)
      .map((u) => {
        let parsedAvatar: any = null;
        if (u.avatarConfig) {
          try {
            parsedAvatar = JSON.parse(u.avatarConfig);
          } catch {}
        }
        const fullName = u.fullName || u.name || u.email;
        const signatureColor =
          parsedAvatar?.signatureColor ||
          getDefaultSignatureColorForAgent(u.email, fullName);
        return {
          id: u.id,
          name: fullName,
          email: u.email.toLowerCase(),
          role: u.role,
          avatarConfig: parsedAvatar,
          signatureColor,
        };
      });

    // Enforce Fleet Manager portfolio scoping: Mehdi sees only Mehdi's cars; Aziz sees only Aziz's cars.
    // Salma, Field Supervisors, OPS_MANAGER & ADMIN see all vehicles.
    const isMehdiUser = myEmail === "mehdi.elyattouti@gocab.io";
    const isAzizUser = myEmail === "mohamed.aziz@gocab.io";

    const enrichedVehicles = vehicles
      .map((v) => {
        const mehdi = resolveVehicleFleetManager(v) === "mehdi elyattouti";
        const insuranceStep = activeInsuranceByVehicleId.get(v.id) || null;
        return {
          id: v.id,
          plate_number: v.plate_number,
          make_model: v.make_model,
          status: v.status,
          driver_name: v.assigned_driver_name || "",
          driver_phone: v.assigned_driver_phone || "",
          fleet_manager_name: mehdi ? "Mehdi Elyattouti" : "Mohamed Aziz",
          fleet_manager_email: mehdi ? "mehdi.elyattouti@gocab.io" : "mohamed.aziz@gocab.io",
          in_insurance_en_cours: Boolean(insuranceStep),
          insurance_step: insuranceStep,
        };
      })
      .filter((v) => {
        if (isMehdiUser) return v.fleet_manager_email === "mehdi.elyattouti@gocab.io";
        if (isAzizUser) return v.fleet_manager_email === "mohamed.aziz@gocab.io";
        return true;
      });

    return NextResponse.json({
      success: true,
      members,
      ...(withVehicles ? { vehicles: enrichedVehicles } : {}),
    });
  } catch (error: any) {
    console.error("GET /api/ticket-chats/team error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement de l'équipe", details: error?.message },
      { status: 500 }
    );
  }
}
