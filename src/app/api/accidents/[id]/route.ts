import { NextResponse } from "next/server";
import { prisma, flushDatabaseSync, ensureDatabaseSynced } from "@/lib/prisma";
import { touchSyncState } from "@/lib/sync";
import {
  sendCarReadyTelegramAlert,
  sendInsuranceMissionTelegramAlert,
  sendVehicleBackTelegramAlert,
} from "@/lib/services/telegramService";
import { requireAuth } from "@/lib/api-auth";
import { getActiveRedFlagsLookup } from "@/lib/services/redFlagService";
import {
  confirmAccidentCreatedOnFleet,
  notifyFleetManagerOfAccident,
} from "@/lib/services/fleetAccidentNotifyService";
import { syncExternalFactureToInvoice } from "@/lib/invoices";

export const dynamic = "force-dynamic";

export async function GET(req: Request, context: any) {
  try {
    await requireAuth().catch(() => null);
    await ensureDatabaseSynced(false);
    const params = await context.params;
    const { id } = params;
    const claim = await prisma.accidentClaim.findUnique({
      where: { id },
      include: {
        vehicle: true,
        driver: true,
      },
    });
    
    if (!claim) {
      return NextResponse.json({ success: false, error: "Claim not found" }, { status: 404 });
    }
    
    const redFlagsLookup = await getActiveRedFlagsLookup();
    const flagCheck = redFlagsLookup.checkDriver({
      id: claim.driver_id || claim.driver?.id,
      name: claim.driver_name || claim.driver?.fullName,
      phone: claim.driver_phone || claim.driver?.phoneSanitized,
      cin: claim.driver?.cinNumber,
    });

    const enrichedClaim = {
      ...claim,
      is_driver_red_flagged: Boolean(claim.driver?.isRedFlagged || flagCheck.isRedFlagged),
      driver_red_flag_reason: claim.driver?.redFlagReason || flagCheck.reason,
    };

    return NextResponse.json({ success: true, claim: enrichedClaim });
  } catch (error: any) {
    console.error("Error fetching accident claim:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: any) {
  try {
    const authResult = await requireAuth().catch(() => null);
    const resolvedUser = authResult && "user" in authResult ? authResult.user : null;
    const defaultAgentName = resolvedUser?.name || "Agent Assurance";
    const params = await context.params;
    const { id } = params;
    const body = await req.json().catch(() => ({}));
    
    const currentClaim = await prisma.accidentClaim.findUnique({
      where: { id },
      include: {
        vehicle: true,
        driver: true,
      },
    });
    if (!currentClaim) {
      return NextResponse.json({ success: false, error: "Claim not found" }, { status: 404 });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: CONFIRM CREATED ON GOCAB FLEET (MANUAL OR BUTTON)
    // ─────────────────────────────────────────────────────────────
    if (body.action === "CONFIRM_CREATED_ON_FLEET") {
      const author = body.author || resolvedUser?.name || "Gestionnaire Flotte";
      const confirmRes = await confirmAccidentCreatedOnFleet({
        claimId: id,
        confirmedBy: author,
        source: "CRM_MANUAL",
        sendWhatsAppAck: false,
      });

      if (!confirmRes.success) {
        return NextResponse.json(
          { success: false, error: confirmRes.error || "Échec de la confirmation" },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        alreadyConfirmed: confirmRes.alreadyConfirmed,
        claim: confirmRes.claim,
        meta: confirmRes.meta,
      });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: RE-SEND WHATSAPP NOTIFICATION TO FLEET MANAGER
    // ─────────────────────────────────────────────────────────────
    if (body.action === "NOTIFY_FLEET_MANAGER_WHATSAPP") {
      if (!currentClaim.vehicle) {
        return NextResponse.json(
          { success: false, error: "Véhicule introuvable sur ce dossier" },
          { status: 400 }
        );
      }
      const author = body.author || resolvedUser?.name || "Agent";
      const notifyRes = await notifyFleetManagerOfAccident({
        claimId: id,
        vehicle: currentClaim.vehicle,
        driverName: currentClaim.driver_name || currentClaim.driver?.fullName || null,
        driverPhone: currentClaim.driver_phone || currentClaim.driver?.phoneSanitized || null,
        reportedBy: author,
        requestUrl: req.url,
      });

      return NextResponse.json({
        success: true,
        claim: notifyRes.claim || currentClaim,
        whatsappNotification: {
          sent: notifyRes.success,
          managerName: notifyRes.manager.name,
          managerPhone: notifyRes.targetPhone,
          windowOpen24h: notifyRes.windowOpen24h,
          waMeFallbackUrl: notifyRes.waMeFallbackUrl,
          confirmUrl: notifyRes.confirmUrl,
          error: notifyRes.whatsappError,
        },
      });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: UPDATE INSURANCE DOSSIER (PORTAIL SUIVI ASSUREUR)
    // ─────────────────────────────────────────────────────────────
    if (body.action === "UPDATE_INSURANCE_DOSSIER") {
      const dossier = body.insurance_dossier || {};
      const author = body.author || "Compagnie d'Assurance";

      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
        if (!Array.isArray(existingComments)) existingComments = [];
      } catch {
        existingComments = [];
      }

      // Find or create insurance dossier meta entry in comments
      const dossierIndex = existingComments.findIndex((c: any) => c.id === "INSURANCE_DOSSIER_META");
      const existingDossier = dossierIndex >= 0 ? existingComments[dossierIndex] : {};
      const existingNotes = existingDossier.insurance_notes || [];

      const updatedDossier = {
        ...existingDossier,
        id: "INSURANCE_DOSSIER_META",
        type: "INSURANCE_INFO",
        timeline_step: "INSURANCE_DOCS",
        claim_number: dossier.claim_number?.trim() || existingDossier.claim_number || "",
        insurance_company: dossier.insurance_company?.trim() || existingDossier.insurance_company || "Sanlam",
        garage_name: dossier.garage_name?.trim() || existingDossier.garage_name || "Emergence",
        policy_number: dossier.policy_number?.trim() || existingDossier.policy_number || "",
        claim_status: dossier.claim_status || existingDossier.claim_status || "DECLARED",
        declaration_date: dossier.declaration_date || existingDossier.declaration_date || "",
        expert_name: dossier.expert_name?.trim() || existingDossier.expert_name || "",
        expert_phone: dossier.expert_phone?.trim() || existingDossier.expert_phone || "",
        expertise_date: dossier.expertise_date || existingDossier.expertise_date || "",
        estimated_amount: typeof dossier.estimated_amount === "number" ? dossier.estimated_amount : existingDossier.estimated_amount || 0,
        covered_amount: typeof dossier.covered_amount === "number" ? dossier.covered_amount : existingDossier.covered_amount || 0,
        franchise_amount: typeof dossier.franchise_amount === "number" ? dossier.franchise_amount : existingDossier.franchise_amount || 0,
        payout_status: dossier.payout_status || existingDossier.payout_status || "PENDING",
        insurance_notes: existingNotes,
        updated_at: new Date().toISOString(),
        updated_by: author,
      };

      if (dossierIndex >= 0) {
        existingComments[dossierIndex] = updatedDossier;
      } else {
        existingComments.push(updatedDossier);
      }

      // Append audit comment
      existingComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: currentClaim.timeline_step,
        comment: `🛡️ Dossier Assureur mis à jour par ${author} · Réf: ${updatedDossier.claim_number || "Non spécifiée"} (Compagnie: ${updatedDossier.insurance_company} · Garage: ${updatedDossier.garage_name}) · Statut: ${updatedDossier.claim_status}`,
        author: author,
        created_at: new Date().toISOString(),
      });

      // Also sync vehicle policy number if provided
      if (updatedDossier.policy_number && currentClaim.vehicle_id) {
        await prisma.vehicle.update({
          where: { id: currentClaim.vehicle_id },
          data: { insurance_policy_number: updatedDossier.policy_number },
        }).catch(() => {});
      }

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: { comments: JSON.stringify(existingComments) },
        include: {
          vehicle: true,
          driver: {
            include: {
              accidentClaims: true,
            },
          },
        },
      });

      await touchSyncState("tickets");
      return NextResponse.json({ success: true, claim: updatedClaim });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: ADD NOTE SPECIFIC TO INSURANCE FOLLOW-UP
    // ─────────────────────────────────────────────────────────────
    if (body.action === "ADD_INSURANCE_NOTE") {
      const noteText = body.note?.trim();
      const author = body.author || "Assureur";
      if (!noteText) {
        return NextResponse.json({ success: false, error: "Note text required" }, { status: 400 });
      }

      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
        if (!Array.isArray(existingComments)) existingComments = [];
      } catch {
        existingComments = [];
      }

      let dossierIndex = existingComments.findIndex((c: any) => c.id === "INSURANCE_DOSSIER_META");
      if (dossierIndex === -1) {
        existingComments.push({
          id: "INSURANCE_DOSSIER_META",
          type: "INSURANCE_INFO",
          timeline_step: "INSURANCE_DOCS",
          insurance_notes: [],
          updated_at: new Date().toISOString(),
        });
        dossierIndex = existingComments.length - 1;
      }

      const currentDossier = existingComments[dossierIndex];
      const currentNotes = currentDossier.insurance_notes || [];

      const newNote = {
        id: crypto.randomUUID(),
        note: noteText,
        author: author,
        created_at: new Date().toISOString(),
      };
      currentNotes.unshift(newNote);
      currentDossier.insurance_notes = currentNotes;
      currentDossier.updated_at = new Date().toISOString();
      currentDossier.updated_by = author;
      existingComments[dossierIndex] = currentDossier;

      // Add to general comment feed as well
      existingComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: "INSURANCE_DOCS",
        comment: `💬 Note Assureur par ${author} : "${noteText}"`,
        author: author,
        created_at: new Date().toISOString(),
      });

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: { comments: JSON.stringify(existingComments) },
        include: {
          vehicle: true,
          driver: {
            include: {
              accidentClaims: true,
            },
          },
        },
      });

      await touchSyncState("tickets");
      return NextResponse.json({ success: true, claim: updatedClaim });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: VALIDATE TIMELINE STEP (8-STEP INTERVENANT WORKFLOW)
    // ─────────────────────────────────────────────────────────────
    if (body.action === "VALIDATE_TIMELINE_STEP") {
      const stepId = body.step_id || currentClaim.timeline_step;
      const nextStepId = body.next_step_id || stepId;
      const author = body.author || resolvedUser?.name || "Agent";
      const intervenant = body.intervenant || "Intervenant";
      const commentNote = body.comment?.trim() || "";

      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
        if (!Array.isArray(existingComments)) existingComments = [];
      } catch {
        existingComments = [];
      }

      // Update or create INSURANCE_DOSSIER_META with step_validations
      let dossierIndex = existingComments.findIndex((c: any) => c.id === "INSURANCE_DOSSIER_META");
      if (dossierIndex === -1) {
        existingComments.push({
          id: "INSURANCE_DOSSIER_META",
          type: "INSURANCE_INFO",
          timeline_step: currentClaim.timeline_step,
          insurance_notes: [],
          step_validations: {},
          updated_at: new Date().toISOString(),
        });
        dossierIndex = existingComments.length - 1;
      }

      const currentDossier = existingComments[dossierIndex];
      const validations = currentDossier.step_validations || {};
      validations[stepId] = {
        step_id: stepId,
        validated_at: new Date().toISOString(),
        validated_by: author,
        intervenant: intervenant,
        note: commentNote || undefined,
      };
      currentDossier.step_validations = validations;
      currentDossier.updated_at = new Date().toISOString();
      currentDossier.updated_by = author;
      existingComments[dossierIndex] = currentDossier;

      // Add a distinct validation entry in the comments history
      const validationComment = {
        id: crypto.randomUUID(),
        type: "STEP_VALIDATION",
        timeline_step: nextStepId || stepId,
        validated_step: stepId,
        author: author,
        intervenant: intervenant,
        comment: `✅ Étape validée par ${author} (${intervenant})${commentNote ? ` : "${commentNote}"` : "."}`,
        created_at: new Date().toISOString(),
      };
      existingComments.unshift(validationComment);

      const targetStep = nextStepId;
      const updateData: any = {
        timeline_step: targetStep,
        step_updated_at: new Date(),
        comments: JSON.stringify(existingComments),
      };

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: updateData,
        include: {
          vehicle: true,
          driver: {
            include: {
              accidentClaims: true,
            },
          },
        },
      });

      // If targetStep is READY_FOR_PICKUP, trigger field task & telegram alert
      if (targetStep === "READY_FOR_PICKUP") {
        const plateNumber = updatedClaim.vehicle?.plate_number || "Inconnu";
        const totalDays = Math.floor(
          Math.abs(Date.now() - new Date(updatedClaim.created_at).getTime()) / (1000 * 60 * 60 * 24)
        );
        const existingTask = await prisma.fieldTask.findFirst({
          where: { linked_ticket_id: updatedClaim.id, task_type: "GARAGE_PICKUP", status: { not: "COMPLETED" } },
        });
        if (!existingTask) {
          await prisma.fieldTask.create({
            data: {
              task_type: "GARAGE_PICKUP",
              vehicle_id: updatedClaim.vehicle_id,
              plate_number: plateNumber,
              driver_name: updatedClaim.driver_name,
              driver_phone: updatedClaim.driver_phone,
              description: `Reprise au garage du véhicule réparé (Dossier Sinistre)`,
              linked_ticket_id: updatedClaim.id,
              status: "PENDING",
              priority: "Urgent",
            },
          });
        }
        await sendCarReadyTelegramAlert({
          plate_number: plateNumber,
          make_model: updatedClaim.vehicle?.make_model,
          driver_name: updatedClaim.driver_name,
          driver_phone: updatedClaim.driver_phone,
          downtime_days: totalDays,
          assigned_to: existingTask?.assigned_to || null,
          triggered_by: author,
          notes: commentNote || "Véhicule réparé au garage. Prêt pour récupération et convoyage en flotte.",
        }).catch((err) => console.error("Auto Telegram car ready alert error:", err));
      }

      // If targetStep is VEHICLE_BACK, restore vehicle to active and resolve tickets
      if (targetStep === "VEHICLE_BACK") {
        const vehicle = await prisma.vehicle.findUnique({ where: { id: updatedClaim.vehicle_id } });
        if (vehicle && (vehicle.status === "Accident" || vehicle.status === "In garage")) {
          const hasDriver = !!vehicle.assigned_driver_name;
          await prisma.vehicle.update({
            where: { id: updatedClaim.vehicle_id },
            data: { status: hasDriver ? "Actif" : "Available" },
          });
        }
        await prisma.maintenanceTicket.updateMany({
          where: { vehicle_id: updatedClaim.vehicle_id, status: { not: "RESOLVED" } },
          data: { status: "RESOLVED", resolved_at: new Date(), field_status: "COMPLETED" },
        }).catch(() => {});
        await prisma.fieldTask.updateMany({
          where: {
            OR: [
              { linked_ticket_id: updatedClaim.id },
              { vehicle_id: updatedClaim.vehicle_id, task_type: "GARAGE_PICKUP" },
            ],
            status: { not: "COMPLETED" },
          },
          data: { status: "COMPLETED", completed_at: new Date() },
        }).catch(() => {});
      }

      await touchSyncState("tickets");
      return NextResponse.json({ success: true, claim: updatedClaim });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: DIRECT DISPATCH OF FIELD TASK & TELEGRAM MISSION
    // ─────────────────────────────────────────────────────────────
    if (body.action === "DISPATCH_TELEGRAM_MISSION") {
      const taskType = body.task_type || "GARAGE_PICKUP";
      const priority = body.priority || "Urgent";
      const plateNumber = currentClaim.vehicle?.plate_number || "Inconnu";
      const description =
        body.description?.trim() ||
        `[Sinistre ${plateNumber}] Mission terrain requise pour le véhicule accidenté.`;

      const fieldTask = await prisma.fieldTask.create({
        data: {
          task_type: taskType,
          vehicle_id: currentClaim.vehicle_id,
          plate_number: plateNumber,
          driver_name: currentClaim.driver_name,
          driver_phone: currentClaim.driver_phone,
          description: description,
          priority: priority === "Critical" ? "Critical" : priority === "Urgent" ? "Urgent" : "Normal",
          status: "PENDING",
          linked_ticket_id: currentClaim.id,
          assigned_to: body.assigned_to || null,
          scheduled_date: body.scheduled_date || null,
          scheduled_time: body.scheduled_time || null,
        },
      });

      // Send rich Telegram alert to Field Supervisor group
      if (body.send_telegram !== false) {
        const stepLabels: Record<string, string> = {
          NEW_ACCIDENT: "1. Déclaration & Docs (GoCab)",
          INSURANCE_MISSION: "2. Mission Garage (Assurance)",
          GARAGE_DEVIS: "3. Photos & Devis (Garage)",
          EXPERT_VALIDATION: "4. Accord Devis (Expert)",
          STARTING_REPAIR: "5. Début Travaux (Garage)",
          WAITING_PRISE_EN_CHARGE: "6. Accord PEC Final (Assurance)",
          READY_FOR_PICKUP: "7. Véhicule Prêt (Garage)",
          VEHICLE_BACK: "8. Véhicule Récupéré (GoCab)",
          // Legacy mappings
          CAR_IN_GARAGE: "3. Photos & Devis (Garage)",
          INSURANCE_DOCS: "2. Mission Garage (Assurance)",
        };

        await sendInsuranceMissionTelegramAlert({
          task_type: taskType,
          plate_number: plateNumber,
          make_model: currentClaim.vehicle?.make_model,
          driver_name: currentClaim.driver_name,
          driver_phone: currentClaim.driver_phone,
          priority: priority,
          timeline_step_label: stepLabels[currentClaim.timeline_step] || currentClaim.timeline_step,
          description: description,
          author: body.author || "Agent Assurance",
          assigned_to: body.assigned_to || null,
          scheduled_date: body.scheduled_date,
          scheduled_time: body.scheduled_time,
        }).catch((err) => console.error("Failed to send insurance mission Telegram alert:", err));
      }

      // Append comment to history
      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
      } catch {
        existingComments = [];
      }

      const typeLabels: Record<string, string> = {
        GARAGE_PICKUP: "Reprise au Garage",
        VEHICLE_RECOVERY: "Récupération Véhicule",
        FIELD_VISIT: "Visite / Constat Terrain",
      };

      existingComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: currentClaim.timeline_step,
        comment: `📱 Mission terrain (${typeLabels[taskType] || taskType}) transmise au Superviseur Terrain et notifiée sur Telegram par ${body.author || "Agent"}.`,
        author: body.author || "Système",
        created_at: new Date().toISOString(),
      });

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: { comments: JSON.stringify(existingComments) },
        include: { vehicle: true, driver: true },
      });

      await touchSyncState("tickets").catch(() => {});
      await touchSyncState("all").catch(() => {});
      await flushDatabaseSync().catch(() => {});
      return NextResponse.json({ success: true, claim: updatedClaim, fieldTask });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: RESEND / RELANCER TELEGRAM FOR CAR READY (STAGE 5)
    // ─────────────────────────────────────────────────────────────
    if (body.action === "NOTIFY_READY_TELEGRAM") {
      const plateNumber = currentClaim.vehicle?.plate_number || "Inconnu";
      const totalDays = Math.floor(
        Math.abs(Date.now() - new Date(currentClaim.created_at).getTime()) / (1000 * 60 * 60 * 24)
      );

      // Ensure FieldTask exists in PENDING state
      let fieldTask = await prisma.fieldTask.findFirst({
        where: { linked_ticket_id: currentClaim.id, task_type: "GARAGE_PICKUP", status: { not: "COMPLETED" } },
      });

      if (!fieldTask) {
        fieldTask = await prisma.fieldTask.create({
          data: {
            task_type: "GARAGE_PICKUP",
            vehicle_id: currentClaim.vehicle_id,
            plate_number: plateNumber,
            driver_name: currentClaim.driver_name,
            driver_phone: currentClaim.driver_phone,
            description: `Reprise au garage du véhicule réparé (Dossier Sinistre)`,
            linked_ticket_id: currentClaim.id,
            status: "PENDING",
            priority: "Urgent",
          },
        });
      }

      // Send car ready Telegram alert
      await sendCarReadyTelegramAlert({
        plate_number: plateNumber,
        make_model: currentClaim.vehicle?.make_model,
        driver_name: currentClaim.driver_name,
        driver_phone: currentClaim.driver_phone,
        downtime_days: totalDays,
        assigned_to: fieldTask.assigned_to || null,
        triggered_by: body.author || "Agent Assurance",
        notes: body.comment || "Rappel : Véhicule réparé au garage et prêt pour récupération & convoyage.",
      }).catch((err) => console.error("Failed to send car ready Telegram alert:", err));

      // Append comment
      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
      } catch {
        existingComments = [];
      }

      existingComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: "READY_FOR_PICKUP",
        comment: `📱 Relance Telegram : Alerte véhicule prêt pour récupération renvoyée au superviseur terrain par ${body.author || "Agent"}.`,
        author: body.author || "Système",
        created_at: new Date().toISOString(),
      });

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: { comments: JSON.stringify(existingComments) },
        include: { vehicle: true, driver: true },
      });

      await touchSyncState("tickets").catch(() => {});
      await touchSyncState("all").catch(() => {});
      await flushDatabaseSync().catch(() => {});
      return NextResponse.json({ success: true, claim: updatedClaim, fieldTask });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: UPLOAD / ATTACH DOCUMENT (PHOTO OR PDF)
    // ─────────────────────────────────────────────────────────────
    if (body.action === "UPLOAD_DOCUMENT") {
      const doc = body.document;
      if (!doc || !doc.fileUrl || !doc.name) {
        return NextResponse.json({ success: false, error: "Document payload invalid (name and fileUrl required)" }, { status: 400 });
      }

      let existingDocs: any[] = [];
      try {
        existingDocs = currentClaim.documents ? JSON.parse(currentClaim.documents) : [];
        if (!Array.isArray(existingDocs)) existingDocs = [];
      } catch {
        existingDocs = [];
      }

      const currentUser = resolvedUser;
      const authorName = doc.author || body.author || currentUser?.name || currentUser?.email || "Agent Assurance";

      const newDoc = {
        id: doc.id || crypto.randomUUID(),
        name: String(doc.name).trim(),
        fileUrl: doc.fileUrl,
        fileType: doc.fileType || "application/octet-stream",
        category: doc.category || "AUTRE",
        stage: doc.stage || currentClaim.timeline_step,
        size: typeof doc.size === "number" ? doc.size : null,
        author: authorName,
        created_at: doc.created_at || new Date().toISOString(),
      };

      existingDocs.unshift(newDoc);

      // Append an informative comment to history
      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
        if (!Array.isArray(existingComments)) existingComments = [];
      } catch {
        existingComments = [];
      }

      const categoryLabels: Record<string, string> = {
        CONSTAT: "Constat Amiable",
        DEVIS: "Devis Réparation",
        PHOTOS: "Photo Sinistre",
        EXPERTISE: "Rapport d'Expertise",
        FACTURE: "Facture / Quittance",
        AUTRE: "Document",
      };
      const catLabel = categoryLabels[newDoc.category] || newDoc.category;

      existingComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: currentClaim.timeline_step,
        comment: `📎 Document joint (${catLabel}) : "${newDoc.name}" par ${authorName}.`,
        author: authorName,
        created_at: new Date().toISOString(),
      });

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: {
          documents: JSON.stringify(existingDocs),
          comments: JSON.stringify(existingComments),
        },
        include: {
          vehicle: true,
          driver: {
            include: {
              accidentClaims: true,
            },
          },
        },
      });

      if (newDoc.category === "FACTURE" || newDoc.category === "DEVIS") {
        await syncExternalFactureToInvoice({
          sourceType: "ACCIDENT_CLAIM",
          sourceId: id,
          sourceDocId: newDoc.id,
          vehicleId: currentClaim.vehicle_id,
          plateNumber: updatedClaim.vehicle?.plate_number || "INCONNU",
          driverName: currentClaim.driver_name || updatedClaim.vehicle?.assigned_driver_name || null,
          category: newDoc.category === "DEVIS" ? "REPARATION" : "ASSURANCE",
          description: `${newDoc.category === "DEVIS" ? "Devis" : "Facture sinistre"}: ${newDoc.name}`,
          amountMad: 0,
          invoiceDate: newDoc.created_at,
          paymentStatus: "UNPAID",
          uploadedBy: authorName,
          fileName: newDoc.name,
          fileType: newDoc.fileType,
          fileSize: newDoc.size,
          hasFile: true,
        }).catch(() => {});
        await touchSyncState("collections");
      }

      await touchSyncState("tickets");
      return NextResponse.json({ success: true, claim: updatedClaim });
    }

    // ─────────────────────────────────────────────────────────────
    // ACTION: DELETE DOCUMENT
    // ─────────────────────────────────────────────────────────────
    if (body.action === "DELETE_DOCUMENT") {
      const documentId = body.documentId;
      if (!documentId) {
        return NextResponse.json({ success: false, error: "documentId required" }, { status: 400 });
      }

      let existingDocs: any[] = [];
      try {
        existingDocs = currentClaim.documents ? JSON.parse(currentClaim.documents) : [];
        if (!Array.isArray(existingDocs)) existingDocs = [];
      } catch {
        existingDocs = [];
      }

      const docToDelete = existingDocs.find((d: any) => d.id === documentId);
      const remainingDocs = existingDocs.filter((d: any) => d.id !== documentId);

      const currentUser = resolvedUser;
      const authorName = body.author || currentUser?.name || currentUser?.email || "Agent Assurance";

      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
        if (!Array.isArray(existingComments)) existingComments = [];
      } catch {
        existingComments = [];
      }

      if (docToDelete) {
        existingComments.unshift({
          id: crypto.randomUUID(),
          timeline_step: currentClaim.timeline_step,
          comment: `🗑️ Document retiré : "${docToDelete.name}" par ${authorName}.`,
          author: authorName,
          created_at: new Date().toISOString(),
        });
      }

      const updatedClaim = await prisma.accidentClaim.update({
        where: { id },
        data: {
          documents: JSON.stringify(remainingDocs),
          comments: JSON.stringify(existingComments),
        },
        include: {
          vehicle: true,
          driver: {
            include: {
              accidentClaims: true,
            },
          },
        },
      });

      await touchSyncState("tickets");
      return NextResponse.json({ success: true, claim: updatedClaim });
    }

    const updateData: any = {};
    if (body.severity !== undefined) updateData.severity = body.severity;
    if (body.fault !== undefined) updateData.fault = body.fault;
    if (body.documents !== undefined) {
      let incomingDocs: any[] | null = null;
      try {
        incomingDocs =
          typeof body.documents === "string"
            ? JSON.parse(body.documents)
            : Array.isArray(body.documents)
            ? body.documents
            : null;
      } catch {
        incomingDocs = null;
      }

      if (incomingDocs) {
        let prevDocs: any[] = [];
        try {
          prevDocs = currentClaim.documents ? JSON.parse(currentClaim.documents) : [];
        } catch {
          prevDocs = [];
        }
        const prevMap = new Map(prevDocs.map((d: any) => [String(d?.id), d]));
        const restored = incomingDocs.map((d: any) => {
          if (
            typeof d?.fileUrl === "string" &&
            d.fileUrl.startsWith("/api/accidents/") &&
            prevMap.has(String(d?.id))
          ) {
            return { ...d, fileUrl: prevMap.get(String(d.id))?.fileUrl || d.fileUrl };
          }
          return d;
        });
        updateData.documents = JSON.stringify(restored);
      } else {
        updateData.documents =
          typeof body.documents === "string" ? body.documents : JSON.stringify(body.documents);
      }
    }
    
    let isStatusChange = false;
    if (body.reopen && currentClaim.timeline_step === "VEHICLE_BACK") {
      updateData.timeline_step = body.timeline_step || "CAR_IN_GARAGE";
      updateData.step_updated_at = new Date();
      isStatusChange = true;
    } else if (body.timeline_step && body.timeline_step !== currentClaim.timeline_step) {
      updateData.timeline_step = body.timeline_step;
      updateData.step_updated_at = new Date();
      isStatusChange = true;
    }

    // Comment Handling: Append new comment with timeline_step & author
    if (body.comment && typeof body.comment === "string" && body.comment.trim().length > 0) {
      let existingComments: any[] = [];
      try {
        existingComments = currentClaim.comments ? JSON.parse(currentClaim.comments) : [];
      } catch {
        existingComments = [];
      }

      const commentStep = body.timeline_step || currentClaim.timeline_step;
      const newCommentEntry = {
        id: crypto.randomUUID(),
        comment: body.comment.trim(),
        timeline_step: commentStep,
        author: body.author || "Agent",
        created_at: new Date().toISOString(),
      };

      existingComments.unshift(newCommentEntry);
      updateData.comments = JSON.stringify(existingComments);
    } else if (body.comments !== undefined) {
      updateData.comments = typeof body.comments === "string" ? body.comments : JSON.stringify(body.comments);
    }

    const updatedClaim = await prisma.accidentClaim.update({
      where: { id },
      data: updateData,
      include: {
        vehicle: true,
        driver: {
          include: {
            accidentClaims: true,
          },
        },
      },
    });

    // Integration Logic: If it moved to READY_FOR_PICKUP, create FieldTask AND send Telegram alert!
    if (isStatusChange && updatedClaim.timeline_step === 'READY_FOR_PICKUP') {
      const plateNumber = updatedClaim.vehicle?.plate_number || currentClaim.vehicle?.plate_number || "Inconnu";
      const totalDays = Math.floor(
        Math.abs(Date.now() - new Date(updatedClaim.created_at).getTime()) / (1000 * 60 * 60 * 24)
      );

      // Check if task already exists
      const existingTask = await prisma.fieldTask.findFirst({
        where: { linked_ticket_id: updatedClaim.id, task_type: "GARAGE_PICKUP", status: { not: "COMPLETED" } },
      });

      if (!existingTask) {
        await prisma.fieldTask.create({
          data: {
            task_type: "GARAGE_PICKUP",
            vehicle_id: updatedClaim.vehicle_id,
            plate_number: plateNumber,
            driver_name: updatedClaim.driver_name,
            driver_phone: updatedClaim.driver_phone,
            description: `Reprise au garage du véhicule réparé (Dossier Sinistre)`,
            linked_ticket_id: updatedClaim.id,
            status: "PENDING",
            priority: "Urgent",
          },
        });
      }

      const currentUser = resolvedUser;
      const actorName = currentUser?.name || currentUser?.email || body.author || "Agent Assurance";

      // Automatically dispatch Telegram alert to the Field Supervisor group!
      await sendCarReadyTelegramAlert({
        plate_number: plateNumber,
        make_model: updatedClaim.vehicle?.make_model,
        driver_name: updatedClaim.driver_name,
        driver_phone: updatedClaim.driver_phone,
        downtime_days: totalDays,
        assigned_to: existingTask?.assigned_to || null,
        triggered_by: actorName,
        notes: body.comment || "Véhicule réparé au garage. Prêt pour récupération et convoyage en flotte.",
      }).catch((err) => console.error("Auto Telegram car ready alert error:", err));

      // Append system comment documenting the telegram notification
      let existingComments: any[] = [];
      try {
        existingComments = updatedClaim.comments ? JSON.parse(updatedClaim.comments) : [];
      } catch {
        existingComments = [];
      }

      existingComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: "READY_FOR_PICKUP",
        comment: `🚗 Véhicule marqué prêt au garage par ${actorName}. Alerte Telegram envoyée au superviseur terrain.`,
        author: actorName,
        created_at: new Date().toISOString(),
      });

      await prisma.accidentClaim.update({
        where: { id },
        data: { comments: JSON.stringify(existingComments) },
      });
    }

    // When vehicle is recovered and back in service (VEHICLE_BACK)
    if (isStatusChange && updatedClaim.timeline_step === 'VEHICLE_BACK') {
      const vehicle = await prisma.vehicle.findUnique({ where: { id: updatedClaim.vehicle_id } });
      if (vehicle && (vehicle.status === "Accident" || vehicle.status === "In garage")) {
        const hasDriver = !!vehicle.assigned_driver_name;
        await prisma.vehicle.update({
          where: { id: updatedClaim.vehicle_id },
          data: { status: hasDriver ? "Actif" : "Available" },
        });
      }

      // Automatically sync and resolve any open Accident MaintenanceTicket for this vehicle
      await prisma.maintenanceTicket.updateMany({
        where: {
          vehicle_id: updatedClaim.vehicle_id,
          status: { not: "RESOLVED" },
        },
        data: {
          status: "RESOLVED",
          resolved_at: new Date(),
          field_status: "COMPLETED",
        },
      }).catch(() => {});

      // Automatically complete any linked FieldTask for this claim
      const linkedFieldTask = await prisma.fieldTask.findFirst({
        where: {
          OR: [
            { linked_ticket_id: updatedClaim.id },
            { vehicle_id: updatedClaim.vehicle_id, task_type: "GARAGE_PICKUP" },
          ],
          status: { not: "COMPLETED" },
        },
      });

      if (linkedFieldTask) {
        await prisma.fieldTask.update({
          where: { id: linkedFieldTask.id },
          data: { status: "COMPLETED", completed_at: new Date() },
        });
      }

      // Handler who handled or is handling the task
      const handlerName = linkedFieldTask?.assigned_to || body.author || "Équipe Flotte & Terrain";
      const totalDays = Math.floor(
        Math.abs(Date.now() - new Date(updatedClaim.created_at).getTime()) / (1000 * 60 * 60 * 24)
      );

      // Send Telegram notification: VÉHICULE RÉTABLI EN FLOTTE — MISSION COMPLETE
      await sendVehicleBackTelegramAlert({
        plate_number: updatedClaim.vehicle?.plate_number || "Inconnu",
        make_model: updatedClaim.vehicle?.make_model,
        driver_name: updatedClaim.driver_name,
        driver_phone: updatedClaim.driver_phone,
        handler_name: handlerName,
        validated_by: body.author || "Agent Assurance",
        downtime_days: totalDays,
        notes: body.comment || "Véhicule réparé et réintégré avec succès dans la flotte.",
      }).catch((err) => console.error("Auto Telegram vehicle back alert error:", err));

      // Append system comment documenting the vehicle back notification
      let backComments: any[] = [];
      try {
        backComments = updatedClaim.comments ? JSON.parse(updatedClaim.comments) : [];
      } catch {
        backComments = [];
      }

      backComments.unshift({
        id: crypto.randomUUID(),
        timeline_step: "VEHICLE_BACK",
        comment: `✅ Véhicule rétabli en flotte. Mission complète notifiée sur Telegram (Traité par : ${handlerName}).`,
        author: body.author || "Système Telegram",
        created_at: new Date().toISOString(),
      });

      await prisma.accidentClaim.update({
        where: { id },
        data: { comments: JSON.stringify(backComments) },
      });

      await touchSyncState("tickets").catch(() => {});
    }

    // When ticket is REOPENED from VEHICLE_BACK
    if (
      (isStatusChange && currentClaim.timeline_step === 'VEHICLE_BACK' && updatedClaim.timeline_step !== 'VEHICLE_BACK') ||
      (body.reopen && currentClaim.timeline_step === 'VEHICLE_BACK')
    ) {
      const vehicle = await prisma.vehicle.findUnique({ where: { id: updatedClaim.vehicle_id } });
      if (vehicle && vehicle.status !== "Accident" && vehicle.status !== "In garage") {
        await prisma.vehicle.update({
          where: { id: updatedClaim.vehicle_id },
          data: { status: "In garage" },
        });
      }

      // Reopen linked resolved MaintenanceTicket
      await prisma.maintenanceTicket.updateMany({
        where: {
          vehicle_id: updatedClaim.vehicle_id,
          ticket_type: "Accident",
          status: "RESOLVED",
        },
        data: {
          status: "IN_PROGRESS",
          resolved_at: null,
          field_status: null,
        },
      }).catch(() => {});
    }

    // Touch sync state & flush database so Insurance & Tickets refresh immediately
    await touchSyncState("tickets").catch(() => {});
    await flushDatabaseSync().catch(() => {});

    return NextResponse.json({ success: true, claim: updatedClaim });
  } catch (error: any) {
    console.error("Error updating accident claim:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: any) {
  const params = await context.params;
  const { id } = params;
  
  try {
    const claim = await prisma.accidentClaim.findUnique({
      where: { id },
      include: { vehicle: true }
    });

    if (claim) {
      await prisma.accidentClaim.delete({
        where: { id },
      });

      // Revert the vehicle status so the auto-sync doesn't immediately recreate the claim
      if (claim.vehicle && (claim.vehicle.status === "Accident" || claim.vehicle.status === "In garage")) {
        const hasDriver = !!claim.vehicle.assigned_driver_name;
        await prisma.vehicle.update({
          where: { id: claim.vehicle_id },
          data: { status: hasDriver ? "Actif" : "Available" },
        });
      }
    }

    await touchSyncState("tickets").catch(() => {});
    await flushDatabaseSync().catch(() => {});

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error deleting accident claim:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
