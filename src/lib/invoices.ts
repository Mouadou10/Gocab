import { prisma } from "@/lib/prisma";
import {
  generateInvoiceNumber,
  mapExpenseCategoryToInvoiceCategory,
  type InvoiceCategoryKey,
  type InvoicePaymentStatus,
  type InvoiceSourceType,
} from "@/lib/invoice-constants";

export * from "@/lib/invoice-constants";

export interface SyncExternalFactureInput {
  sourceType: InvoiceSourceType;
  sourceId: string;
  sourceDocId?: string | null;
  vehicleId?: string | null;
  plateNumber: string;
  driverName?: string | null;
  category?: InvoiceCategoryKey | string;
  supplierName?: string | null;
  description?: string | null;
  invoiceNumber?: string | null;
  amountMad?: number | null;
  invoiceDate?: Date | string | null;
  paymentStatus?: InvoicePaymentStatus;
  paymentMethod?: string | null;
  paidAt?: Date | string | null;
  validatedBy?: string | null;
  uploadedBy?: string | null;
  uploadedByRole?: string | null;
  fileName?: string | null;
  fileType?: string | null;
  fileSize?: number | null;
  hasFile?: boolean;
  updateIfExists?: boolean;
}

/**
 * Idempotently syncs a facture/expense/document from Accidents, Vehicle Docs,
 * or VehicleExpense into the centralized Invoice ledger.
 * Safe to invoke inside non-blocking `.catch()` hooks.
 */
export async function syncExternalFactureToInvoice(input: SyncExternalFactureInput) {
  const where: any = {
    source_type: input.sourceType,
    source_id: input.sourceId,
  };
  if (input.sourceDocId) {
    where.source_doc_id = input.sourceDocId;
  }

  const existing = await prisma.invoice.findFirst({
    where,
    select: {
      id: true,
      has_file: true,
      file_name: true,
      file_type: true,
      attachment: { select: { id: true } },
    },
  });

  if (existing) {
    if (input.updateIfExists) {
      const hasManualScan = Boolean(existing.attachment?.id);
      return prisma.invoice.update({
        where: { id: existing.id },
        data: {
          ...(input.amountMad !== undefined && input.amountMad !== null
            ? { amount_mad: Math.max(0, Number(input.amountMad) || 0) }
            : {}),
          ...(input.supplierName !== undefined ? { supplier_name: input.supplierName || null } : {}),
          ...(input.description !== undefined ? { description: input.description || null } : {}),
          ...(input.invoiceNumber ? { invoice_number: input.invoiceNumber.trim() } : {}),
          ...(!hasManualScan && input.hasFile
            ? {
                has_file: true,
                file_name: input.fileName || existing.file_name || null,
                file_type: input.fileType || existing.file_type || null,
              }
            : {}),
        },
        select: { id: true, invoice_number: true },
      });
    }
    return existing;
  }

  const invDate = input.invoiceDate ? new Date(input.invoiceDate) : new Date();
  const safeDate = Number.isNaN(invDate.getTime()) ? new Date() : invDate;

  const resolvedCategory: InvoiceCategoryKey = (
    [
      "ASSURANCE",
      "REPARATION",
      "LAVAGE",
      "VIDANGE",
      "PNEUS",
      "FOURRIERE_POLICE",
      "REMORQUAGE",
      "ADMINISTRATIF",
      "AUTRE",
    ].includes(String(input.category || "").toUpperCase())
      ? String(input.category).toUpperCase()
      : mapExpenseCategoryToInvoiceCategory(input.category)
  ) as InvoiceCategoryKey;

  const payStatus: InvoicePaymentStatus = input.paymentStatus || "UNPAID";

  return prisma.invoice.create({
    data: {
      invoice_number:
        (input.invoiceNumber && input.invoiceNumber.trim()) ||
        generateInvoiceNumber(safeDate),
      vehicle_id: input.vehicleId || null,
      plate_number: input.plateNumber || "INCONNU",
      driver_name: input.driverName || null,
      category: resolvedCategory,
      supplier_name: input.supplierName || null,
      description: input.description || null,
      amount_mad: Math.max(0, Number(input.amountMad) || 0),
      invoice_date: safeDate,
      payment_status: payStatus,
      payment_method: input.paymentMethod || null,
      paid_at:
        payStatus === "PAID"
          ? input.paidAt
            ? new Date(input.paidAt)
            : safeDate
          : null,
      validated_by: payStatus === "PAID" ? input.validatedBy || "Auto-Sync CRM" : null,
      validated_at: payStatus === "PAID" ? safeDate : null,
      uploaded_by: input.uploadedBy || "CRM Auto-Sync",
      uploaded_by_role: input.uploadedByRole || null,
      file_name: input.fileName || null,
      file_type: input.fileType || null,
      file_size: input.fileSize ?? null,
      has_file: Boolean(input.hasFile),
      source_type: input.sourceType,
      source_id: input.sourceId,
      source_doc_id: input.sourceDocId || null,
    },
    select: { id: true, invoice_number: true },
  });
}
