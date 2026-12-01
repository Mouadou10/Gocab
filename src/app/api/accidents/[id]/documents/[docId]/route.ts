import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; docId: string }> }
) {
  try {
    const authResult = await requireAuth().catch(() => null);
    if (authResult && "error" in authResult) {
      return authResult.error;
    }

    const { id, docId } = await context.params;
    const claim = await prisma.accidentClaim.findUnique({
      where: { id },
      select: { documents: true },
    });

    if (!claim?.documents) {
      return NextResponse.json({ error: "Document introuvable" }, { status: 404 });
    }

    let docs: any[] = [];
    try {
      docs = JSON.parse(claim.documents);
    } catch {
      return NextResponse.json({ error: "Format document invalide" }, { status: 500 });
    }

    const doc = Array.isArray(docs)
      ? docs.find((d: any, idx: number) => String(d?.id ?? idx) === String(docId))
      : null;

    if (!doc?.fileUrl) {
      return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
    }

    const fileUrl: string = String(doc.fileUrl);

    if (fileUrl.startsWith("data:")) {
      const commaIdx = fileUrl.indexOf(",");
      if (commaIdx === -1) {
        return NextResponse.json({ error: "Données fichier corrompues" }, { status: 500 });
      }
      const meta = fileUrl.slice(5, commaIdx);
      const b64 = fileUrl.slice(commaIdx + 1);
      const mimeMatch = meta.split(";")[0] || doc.fileType || "application/octet-stream";
      const buf = Buffer.from(b64, "base64");
      const safeName = encodeURIComponent(doc.name || "document");

      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": mimeMatch,
          "Content-Length": String(buf.length),
          "Content-Disposition": `inline; filename*=UTF-8''${safeName}`,
          "Cache-Control": "private, max-age=86400, immutable",
        },
      });
    }

    return NextResponse.redirect(fileUrl);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Erreur lecture document" },
      { status: 500 }
    );
  }
}
