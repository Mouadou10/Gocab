import { prisma } from "../src/lib/prisma";
import {
  isBonDeCommandeInvoice,
  getBonDeCommandeFileName,
  resolveBonDeCommandeForInvoice,
} from "../src/lib/bonDeCommandeResolver";
import { generateBonDeCommandePrintHtml } from "../src/lib/bonDeCommandeCatalog";

async function main() {
  const candidates = await prisma.invoice.findMany({
    where: {
      is_archived: false,
      has_file: false,
    },
    select: {
      id: true,
      invoice_number: true,
      vehicle_id: true,
      plate_number: true,
      amount_mad: true,
      invoice_date: true,
      supplier_name: true,
      description: true,
      source_type: true,
      source_id: true,
    },
  });

  const bcInvoices = candidates.filter((inv) => isBonDeCommandeInvoice(inv));
  let updatedCount = 0;

  for (const inv of bcInvoices) {
    await prisma.invoice.update({
      where: { id: inv.id },
      data: {
        has_file: true,
        file_name: getBonDeCommandeFileName(inv.invoice_number),
        file_type: "text/html",
      },
    });
    updatedCount++;
  }

  console.log(
    JSON.stringify({
      candidates_checked: candidates.length,
      bc_invoices_backfilled: updatedCount,
    })
  );

  // Verify resolving #2026/38 (exact agent ticket BC) and 2026/113 (legacy reconstructed BC)
  for (const targetNum of ["2026/38", "2026/113"]) {
    const sample = await prisma.invoice.findFirst({
      where: { is_archived: false, invoice_number: targetNum },
    });
    if (!sample) {
      throw new Error(`Sample invoice ${targetNum} not found in DB`);
    }
    const bcData = await resolveBonDeCommandeForInvoice(sample);
    if (!bcData) {
      throw new Error(`Failed to resolve Bon de Commande for ${targetNum}`);
    }
    const html = generateBonDeCommandePrintHtml(bcData);
    if (!html.includes("BON DE COMMANDE") || !html.includes(targetNum)) {
      throw new Error(`Generated HTML invalid for ${targetNum}`);
    }
    console.log(
      `VERIFIED ${targetNum}:`,
      JSON.stringify({
        bc_number: bcData.bc_number,
        plate: bcData.vehicle_plate,
        supplier: bcData.supplier_name,
        total_ttc: bcData.total_ttc,
        validator: bcData.validator_name,
        itemsCount: bcData.items.length,
        htmlBytes: html.length,
      })
    );
  }
}

main()
  .catch((err) => {
    console.error("Backfill error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
