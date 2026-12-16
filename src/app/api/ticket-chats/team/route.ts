import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/ticket-chats/team
 * Admin-only endpoint listing all active CRM team members so Admin can start a direct chat with anyone.
 */
export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const myEmail = (authResult.user.email || "").toLowerCase();
    const isMouadOrAdmin =
      myEmail === "mouad.koudia@gocab.io" ||
      (authResult.user.role || "").toUpperCase() === "ADMIN";

    if (!isMouadOrAdmin) {
      return NextResponse.json(
        { error: "Réservé à Mouad Koudia / Administrateur." },
        { status: 403 }
      );
    }

    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        fullName: true,
        email: true,
        role: true,
      },
      orderBy: { name: "asc" },
    });

    const members = users
      .filter((u) => u.email.toLowerCase() !== myEmail)
      .map((u) => ({
        id: u.id,
        name: u.fullName || u.name || u.email,
        email: u.email.toLowerCase(),
        role: u.role,
      }));

    return NextResponse.json({ success: true, members });
  } catch (error: any) {
    console.error("GET /api/ticket-chats/team error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement de l'équipe", details: error?.message },
      { status: 500 }
    );
  }
}
