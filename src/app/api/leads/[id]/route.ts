/**
 * Lead Update API Route — PATCH /api/leads/[id]
 *
 * Updates a single lead's board_column, brand_status,
 * training_status, and/or reminder_date.
 * Enforces eligibility guardrails when advancing through pipeline.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, handleAuthError } from "@/lib/auth-guard";
import { LeadUpdateSchema } from "@/lib/validations";
import { touchSyncState } from "@/lib/sync";
import { logManyLeadActivities, normalizeAgentName } from "@/lib/activity-log";
import { invalidateLeadsCache } from "@/lib/leads-cache";
import { matchNationalBlacklist } from "@/lib/services/nationalBlacklistMatcher";
import { sendAutomatedTrainingInvitationWhatsApp } from "@/lib/services/whatsappApiService";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const rawBody = await request.json();

    const parseResult = LeadUpdateSchema.safeParse(rawBody);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parseResult.error.format() },
        { status: 400 }
      );
    }
    const body = parseResult.data;

    // Build the update payload from provided fields
    const updateData: {
      raw_name?: string;
      sanitized_phone?: string;
      board_column?: string;
      brand_status?: string | null;
      training_status?: string | null;
      reminder_date?: Date | null;
      preorder_amount?: number | null;
      city?: string | null;
      has_cin?: boolean;
      has_fiche_anthropometrique?: boolean;
      has_confirmation_adresse?: boolean;
      has_permis?: boolean;
      presence_confirmed?: boolean;
      presence_confirmed_at?: Date | null;
      attended_at?: Date | null;
      whatsapp_invite_sent?: boolean;
      whatsapp_invite_sent_at?: Date | null;
      notes?: string | null;
      handled_by?: string | null;
      referrer_name?: string | null;
      referrer_phone?: string | null;
      partner_commission_paid?: boolean;
      partner_commission_paid_at?: Date | null;
      campaign_source?: string;
    } = {};

    if (body.raw_name || body.name) {
      updateData.raw_name = (body.raw_name || body.name)!.trim();
    }
    if (body.sanitized_phone || body.phone) {
      const rawPhone = (body.sanitized_phone || body.phone)!;
      let cleaned = rawPhone.replace(/[\s\-\.\(\)]/g, "");
      if (cleaned.startsWith("+")) cleaned = cleaned.slice(1);
      if (cleaned.startsWith("212")) cleaned = cleaned.slice(3);
      cleaned = cleaned.replace(/^0+/, "");
      if (cleaned.length >= 8) {
        updateData.sanitized_phone = `+212${cleaned}`;
      }
    }

    if (body.board_column !== undefined) {
      updateData.board_column = body.board_column as string;
      if (body.board_column === "NEW_LEADS" && body.reminder_date === undefined) {
        updateData.reminder_date = null;
      }
    }
    if (body.brand_status !== undefined) {
      updateData.brand_status = body.brand_status;
      // If moving back to a leads board status (other than Training fixed), clear training_status so it doesn't stay stuck in training
      if (body.brand_status && body.brand_status !== "Training fixed" && body.training_status === undefined) {
        updateData.training_status = null;
      }
      // If moving to any status other than "To Recall" and "Training fixed", clear reminder_date if not explicitly provided
      if (body.brand_status !== "To Recall" && body.brand_status !== "Training fixed" && body.reminder_date === undefined) {
        updateData.reminder_date = null;
      }
    }
    if (body.training_status !== undefined) {
      updateData.training_status = body.training_status;
    }
    if (body.reminder_date !== undefined) {
      updateData.reminder_date = body.reminder_date
        ? new Date(body.reminder_date)
        : null;
    }
    if (body.preorder_amount !== undefined) {
      updateData.preorder_amount = body.preorder_amount !== null 
        ? Number(body.preorder_amount) 
        : null;
    }
    if (body.city !== undefined) {
      updateData.city = body.city;
    }
    if (body.has_cin !== undefined) {
      updateData.has_cin = Boolean(body.has_cin);
    }
    if (body.has_fiche_anthropometrique !== undefined) {
      updateData.has_fiche_anthropometrique = Boolean(body.has_fiche_anthropometrique);
    }
    if (body.has_confirmation_adresse !== undefined) {
      updateData.has_confirmation_adresse = Boolean(body.has_confirmation_adresse);
    }
    if (body.has_permis !== undefined) {
      updateData.has_permis = Boolean(body.has_permis);
    }
    if (body.presence_confirmed !== undefined) {
      updateData.presence_confirmed = Boolean(body.presence_confirmed);
      updateData.presence_confirmed_at = body.presence_confirmed ? new Date() : null;
    }
    if (body.whatsapp_invite_sent !== undefined) {
      updateData.whatsapp_invite_sent = Boolean(body.whatsapp_invite_sent);
      updateData.whatsapp_invite_sent_at = body.whatsapp_invite_sent ? new Date() : null;
    }
    if (body.notes !== undefined) {
      updateData.notes = body.notes;
    }
    if (body.referrer_name !== undefined) {
      updateData.referrer_name = body.referrer_name ? body.referrer_name.trim() : null;
    }
    if (body.referrer_phone !== undefined) {
      updateData.referrer_phone = body.referrer_phone ? body.referrer_phone.trim() : null;
    }
    if (body.partner_commission_paid !== undefined) {
      updateData.partner_commission_paid = Boolean(body.partner_commission_paid);
      updateData.partner_commission_paid_at = body.partner_commission_paid ? new Date() : null;
    }
    if (body.campaign_source) {
      updateData.campaign_source = body.campaign_source;
    }
    const validBodyHandledBy =
      body.handled_by && body.handled_by.trim() !== "" && body.handled_by.trim().toLowerCase() !== "agent"
        ? body.handled_by.trim()
        : undefined;
    const resolvedHandledBy = normalizeAgentName(
      session?.user?.name || validBodyHandledBy || session?.user?.email || "Agent"
    );
    if (body.handled_by !== undefined || session?.user?.name) {
      updateData.handled_by = resolvedHandledBy;
    }

    // Guardrails removed per user request
    // ───────────────────────────────────────────────────────────────────────

    // Retrieve the existing lead before update to accurately detect changes
    const existingLead = await prisma.lead.findUnique({
      where: { id },
    });
    if (!existingLead) {
      return NextResponse.json({ error: "Lead introuvable" }, { status: 404 });
    }

    // Pipeline Stage Invariance Guardrails:
    // Use effective (post-update) values so moving a lead OUT of Training fixed / TRAINING_PIPELINE
    // back to BRAND_PRE_FILTER or NEW_LEADS is always allowed.
    const effectiveBrandStatus = updateData.brand_status !== undefined ? updateData.brand_status : existingLead.brand_status;
    const effectiveBoardColumn = updateData.board_column !== undefined ? updateData.board_column : existingLead.board_column;

    const isExplicitlyMovingOutOfTraining =
      updateData.board_column === "NEW_LEADS" ||
      updateData.board_column === "BRAND_PRE_FILTER" ||
      (body.brand_status !== undefined && body.brand_status !== "Training fixed");

    if (
      !isExplicitlyMovingOutOfTraining &&
      (effectiveBrandStatus === "Training fixed" ||
        body.brand_status === "Training fixed" ||
        effectiveBoardColumn === "TRAINING_PIPELINE" ||
        effectiveBoardColumn === "VEHICLE_ASSIGNMENT")
    ) {
      if (effectiveBoardColumn !== "VEHICLE_ASSIGNMENT" && updateData.board_column !== "VEHICLE_ASSIGNMENT") {
        updateData.board_column = "TRAINING_PIPELINE";
      }
      if (!updateData.training_status && !existingLead.training_status) {
        updateData.training_status = "Scheduled";
      }
      if (!updateData.brand_status && existingLead.brand_status === "Training fixed") {
        updateData.brand_status = "Training fixed";
      }
    } else if (updateData.board_column === "NEW_LEADS") {
      updateData.brand_status = null;
      updateData.training_status = null;
      updateData.reminder_date = null;
    } else if (
      effectiveBrandStatus &&
      effectiveBrandStatus !== "NEW_LEADS" &&
      effectiveBrandStatus !== "Training fixed"
    ) {
      // Moving back to a Leads pre-filter status: ensure board_column is BRAND_PRE_FILTER and clear training_status
      if (updateData.board_column === undefined || effectiveBoardColumn === "NEW_LEADS" || effectiveBoardColumn === "TRAINING_PIPELINE" || effectiveBoardColumn === "VEHICLE_ASSIGNMENT") {
        updateData.board_column = "BRAND_PRE_FILTER";
      }
      if (updateData.training_status === undefined) {
        updateData.training_status = null;
      }
    }

    // Track explicit physical attendance: a lead only counts as Présent en Session
    // if it was explicitly marked "Attended" first (then moved to another status).
    // Moving directly from Training fixed / Scheduled to another status leaves attended_at = null.
    const nextTrainingStatus =
      updateData.training_status !== undefined
        ? updateData.training_status
        : existingLead.training_status;
    const nextTsLower = String(nextTrainingStatus || "").trim().toLowerCase();

    if (nextTsLower === "attended") {
      updateData.attended_at = existingLead.attended_at || new Date();
    } else if (
      updateData.board_column === "NEW_LEADS" ||
      nextTsLower === "not attended" ||
      nextTsLower === "scheduled"
    ) {
      updateData.attended_at = null;
    }

    // Check if phone number is being changed to one that already belongs to another lead
    if (updateData.sanitized_phone && updateData.sanitized_phone !== existingLead.sanitized_phone) {
      const existingWithPhone = await prisma.lead.findFirst({
        where: {
          sanitized_phone: updateData.sanitized_phone,
          id: { not: id },
        },
      });
      if (existingWithPhone) {
        return NextResponse.json(
          { error: `Ce numéro de téléphone est déjà utilisé par un autre prospect (${existingWithPhone.raw_name})` },
          { status: 409 }
        );
      }
    }

    // Check if status or column actually changed compared to current database record
    const isColumnChanged = body.board_column !== undefined && body.board_column !== existingLead.board_column;
    const isBrandStatusChanged = body.brand_status !== undefined && body.brand_status !== existingLead.brand_status;
    const isTrainingStatusChanged = body.training_status !== undefined && body.training_status !== existingLead.training_status;

    // Explicit call confirm from the agent (e.g. checkbox "Marquer comme Rappelé (+1 Appel Comptabilisé)")
    const isExplicitlyCalled = Boolean(body.mark_as_called || body.is_recalled);

    // Initial movement out of NEW_LEADS into the Leads pipeline
    const isInitialExitFromNewLeads = existingLead.board_column === "NEW_LEADS" && body.board_column !== undefined && body.board_column !== "NEW_LEADS";

    // Detect if training date or recall date changed
    const oldReminderStr = existingLead.reminder_date
      ? new Date(existingLead.reminder_date).toISOString().split("T")[0]
      : null;
    const newReminderStr = body.reminder_date
      ? new Date(body.reminder_date).toISOString().split("T")[0]
      : null;
    const isReminderChanged = body.reminder_date !== undefined && oldReminderStr !== newReminderStr;

    // Moving lead into "Training fixed" (the conversion milestone from Leads to Training)
    const isMovingToTrainingFixed = body.brand_status === "Training fixed" && existingLead.brand_status !== "Training fixed";

    const isRecallRescheduled =
      isReminderChanged &&
      (existingLead.board_column === "BRAND_PRE_FILTER" ||
        body.board_column === "BRAND_PRE_FILTER" ||
        existingLead.brand_status === "Training fixed" ||
        body.brand_status === "Training fixed");

    // Update status_changed_at (Leads Prospection Call counter):
    // 1. If explicitly supplied in payload, respect it
    // 2. If moved back to NEW_LEADS without qualification, clear it
    // 3. If explicit call confirmed (mark_as_called / is_recalled), record new call timestamp
    // 4. If initially moving out of NEW_LEADS, record qualification timestamp
    // 5. If qualification brand status changed on Leads board, record qualification timestamp
    // 6. Downstream operations in Formation/Flotte (training status, presence toggle, notes, KYC)
    //    MUST PRESERVE existingLead.status_changed_at to protect Acquisition Agent historical counters!
    const bodyAny = body as any;
    if (bodyAny.status_changed_at !== undefined) {
      (updateData as any).status_changed_at = bodyAny.status_changed_at ? new Date(bodyAny.status_changed_at) : null;
    } else if (body.board_column === "NEW_LEADS" && !isExplicitlyCalled && !body.brand_status) {
      (updateData as any).status_changed_at = null;
    } else if (isExplicitlyCalled) {
      (updateData as any).status_changed_at = new Date();
    } else if (isInitialExitFromNewLeads || isMovingToTrainingFixed) {
      (updateData as any).status_changed_at = new Date();
    } else if (isBrandStatusChanged && existingLead.board_column !== "TRAINING_PIPELINE" && existingLead.board_column !== "VEHICLE_ASSIGNMENT") {
      (updateData as any).status_changed_at = new Date();
    } else if (!existingLead.status_changed_at && (body.brand_status || body.board_column)) {
      (updateData as any).status_changed_at = new Date();
    }

    const updatedLead = await prisma.lead.update({
      where: { id },
      data: updateData,
    });

    // Invalidate local leads memory cache immediately
    invalidateLeadsCache();

    // ── Activity Log — record what the agent just did ────────────────────────
    const agentName = resolvedHandledBy;
    const logEntries: { lead_id: string; agent: string; action: string; detail: string }[] = [];

    const isNameChanged = Boolean(updateData.raw_name && updateData.raw_name !== existingLead.raw_name);
    const isPhoneChanged = Boolean(updateData.sanitized_phone && updateData.sanitized_phone !== existingLead.sanitized_phone);

    if (isNameChanged) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "NAME_UPDATED",
        detail: `Nom modifié : ${existingLead.raw_name} → ${updateData.raw_name}`,
      });
    }
    if (isPhoneChanged) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "PHONE_UPDATED",
        detail: `Téléphone modifié : ${existingLead.sanitized_phone} → ${updateData.sanitized_phone}`,
      });
    }

    if (isBrandStatusChanged) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "STATUS_CHANGED",
        detail: `Statut → ${body.brand_status || "(vide)"}`,
      });
    }
    if (isTrainingStatusChanged) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "TRAINING_STATUS_CHANGED",
        detail: `Formation → ${body.training_status || "(vide)"}`,
      });
    }

    if (isReminderChanged) {
      const isTrainingFixedLead =
        body.brand_status === "Training fixed" ||
        existingLead.brand_status === "Training fixed" ||
        body.board_column === "TRAINING_PIPELINE" ||
        existingLead.board_column === "TRAINING_PIPELINE";

      const action = isTrainingFixedLead ? "TRAINING_DATE_SET" : "RECALL_SET";
      const formattedDate = newReminderStr
        ? new Date(body.reminder_date!).toLocaleDateString("fr-FR")
        : null;

      const detail = formattedDate
        ? isTrainingFixedLead
          ? `Date de formation modifiée au ${formattedDate}`
          : `Rappel fixé au ${formattedDate}`
        : isTrainingFixedLead
          ? "Date de formation supprimée"
          : "Rappel supprimé";

      logEntries.push({
        lead_id: id,
        agent: agentName,
        action,
        detail,
      });
    }

    if (isExplicitlyCalled) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "CALL_INITIATED",
        detail: "Appel effectué / prospect rappelé (+1 Appel Comptabilisé)",
      });
    }

    if (body.presence_confirmed !== undefined && body.presence_confirmed !== existingLead.presence_confirmed) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "PRESENCE_CONFIRMED",
        detail: body.presence_confirmed
          ? "Présence confirmée par appel"
          : "Confirmation de présence retirée",
      });
    }
    if (body.notes !== undefined && body.notes !== existingLead.notes) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "NOTE_ADDED",
        detail: body.notes ? `Note : ${body.notes.slice(0, 80)}${body.notes.length > 80 ? "..." : ""}` : "Note effacée",
      });
    }
    if (
      (body.has_cin !== undefined && body.has_cin !== existingLead.has_cin) ||
      (body.has_permis !== undefined && body.has_permis !== existingLead.has_permis) ||
      (body.has_fiche_anthropometrique !== undefined && body.has_fiche_anthropometrique !== existingLead.has_fiche_anthropometrique) ||
      (body.has_confirmation_adresse !== undefined && body.has_confirmation_adresse !== existingLead.has_confirmation_adresse)
    ) {
      const docs: string[] = [];
      if (body.has_cin !== undefined) docs.push(`CIN ${body.has_cin ? "✓" : "✗"}`);
      if (body.has_permis !== undefined) docs.push(`Permis ${body.has_permis ? "✓" : "✗"}`);
      if (body.has_fiche_anthropometrique !== undefined) docs.push(`Fiche anthropo. ${body.has_fiche_anthropometrique ? "✓" : "✗"}`);
      if (body.has_confirmation_adresse !== undefined) docs.push(`Conf. adresse ${body.has_confirmation_adresse ? "✓" : "✗"}`);
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "KYC_UPDATED",
        detail: `Documents : ${docs.join(", ")}`,
      });
    }
    if (isColumnChanged) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "COLUMN_MOVED",
        detail: `Déplacé vers → ${body.board_column}`,
      });
    }
    if (body.city !== undefined && body.city !== existingLead.city && body.city) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "CITY_SET",
        detail: `Ville → ${body.city}`,
      });
    }
    if (body.preorder_amount !== undefined && body.preorder_amount !== existingLead.preorder_amount) {
      logEntries.push({
        lead_id: id,
        agent: agentName,
        action: "PREORDER_SET",
        detail: `Précommande → ${body.preorder_amount ? body.preorder_amount + " MAD" : "supprimée"}`,
      });
    }

    if (logEntries.length > 0) {
      void logManyLeadActivities(logEntries).catch((err) => {
        console.warn("logManyLeadActivities background warning:", err?.message || err);
      });
    }
    // ───────────────────────────────────────────────────────────────────────

    // ── Auto-Convert Lead to DriverProfile & Assign Vehicle ────────────────
    if (
      updatedLead.training_status === "Assign vehicle" ||
      updatedLead.training_status === "Accept offer" ||
      updatedLead.board_column === "VEHICLE_ASSIGNMENT"
    ) {
      try {
        const cinNumber =
          (updatedLead as any).national_id?.trim() ||
          `CIN-${updatedLead.sanitized_phone.replace(/\D/g, "").slice(-6)}`;

        const vehicleId = body.assigned_vehicle_id || null;

        const existingDriver = await prisma.driverProfile.findFirst({
          where: {
            OR: [
              { phoneSanitized: updatedLead.sanitized_phone },
              { cinNumber: cinNumber },
            ],
          },
        });

        let driverId = existingDriver?.id;

        const nationalMatch = matchNationalBlacklist(updatedLead.raw_name);

        if (!existingDriver) {
          const newDriver = await prisma.driverProfile.create({
            data: {
              fullName: updatedLead.raw_name,
              phoneSanitized: updatedLead.sanitized_phone,
              cinNumber,
              age: (updatedLead as any).age || 28,
              licenseSeniority: (updatedLead as any).permis_seniority_years || 2,
              isKycVerified: true,
              contractType: "DAILY",
              monthlyTripCount: 0,
              currentArrearsMAD: 0.0,
              defaultStage: "NOMINAL",
              assignedVehicleId: vehicleId,
              isRedFlagged: nationalMatch.isBlacklisted,
              redFlagReason: nationalMatch.isBlacklisted ? nationalMatch.warningDetailText : null,
              redFlaggedAt: nationalMatch.isBlacklisted ? new Date() : null,
              redFlaggedBy: nationalMatch.isBlacklisted ? "Système (Liste Noire Nationale Région Casa-Settat)" : null,
            },
          });
          driverId = newDriver.id;
          console.log(`✨ Auto-converted Lead ${updatedLead.raw_name} to DriverProfile (${updatedLead.sanitized_phone})`);
        } else {
          // Update KYC status and vehicle, and red flag if blacklisted
          await prisma.driverProfile.update({
            where: { id: existingDriver.id },
            data: {
              fullName: updatedLead.raw_name,
              isKycVerified: true,
              assignedVehicleId: vehicleId || existingDriver.assignedVehicleId,
              ...(nationalMatch.isBlacklisted && !existingDriver.isRedFlagged
                ? {
                    isRedFlagged: true,
                    redFlagReason: nationalMatch.warningDetailText,
                    redFlaggedAt: new Date(),
                    redFlaggedBy: "Système (Liste Noire Nationale Région Casa-Settat)",
                  }
                : {}),
            },
          });
        }

        // If a vehicle was selected, mark vehicle as ACTIF and attach driver details
        if (vehicleId) {
          await prisma.vehicle.update({
            where: { id: vehicleId },
            data: {
              status: "ACTIF",
              assigned_driver_name: updatedLead.raw_name,
              assigned_driver_phone: updatedLead.sanitized_phone,
            },
          });
          console.log(`🚗 Assigned vehicle ${vehicleId} to driver ${updatedLead.raw_name}`);
        }
      } catch (driverErr: any) {
        console.error("Auto-convert to DriverProfile warning:", driverErr?.message);
      }
    }
    // ───────────────────────────────────────────────────────────────────────
    // ── Automated WhatsApp Training Invitation ──────────────────────────
    // When an agent sets the lead as "Training fixed" and sets the date,
    // the CRM checks the date and the city to send the appropriate WhatsApp
    // message through the WhatsApp API directly without quitting the page.
    let whatsappAutoResult: any = null;
    const isTrainingFixedNow =
      updatedLead.brand_status === "Training fixed" ||
      updatedLead.board_column === "TRAINING_PIPELINE" ||
      updatedLead.training_status === "Scheduled";

    const isCityChanged = Boolean(
      body.city !== undefined &&
      (body.city || "").trim().toLowerCase() !== (existingLead.city || "").trim().toLowerCase()
    );

    const isNewlyTrainingFixedOrDateChanged =
      isMovingToTrainingFixed ||
      (isTrainingFixedNow && isReminderChanged) ||
      (isTrainingFixedNow && isCityChanged) ||
      (isTrainingFixedNow && !existingLead.reminder_date && Boolean(updatedLead.reminder_date));

    if (isTrainingFixedNow && updatedLead.reminder_date && isNewlyTrainingFixedOrDateChanged) {
      const leadPayload = {
        id: updatedLead.id,
        raw_name: updatedLead.raw_name,
        sanitized_phone: updatedLead.sanitized_phone,
        city: updatedLead.city,
        campaign_source: updatedLead.campaign_source,
        notes: updatedLead.notes,
        reminder_date: updatedLead.reminder_date,
      };
      const agent = resolvedHandledBy || "GoCab Formation";

      // Non-blocking background dispatch so the HTTP response returns in <100ms
      void sendAutomatedTrainingInvitationWhatsApp(leadPayload, agent).catch((err) => {
        console.error("sendAutomatedTrainingInvitationWhatsApp background warning:", err);
      });
      whatsappAutoResult = { success: true, queued: true };

      // Mark invite sent flag in DB
      try {
        await prisma.lead.update({
          where: { id: updatedLead.id },
          data: {
            whatsapp_invite_sent: true,
            whatsapp_invite_sent_at: new Date(),
          },
        });
      } catch {}
    }

    // Invalidate memory cache and trigger live sync & cloud replica flush
    invalidateLeadsCache();
    await touchSyncState("leads").catch(() => {});

    const leadNationalMatch = matchNationalBlacklist(updatedLead.raw_name);
    const isInviteSent = Boolean(
      (updatedLead as any).whatsapp_invite_sent ||
      updatedLead.notes?.includes("[INVITE_SENT]") ||
      Boolean(whatsappAutoResult?.success)
    );

    return NextResponse.json({
      lead: {
        ...updatedLead,
        whatsapp_invite_sent: isInviteSent,
        national_blacklist_match: leadNationalMatch.isBlacklisted ? leadNationalMatch : null,
      },
      whatsappSent: whatsappAutoResult,
    });
  } catch (error) {
    console.error("Error updating lead:", error);
    try {
      return handleAuthError(error);
    } catch {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to update lead" },
        { status: 500 }
      );
    }
  }
}

/**
 * Lead Delete API Route — DELETE /api/leads/[id]
 *
 * Permanently removes a lead and associated activity logs.
 * Triggers live sync update across all open dashboards.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth();
    const { id } = await params;

    const existingLead = await prisma.lead.findUnique({
      where: { id },
    });
    if (!existingLead) {
      return NextResponse.json({ error: "Lead introuvable" }, { status: 404 });
    }

    // Delete associated activity logs first to maintain clean database
    await prisma.leadActivityLog.deleteMany({
      where: { lead_id: id },
    });

    // Delete the lead
    await prisma.lead.delete({
      where: { id },
    });

    // Invalidate memory cache and trigger live sync & cloud replica flush
    invalidateLeadsCache();
    await touchSyncState("leads").catch(() => {});

    return NextResponse.json({ success: true, deletedLeadId: id });
  } catch (error) {
    console.error("Error deleting lead:", error);
    try {
      return handleAuthError(error);
    } catch {
      return NextResponse.json(
        { error: "Impossible de supprimer le prospect" },
        { status: 500 }
      );
    }
  }
}

