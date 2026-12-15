/**
 * Partner Commission Service — Third-Party Referrer Program (Apporteurs d'Affaires)
 *
 * Implements business logic for external business referrers (e.g. Zakaria):
 * - Partners introduce driver candidates wanting to take a car or deposit a preorder.
 * - Commission Rule: 150 MAD per driver confirmed to:
 *     1. Take a vehicle (VEHICLE_ASSIGNMENT / Assign vehicle / Accept offer)
 *     2. OR Deposit a preorder (Preorder / preorder_amount > 0)
 * - Real-time calculation reflecting onboarding confirmations immediately.
 */

import { prisma } from "@/lib/prisma";
import { getSyncState } from "@/lib/sync";

export const PARTNER_COMMISSION_RATE_MAD = 150;

const partnerSummaryCache = new Map<string, { data: PartnerSummary; cachedAt: number; syncStamp: string }>();
const PARTNER_CACHE_TTL_MS = 20_000;

export interface PartnerLeadEvaluation {
  id: string;
  name: string;
  phone: string;
  city: string | null;
  createdAt: string;
  updatedAt: string;
  boardColumn: string;
  brandStatus: string | null;
  trainingStatus: string | null;
  preorderAmount: number | null;
  presenceConfirmed: boolean;
  presenceConfirmedAt: string | null;
  reminderDate: string | null;
  notes: string | null;
  isConverted: boolean;
  conversionReason: "VEHICLE_ASSIGNED" | "PREORDER_DEPOSITED" | null;
  commissionMAD: number;
  commissionPaid: boolean;
  commissionPaidAt: string | null;
  status: "VALIDATED" | "PENDING" | "LOST";
  statusLabel: string;
  stageBadgeColor: "emerald" | "amber" | "slate" | "rose" | "blue" | "purple";
  wasExistingInDb?: boolean;
}

export interface PartnerAvailableCar {
  id: string;
  plateNumber: string;
  makeModel: string;
  year: number | null;
  hubCity: string | null;
  status: string;
}

export interface PartnerSummary {
  partnerName: string;
  partnerSlug: string;
  totalLeads: number;
  showedUpLeads: number;
  convertedLeads: number;
  pendingLeads: number;
  lostLeads: number;
  totalCommissionEarnedMAD: number;
  paidLeadsCount: number;
  totalCommissionPaidMAD: number;
  remainingCommissionToPayMAD: number;
  potentialPendingCommissionMAD: number;
  commissionRateMAD: number;
  conversionRatePct: number;
  leads: PartnerLeadEvaluation[];
  availableCarsCount: number;
  availableCars: PartnerAvailableCar[];
}

/**
 * Evaluates whether a lead has satisfied the condition to earn the 150 MAD partner commission.
 */
