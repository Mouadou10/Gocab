import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { parseInDrivePerfSpreadsheet, syncInDrivePerfRows } from "@/lib/indrive-perf";

export const dynamic = "force-dynamic";

/**
 * POST /api/indrive-perf/import
 * Imports an exported inDrive Fleet Management (inFleet) driver performance report (.csv / .xlsx).
 */
export async function POST(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const role = (authResult.user.role || "").toUpperCase();
    if (!["ADMIN", "OPS_MANAGER", "FLEET_PERF_MANAGER"].includes(role)) {
      return NextResponse.json(
        { error: "Seuls les managers Flotte / Ops / Admin peuvent importer un rapport inDrive." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Veuillez sélectionner un fichier .xlsx ou .csv exporté depuis inFleet." },
        { status: 400 }
      );
    }

    const parsed = await parseInDrivePerfSpreadsheet(file);
    if (!parsed.rows.length) {
      return NextResponse.json(
        {
          error:
            "Aucune ligne valide détectée. Vérifiez que le fichier provient bien de l'export 'Driver performance → Summary' d'inFleet.",
          detectedHeaders: parsed.headers,
        },
        { status: 400 }
      );
    }

    const stats = await syncInDrivePerfRows(parsed.rows);

    return NextResponse.json({
      success: true,
      fileName: file.name,
      totalRawRows: parsed.totalRawRows,
      skippedRows: parsed.skippedRows,
      ...stats,
    });
  } catch (error: any) {
    console.error("POST /api/indrive-perf/import error:", error);
    return NextResponse.json(
      { error: "Erreur lors de l'importation du rapport inDrive", details: error?.message },
      { status: 500 }
    );
  }
}
