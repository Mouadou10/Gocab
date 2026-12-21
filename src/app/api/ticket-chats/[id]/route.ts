import { NextResponse } from "next/server";
import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { touchSyncState } from "@/lib/sync";
import { requireAuth } from "@/lib/api-auth";
import { getNextBcRef, advanceBcCounter } from "@/lib/bc-counter";
import { calculateBonDeCommandeTotals, BonDeCommandeData } from "@/lib/bonDeCommandeCatalog";
import { syncExternalFactureToInvoice } from "@/lib/invoices";
import { canUserAccessTicketChat } from "@/lib/ticket-chat-access";

export const dynamic = "force-dynamic";

function isSalmaOrAdmin(email: string, role: string): boolean {
  const e = (email || "").toLowerCase();
  const r = (role || "").toUpperCase();
  return r === "ADMIN" || r === "OPS_MANAGER" || e.includes("salma");
}

function serviceDisplayLabel(ticketType: string): string {
  if (ticketType === "AdBleu") return "AdBlue";
  if (ticketType === "Repair") return "Petite Réparation";
  return ticketType;
}

function buildDriverRdvTemplates(params: {
  driverName: string;
  plate: string;
  serviceLabel: string;
  garageName: string;
  address: string;
  mapsUrl: string;
  contactName: string;
  contactPhone: string;
  rdvDatetime: string;
  bcNumber?: string;
}) {
  const mapsLineFr = params.mapsUrl ? `\n🗺️ Localisation : ${params.mapsUrl}` : "";
  const mapsLineAr = params.mapsUrl ? `\n🗺️ الموقع : ${params.mapsUrl}` : "";
  const bcLineFr = params.bcNumber ? `\n📄 Bon de Commande : ${params.bcNumber}` : "";
  const bcLineAr = params.bcNumber ? `\n📄 رقم سند الطلب (BC) : ${params.bcNumber}` : "";

  const fr = `Bonjour ${params.driverName},\nVotre rendez-vous ${params.serviceLabel} pour le véhicule ${params.plate} est confirmé.\n📍 Garage : ${params.garageName} — ${params.address}${mapsLineFr}\n👤 Demander sur place : ${params.contactName} (${params.contactPhone})\n🕒 Horaire : ${params.rdvDatetime}${bcLineFr}\nÉquipe GoCab`;

  const ar = `السلام عليكم ${params.driverName}،\nتم تحديد موعد خدمة (${params.serviceLabel}) لسيارتك ${params.plate}.\n📍 المكان : ${params.garageName} — ${params.address}${mapsLineAr}\n👤 اطلب عند الوصول : ${params.contactName} (${params.contactPhone})\n🕒 الموعد : ${params.rdvDatetime}${bcLineAr}\nفريق GoCab`;

  return { fr, ar };
}

