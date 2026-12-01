import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; photoId: string }> }
) {
  try {
    const session = await auth().catch(() => null);
    if (!session?.user) {
      return NextResponse.json({ error: "Authentification requise" }, { status: 401 });
    }

    const role = (session.user as any)?.role || "";
    const email = (session.user.email || "").toLowerCase();
    if (
      role === "ASSURANCE" ||
      email === "assurance@gocab.io" ||
      email.includes("fidelisassurances")
    ) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    const { id, photoId } = await context.params;
    const reminder = await (prisma as any).repairReminder.findUnique({
      where: { id },
      select: { photos: true },
    });

    if (!reminder?.photos) {
      return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
    }

    let photos: any[] = [];
    try {
      photos = JSON.parse(reminder.photos);
    } catch {
      return NextResponse.json({ error: "Format photo invalide" }, { status: 500 });
    }

    const photo = Array.isArray(photos)
      ? photos.find((p: any, idx: number) => String(p?.id ?? idx) === String(photoId))
      : null;

    if (!photo?.fileUrl) {
      return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
    }

    const fileUrl: string = String(photo.fileUrl);
    if (fileUrl.startsWith("data:")) {
      const commaIdx = fileUrl.indexOf(",");
      if (commaIdx === -1) {
        return NextResponse.json({ error: "Données photo corrompues" }, { status: 500 });
      }
      const meta = fileUrl.slice(5, commaIdx);
      const b64 = fileUrl.slice(commaIdx + 1);
      const mime = meta.split(";")[0] || photo.fileType || "image/jpeg";
      const buf = Buffer.from(b64, "base64");
      const safeName = encodeURIComponent(photo.name || "photo.jpg");

      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": mime,
          "Content-Length": String(buf.length),
          "Content-Disposition": `inline; filename*=UTF-8''${safeName}`,
          "Cache-Control": "private, max-age=86400, immutable",
        },
      });
    }

    return NextResponse.redirect(fileUrl);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Erreur lecture photo" },
      { status: 500 }
    );
  }
}
