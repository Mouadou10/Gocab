import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { syncInDrivePerfFromM2mApi } from "@/lib/indrive-perf";
import { isInDriveM2mConfigured } from "@/lib/services/indriveM2mClient";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/cron/indrive-sync
 * Scheduled daily at 12:15 UTC via vercel.json to sync the last 7 days
 * directly from inDrive Fleet M2M API v1 (no browser scraping required).
 * Fail-closed auth: requires either valid Bearer CRON_SECRET OR ADMIN/OPS_MANAGER session.
 */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const cronSecret = (process.env.CRON_SECRET || "").trim();
    const hasValidCronToken = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

    if (!hasValidCronToken) {
      const authResult = await requireAuth();
      if ("error" in authResult) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const role = (authResult.user.role || "").toUpperCase();
      if (role !== "ADMIN" && role !== "OPS_MANAGER") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (!isInDriveM2mConfigured()) {
      return NextResponse.json(
        { error: "inDrive M2M API credentials are not configured." },
        { status: 503 }
      );
    }

    const stats = await syncInDrivePerfFromM2mApi({ days: 7 });
    return NextResponse.json({
      success: true,
      cron: "indrive-sync",
      ranAt: new Date().toISOString(),
      ...stats,
    });
  } catch (error: any) {
    console.error("GET /api/cron/indrive-sync error:", error);
    return NextResponse.json(
      { error: error?.message || "Cron inDrive sync failed" },
      { status: 500 }
    );
  }
}
