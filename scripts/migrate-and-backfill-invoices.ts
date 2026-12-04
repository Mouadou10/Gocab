import { prisma, flushDatabaseSync } from "../src/lib/prisma";
import { syncExternalFactureToInvoice } from "../src/lib/invoices";
import { touchSyncState } from "../src/lib/sync";

async function ensureInvoiceTables() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS "Invoice" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "invoice_number" TEXT NOT NULL,
      "vehicle_id" TEXT,
      "plate_number" TEXT NOT NULL,
      "driver_name" TEXT,
      "category" TEXT NOT NULL,
      "supplier_name" TEXT,
      "description" TEXT,
      "amount_mad" REAL NOT NULL DEFAULT 0.0,
      "invoice_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "due_date" DATETIME,
      "payment_status" TEXT NOT NULL DEFAULT 'UNPAID',
      "payment_method" TEXT,
      "paid_at" DATETIME,
      "validated_by" TEXT,
      "validated_at" DATETIME,
      "rejection_reason" TEXT,
      "uploaded_by" TEXT,
      "uploaded_by_role" TEXT,
      "file_name" TEXT,
      "file_type" TEXT,
      "file_size" INTEGER,
      "has_file" BOOLEAN NOT NULL DEFAULT false,
      "source_type" TEXT NOT NULL DEFAULT 'MANUAL_UPLOAD',
      "source_id" TEXT,
      "source_doc_id" TEXT,
      "is_archived" BOOLEAN NOT NULL DEFAULT false,
      "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Invoice_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "Vehicle" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS "InvoiceAttachment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "invoice_id" TEXT NOT NULL,
      "file_data" TEXT NOT NULL,
      "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "InvoiceAttachment_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "Invoice" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "InvoiceAttachment_invoice_id_key" ON "InvoiceAttachment"("invoice_id")`,
    `CREATE INDEX IF NOT EXISTS "Invoice_vehicle_id_invoice_date_idx" ON "Invoice"("vehicle_id", "invoice_date")`,
    `CREATE INDEX IF NOT EXISTS "Invoice_plate_number_idx" ON "Invoice"("plate_number")`,
    `CREATE INDEX IF NOT EXISTS "Invoice_category_payment_status_idx" ON "Invoice"("category", "payment_status")`,
    `CREATE INDEX IF NOT EXISTS "Invoice_payment_status_invoice_date_idx" ON "Invoice"("payment_status", "invoice_date")`,
    `CREATE INDEX IF NOT EXISTS "Invoice_source_type_source_id_idx" ON "Invoice"("source_type", "source_id")`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }
}

async function main() {
  console.log("1. Creating Invoice & InvoiceAttachment tables/indexes in Turso...");
  await ensureInvoiceTables();

  const existingKeys = new Set<string>();
  const existing = await prisma.invoice.findMany({
    select: { source_type: true, source_id: true, source_doc_id: true },
  });
  for (const row of existing) {
    existingKeys.add(`${row.source_type}::${row.source_id || ""}::${row.source_doc_id || ""}`);
  }

  let expenseImported = 0;
  let claimDocsImported = 0;
  let vehicleDocsImported = 0;

  // 1. Backfill VehicleExpense
  const expenses = await prisma.vehicleExpense.findMany({
    where: { is_archived: false },
    include: {
      vehicle: { select: { assigned_driver_name: true } },
    },
  });

  for (const exp of expenses) {
    const key = `VEHICLE_EXPENSE::${exp.id}::`;
    if (existingKeys.has(key)) continue;

    const isPaid = exp.status === "PAID" || exp.status === "REIMBURSED";
    await syncExternalFactureToInvoice({
      sourceType: "VEHICLE_EXPENSE",
      sourceId: exp.id,
      vehicleId: exp.vehicle_id,
      plateNumber: exp.plate_number,
      driverName: exp.vehicle?.assigned_driver_name || null,
      category: exp.category,
      supplierName: exp.description ? exp.description.slice(0, 80) : null,
      description: exp.description || `Frais véhicule (${exp.category})`,
      invoiceNumber: exp.invoice_number,
      amountMad: exp.amount_mad || 0,
      invoiceDate: exp.paid_at || exp.created_at,
      paymentStatus: isPaid ? "PAID" : "UNPAID",
      paymentMethod:
        exp.paid_by === "INSURANCE" ? "ASSURANCE" : exp.paid_by === "COMPANY" ? "ESPECES" : "VIREMENT",
      paidAt: isPaid ? exp.paid_at || exp.created_at : null,
      validatedBy: isPaid ? exp.recorded_by || "Historique Flotte" : null,
      uploadedBy: exp.recorded_by || "Historique Flotte",
      hasFile: false,
    });
    existingKeys.add(key);
    expenseImported++;
  }

  // 2. Backfill AccidentClaim FACTURE & DEVIS documents (zero-blob SQLite json_each query)
  const claimDocs = (await prisma.$queryRawUnsafe(`
    SELECT
      c.id AS claim_id,
      c.vehicle_id AS vehicle_id,
      v.plate_number AS plate_number,
      c.driver_name AS driver_name,
      c.comments AS comments,
      json_extract(j.value, '$.id') AS doc_id,
      json_extract(j.value, '$.name') AS doc_name,
      json_extract(j.value, '$.fileType') AS file_type,
      json_extract(j.value, '$.size') AS file_size,
      json_extract(j.value, '$.author') AS author,
      json_extract(j.value, '$.created_at') AS doc_created_at,
      json_extract(j.value, '$.category') AS doc_category
    FROM AccidentClaim c
    JOIN Vehicle v ON v.id = c.vehicle_id
    JOIN json_each(c.documents) j
    WHERE c.documents IS NOT NULL
      AND c.documents != '[]'
      AND json_extract(j.value, '$.category') IN ('FACTURE', 'DEVIS')
  `)) as any[];

  for (const row of claimDocs) {
    const docId = String(row.doc_id || row.doc_name || "");
    const key = `ACCIDENT_CLAIM::${row.claim_id}::${docId}`;
    if (existingKeys.has(key)) continue;

    let garageName: string | null = null;
    try {
      const comments = row.comments ? JSON.parse(String(row.comments)) : [];
      const meta = Array.isArray(comments)
        ? comments.find((c: any) => c.id === "INSURANCE_DOSSIER_META")
        : null;
      if (meta?.garage_name) garageName = String(meta.garage_name);
    } catch {}

    const docCat = String(row.doc_category || "FACTURE").toUpperCase();
    await syncExternalFactureToInvoice({
      sourceType: "ACCIDENT_CLAIM",
      sourceId: String(row.claim_id),
      sourceDocId: docId,
      vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
      plateNumber: String(row.plate_number || "INCONNU"),
      driverName: row.driver_name ? String(row.driver_name) : null,
      category: docCat === "DEVIS" ? "REPARATION" : "ASSURANCE",
      supplierName: garageName,
      description: `${docCat === "DEVIS" ? "Devis" : "Facture sinistre"}: ${row.doc_name || "Document"}`,
      amountMad: 0,
      invoiceDate: row.doc_created_at ? String(row.doc_created_at) : new Date(),
      paymentStatus: "UNPAID",
      uploadedBy: row.author ? String(row.author) : "Sinistre Assurance",
      fileName: row.doc_name ? String(row.doc_name) : "facture.pdf",
      fileType: row.file_type ? String(row.file_type) : "application/pdf",
      fileSize: typeof row.file_size === "number" ? row.file_size : Number(row.file_size) || null,
      hasFile: true,
    });
    existingKeys.add(key);
    claimDocsImported++;
  }

  // 3. Backfill Vehicle REPARATION documents (zero-blob SQLite json_each query)
  const vehDocs = (await prisma.$queryRawUnsafe(`
    SELECT
      v.id AS vehicle_id,
      v.plate_number AS plate_number,
      v.assigned_driver_name AS driver_name,
      json_extract(j.value, '$.id') AS doc_id,
      json_extract(j.value, '$.name') AS doc_name,
      json_extract(j.value, '$.fileType') AS file_type,
      json_extract(j.value, '$.size') AS file_size,
      json_extract(j.value, '$.author') AS author,
      json_extract(j.value, '$.created_at') AS doc_created_at,
      json_extract(j.value, '$.category') AS doc_category
    FROM Vehicle v
    JOIN json_each(v.documents) j
    WHERE v.is_archived = 0
      AND v.documents IS NOT NULL
      AND v.documents != '[]'
      AND json_extract(j.value, '$.category') = 'REPARATION'
  `)) as any[];

  for (const row of vehDocs) {
    const docId = String(row.doc_id || row.doc_name || "");
    const key = `VEHICLE_DOC::${row.vehicle_id}::${docId}`;
    if (existingKeys.has(key)) continue;

    await syncExternalFactureToInvoice({
      sourceType: "VEHICLE_DOC",
      sourceId: String(row.vehicle_id),
      sourceDocId: docId,
      vehicleId: String(row.vehicle_id),
      plateNumber: String(row.plate_number || "INCONNU"),
      driverName: row.driver_name ? String(row.driver_name) : null,
      category: "REPARATION",
      description: `Facture réparation véhicule: ${row.doc_name || "Document"}`,
      amountMad: 0,
      invoiceDate: row.doc_created_at ? String(row.doc_created_at) : new Date(),
      paymentStatus: "UNPAID",
      uploadedBy: row.author ? String(row.author) : "Flotte GoCab",
      fileName: row.doc_name ? String(row.doc_name) : "reparation.pdf",
      fileType: row.file_type ? String(row.file_type) : "application/pdf",
      fileSize: typeof row.file_size === "number" ? row.file_size : Number(row.file_size) || null,
      hasFile: true,
    });
    existingKeys.add(key);
    vehicleDocsImported++;
  }

  await touchSyncState("collections");
  await flushDatabaseSync().catch(() => {});

  const totalInvoices = await prisma.invoice.count({ where: { is_archived: false } });
  console.log("BACKFILL SUMMARY:", {
    expenseImported,
    claimDocsImported,
    vehicleDocsImported,
    totalInvoices,
  });
}

main()
  .catch((err) => {
    console.error("Migration/Backfill failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
