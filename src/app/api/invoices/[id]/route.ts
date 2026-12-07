/**
 * Single Invoice API — /api/invoices/[id]
 *
 * GET    - Returns single invoice metadata & vehicle summary
 * PATCH  - Updates invoice fields, attaches/replaces file, or validates payment (PAID / UNPAID / REJECTED)
 * DELETE - Soft-archives invoice
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { requireAuth, handleAuthError, AuthError } from "@/lib/auth-guard";
import { touchSyncState } from "@/lib/sync";
import { logAudit } from "@/lib/services/auditLogger";
import { INVOICE_ALLOWED_ROLES, isInvoiceValidator } from "@/lib/invoices";
import {
  isBonDeCommandeInvoice,
  getBonDeCommandeFileName,
} from "@/lib/bonDeCommandeResolver";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(INVOICE_ALLOWED_ROLES);
    const { id } = await params;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        vehicle: {
          select: {
            id: true,
            plate_number: true,
            make_model: true,
            status: true,
            hub_city: true,
            assigned_driver_name: true,
          },
        },
      },
    });

    if (!invoice || invoice.is_archived) {
      return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
    }

    const isBc = isBonDeCommandeInvoice(invoice);
    const effectiveHasFile = Boolean(invoice.has_file) || isBc;

    return NextResponse.json({
      invoice: {
        ...invoice,
        has_file: effectiveHasFile,
        file_name: invoice.file_name || (isBc ? getBonDeCommandeFileName(invoice.invoice_number) : null),
        file_type: invoice.file_type || (isBc ? "text/html" : null),
        file_url: effectiveHasFile ? `/api/invoices/${invoice.id}/file` : null,
        is_bon_de_commande: isBc,
      },
    });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("GET /api/invoices/[id] error:", error);
    return NextResponse.json({ error: error?.message || "Erreur lecture facture" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(INVOICE_ALLOWED_ROLES);
    const { id } = await params;
    const body = await request.json();

    const current = await prisma.invoice.findUnique({
      where: { id },
    });

    if (!current || current.is_archived) {
      return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
    }

    const updateData: any = {};
    const actorName = session.user.name || session.user.email || "Agent GoCab";

    // Payment status validation / transition guard
    if (body.payment_status !== undefined && body.payment_status !== current.payment_status) {
      if (!isInvoiceValidator(session.user.role)) {
        return NextResponse.json(
          { error: "Validation réservée à la Direction ou à l'équipe Finance (ADMIN / OPS_MANAGER / FINANCE_OFFICER)." },
          { status: 403 }
        );
      }

      const nextStatus = String(body.payment_status).toUpperCase();
      if (!["UNPAID", "PAID", "REJECTED"].includes(nextStatus)) {
        return NextResponse.json({ error: "Statut de paiement invalide" }, { status: 400 });
      }

      updateData.payment_status = nextStatus;
      if (nextStatus === "PAID") {
        updateData.validated_by = actorName;
        updateData.validated_at = new Date();
        updateData.paid_at = body.paid_at ? new Date(body.paid_at) : new Date();
        updateData.payment_method = body.payment_method || current.payment_method || "VIREMENT";
        updateData.rejection_reason = null;
      } else if (nextStatus === "REJECTED") {
        updateData.validated_by = actorName;
        updateData.validated_at = new Date();
        updateData.paid_at = null;
        updateData.rejection_reason = body.rejection_reason ? String(body.rejection_reason).trim() : "Rejetée";
      } else {
        updateData.paid_at = null;
        updateData.validated_by = null;
        updateData.validated_at = null;
        updateData.rejection_reason = null;
      }
    }

    if (body.amount_mad !== undefined) {
      const amt = Number(body.amount_mad);
      if (Number.isNaN(amt) || amt < 0) {
        return NextResponse.json({ error: "Montant invalide" }, { status: 400 });
      }
      updateData.amount_mad = Math.round(amt * 100) / 100;
    }

    if (body.category !== undefined) updateData.category = String(body.category).toUpperCase();
    if (body.supplier_name !== undefined) updateData.supplier_name = body.supplier_name ? String(body.supplier_name).trim() : null;
    if (body.description !== undefined) updateData.description = body.description ? String(body.description).trim() : null;
    if (body.invoice_number !== undefined) updateData.invoice_number = String(body.invoice_number).trim().toUpperCase();
    if (body.payment_method !== undefined && !updateData.payment_method) updateData.payment_method = body.payment_method || null;
    if (body.invoice_date !== undefined) {
      const dt = new Date(body.invoice_date);
      if (!Number.isNaN(dt.getTime())) updateData.invoice_date = dt;
    }
    if (body.due_date !== undefined) {
      updateData.due_date = body.due_date && !Number.isNaN(new Date(body.due_date).getTime()) ? new Date(body.due_date) : null;
    }

    // Optional file replacement / late upload
    if (body.file_data && typeof body.file_data === "string") {
      await prisma.invoiceAttachment.upsert({
        where: { invoice_id: id },
        update: { file_data: body.file_data },
        create: { invoice_id: id, file_data: body.file_data },
      });
      updateData.has_file = true;
      updateData.file_name = body.file_name ? String(body.file_name) : current.file_name || "facture.pdf";
      updateData.file_type = body.file_type ? String(body.file_type) : current.file_type || "application/pdf";
      if (typeof body.file_size === "number") updateData.file_size = body.file_size;
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: updateData,
      include: {
        vehicle: {
          select: {
            id: true,
            plate_number: true,
            make_model: true,
            status: true,
            hub_city: true,
            assigned_driver_name: true,
          },
        },
      },
    });

    await logAudit({
      userId: session.user.email || actorName,
      action: "UPDATE",
      entityType: "Invoice",
      entityId: id,
      changes: updateData,
    });

    await touchSyncState("collections");
    await flushDatabaseSync().catch(() => {});

    return NextResponse.json({
      success: true,
      invoice: {
        ...updated,
        file_url: updated.has_file ? `/api/invoices/${updated.id}/file` : null,
      },
    });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("PATCH /api/invoices/[id] error:", error);
    return NextResponse.json({ error: error?.message || "Erreur mise à jour facture" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(INVOICE_ALLOWED_ROLES);
    const { id } = await params;

    const current = await prisma.invoice.findUnique({ where: { id } });
    if (!current || current.is_archived) {
      return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
    }

    const actorName = session.user.name || session.user.email || "";
    const canDelete =
      isInvoiceValidator(session.user.role) ||
      (current.payment_status === "UNPAID" && current.uploaded_by === actorName);

    if (!canDelete) {
      return NextResponse.json(
        { error: "Suppression réservée à la Direction/Finance (ou au créateur si non payée)." },
        { status: 403 }
      );
    }

    await prisma.invoice.update({
      where: { id },
      data: { is_archived: true },
    });

    await logAudit({
      userId: session.user.email || actorName,
      action: "ARCHIVE",
      entityType: "Invoice",
      entityId: id,
      changes: { invoice_number: current.invoice_number, plate_number: current.plate_number },
    });

    await touchSyncState("collections");
    await flushDatabaseSync().catch(() => {});

    return NextResponse.json({ success: true });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("DELETE /api/invoices/[id] error:", error);
    return NextResponse.json({ error: error?.message || "Erreur suppression facture" }, { status: 500 });
  }
}
