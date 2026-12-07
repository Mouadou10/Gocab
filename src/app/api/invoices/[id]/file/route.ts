/**
 * On-Demand Binary Attachment Streamer — GET /api/invoices/[id]/file
 *
 * Serves PDFs & images from isolated InvoiceAttachment table OR streams directly
 * from synced AccidentClaim / Vehicle document arrays without bloating list queries.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, handleAuthError, AuthError } from "@/lib/auth-guard";
import { INVOICE_ALLOWED_ROLES } from "@/lib/invoices";
import { generateBonDeCommandePrintHtml } from "@/lib/bonDeCommandeCatalog";
import {
  isBonDeCommandeInvoice,
  resolveBonDeCommandeForInvoice,
} from "@/lib/bonDeCommandeResolver";

export const dynamic = "force-dynamic";

function streamDataUri(dataUri: string, fileName: string, fallbackMime: string) {
  if (dataUri.startsWith("data:")) {
    const commaIdx = dataUri.indexOf(",");
    if (commaIdx === -1) {
      return NextResponse.json({ error: "Données fichier corrompues" }, { status: 500 });
    }
    const meta = dataUri.slice(5, commaIdx);
    const b64 = dataUri.slice(commaIdx + 1);
    const mimeType = meta.split(";")[0] || fallbackMime || "application/octet-stream";
    const buf = Buffer.from(b64, "base64");
    const safeName = encodeURIComponent(fileName || "facture");

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(buf.length),
        "Content-Disposition": `inline; filename*=UTF-8''${safeName}`,
        "Cache-Control": "private, max-age=86400, immutable",
      },
    });
  }

  return NextResponse.redirect(dataUri);
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(INVOICE_ALLOWED_ROLES);
    const { id } = await context.params;
    const url = new URL(req.url);
    const format = url.searchParams.get("format");
    const source = url.searchParams.get("source");

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      select: {
        id: true,
        invoice_number: true,
        vehicle_id: true,
        plate_number: true,
        amount_mad: true,
        invoice_date: true,
        supplier_name: true,
        description: true,
        is_archived: true,
        has_file: true,
        file_name: true,
        file_type: true,
        source_type: true,
        source_id: true,
        source_doc_id: true,
        attachment: {
          select: { file_data: true },
        },
      },
    });

    if (!invoice || invoice.is_archived) {
      return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
    }

    // 1. Direct / replaced InvoiceAttachment
    if (format !== "json" && source !== "bc" && invoice.attachment?.file_data) {
      return streamDataUri(
        invoice.attachment.file_data,
        invoice.file_name || "facture",
        invoice.file_type || "application/pdf"
      );
    }

    // 2. Backfilled / auto-synced AccidentClaim document
    if (invoice.source_type === "ACCIDENT_CLAIM" && invoice.source_id) {
      const claim = await prisma.accidentClaim.findUnique({
        where: { id: invoice.source_id },
        select: { documents: true },
      });
      if (claim?.documents) {
        try {
          const docs = JSON.parse(claim.documents);
          if (Array.isArray(docs)) {
            const match = docs.find(
              (d: any) =>
                String(d?.id || "") === String(invoice.source_doc_id || "") ||
                String(d?.name || "") === String(invoice.file_name || "")
            );
            if (match?.fileUrl) {
              return streamDataUri(
                String(match.fileUrl),
                invoice.file_name || match.name || "facture",
                invoice.file_type || match.fileType || "application/pdf"
              );
            }
          }
        } catch {}
      }
    }

    // 3. Backfilled / auto-synced Vehicle document
    if (invoice.source_type === "VEHICLE_DOC" && invoice.source_id) {
      const vehicle = await prisma.vehicle.findUnique({
        where: { id: invoice.source_id },
        select: { documents: true },
      });
      if (vehicle?.documents) {
        try {
          const docs = JSON.parse(vehicle.documents);
          if (Array.isArray(docs)) {
            const match = docs.find(
              (d: any) =>
                String(d?.id || "") === String(invoice.source_doc_id || "") ||
                String(d?.name || "") === String(invoice.file_name || "")
            );
            if (match?.fileUrl) {
              return streamDataUri(
                String(match.fileUrl),
                invoice.file_name || match.name || "facture",
                invoice.file_type || match.fileType || "application/pdf"
              );
            }
          }
        } catch {}
      }
    }

    // 4. Agent-generated Bon de Commande (official printable HTML or JSON payload for PDF download)
    if (format === "json" || source === "bc" || isBonDeCommandeInvoice(invoice)) {
      const bcData = await resolveBonDeCommandeForInvoice(invoice);
      if (bcData) {
        if (format === "json") {
          return NextResponse.json({ bon_de_commande: bcData });
        }
        const html = generateBonDeCommandePrintHtml(bcData);
        const safeRef = encodeURIComponent(
          `Bon_de_Commande_${(bcData.bc_number || invoice.plate_number || "GoCab").replace(/[^a-zA-Z0-9_-]/g, "-")}.html`
        );
        return new NextResponse(html, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Disposition": `inline; filename*=UTF-8''${safeRef}`,
            "Cache-Control": "private, max-age=300",
          },
        });
      }
    }

    return NextResponse.json({ error: "Aucune pièce jointe disponible" }, { status: 404 });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("GET /api/invoices/[id]/file error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lecture pièce jointe" },
      { status: 500 }
    );
  }
}
