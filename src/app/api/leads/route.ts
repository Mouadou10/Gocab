/**
 * Leads API Route — GET /api/leads
 *
 * Returns all leads ordered by creation date (newest first).
 * The frontend groups them by board_column for the Kanban view.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { touchSyncState, getSyncState } from "@/lib/sync";
import { getCachedLeads, setCachedLeads, invalidateLeadsCache, shouldRunRecallCheck } from "@/lib/leads-cache";
import { requireAuth } from "@/lib/api-auth";
import { matchNationalBlacklist } from "@/lib/services/nationalBlacklistMatcher";
import { sendAutomatedTrainingInvitationWhatsApp } from "@/lib/services/whatsappApiService";
import { autoRecycleDueLeads } from "@/lib/services/leadRecyclingService";

export const dynamic = "force-dynamic";

/**
 * GET /api/leads
 * Returns all leads ordered by creation date.
 */
export async function GET() {
  try {
    const [authResult, syncState] = await Promise.all([
      requireAuth(),
      getSyncState(),
    ]);
    if ("error" in authResult) {
      return authResult.error;
    }
    // Return cached leads immediately if fresh (45s TTL & sync-consistent)
    const cached = getCachedLeads(syncState.leads);
    if (cached) {
      return NextResponse.json(
        { leads: cached },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        }
      );
    }

    // Automated lead recycling runs non-blocking in the background (throttled every 5m)
    if (shouldRunRecallCheck()) {
      void autoRecycleDueLeads(false).catch((recycleErr: any) => {
        console.warn("Auto-recycle non-blocking check skipped:", recycleErr?.message);
      });
    }

    const leads = await prisma.lead.findMany({
      where: { is_archived: false },
      select: {
        id: true,
        raw_name: true,
        sanitized_phone: true,
        board_column: true,
        campaign_source: true,
        created_at: true,
        updated_at: true,
        city: true,
        brand_status: true,
        training_status: true,
        reminder_date: true,
        preorder_amount: true,
        status_changed_at: true,
        handled_by: true,
        has_cin: true,
        has_fiche_anthropometrique: true,
        has_confirmation_adresse: true,
        has_permis: true,
        presence_confirmed: true,
        presence_confirmed_at: true,
        attended_at: true,
        whatsapp_invite_sent: true,
        whatsapp_invite_sent_at: true,
        referrer_name: true,
        referrer_phone: true,
        notes: true,
        age: true,
        permis_seniority_years: true,
        is_resident: true,
      },
      orderBy: [
        { updated_at: "desc" },
        { created_at: "desc" },
      ],
    });

    const enrichedLeads = leads.map((lead) => {
      const nationalMatch = matchNationalBlacklist(lead.raw_name);
      const isInviteSent = Boolean((lead as any).whatsapp_invite_sent || lead.notes?.includes("[INVITE_SENT]"));

      const item: any = {
        id: lead.id,
        raw_name: lead.raw_name,
        sanitized_phone: lead.sanitized_phone,
        board_column: lead.board_column,
        campaign_source: lead.campaign_source,
        created_at: lead.created_at,
        updated_at: lead.updated_at,
      };

      if (lead.city) item.city = lead.city;
      if (lead.brand_status) item.brand_status = lead.brand_status;
      if (lead.training_status) item.training_status = lead.training_status;
      if (lead.reminder_date) item.reminder_date = lead.reminder_date;
      if (lead.preorder_amount) item.preorder_amount = lead.preorder_amount;
      if (lead.status_changed_at) item.status_changed_at = lead.status_changed_at;
      if (lead.handled_by) item.handled_by = lead.handled_by;
      if (lead.has_cin) item.has_cin = true;
      if (lead.has_fiche_anthropometrique) item.has_fiche_anthropometrique = true;
      if (lead.has_confirmation_adresse) item.has_confirmation_adresse = true;
      if (lead.has_permis) item.has_permis = true;
      if (lead.presence_confirmed) item.presence_confirmed = true;
      if (lead.presence_confirmed_at) item.presence_confirmed_at = lead.presence_confirmed_at;
      if (lead.attended_at) item.attended_at = lead.attended_at;
      if (isInviteSent) item.whatsapp_invite_sent = true;
      if (lead.whatsapp_invite_sent_at) item.whatsapp_invite_sent_at = lead.whatsapp_invite_sent_at;
      if (lead.referrer_name) item.referrer_name = lead.referrer_name;
      if (lead.referrer_phone) item.referrer_phone = lead.referrer_phone;
      if (lead.notes) item.notes = lead.notes;
      if (lead.age) item.age = lead.age;
      if (lead.permis_seniority_years) item.permis_seniority_years = lead.permis_seniority_years;
      if (lead.is_resident !== null && lead.is_resident !== undefined) item.is_resident = lead.is_resident;
      if (nationalMatch.isBlacklisted) item.national_blacklist_match = nationalMatch;

      return item;
    });

    setCachedLeads(enrichedLeads, syncState.leads);

    return NextResponse.json(
      { leads: enrichedLeads },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error: any) {
    console.error("Error fetching leads:", error);
    return NextResponse.json(
      { 
        error: "Failed to fetch leads",
        message: error?.message || String(error),
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/leads
 * Manually creates a new lead from the agent interface.
 */
export async function POST(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) {
      return authResult.error;
    }
    const body = await request.json().catch(() => ({}));
    const {
      name,
      phone,
      city,
      campaign_source,
      age,
      permis_seniority_years,
      is_resident,
      has_cin,
      has_permis,
      has_fiche_anthropometrique,
      has_confirmation_adresse,
      board_column,
      brand_status,
      training_status,
      reminder_date,
      preorder_amount,
      referrer_name,
      referrer_phone,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: "Le nom du prospect est requis." },
        { status: 400 }
      );
    }

    if (!phone || !phone.trim()) {
      return NextResponse.json(
        { error: "Le numéro de téléphone est requis." },
        { status: 400 }
      );
    }

    // Sanitize Moroccan phone number
    let cleaned = phone.replace(/[\s\-\.\(\)]/g, "");
    if (cleaned.startsWith("+")) cleaned = cleaned.slice(1);
    if (cleaned.startsWith("212")) cleaned = cleaned.slice(3);
    cleaned = cleaned.replace(/^0+/, "");
    
    if (cleaned.length < 8) {
      return NextResponse.json(
        { error: "Format de numéro de téléphone invalide (Ex: 06 12 34 56 78)." },
        { status: 400 }
      );
    }

    const sanitized_phone = `+212${cleaned}`;

    // Check if phone already exists
    const existing = await prisma.lead.findUnique({
      where: { sanitized_phone },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: `Ce numéro (${sanitized_phone}) existe déjà dans la base (Prospect: ${existing.raw_name}).`,
          existingLead: {
            id: existing.id,
            raw_name: existing.raw_name,
            sanitized_phone: existing.sanitized_phone,
            board_column: existing.board_column,
            brand_status: existing.brand_status,
            training_status: existing.training_status,
          },
        },
        { status: 409 }
      );
    }

    // Check blacklist
    const isBlacklisted = await prisma.blacklist.findUnique({
      where: { sanitized_phone },
    });

    if (isBlacklisted) {
      return NextResponse.json(
        { error: `Ce numéro (${sanitized_phone}) est sur la liste noire (${isBlacklisted.reason || "Interdit"}).` },
        { status: 422 }
      );
    }

    // Create lead in selected column/status
    const lead = await prisma.lead.create({
      data: {
        raw_name: name.trim(),
        sanitized_phone,
        city: city ? city.trim() : null,
        campaign_source: campaign_source ? campaign_source.trim() : "Manual Entry",
        board_column: board_column || "NEW_LEADS",
        brand_status: brand_status || null,
        training_status: training_status || null,
        attended_at: training_status === "Attended" ? new Date() : null,
        reminder_date: reminder_date ? new Date(reminder_date) : null,
        preorder_amount: preorder_amount ? Number(preorder_amount) : null,
        age: age ? Number(age) : null,
        permis_seniority_years: permis_seniority_years ? Number(permis_seniority_years) : null,
        is_resident: is_resident !== undefined ? Boolean(is_resident) : true,
        has_cin: Boolean(has_cin),
        has_permis: Boolean(has_permis),
        has_fiche_anthropometrique: Boolean(has_fiche_anthropometrique),
        has_confirmation_adresse: Boolean(has_confirmation_adresse),
        handled_by: body.handled_by || null,
        referrer_name: referrer_name ? referrer_name.trim() : (campaign_source && campaign_source.toLowerCase().includes("zakaria") ? "Zakaria" : null),
        referrer_phone: referrer_phone ? referrer_phone.trim() : null,
        status_changed_at: (brand_status || training_status || board_column !== "NEW_LEADS") ? new Date() : null,
      },
    });

    // If lead created with Training fixed / Scheduled with a date, dispatch automated WhatsApp invite
    if (
      (lead.brand_status === "Training fixed" ||
        lead.board_column === "TRAINING_PIPELINE" ||
        lead.training_status === "Scheduled") &&
      lead.reminder_date
    ) {
      void sendAutomatedTrainingInvitationWhatsApp(
        {
          id: lead.id,
          raw_name: lead.raw_name,
          sanitized_phone: lead.sanitized_phone,
          city: lead.city,
          reminder_date: lead.reminder_date,
        },
        lead.handled_by || "GoCab Formation"
      ).catch((err) => {
        console.error("sendAutomatedTrainingInvitationWhatsApp background warning:", err);
      });
    }

    // Invalidate leads cache and touch sync state so all open sessions refresh immediately
    invalidateLeadsCache();
    await touchSyncState("leads").catch(() => {});

    const nationalMatch = matchNationalBlacklist(lead.raw_name);

    return NextResponse.json({
      lead: {
        ...lead,
        national_blacklist_match: nationalMatch.isBlacklisted ? nationalMatch : null,
      },
      warning: nationalMatch.isBlacklisted ? nationalMatch.warningDetailText : null,
    }, { status: 201 });
  } catch (error: any) {
    console.error("Error creating lead:", error);
    return NextResponse.json(
      { error: error.message || "Échec de la création du prospect." },
      { status: 500 }
    );
  }
}

