/**
 * Centralized Invoices & Expenses API — /api/invoices
 *
 * GET  - Strictly read-only dashboard analytics, category breakdowns, vehicle upload deck, and filtered invoice queue.
 * POST - Uploads a new facture (metadata in Invoice + isolated base64 binary in InvoiceAttachment).
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { requireAuth, handleAuthError, AuthError } from "@/lib/auth-guard";
import { touchSyncState } from "@/lib/sync";
import { logAudit } from "@/lib/services/auditLogger";
import {
  INVOICE_CATEGORIES,
  INVOICE_ALLOWED_ROLES,
  isInvoiceValidator,
  generateInvoiceNumber,
  mapExpenseCategoryToInvoiceCategory,
} from "@/lib/invoices";
import {
  isBonDeCommandeInvoice,
  getBonDeCommandeFileName,
} from "@/lib/bonDeCommandeResolver";

export const dynamic = "force-dynamic";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // ~10MB base64 payload limit

export async function GET(request: NextRequest) {
  try {
    await requireAuth(INVOICE_ALLOWED_ROLES);

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const paymentStatus = searchParams.get("payment_status");
    const vehicleId = searchParams.get("vehicle_id");
    const plate = searchParams.get("plate");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const sourceType = searchParams.get("source_type");
    const search = searchParams.get("search")?.trim().toLowerCase() || "";

    // Base query (non-archived) for global KPI totals & category cards
    const baseWhere: any = { is_archived: false };
    if (dateFrom || dateTo) {
      baseWhere.invoice_date = {};
      if (dateFrom) baseWhere.invoice_date.gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) baseWhere.invoice_date.lte = new Date(`${dateTo}T23:59:59.999Z`);
    }

    const [allPeriodInvoices, activeVehicles] = await Promise.all([
      prisma.invoice.findMany({
        where: baseWhere,
        orderBy: [{ invoice_date: "desc" }, { created_at: "desc" }],
        include: {
          vehicle: {
            select: {
              id: true,
              plate_number: true,
              make_model: true,
              status: true,
              hub_city: true,
              assigned_driver_name: true,
              assigned_collector: true,
            },
          },
        },
      }),
      prisma.vehicle.findMany({
        where: { is_archived: false },
        select: {
          id: true,
          plate_number: true,
          make_model: true,
          status: true,
          hub_city: true,
          assigned_driver_name: true,
          assigned_collector: true,
        },
        orderBy: { plate_number: "asc" },
      }),
    ]);

    const nowMs = Date.now();
    const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;

    // Dashboard aggregations (across period invoices, before category/status subfilters)
    let total_mad = 0;
    let paid_mad = 0;
    let unpaid_mad = 0;
    let overdue_mad = 0;
    let paid_count = 0;
    let unpaid_count = 0;
    let rejected_count = 0;
    let overdue_count = 0;
    let validationDaysSum = 0;
    let validationDaysCount = 0;

    const categoryTotals = new Map<
      string,
      { key: string; label: string; shortLabel: string; icon: string; accentHex: string; count: number; total_mad: number; paid_mad: number; unpaid_mad: number }
    >();

    for (const def of INVOICE_CATEGORIES) {
      categoryTotals.set(def.key, {
        key: def.key,
        label: def.label,
        shortLabel: def.shortLabel,
        icon: def.icon,
        accentHex: def.accentHex,
        count: 0,
        total_mad: 0,
        paid_mad: 0,
        unpaid_mad: 0,
      });
    }

    const vehicleAggMap = new Map<
      string,
      {
        invoice_count: number;
        paid_count: number;
        unpaid_count: number;
        total_mad: number;
        paid_mad: number;
        unpaid_mad: number;
      }
    >();

    const monthlyMap = new Map<
      string,
      {
        month: string;
        label: string;
        total_mad: number;
        paid_mad: number;
        unpaid_mad: number;
        count: number;
        uploaders: Set<string>;
      }
    >();

    for (const inv of allPeriodInvoices) {
      const amt = Number(inv.amount_mad) || 0;
      total_mad += amt;

      if (inv.payment_status === "PAID") {
        paid_mad += amt;
        paid_count++;
        if (inv.validated_at && inv.invoice_date) {
          const days = Math.max(
            0,
            (new Date(inv.validated_at).getTime() - new Date(inv.invoice_date).getTime()) / (1000 * 60 * 60 * 24)
          );
          validationDaysSum += days;
          validationDaysCount++;
        }
      } else if (inv.payment_status === "REJECTED") {
        rejected_count++;
      } else {
        unpaid_mad += amt;
        unpaid_count++;
        const dueMs = inv.due_date ? new Date(inv.due_date).getTime() : new Date(inv.invoice_date).getTime();
        if ((inv.due_date && dueMs < nowMs) || (!inv.due_date && dueMs < thirtyDaysAgoMs)) {
          overdue_mad += amt;
          overdue_count++;
        }
      }

      const catEntry = categoryTotals.get(inv.category) || categoryTotals.get("AUTRE")!;
      catEntry.count++;
      catEntry.total_mad += amt;
      if (inv.payment_status === "PAID") catEntry.paid_mad += amt;
      else if (inv.payment_status === "UNPAID") catEntry.unpaid_mad += amt;

      // Per-vehicle rollups
      const vKey = inv.vehicle_id || inv.plate_number;
      if (vKey) {
        const va = vehicleAggMap.get(vKey) || {
          invoice_count: 0,
          paid_count: 0,
          unpaid_count: 0,
          total_mad: 0,
          paid_mad: 0,
          unpaid_mad: 0,
        };
        va.invoice_count++;
        va.total_mad += amt;
        if (inv.payment_status === "PAID") {
          va.paid_count++;
          va.paid_mad += amt;
        } else if (inv.payment_status === "UNPAID") {
          va.unpaid_count++;
          va.unpaid_mad += amt;
        }
        vehicleAggMap.set(vKey, va);
      }

      // Monthly timeline bucket (YYYY-MM)
      const invDt = new Date(inv.invoice_date);
      if (!Number.isNaN(invDt.getTime())) {
        const ym = `${invDt.getUTCFullYear()}-${String(invDt.getUTCMonth() + 1).padStart(2, "0")}`;
        const label = invDt.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
        const bucket = monthlyMap.get(ym) || {
          month: ym,
          label,
          total_mad: 0,
          paid_mad: 0,
          unpaid_mad: 0,
          count: 0,
          uploaders: new Set<string>(),
        };
        bucket.total_mad += amt;
        bucket.count++;
        if (inv.payment_status === "PAID") bucket.paid_mad += amt;
        else if (inv.payment_status === "UNPAID") bucket.unpaid_mad += amt;
        if (inv.uploaded_by) bucket.uploaders.add(inv.uploaded_by);
        monthlyMap.set(ym, bucket);
      }
    }

    const by_category = Array.from(categoryTotals.values())
      .map((c) => ({
        ...c,
        total_mad: Math.round(c.total_mad * 100) / 100,
        paid_mad: Math.round(c.paid_mad * 100) / 100,
        unpaid_mad: Math.round(c.unpaid_mad * 100) / 100,
        share_pct: total_mad > 0 ? Math.round((c.total_mad / total_mad) * 100) : 0,
      }))
      .sort((a, b) => b.total_mad - a.total_mad || b.count - a.count);

    const monthly_trend = Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6)
      .map((m) => ({
        month: m.month,
        label: m.label,
        total_mad: Math.round(m.total_mad * 100) / 100,
        paid_mad: Math.round(m.paid_mad * 100) / 100,
        unpaid_mad: Math.round(m.unpaid_mad * 100) / 100,
        count: m.count,
        uploaders: Array.from(m.uploaders).slice(0, 6),
      }));

    // Build vehicle summary cards for the Agent Fleet Upload Deck (all 102 active vehicles)
    const by_vehicle_summary = activeVehicles.map((v) => {
      const agg =
        vehicleAggMap.get(v.id) ||
        vehicleAggMap.get(v.plate_number) || {
          invoice_count: 0,
          paid_count: 0,
          unpaid_count: 0,
          total_mad: 0,
          paid_mad: 0,
          unpaid_mad: 0,
        };
      const nonRejectedCount = agg.paid_count + agg.unpaid_count;
      const paid_pct = nonRejectedCount > 0 ? Math.round((agg.paid_count / nonRejectedCount) * 100) : 0;
      return {
        ...v,
        ...agg,
        total_mad: Math.round(agg.total_mad * 100) / 100,
        paid_mad: Math.round(agg.paid_mad * 100) / 100,
        unpaid_mad: Math.round(agg.unpaid_mad * 100) / 100,
        paid_pct,
      };
    });

    // Apply interactive filters for the queue response
    const filteredInvoices = allPeriodInvoices
      .filter((inv) => {
        if (category && category !== "ALL" && inv.category !== category) return false;
        if (paymentStatus && paymentStatus !== "ALL" && inv.payment_status !== paymentStatus) return false;
        if (vehicleId && vehicleId !== "ALL" && inv.vehicle_id !== vehicleId) return false;
        if (plate && !inv.plate_number.toLowerCase().includes(plate.toLowerCase())) return false;
        if (sourceType && sourceType !== "ALL" && inv.source_type !== sourceType) return false;
        if (search) {
          const hay = [
            inv.invoice_number,
            inv.plate_number,
            inv.driver_name || "",
            inv.supplier_name || "",
            inv.description || "",
            inv.uploaded_by || "",
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((inv) => {
        const isBc = isBonDeCommandeInvoice(inv);
        const effectiveHasFile = Boolean(inv.has_file) || isBc;
        return {
          ...inv,
          has_file: effectiveHasFile,
          file_name: inv.file_name || (isBc ? getBonDeCommandeFileName(inv.invoice_number) : null),
          file_type: inv.file_type || (isBc ? "text/html" : null),
          file_url: effectiveHasFile ? `/api/invoices/${inv.id}/file` : null,
          is_bon_de_commande: isBc,
        };
      });

    return NextResponse.json({
      invoices: filteredInvoices,
      by_vehicle_summary,
      dashboard: {
        total_count: allPeriodInvoices.length,
        paid_count,
        unpaid_count,
        rejected_count,
        overdue_count,
        total_mad: Math.round(total_mad * 100) / 100,
        paid_mad: Math.round(paid_mad * 100) / 100,
        unpaid_mad: Math.round(unpaid_mad * 100) / 100,
        overdue_mad: Math.round(overdue_mad * 100) / 100,
        avg_validation_days:
          validationDaysCount > 0 ? Math.round((validationDaysSum / validationDaysCount) * 10) / 10 : 0,
        by_category,
        monthly_trend,
      },
    });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("GET /api/invoices error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de la récupération des factures" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(INVOICE_ALLOWED_ROLES);
    const body = await request.json();

    const {
      vehicle_id,
      plate_number,
      category,
      supplier_name,
      description,
      invoice_number,
      amount_mad,
      invoice_date,
      due_date,
      payment_status,
      payment_method,
      file_data,
      file_name,
      file_type,
      file_size,
    } = body;

    if (!category) {
      return NextResponse.json({ error: "Type de facturation requis" }, { status: 400 });
    }

    // Resolve target vehicle cleanly (omit heavy documents column)
    let vehicle = null;
    if (vehicle_id) {
      vehicle = await prisma.vehicle.findUnique({
        where: { id: String(vehicle_id) },
        select: { id: true, plate_number: true, assigned_driver_name: true, make_model: true },
      });
    } else if (plate_number) {
      const cleanPlate = String(plate_number).toUpperCase().replace(/\s+/g, "");
      vehicle = await prisma.vehicle.findUnique({
        where: { plate_number: cleanPlate },
        select: { id: true, plate_number: true, assigned_driver_name: true, make_model: true },
      });
    }

    if (!vehicle) {
      return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
    }

    if (file_data && typeof file_data === "string" && file_data.length > MAX_ATTACHMENT_BYTES * 1.4) {
      return NextResponse.json(
        { error: "Fichier trop volumineux (max 8 Mo recommandé)." },
        { status: 413 }
      );
    }

    const parsedAmount =
      typeof amount_mad === "number" ? amount_mad : parseFloat(String(amount_mad ?? "0"));
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) {
      return NextResponse.json({ error: "Le montant MAD doit être positif ou nul." }, { status: 400 });
    }

    const canonicalCategory = [
      "ASSURANCE",
      "REPARATION",
      "LAVAGE",
      "VIDANGE",
      "PNEUS",
      "FOURRIERE_POLICE",
      "REMORQUAGE",
      "ADMINISTRATIF",
      "AUTRE",
    ].includes(String(category).toUpperCase())
      ? String(category).toUpperCase()
      : mapExpenseCategoryToInvoiceCategory(category);

    const parsedDate = invoice_date ? new Date(invoice_date) : new Date();
    const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const safeDueDate = due_date && !Number.isNaN(new Date(due_date).getTime()) ? new Date(due_date) : null;

    // Only Finance / Direction can create directly in PAID status
    const canValidate = isInvoiceValidator(session.user.role);
    const requestedPaid = canValidate && payment_status === "PAID";
    const hasAttachment = Boolean(file_data && typeof file_data === "string");
    const actorName = session.user.name || session.user.email || "Agent GoCab";

    const created = await prisma.invoice.create({
      data: {
        invoice_number:
          invoice_number && String(invoice_number).trim()
            ? String(invoice_number).trim().toUpperCase()
            : generateInvoiceNumber(safeDate),
        vehicle_id: vehicle.id,
        plate_number: vehicle.plate_number,
        driver_name: vehicle.assigned_driver_name || null,
        category: canonicalCategory,
        supplier_name: supplier_name ? String(supplier_name).trim() : null,
        description: description ? String(description).trim() : null,
        amount_mad: Math.round(parsedAmount * 100) / 100,
        invoice_date: safeDate,
        due_date: safeDueDate,
        payment_status: requestedPaid ? "PAID" : "UNPAID",
        payment_method: requestedPaid ? payment_method || "VIREMENT" : payment_method || null,
        paid_at: requestedPaid ? new Date() : null,
        validated_by: requestedPaid ? actorName : null,
        validated_at: requestedPaid ? new Date() : null,
        uploaded_by: actorName,
        uploaded_by_role: session.user.role,
        file_name: hasAttachment ? String(file_name || "facture") : null,
        file_type: hasAttachment ? String(file_type || "application/pdf") : null,
        file_size: hasAttachment ? (typeof file_size === "number" ? file_size : null) : null,
        has_file: hasAttachment,
        source_type: "MANUAL_UPLOAD",
      },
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

    if (hasAttachment) {
      await prisma.invoiceAttachment.create({
        data: {
          invoice_id: created.id,
          file_data: String(file_data),
        },
      });
    }

    await logAudit({
      userId: session.user.email || actorName,
      action: "CREATE",
      entityType: "Invoice",
      entityId: created.id,
      changes: {
        invoice_number: created.invoice_number,
        plate_number: created.plate_number,
        category: created.category,
        amount_mad: created.amount_mad,
        payment_status: created.payment_status,
        has_file: created.has_file,
      },
    });

    await touchSyncState("collections");
    await flushDatabaseSync().catch(() => {});

    return NextResponse.json({
      success: true,
      invoice: {
        ...created,
        file_url: created.has_file ? `/api/invoices/${created.id}/file` : null,
      },
    });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("POST /api/invoices error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de l'enregistrement de la facture" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireAuth(INVOICE_ALLOWED_ROLES);
    if (!isInvoiceValidator(session.user.role)) {
      return NextResponse.json(
        { error: "Validation réservée à la Direction ou à l'équipe Finance (ADMIN / OPS_MANAGER / FINANCE_OFFICER)." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const rawIds = Array.isArray(body?.ids) ? body.ids : [];
    const uniqueIds = Array.from(
      new Set(rawIds.map((id: unknown) => String(id || "").trim()).filter(Boolean))
    ).slice(0, 200) as string[];

    if (uniqueIds.length === 0) {
      return NextResponse.json({ error: "Aucune facture sélectionnée" }, { status: 400 });
    }

    const nextStatus = String(body?.payment_status || "PAID").toUpperCase();
    if (!["PAID", "UNPAID"].includes(nextStatus)) {
      return NextResponse.json({ error: "Statut de paiement invalide" }, { status: 400 });
    }

    const paymentMethod = body?.payment_method ? String(body.payment_method).trim() : "VIREMENT";
    const actorName = session.user.name || session.user.email || "Finance GoCab";
    const now = new Date();

    const matched = await prisma.invoice.findMany({
      where: {
        id: { in: uniqueIds },
        is_archived: false,
      },
      select: { id: true, amount_mad: true },
    });

    if (matched.length === 0) {
      return NextResponse.json({ error: "Factures introuvables" }, { status: 404 });
    }

    const matchedIds = matched.map((m) => m.id);
    const totalMad = matched.reduce((sum, m) => sum + (Number(m.amount_mad) || 0), 0);

    await prisma.invoice.updateMany({
      where: { id: { in: matchedIds } },
      data:
        nextStatus === "PAID"
          ? {
              payment_status: "PAID",
              validated_by: actorName,
              validated_at: now,
              paid_at: now,
              payment_method: paymentMethod,
              rejection_reason: null,
            }
          : {
              payment_status: "UNPAID",
              validated_by: null,
              validated_at: null,
              paid_at: null,
              rejection_reason: null,
            },
    });

    await logAudit({
      userId: session.user.email || actorName,
      action: "UPDATE",
      entityType: "Invoice",
      entityId: matchedIds.slice(0, 10).join(","),
      changes: {
        bulk: true,
        count: matched.length,
        total_mad: Math.round(totalMad * 100) / 100,
        payment_status: nextStatus,
        payment_method: paymentMethod,
      },
    });

    await touchSyncState("collections");
    await flushDatabaseSync().catch(() => {});

    return NextResponse.json({
      success: true,
      updated_count: matched.length,
      total_mad: Math.round(totalMad * 100) / 100,
      payment_status: nextStatus,
      payment_method: paymentMethod,
    });
  } catch (error: any) {
    if (error instanceof AuthError) return handleAuthError(error);
    console.error("PATCH /api/invoices error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de la validation groupée" },
      { status: 500 }
    );
  }
}
