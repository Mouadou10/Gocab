import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { syncInDrivePerfFromM2mApi } from "@/lib/indrive-perf";
import { isInDriveM2mConfigured } from "@/lib/services/indriveM2mClient";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/indrive-perf/sync-api
 * Direct M2M API sync pulling daily reports (including tenders) from inDrive Fleet API v1.
 */
export async function POST(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const role = (authResult.user.role || "").toUpperCase();
    if (!["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER"].includes(role)) {
      return NextResponse.json(
        { error: "Seuls les managers Flotte / Ops / Admin peuvent synchroniser l'API inDrive." },
        { status: 403 }
      );
    }

    if (!isInDriveM2mConfigured()) {
      return NextResponse.json(
        { error: "API inDrive M2M non configurée sur ce serveur (variables d'environnement manquantes)." },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      days?: number;
      from?: string;
      to?: string;
    };

    const days = Number.isFinite(Number(body.days))
      ? Math.min(31, Math.max(1, Math.round(Number(body.days))))
      : 7;

    const stats = await syncInDrivePerfFromM2mApi({
      days,
      fromDate: typeof body.from === "string" ? body.from.trim() : undefined,
      toDate: typeof body.to === "string" ? body.to.trim() : undefined,
    });

    return NextResponse.json({
      success: true,
      source: "m2m_api",
      ...stats,
    });
  } catch (error: any) {
    console.error("POST /api/indrive-perf/sync-api error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de la synchronisation API inDrive" },
      { status: 500 }
    );
  }
}
