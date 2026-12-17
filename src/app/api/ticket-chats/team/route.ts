import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { isMehdiPlate } from "@/lib/fleet-managers";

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

    const [users, vehicles] = await Promise.all([
      prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          fullName: true,
          email: true,
          role: true,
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
            },
            orderBy: { plate_number: "asc" },
          })
        : Promise.resolve([]),
    ]);

    const members = users
      .filter((u) => includeSelf || u.email.toLowerCase() !== myEmail)
      .map((u) => ({
        id: u.id,
        name: u.fullName || u.name || u.email,
        email: u.email.toLowerCase(),
        role: u.role,
      }));

    const enrichedVehicles = vehicles.map((v) => {
      const mehdi = isMehdiPlate(v.plate_number);
      return {
        id: v.id,
        plate_number: v.plate_number,
        make_model: v.make_model,
        status: v.status,
        driver_name: v.assigned_driver_name || "",
        driver_phone: v.assigned_driver_phone || "",
        fleet_manager_name: mehdi ? "Mehdi Elyattouti" : "Mohamed Aziz",
        fleet_manager_email: mehdi ? "mehdi.elyattouti@gocab.io" : "mohamed.aziz@gocab.io",
      };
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
