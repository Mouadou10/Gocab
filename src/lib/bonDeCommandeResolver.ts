import { prisma } from "@/lib/prisma";
import {
  calculateBonDeCommandeTotals,
  type BonDeCommandeData,
  type BonDeCommandeItem,
} from "@/lib/bonDeCommandeCatalog";

export interface InvoiceBonDeCommandeRef {
  id: string;
  invoice_number: string;
  vehicle_id?: string | null;
  plate_number: string;
  amount_mad: number;
  invoice_date: Date | string;
  supplier_name?: string | null;
  description?: string | null;
  source_type?: string | null;
  source_id?: string | null;
}

/**
 * Identifies invoices linked to a Bon de Commande (agent-generated PO from tickets or fleet drawer).
 */
export function isBonDeCommandeInvoice(inv: {
  source_type?: string | null;
  invoice_number?: string | null;
  description?: string | null;
  supplier_name?: string | null;
}): boolean {
  if (!inv) return false;
  if (inv.source_type === "VEHICLE_EXPENSE") return true;
  if ((inv.description || "").includes("[Bon de Commande")) return true;
  if ((inv.supplier_name || "").includes("[Bon de Commande")) return true;
  return /^(202\d\/\d+|BC-TICK-)/i.test((inv.invoice_number || "").trim());
}

/**
 * Returns the standardized display filename for a Bon de Commande invoice attachment.
 */
export function getBonDeCommandeFileName(invoiceNumber: string): string {
  const num = (invoiceNumber || "").trim();
  return num ? `Bon de Commande N° ${num}` : "Bon de Commande";
}

function formatDateDDMMYYYY(dateInput: Date | string | null | undefined): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Resolves the official Bon de Commande data for an Invoice:
 * 1. Exact agent-created `bon_de_commande` JSON stored on matching MaintenanceTicket.
 * 2. Faithful reconstruction from expense/description + Vehicle metadata when legacy ticket notes were overwritten.
 */