/**
 * GET /api/ticket-chats/[id]
 * Fetches a single ticket chat thread and its messages (supports incremental ?after=<ISO>).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const after = searchParams.get("after");

    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id },
      include: {
        chat_messages: {
          where: after ? { created_at: { gt: new Date(after) } } : undefined,
          orderBy: { created_at: "asc" },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: "Discussion introuvable" }, { status: 404 });
    }

    if (
      !canUserAccessTicketChat({
        viewerEmail: authResult.user.email || "",
        viewerRole: authResult.user.role || "",
        ticket,
      })
    ) {
      return NextResponse.json(
        { error: "Accès refusé à cette discussion" },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      ticket: {
        id: ticket.id,
        chat_status: ticket.chat_status,
        status: ticket.status,
        garage_id: ticket.garage_id,
        garage_name: ticket.garage_name,
        rdv_datetime: ticket.rdv_datetime,
        repair_cost: ticket.repair_cost,
        updated_at: ticket.updated_at,
      },
      messages: ticket.chat_messages.map((m) => {
        let metadata: any = null;
        if (m.metadata_json) {
          try {
            metadata = JSON.parse(m.metadata_json);
          } catch {}
        }
        return {
          id: m.id,
          ticket_id: m.ticket_id,
          sender_email: m.sender_email,
          sender_name: m.sender_name,
          sender_role: m.sender_role,
          message_type: m.message_type,
          body: m.body,
          metadata,
          created_at: m.created_at,
        };
      }),
    });
  } catch (error: any) {
    console.error("GET /api/ticket-chats/[id] error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des messages", details: error?.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ticket-chats/[id]
 * Sends a text message inside the ticket chat.
 * If Salma replies while chat_status === "START", automatically moves status to "PENDING".
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { id } = await context.params;
    const body = await request.json();
    const rawText = String(body.body || body.text || "").trim();
    const attachment =
      body.attachment && typeof body.attachment === "object" && body.attachment.dataUrl
        ? {
            name: String(body.attachment.name || "Fichier").slice(0, 120),
            type: String(body.attachment.type || "application/octet-stream"),
            size: Number(body.attachment.size || 0),
            dataUrl: String(body.attachment.dataUrl),
          }
        : null;

    if (!rawText && !attachment) {
      return NextResponse.json({ error: "Message vide." }, { status: 400 });
    }
    if (attachment && attachment.dataUrl.length > 3_600_000) {
      return NextResponse.json(
        { error: "Fichier trop volumineux (max 2.5 Mo)." },
        { status: 400 }
      );
    }

    const text = rawText || (attachment ? `📎 ${attachment.name}` : "");

    const ticket = await prisma.maintenanceTicket.findUnique({
      where: { id },
      select: {
        id: true,
        chat_status: true,
        ticket_type: true,
        participants_json: true,
        initiated_by_email: true,
        assigned_coordinator_email: true,
        started_at: true,
      },
    });
    if (!ticket) {
      return NextResponse.json({ error: "Discussion introuvable" }, { status: 404 });
    }

    if (
      !canUserAccessTicketChat({
        viewerEmail: authResult.user.email || "",
        viewerRole: authResult.user.role || "",
        ticket,
      })
    ) {
      return NextResponse.json(
        { error: "Accès refusé à cette discussion" },
        { status: 403 }
      );
    }
    if (ticket.chat_status === "COMPLETE") {
      return NextResponse.json(
        { error: "Cette discussion est déjà clôturée (COMPLETE)." },
        { status: 400 }
      );
    }

    const senderEmail = (authResult.user.email || "").toLowerCase();
    const senderName = authResult.user.name || authResult.user.email || "Agent GoCab";
    const senderRole = authResult.user.role || "FLEET_PERF_MANAGER";

    const currentStatus = ticket.chat_status || "START";
    const shouldMovePending =
      currentStatus === "START" &&
      senderEmail !== (ticket.initiated_by_email || "").toLowerCase();
    const nextChatStatus = shouldMovePending ? "PENDING" : currentStatus;

    // Run message creation + ticket update (+ optional system transition) in parallel for minimal latency
    const [msg, , systemMsg] = await Promise.all([
      prisma.ticketChatMessage.create({
        data: {
          ticket_id: id,
          sender_email: senderEmail,
          sender_name: senderName,
          sender_role: senderRole,
          message_type: attachment ? "ATTACHMENT" : "TEXT",
          body: text,
          metadata_json: attachment ? JSON.stringify({ attachment }) : null,
        },
      }),
      prisma.maintenanceTicket.update({
        where: { id },
        data: shouldMovePending
          ? {
              chat_status: "PENDING",
              status: "IN_PROGRESS",
              started_at: ticket.started_at || new Date(),
            }
          : { updated_at: new Date() },
        select: { id: true },
      }),
      shouldMovePending
        ? prisma.ticketChatMessage.create({
            data: {
              ticket_id: id,
              sender_email: "system@gocab.io",
              sender_name: "Système GoCab",
              sender_role: "SYSTEM",
              message_type: "SYSTEM",
              body: `Statut passé à PENDING — ${senderName} a pris en charge la demande.`,
            },
          })
        : Promise.resolve(null),
    ]);

    // Non-blocking sync notification so the HTTP response returns immediately
    touchSyncState("tickets").catch(() => {});
    flushDatabaseSync().catch(() => {});

    return NextResponse.json({
      success: true,
      chat_status: nextChatStatus,
      message: {
        ...msg,
        metadata: attachment ? { attachment } : null,
      },
      systemMessage: systemMsg
        ? {
            ...systemMsg,
            metadata: null,
          }
        : null,
    });
  } catch (error: any) {
    console.error("POST /api/ticket-chats/[id] error:", error);
    return NextResponse.json(
      { error: "Erreur lors de l'envoi du message", details: error?.message },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/ticket-chats/[id]
 * Handles structured workflow transitions:
 * - action: "SET_PENDING" (Salma marks call/RDV in progress)
 * - action: "CONFIRM_BC_VALIDATE" (Salma selects Garage + RDV + Price -> creates BC + VehicleExpense + Invoice + Driver FR/AR Template -> VALIDATE)
 * - action: "LOG_WHATSAPP_SENT" (Logs system confirmation when Fleet Manager sends template via WhatsApp)
 * - action: "COMPLETE" (Initiator or Admin closes the discussion -> Ticket RESOLVED + optional odometer update)
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { id } = await context.params;
    const body = await request.json();
    const action = String(body.action || "").toUpperCase();

    const ticket = await prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) {
      return NextResponse.json({ error: "Discussion introuvable" }, { status: 404 });
    }

    if (
      !canUserAccessTicketChat({
        viewerEmail: authResult.user.email || "",
        viewerRole: authResult.user.role || "",
        ticket,
      })
    ) {
      return NextResponse.json(
        { error: "Accès refusé à cette discussion" },
        { status: 403 }
      );
    }

    const userEmail = (authResult.user.email || "").toLowerCase();
    const userName = authResult.user.name || authResult.user.email || "Agent GoCab";
    const userRole = authResult.user.role || "FLEET_PERF_MANAGER";

    if (action === "ADD_PARTICIPANT") {
      const colleagueEmail = String(body.email || "").trim().toLowerCase();
      const colleagueName = String(body.name || "").trim() || colleagueEmail;
      const colleagueRole = String(body.role || "FLEET_PERF_MANAGER").trim();

      if (!colleagueEmail) {
        return NextResponse.json({ error: "Veuillez sélectionner un collègue." }, { status: 400 });
      }

      let currentList: { email: string; name: string; role: string }[] = [];
      if (ticket.participants_json) {
        try {
          const parsed = JSON.parse(ticket.participants_json);
          if (Array.isArray(parsed)) currentList = parsed;
        } catch {}
      }

      if (currentList.length === 0) {
        const initEmail = (ticket.initiated_by_email || "").trim().toLowerCase();
        if (initEmail) {
          currentList.push({
            email: initEmail,
            name: ticket.initiated_by_name || initEmail,
            role: initEmail === "mouad.koudia@gocab.io" ? "OPS_MANAGER" : "FLEET_PERF_MANAGER",
          });
        }
        if (ticket.ticket_type === "TEAM_CHAT") {
          const coordEmail = (ticket.assigned_coordinator_email || "").trim().toLowerCase();
          if (coordEmail && !currentList.some((p) => p.email.toLowerCase() === coordEmail)) {
            currentList.push({
              email: coordEmail,
              name: ticket.driver_name || coordEmail,
              role: "TEAM",
            });
          }
        }
      }

      if (!currentList.some((p) => p.email.toLowerCase() === colleagueEmail)) {
        currentList.push({
          email: colleagueEmail,
          name: colleagueName,
          role: colleagueRole,
        });

        await Promise.all([
          prisma.maintenanceTicket.update({
            where: { id },
            data: { participants_json: JSON.stringify(currentList) },
            select: { id: true },
          }),
          prisma.ticketChatMessage.create({
            data: {
              ticket_id: id,
              sender_email: "system@gocab.io",
              sender_name: "Système GoCab",
              sender_role: "SYSTEM",
              message_type: "SYSTEM",
              body: `👤 ${colleagueName} a été ajouté(e) à la discussion par ${userName}.`,
            },
          }),
        ]);

        touchSyncState("tickets").catch(() => {});
        flushDatabaseSync().catch(() => {});
      }

      return NextResponse.json({
        success: true,
        participants: currentList,
      });
    }

    if (action === "SET_PENDING") {
      await prisma.maintenanceTicket.update({
        where: { id },
        data: {
          chat_status: "PENDING",
          status: "IN_PROGRESS",
          started_at: ticket.started_at || new Date(),
        },
      });
      await prisma.ticketChatMessage.create({
        data: {
          ticket_id: id,
          sender_email: "system@gocab.io",
          sender_name: "Système GoCab",
          sender_role: "SYSTEM",
          message_type: "SYSTEM",
          body: `Statut passé à PENDING — ${userName} appelle le garage pour fixer le RDV.`,
        },
      });
      await touchSyncState("tickets");
      await flushDatabaseSync();
      return NextResponse.json({ success: true, chat_status: "PENDING" });
    }

    if (action === "CONFIRM_GARAGE_LOCATION") {
      if (userEmail !== "salma.abouri@gocab.io" && userEmail !== "mouad.koudia@gocab.io") {
        return NextResponse.json(
          { error: "Seuls Salma et Mouad peuvent confirmer le garage et la localisation RDV." },
          { status: 403 }
        );
      }

      const garageId = String(body.garage_id || "").trim();
      const rdvDatetime = String(body.rdv_datetime || "").trim() || "Aujourd'hui";

      if (!garageId) {
        return NextResponse.json({ error: "Veuillez sélectionner un garage." }, { status: 400 });
      }

      const garage = await prisma.serviceGarage.findUnique({ where: { id: garageId } });
      if (!garage) {
        return NextResponse.json({ error: "Garage introuvable dans l'annuaire." }, { status: 404 });
      }

      const serviceLabel = serviceDisplayLabel(ticket.ticket_type);
      const templates = buildDriverRdvTemplates({
        driverName: ticket.driver_name || "Chauffeur",
        plate: ticket.plate_number,
        serviceLabel,
        garageName: garage.name,
        address: garage.address,
        mapsUrl: garage.maps_url || "",
        contactName: garage.contact_name,
        contactPhone: garage.contact_phone,
        rdvDatetime,
      });

      await Promise.all([
        prisma.maintenanceTicket.update({
          where: { id },
          data: {
            chat_status: "VALIDATE",
            status: "IN_PROGRESS",
            started_at: ticket.started_at || new Date(),
            garage_id: garage.id,
            garage_name: garage.name,
            rdv_datetime: rdvDatetime,
          },
          select: { id: true },
        }),
        prisma.ticketChatMessage.createMany({
          data: [
            {
              ticket_id: id,
              sender_email: "system@gocab.io",
              sender_name: "Système GoCab",
              sender_role: "SYSTEM",
              message_type: "SYSTEM",
              body: `📍 RDV confirmé chez ${garage.name} (${rdvDatetime}) par ${userName} — Statut passé à VALIDATE.`,
            },
            {
              ticket_id: id,
              sender_email: "system@gocab.io",
              sender_name: "Système GoCab",
              sender_role: "SYSTEM",
              message_type: "DRIVER_TEMPLATE",
              body: templates.fr,
              metadata_json: JSON.stringify({
                fr: templates.fr,
                ar: templates.ar,
                driver_name: ticket.driver_name,
                driver_phone: ticket.driver_phone,
                plate_number: ticket.plate_number,
                garage_name: garage.name,
                rdv_datetime: rdvDatetime,
              }),
            },
          ],
        }),
      ]);

      touchSyncState("tickets").catch(() => {});
      flushDatabaseSync().catch(() => {});

      return NextResponse.json({
        success: true,
        chat_status: "VALIDATE",
        garage_name: garage.name,
        rdv_datetime: rdvDatetime,
        templates,
      });
    }

    if (action === "CONFIRM_BC_VALIDATE") {
      // Strictly restricted to Salma and Mouad
      if (userEmail !== "salma.abouri@gocab.io" && userEmail !== "mouad.koudia@gocab.io") {
        return NextResponse.json(
          { error: "Seuls Salma et Mouad peuvent créer et valider un Bon de Commande (BC)." },
          { status: 403 }
        );
      }

      const garageId = String(body.garage_id || ticket.garage_id || "").trim();
      const rdvDatetime = String(body.rdv_datetime || ticket.rdv_datetime || "").trim() || "Aujourd'hui";
      const providedBc =
        body.bon_de_commande && typeof body.bon_de_commande === "object"
          ? (body.bon_de_commande as BonDeCommandeData)
          : null;
      const priceTtc = providedBc
        ? Number(providedBc.total_ttc ?? 0)
        : Number(body.price_ttc ?? 0);
      const customDesignation = String(body.designation || "").trim();

      if (!Number.isFinite(priceTtc) || priceTtc < 0) {
        return NextResponse.json({ error: "Montant TTC invalide." }, { status: 400 });
      }

      const garage = garageId
        ? await prisma.serviceGarage.findUnique({ where: { id: garageId } }).catch(() => null)
        : null;
      const resolvedSupplierName =
        providedBc?.supplier_name || garage?.name || ticket.garage_name || "Hard Auto Services";

      const serviceLabel = serviceDisplayLabel(ticket.ticket_type);
      const bcNumber =
        providedBc?.bc_number && String(providedBc.bc_number).trim()
          ? String(providedBc.bc_number).trim()
          : (await getNextBcRef()).nextRef;
      const todayIso = new Date().toISOString().split("T")[0];

      const linkedVehicle = await prisma.vehicle.findFirst({
        where: {
          OR: [{ id: ticket.vehicle_id }, { plate_number: ticket.plate_number }],
        },
      });

      const items =
        providedBc?.items && Array.isArray(providedBc.items) && providedBc.items.length > 0
          ? providedBc.items
          : [
              {
                id: `item-${Date.now()}`,
                designation: customDesignation || `${serviceLabel} — ${ticket.plate_number}`,
                quantity: 1,
                unit_price_ttc: priceTtc,
                total_ttc: priceTtc,
              },
            ];
      const totals = calculateBonDeCommandeTotals(items);

      const mileageNum = body.mileage
        ? Number(body.mileage)
        : linkedVehicle?.current_mileage || 0;

      const bcData: BonDeCommandeData = providedBc
        ? {
            ...providedBc,
            bc_number: bcNumber,
            supplier_name: resolvedSupplierName,
            vehicle_plate: providedBc.vehicle_plate || ticket.plate_number,
            vehicle_make_model:
              providedBc.vehicle_make_model || linkedVehicle?.make_model || "Dacia Logan",
            items,
            total_ht: totals.total_ht,
            tva_amount: totals.tva_amount,
            total_ttc: totals.total_ttc,
            validated: true,
            validated_at: new Date().toISOString(),
          }
        : {
            bc_number: bcNumber,
            date: todayIso,
            issuer_name: "GoCab Rent",
            issuer_address: "84 Rue Ibnou Mounir, Centre Andalucia",
            issuer_city: "Maarif – Casablanca",
            issuer_legal: "RC : 707687 / Patente : 35707832 / IF : 70997186",
            issuer_phone: "0662 70 91 79",
            supplier_name: resolvedSupplierName,
            vehicle_make_model: linkedVehicle?.make_model || "Dacia Logan",
            vehicle_plate: ticket.plate_number,
            vehicle_mileage:
              mileageNum > 0 ? `${mileageNum.toLocaleString("fr-FR")} Km` : "N/A",
            vehicle_vin: linkedVehicle?.vin || "N/A",
            items,
            total_ht: totals.total_ht,
            tva_rate: 20,
            tva_amount: totals.tva_amount,
            total_ttc: totals.total_ttc,
            execution_delay: rdvDatetime,
            observations: `RDV: ${rdvDatetime} · Créé depuis Ticket Chat par ${userName}`,
            validator_name: "Mouad Koudia",
            validator_role: "Gérant",
            validated: true,
            validated_at: new Date().toISOString(),
          };

      // Preserve any existing resolution_notes JSON keys while storing bon_de_commande
      let existingNotesObj: Record<string, any> = {};
      if (ticket.resolution_notes) {
        try {
          const parsed = JSON.parse(ticket.resolution_notes);
          if (parsed && typeof parsed === "object") existingNotesObj = parsed;
        } catch {}
      }
      existingNotesObj.bon_de_commande = bcData;

      await prisma.maintenanceTicket.update({
        where: { id },
        data: {
          chat_status: ticket.chat_status === "COMPLETE" ? "COMPLETE" : "VALIDATE",
          status: ticket.status === "RESOLVED" ? "RESOLVED" : "IN_PROGRESS",
          started_at: ticket.started_at || new Date(),
          garage_id: garage?.id || ticket.garage_id || null,
          garage_name: resolvedSupplierName,
          rdv_datetime: rdvDatetime,
          repair_cost: priceTtc,
          resolution_notes: JSON.stringify(existingNotesObj),
        },
      });

      // Advance sequential BC counter & mirror to VehicleExpense + Invoice
      await advanceBcCounter(bcNumber).catch(() => {});

      if (priceTtc > 0 && linkedVehicle) {
        const expenseCategory =
          ticket.ticket_type === "Vidange" || ticket.ticket_type === "AdBleu"
            ? "MAINTENANCE"
            : "REPAIR";

        const createdExp = await prisma.vehicleExpense.create({
          data: {
            vehicle_id: linkedVehicle.id,
            plate_number: linkedVehicle.plate_number,
            category: expenseCategory,
            amount_mad: priceTtc,
            description: `[Bon de Commande ${bcNumber}] ${items[0].designation} · Fournisseur: ${resolvedSupplierName}`,
            invoice_number: bcNumber,
            paid_by: "COMPANY",
            status: "PAID",
            paid_at: new Date(),
          },
        });

        await syncExternalFactureToInvoice({
          sourceType: "VEHICLE_EXPENSE",
          sourceId: createdExp.id,
          vehicleId: linkedVehicle.id,
          plateNumber: linkedVehicle.plate_number,
          driverName: linkedVehicle.assigned_driver_name || ticket.driver_name || null,
          category: expenseCategory,
          supplierName: resolvedSupplierName,
          description: createdExp.description,
          invoiceNumber: bcNumber,
          amountMad: priceTtc,
          invoiceDate: createdExp.paid_at,
          paymentStatus: "PAID",
          paymentMethod: "ESPECES",
          paidAt: createdExp.paid_at,
          validatedBy: userName,
          uploadedBy: userName,
          fileName: `Bon de Commande N° ${bcNumber}`,
          fileType: "text/html",
          hasFile: true,
        }).catch(() => {});
      }

      await prisma.ticketChatMessage.create({
        data: {
          ticket_id: id,
          sender_email: userEmail,
          sender_name: userName,
          sender_role: userRole,
          message_type: "BC_CARD",
          body: `Bon de Commande ${bcNumber} créé (${priceTtc} MAD TTC) chez ${resolvedSupplierName} · RDV : ${rdvDatetime}.`,
          metadata_json: JSON.stringify({
            bc_number: bcNumber,
            price_ttc: priceTtc,
            garage_id: garage?.id || ticket.garage_id || null,
            garage_name: resolvedSupplierName,
            address: garage?.address || "",
            contact_name: garage?.contact_name || "",
            contact_phone: garage?.contact_phone || "",
            rdv_datetime: rdvDatetime,
            bon_de_commande: bcData,
          }),
        },
      });

      touchSyncState("all").catch(() => {});
      flushDatabaseSync().catch(() => {});

      return NextResponse.json({
        success: true,
        chat_status: ticket.chat_status === "COMPLETE" ? "COMPLETE" : "VALIDATE",
        bc_number: bcNumber,
        bon_de_commande: bcData,
      });
    }

    if (action === "LOG_WHATSAPP_SENT") {
      const lang = String(body.lang || "AR").toUpperCase();
      await prisma.ticketChatMessage.create({
        data: {
          ticket_id: id,
          sender_email: "system@gocab.io",
          sender_name: "Système GoCab",
          sender_role: "SYSTEM",
          message_type: "SYSTEM",
          body: `📲 Message RDV (${lang}) envoyé sur WhatsApp à ${ticket.driver_name || "Chauffeur"} (${ticket.driver_phone || ""}) par ${userName}.`,
        },
      });
      await touchSyncState("tickets");
      await flushDatabaseSync();
      return NextResponse.json({ success: true });
    }

    if (action === "COMPLETE") {
      if (ticket.chat_status === "COMPLETE") {
        return NextResponse.json({
          success: true,
          chat_status: "COMPLETE",
          status: "RESOLVED",
          alreadyCompleted: true,
        });
      }

      const isInitiator =
        ticket.initiated_by_email &&
        userEmail === ticket.initiated_by_email.toLowerCase();
      const isAdmin = userRole.toUpperCase() === "ADMIN" || userRole.toUpperCase() === "OPS_MANAGER";

      if (!isInitiator && !isAdmin) {
        return NextResponse.json(
          {
            error: `Seul l'initiateur de la demande (${ticket.initiated_by_name || "Fleet Manager"}) ou un Admin peut clôturer la discussion.`,
          },
          { status: 403 }
        );
      }

      const newMileage = body.new_mileage ? Number(body.new_mileage) : null;

      await Promise.all([
        prisma.maintenanceTicket.update({
          where: { id },
          data: {
            chat_status: "COMPLETE",
            status: "RESOLVED",
            resolved_at: new Date(),
          },
          select: { id: true },
        }),
        prisma.ticketChatMessage.create({
          data: {
            ticket_id: id,
            sender_email: "system@gocab.io",
            sender_name: "Système GoCab",
            sender_role: "SYSTEM",
            message_type: "SYSTEM",
            body: `✅ Discussion clôturée par ${userName}. Ticket passé en RESOLVED${newMileage ? ` (KM mis à jour : ${Math.round(newMileage).toLocaleString("fr-FR")} km)` : ""}.`,
          },
        }),
        ticket.ticket_type === "Vidange" &&
        newMileage &&
        Number.isFinite(newMileage) &&
        newMileage > 0 &&
        ticket.vehicle_id &&
        ticket.vehicle_id !== "UNASSIGNED"
          ? prisma.vehicle
              .update({
                where: { id: ticket.vehicle_id },
                data: {
                  lastVidangeOdoKM: Math.round(newMileage),
                  current_mileage: Math.round(newMileage),
                },
                select: { id: true },
              })
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      touchSyncState("tickets").catch(() => {});
      flushDatabaseSync().catch(() => {});

      return NextResponse.json({ success: true, chat_status: "COMPLETE", status: "RESOLVED" });
    }

    return NextResponse.json({ error: "Action non reconnue." }, { status: 400 });
  } catch (error: any) {
    console.error("PATCH /api/ticket-chats/[id] error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour de la discussion", details: error?.message },
      { status: 500 }
    );
  }
}