export function evaluateLeadCommission(lead: {
  id: string;
  raw_name?: string | null;
  sanitized_phone?: string | null;
  city?: string | null;
  created_at?: Date | string | null;
  updated_at?: Date | string | null;
  board_column?: string | null;
  brand_status?: string | null;
  training_status?: string | null;
  preorder_amount?: number | null;
  notes?: string | null;
  presence_confirmed?: boolean | null;
  presence_confirmed_at?: Date | string | null;
  reminder_date?: Date | string | null;
  partner_commission_paid?: boolean | null;
  partner_commission_paid_at?: Date | string | null;
}): PartnerLeadEvaluation {
  const boardCol = (lead.board_column || "NEW_LEADS").trim();
  const brandStat = (lead.brand_status || "").trim();
  const trainStat = (lead.training_status || "").trim();
  const preorderAmt = typeof lead.preorder_amount === "number" ? lead.preorder_amount : 0;

  // 1. Condition A: Person took a car / assigned vehicle
  const takesCar =
    boardCol === "VEHICLE_ASSIGNMENT" ||
    trainStat.toLowerCase() === "assign vehicle" ||
    trainStat.toLowerCase() === "accept offer" ||
    trainStat.toLowerCase() === "car taken";

  // 2. Condition B: Person deposited a preorder
  const depositsPreorder =
    trainStat.toLowerCase() === "preorder" ||
    preorderAmt > 0;

  // Evaluation outcome
  const isConverted = takesCar || depositsPreorder;

  // Presence check (candidate showed up in person)
  const presenceConfirmed = Boolean(
    lead.presence_confirmed ||
      trainStat.toLowerCase() === "attended" ||
      isConverted
  );

  let conversionReason: "VEHICLE_ASSIGNED" | "PREORDER_DEPOSITED" | null = null;
  if (takesCar) {
    conversionReason = "VEHICLE_ASSIGNED";
  } else if (depositsPreorder) {
    conversionReason = "PREORDER_DEPOSITED";
  }

  // Check if lost / dropped out
  const brandStatLower = brandStat.toLowerCase();
  const trainStatLower = trainStat.toLowerCase();

  const isLost =
    !isConverted &&
    (brandStatLower === "not interested" ||
      brandStatLower === "wrong number" ||
      brandStatLower === "no response 2" ||
      brandStatLower === "hors zone" ||
      brandStatLower === "already a client" ||
      trainStatLower === "refused the offer" ||
      trainStatLower === "not attended" ||
      trainStatLower === "attended and not interested");

  let status: "VALIDATED" | "PENDING" | "LOST" = "PENDING";
  let commissionMAD = 0;
  let statusLabel = "⏳ En cours de qualification";
  let stageBadgeColor: PartnerLeadEvaluation["stageBadgeColor"] = "amber";

  if (isConverted) {
    status = "VALIDATED";
    commissionMAD = PARTNER_COMMISSION_RATE_MAD;
    stageBadgeColor = "emerald";
    statusLabel = takesCar
      ? "🚗 Véhicule Assigné (+150 DH Confirmé)"
      : `💵 Précommande Versée (${preorderAmt > 0 ? preorderAmt + " DH" : "Validée"} • +150 DH Confirmé)`;
  } else if (isLost) {
    status = "LOST";
    commissionMAD = 0;
    stageBadgeColor = "rose";
    statusLabel = brandStat ? `❌ Non converti (${brandStat})` : "❌ Non converti";
  } else if (presenceConfirmed) {
    status = "PENDING";
    commissionMAD = 0;
    stageBadgeColor = "purple";
    statusLabel = "👤 Présent au siège (Validation Véhicule / Précommande en cours)";
  } else {
    status = "PENDING";
    commissionMAD = 0;
    stageBadgeColor = "blue";
    if (boardCol === "NEW_LEADS") {
      statusLabel = "✨ Nouveau dossier (En attente appel)";
    } else if (brandStatLower === "training fixed") {
      statusLabel = "📅 Formation fixée (Entretien programmé)";
    } else if (trainStatLower === "scheduled") {
      statusLabel = "📅 Session formation programmée";
    } else if (trainStatLower === "pending") {
      statusLabel = "⏳ Dossier en cours de revue";
    } else if (brandStat) {
      statusLabel = `📞 Suivi (${brandStat})`;
    } else {
      statusLabel = "⏳ En cours de traitement";
    }
  }

  const wasExistingInDb = Boolean(
    lead.notes && (
      lead.notes.includes("Vérif Onboarding: Ce numéro existait déjà") ||
      lead.notes.includes("Déjà en base GoCab") ||
      lead.notes.includes("Ancien prospect GoCab")
    )
  );

  return {
    id: lead.id,
    name: lead.raw_name || "Chauffeur",
    phone: lead.sanitized_phone || "",
    city: lead.city || "Maroc",
    createdAt: lead.created_at ? new Date(lead.created_at).toISOString() : new Date().toISOString(),
    updatedAt: lead.updated_at ? new Date(lead.updated_at).toISOString() : new Date().toISOString(),
    boardColumn: boardCol,
    brandStatus: brandStat || null,
    trainingStatus: trainStat || null,
    preorderAmount: lead.preorder_amount ?? null,
    presenceConfirmed,
    presenceConfirmedAt: lead.presence_confirmed_at ? new Date(lead.presence_confirmed_at).toISOString() : null,
    reminderDate: lead.reminder_date ? new Date(lead.reminder_date).toISOString() : null,
    notes: lead.notes || null,
    isConverted,
    conversionReason,
    commissionMAD,
    commissionPaid: Boolean(lead.partner_commission_paid && isConverted),
    commissionPaidAt:
      lead.partner_commission_paid && isConverted && lead.partner_commission_paid_at
        ? new Date(lead.partner_commission_paid_at).toISOString()
        : null,
    status,
    statusLabel,
    stageBadgeColor,
    wasExistingInDb,
  };
}

/**
 * Fetches all leads brought by a specific partner and computes the complete commission ledger.
 */