export async function resolveBonDeCommandeForInvoice(
  invoice: InvoiceBonDeCommandeRef
): Promise<BonDeCommandeData | null> {
  const invNum = (invoice.invoice_number || "").trim();
  const invNumLower = invNum.toLowerCase();
  const isBcTickRef = invNum.toUpperCase().startsWith("BC-TICK-");
  const tickIdPrefix = isBcTickRef ? invNum.slice(8).toLowerCase() : "";

  const orConditions: any[] = [];
  if (invoice.vehicle_id) orConditions.push({ vehicle_id: invoice.vehicle_id });
  if (invoice.plate_number) orConditions.push({ plate_number: invoice.plate_number });
  if (tickIdPrefix) orConditions.push({ id: { startsWith: tickIdPrefix } });

  const candidateTickets =
    orConditions.length > 0
      ? await prisma.maintenanceTicket.findMany({
          where: { OR: orConditions },
          select: {
            id: true,
            vehicle_id: true,
            plate_number: true,
            description: true,
            garage_name: true,
            repair_cost: true,
            resolution_notes: true,
            created_at: true,
          },
          orderBy: { created_at: "desc" },
        })
      : [];

  let exactBc: BonDeCommandeData | null = null;
  let tickPrefixBc: BonDeCommandeData | null = null;
  let bestVehAmtBc: { bc: BonDeCommandeData; diffMs: number } | null = null;
  let matchingLegacyTicket: (typeof candidateTickets)[0] | undefined;

  const invDateMs = new Date(invoice.invoice_date).getTime();

  for (const t of candidateTickets) {
    if (
      !matchingLegacyTicket &&
      ((tickIdPrefix && t.id.toLowerCase().startsWith(tickIdPrefix)) ||
        (invNum && (t.description || "").includes(invNum)))
    ) {
      matchingLegacyTicket = t;
    }

    if (!t.resolution_notes) continue;
    let parsedBc: BonDeCommandeData | null = null;
    try {
      const parsed = JSON.parse(t.resolution_notes);
      if (parsed && parsed.bon_de_commande && typeof parsed.bon_de_commande === "object") {
        parsedBc = parsed.bon_de_commande as BonDeCommandeData;
      }
    } catch {
      continue;
    }
    if (!parsedBc) continue;

    const bcNumLower = String(parsedBc.bc_number || "").trim().toLowerCase();
    if (invNumLower && bcNumLower && bcNumLower === invNumLower) {
      exactBc = parsedBc;
      break;
    }

    if (tickIdPrefix && t.id.toLowerCase().startsWith(tickIdPrefix)) {
      tickPrefixBc = parsedBc;
    }

    const sameVehicle =
      (invoice.vehicle_id && t.vehicle_id === invoice.vehicle_id) ||
      (invoice.plate_number &&
        String(t.plate_number || "").toUpperCase() === invoice.plate_number.toUpperCase());

    if (
      sameVehicle &&
      Math.round(Number(parsedBc.total_ttc || 0)) === Math.round(Number(invoice.amount_mad || 0))
    ) {
      const tMs = new Date(t.created_at).getTime();
      const diffMs = Number.isNaN(invDateMs) ? 0 : Math.abs(tMs - invDateMs);
      if (!bestVehAmtBc || diffMs < bestVehAmtBc.diffMs) {
        bestVehAmtBc = { bc: parsedBc, diffMs };
      }
    }
  }

  const matchedAgentBc = exactBc || tickPrefixBc || bestVehAmtBc?.bc || null;
  if (matchedAgentBc) {
    const items = Array.isArray(matchedAgentBc.items) ? matchedAgentBc.items : [];
    const totals = calculateBonDeCommandeTotals(items);
    return {
      ...matchedAgentBc,
      bc_number: (matchedAgentBc.bc_number || "").trim() || invNum,
      date: matchedAgentBc.date || formatDateDDMMYYYY(invoice.invoice_date),
      vehicle_plate: (matchedAgentBc.vehicle_plate || "").trim() || invoice.plate_number,
      total_ht: matchedAgentBc.total_ht || totals.total_ht,
      tva_rate: matchedAgentBc.tva_rate || 20,
      tva_amount: matchedAgentBc.tva_amount ?? totals.tva_amount,
      total_ttc: matchedAgentBc.total_ttc || invoice.amount_mad || totals.total_ttc,
      validated: matchedAgentBc.validated ?? true,
    };
  }

  // Priority 2: Reconstruction for legacy BCs whose ticket resolution_notes was overwritten
  if (!isBonDeCommandeInvoice(invoice)) {
    return null;
  }

  const vehicle = invoice.vehicle_id
    ? await prisma.vehicle.findUnique({
        where: { id: invoice.vehicle_id },
        select: { plate_number: true, make_model: true, vin: true, current_mileage: true },
      })
    : await prisma.vehicle.findFirst({
        where: { plate_number: invoice.plate_number },
        select: { plate_number: true, make_model: true, vin: true, current_mileage: true },
      });

  const rawText = (invoice.description || invoice.supplier_name || "").trim();
  const stripped = rawText.replace(/^\[Bon de Commande[^\]]*\]\s*/i, "").trim();

  let itemsText = stripped;
  let supplierText = "";

  const fournisseurIdx = stripped.search(/·\s*Fournisseur\s*:/i);
  if (fournisseurIdx !== -1) {
    itemsText = stripped.slice(0, fournisseurIdx).trim();
    supplierText = stripped
      .slice(fournisseurIdx)
      .replace(/^·\s*Fournisseur\s*:\s*/i, "")
      .trim();
  } else {
    const totalIdx = stripped.search(/·\s*Total\s*:/i);
    if (totalIdx !== -1) {
      itemsText = stripped.slice(0, totalIdx).trim();
    }
  }

  const supplierName =
    supplierText ||
    matchingLegacyTicket?.garage_name ||
    (!String(invoice.supplier_name || "").includes("[Bon de Commande") ? invoice.supplier_name : "") ||
    "Hard Auto Services";

  const totalTtc = Math.round((Number(invoice.amount_mad) || 0) * 100) / 100;
  const segments = itemsText
    .split(/,\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let items: BonDeCommandeItem[] = [];
  if (segments.length <= 1) {
    const seg = segments[0] || itemsText || "Prestation / Maintenance Flotte";
    const qtyMatch = seg.match(/\((?:x)?(\d+)\)\s*$/i);
    const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;
    const cleanDesignation = qtyMatch ? seg.slice(0, qtyMatch.index).trim() : seg;
    items = [
      {
        id: "item_1",
        designation: cleanDesignation || seg,
        quantity: qty,
        unit_price_ttc: Math.round((totalTtc / qty) * 100) / 100,
        total_ttc: totalTtc,
        is_custom: true,
      },
    ];
  } else {
    // Keep exact multi-line total fidelity without showing synthetic 0 MAD rows
    items = [
      {
        id: "item_1",
        designation: itemsText,
        quantity: 1,
        unit_price_ttc: totalTtc,
        total_ttc: totalTtc,
        is_custom: true,
      },
    ];
  }

  const formattedDate = formatDateDDMMYYYY(invoice.invoice_date);
  const totals = calculateBonDeCommandeTotals(items);

  return {
    bc_number: invNum,
    date: formattedDate,
    issuer_name: "GoCab Rent",
    issuer_address: "84 Rue Ibnou Mounir, Centre Andalucia",
    issuer_city: "Maarif – Casablanca",
    issuer_legal: "RC : 707687 / Patente : 35707832 / IF : 70997186",
    issuer_phone: "0662 70 91 79",
    supplier_name: supplierName || "Hard Auto Services",
    vehicle_make_model: vehicle?.make_model || "—",
    vehicle_plate: vehicle?.plate_number || invoice.plate_number,
    vehicle_mileage: vehicle?.current_mileage ? `${vehicle.current_mileage.toLocaleString("fr-FR")} Km` : "—",
    vehicle_vin: vehicle?.vin || "—",
    items,
    total_ht: totals.total_ht,
    tva_rate: totals.tva_rate,
    tva_amount: totals.tva_amount,
    total_ttc: totalTtc,
    execution_delay: formattedDate,
    observations: "N/A",
    validator_name: "Mouad Koudia",
    validator_role: "Gérant",
    validated: true,
    validated_at: new Date(invoice.invoice_date).toISOString(),
  };
}