export async function getPartnerSummary(
  partnerNameOrSlug: string,
  options?: { includeAvailableCars?: boolean; bypassCache?: boolean }
): Promise<PartnerSummary> {
  const normalized = (partnerNameOrSlug || "zakaria").trim();
  const displayName = normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase();
  const includeAvailableCars = options?.includeAvailableCars !== false;
  const cacheKey = `${normalized.toLowerCase()}:${includeAvailableCars ? "full" : "lite"}`;

  let syncStamp = "";
  try {
    const syncState = await getSyncState();
    syncStamp = `${syncState.leads || ""}:${includeAvailableCars ? syncState.updatedAt || "" : ""}`;
  } catch {
    syncStamp = "";
  }

  if (!options?.bypassCache) {
    const cached = partnerSummaryCache.get(cacheKey);
    if (
      cached &&
      Date.now() - cached.cachedAt < PARTNER_CACHE_TTL_MS &&
      (!syncStamp || cached.syncStamp === syncStamp)
    ) {
      return cached.data;
    }
  }

  // Compact select projection (avoids loading unused columns over remote Turso HTTP)
  const leadsPromise = prisma.lead.findMany({
    where: {
      is_archived: false,
      OR: [
        { referrer_name: { equals: displayName } },
        { referrer_name: { equals: normalized } },
        { campaign_source: { contains: displayName } },
        { campaign_source: { contains: normalized } },
      ],
    },
    select: {
      id: true,
      raw_name: true,
      sanitized_phone: true,
      city: true,
      created_at: true,
      updated_at: true,
      board_column: true,
      brand_status: true,
      training_status: true,
      preorder_amount: true,
      notes: true,
      presence_confirmed: true,
      presence_confirmed_at: true,
      reminder_date: true,
      partner_commission_paid: true,
      partner_commission_paid_at: true,
    },
    orderBy: [
      { created_at: "desc" },
      { updated_at: "desc" },
    ],
  });

  const vehiclesPromise = includeAvailableCars
    ? prisma.vehicle.findMany({
        where: {
          is_archived: false,
          status: { in: ["Available", "Disponible", "disponible", "available"] },
        },
        orderBy: [
          { hub_city: "asc" },
          { make_model: "asc" },
          { plate_number: "asc" },
        ],
        select: {
          id: true,
          plate_number: true,
          make_model: true,
          year: true,
          hub_city: true,
          status: true,
        },
      })
    : Promise.resolve([]);

  const [leads, availableVehicles] = await Promise.all([leadsPromise, vehiclesPromise]);

  const availableCars: PartnerAvailableCar[] = availableVehicles.map((v) => ({
    id: v.id,
    plateNumber: v.plate_number,
    makeModel: v.make_model,
    year: v.year ?? null,
    hubCity: v.hub_city || "Casablanca",
    status: v.status,
  }));

  const evaluatedLeads = leads.map((l) => evaluateLeadCommission(l));

  const totalLeads = evaluatedLeads.length;
  const showedUpLeads = evaluatedLeads.filter((l) => l.presenceConfirmed || l.isConverted).length;
  const convertedLeads = evaluatedLeads.filter((l) => l.isConverted).length;
  const lostLeads = evaluatedLeads.filter((l) => l.status === "LOST").length;
  const pendingLeads = totalLeads - convertedLeads - lostLeads;

  const totalCommissionEarnedMAD = convertedLeads * PARTNER_COMMISSION_RATE_MAD;
  const paidLeadsCount = evaluatedLeads.filter((l) => l.isConverted && l.commissionPaid).length;
  const totalCommissionPaidMAD = paidLeadsCount * PARTNER_COMMISSION_RATE_MAD;
  const remainingCommissionToPayMAD = Math.max(0, totalCommissionEarnedMAD - totalCommissionPaidMAD);
  const potentialPendingCommissionMAD = pendingLeads * PARTNER_COMMISSION_RATE_MAD;
  const conversionRatePct = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

  const summary: PartnerSummary = {
    partnerName: displayName,
    partnerSlug: normalized.toLowerCase(),
    totalLeads,
    showedUpLeads,
    convertedLeads,
    pendingLeads,
    lostLeads,
    totalCommissionEarnedMAD,
    paidLeadsCount,
    totalCommissionPaidMAD,
    remainingCommissionToPayMAD,
    potentialPendingCommissionMAD,
    commissionRateMAD: PARTNER_COMMISSION_RATE_MAD,
    conversionRatePct,
    leads: evaluatedLeads,
    availableCarsCount: availableCars.length,
    availableCars,
  };

  partnerSummaryCache.set(cacheKey, {
    data: summary,
    cachedAt: Date.now(),
    syncStamp,
  });

  return summary;
}
