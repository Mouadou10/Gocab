import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { touchSyncState } from "@/lib/sync";
import { requireAuth } from "@/lib/api-auth";
import { resolveVehicleFleetManager } from "@/lib/fleet-managers";

export const dynamic = "force-dynamic";

const DEFAULT_COORDINATOR_EMAIL = "salma.abouri@gocab.io";

interface ChatParticipant {
  email: string;
  name: string;
  role: string;
}

function parseParticipants(raw?: string | null): ChatParticipant[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function normalizeTicketType(raw: string): string {
  const s = (raw || "").trim().toLowerCase();
  if (s === "garage_recovery" || (s.includes("garage") && (s.includes("recup") || s.includes("récup") || s.includes("recover")))) {
    return "GARAGE_RECOVERY";
  }
  if (s === "vehicle_recovery" || s.includes("recup") || s.includes("récup") || s.includes("recovery")) {
    return "VEHICLE_RECOVERY";
  }
  if (s.includes("accident")) return "Accident";
  if (s.includes("vidange")) return "Vidange";
  if (s.includes("adblue") || s.includes("adbleu")) return "AdBleu";
  if (s.includes("repar") || s.includes("répar") || s.includes("repair")) return "Repair";
  return raw?.trim() || "Repair";
}

function serviceDisplayLabel(ticketType: string): string {
  if (ticketType === "AdBleu") return "AdBlue";
  if (ticketType === "Repair") return "Petite Réparation";
  if (ticketType === "Accident") return "Accident";
  if (ticketType === "VEHICLE_RECOVERY") return "Récupération Chauffeur";
  if (ticketType === "GARAGE_RECOVERY") return "Récupération Garage";
  if (ticketType === "TEAM_CHAT") return "Chat Équipe";
  return ticketType;
}

async function resolveAutoParticipants(params: {
  plateNumber: string;
  ticketType: string;
  initiator: ChatParticipant;
  assignedSupervisor?: string | null;
  assignedCollector?: string | null;
}): Promise<ChatParticipant[]> {
  const activeUsers = await prisma.user.findMany({
    where: { isActive: true },
    select: { email: true, name: true, fullName: true, role: true },
  });

  const byEmail = new Map(
    activeUsers.map((u) => [
      u.email.toLowerCase(),
      { email: u.email.toLowerCase(), name: u.fullName || u.name || u.email, role: u.role },
    ])
  );

  const isMehdi =
    resolveVehicleFleetManager({
      plate_number: params.plateNumber,
      assigned_collector: params.assignedCollector,
      assigned_supervisor: params.assignedSupervisor,
    }) === "mehdi elyattouti";
  const fleetMgrEmail = isMehdi
    ? "mehdi.elyattouti@gocab.io"
    : "mohamed.aziz@gocab.io";
  const fleetMgr: ChatParticipant = byEmail.get(fleetMgrEmail) || {
    email: fleetMgrEmail,
    name: isMehdi ? "Mehdi Elyattouti" : "Mohamed Aziz",
    role: "FLEET_PERF_MANAGER",
  };

  const salma: ChatParticipant = byEmail.get(DEFAULT_COORDINATOR_EMAIL) || {
    email: DEFAULT_COORDINATOR_EMAIL,
    name: "Salma Abouri",
    role: "FLEET_PERF_MANAGER",
  };

  const fieldSupervisors: ChatParticipant[] = activeUsers
    .filter((u) => u.role.toUpperCase() === "FIELD_SUPERVISOR")
    .map((u) => ({
      email: u.email.toLowerCase(),
      name: u.fullName || u.name || u.email,
      role: u.role,
    }));

  const selected: ChatParticipant[] = [];
  const addUnique = (p: ChatParticipant) => {
    const e = (p.email || "").toLowerCase();
    if (!e || selected.some((x) => x.email.toLowerCase() === e)) return;
    selected.push({ email: e, name: p.name, role: p.role });
  };

  // Always include the person who initiated the ticket chat
  addUnique(params.initiator);

  if (params.ticketType === "VEHICLE_RECOVERY") {
    // Car recovery from driver -> Fleet Manager + Field Supervisor(s)
    addUnique(fleetMgr);
    fieldSupervisors.forEach(addUnique);
  } else if (params.ticketType === "GARAGE_RECOVERY") {
    // Car recovery from garage -> Salma + Field Supervisor(s) + Fleet Manager
    addUnique(salma);
    fieldSupervisors.forEach(addUnique);
    addUnique(fleetMgr);
  } else {
    // Vidange, AdBlue, Repair, Accident -> Fleet Manager + Salma
    addUnique(fleetMgr);
    addUnique(salma);
  }

  return selected;
}

/**
 * GET /api/ticket-chats
 * Lists all Messenger-style Ticket Chat threads (labeled by plate_number),
 * enriched with vehicle KM / last vidange / recent 30d tickets and latest message.
 */
export async function GET(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const summaryMode = (searchParams.get("summary") || "").trim().toLowerCase();

    // Ultra-fast ~20ms heartbeat for near-instant message delivery detection
    if (summaryMode === "latest") {
      const latestMsg = await prisma.ticketChatMessage.findFirst({
        orderBy: { created_at: "desc" },
        select: { id: true, ticket_id: true, created_at: true },
      });
      return NextResponse.json(
        {
          success: true,
          latestId: latestMsg?.id || null,
          latestTicketId: latestMsg?.ticket_id || null,
          latestAt: latestMsg?.created_at || null,
        },
        { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
      );
    }

    const statusFilter = (searchParams.get("status") || "").trim().toUpperCase();
    const singleTicketId = (searchParams.get("ticketId") || "").trim();

    const where: any = {
      chat_status: { not: null },
      is_archived: false,
    };
    if (singleTicketId) {
      where.id = singleTicketId;
    } else if (statusFilter && ["START", "PENDING", "VALIDATE", "COMPLETE"].includes(statusFilter)) {
      where.chat_status = statusFilter;
    }

    const ticketsRaw = await prisma.maintenanceTicket.findMany({
      where,
      include: {
        chat_messages: {
          orderBy: { created_at: "asc" },
        },
      },
      orderBy: { updated_at: "desc" },
    });

    const viewerEmail = (authResult.user.email || "").toLowerCase();
    const viewerRole = (authResult.user.role || "").toUpperCase();
    const canViewFleetChats = [
      "ADMIN",
      "OPS_MANAGER",
      "FLEET_PERF_MANAGER",
      "FIELD_SUPERVISOR",
    ].includes(viewerRole);

    // Privacy filter:
    // - TEAM_CHAT threads are private between Admin/Mouad, the selected team member, and any explicitly added colleague.
    // - Fleet ticket chats are visible to fleet/field/ops roles OR anyone explicitly listed in participants_json.
    const tickets = ticketsRaw.filter((t) => {
      const participants = parseParticipants(t.participants_json);
      const isParticipant = participants.some((p) => p.email.toLowerCase() === viewerEmail);
      if (isParticipant) return true;
      if (t.ticket_type === "TEAM_CHAT") {
        if (viewerRole === "ADMIN" || viewerEmail === "mouad.koudia@gocab.io") return true;
        return (
          (t.assigned_coordinator_email || "").toLowerCase() === viewerEmail ||
          (t.initiated_by_email || "").toLowerCase() === viewerEmail
        );
      }
      return canViewFleetChats;
    });

    const vehicleIds = Array.from(
      new Set(tickets.map((t) => t.vehicle_id).filter((id) => id && id !== "UNASSIGNED"))
    );

    // 30-day history count per vehicle + vehicle metadata fetched in parallel
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [vehicles, recentTickets] = vehicleIds.length
      ? await Promise.all([
          prisma.vehicle.findMany({
            where: { id: { in: vehicleIds } },
            select: {
              id: true,
              plate_number: true,
              make_model: true,
              year: true,
              vin: true,
              status: true,
              hub_city: true,
              current_mileage: true,
              lastVidangeOdoKM: true,
              adBlueLevelPct: true,
              assigned_driver_name: true,
              assigned_driver_phone: true,
              assigned_supervisor: true,
              assigned_collector: true,
              insurance_expiry_date: true,
              vignette_expiry_date: true,
              technical_inspection_expiry: true,
              documents: true,
            },
          }),
          prisma.maintenanceTicket.findMany({
            where: {
              vehicle_id: { in: vehicleIds },
              created_at: { gte: thirtyDaysAgo },
            },
            select: {
              id: true,
              vehicle_id: true,
              ticket_type: true,
              created_at: true,
              status: true,
            },
          }),
        ])
      : [[], []];

    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

    const recentByVehicle = new Map<string, typeof recentTickets>();
    for (const rt of recentTickets) {
      const arr = recentByVehicle.get(rt.vehicle_id) || [];
      arr.push(rt);
      recentByVehicle.set(rt.vehicle_id, arr);
    }

    const threads = tickets.map((t) => {
      const veh = vehicleMap.get(t.vehicle_id);
      const history30d = (recentByVehicle.get(t.vehicle_id) || []).filter((r) => r.id !== t.id);

      let bonDeCommande: any = null;
      if (t.resolution_notes) {
        try {
          const parsed = JSON.parse(t.resolution_notes);
          if (parsed?.bon_de_commande) bonDeCommande = parsed.bon_de_commande;
        } catch {}
      }

      let vehicleDocs: { id?: string; name: string; fileUrl?: string; fileType?: string; category?: string }[] = [];
      if (veh?.documents) {
        try {
          const parsedDocs = JSON.parse(veh.documents);
          if (Array.isArray(parsedDocs)) {
            vehicleDocs = parsedDocs
              .filter((d: any) => d && (d.name || d.fileUrl || d.url))
              .map((d: any, idx: number) => ({
                id: d.id || `vdoc-${idx}`,
                name: d.name || d.label || d.category || `Document ${idx + 1}`,
                fileUrl: d.fileUrl || d.url || d.dataUrl || "",
                fileType: d.fileType || d.type || "",
                category: d.category || "Véhicule",
              }));
          }
        } catch {}
      }

      const lastMsg = t.chat_messages[t.chat_messages.length - 1] || null;

      return {
        id: t.id,
        vehicle_id: t.vehicle_id,
        plate_number: t.plate_number,
        make_model: veh?.make_model || "Dacia Logan",
        vehicle_info: veh
          ? {
              year: veh.year,
              vin: veh.vin || "",
              status: veh.status,
              hub_city: veh.hub_city || "Casablanca",
              fleet_manager_name:
                resolveVehicleFleetManager(veh) === "mehdi elyattouti"
                  ? "Mehdi Elyattouti"
                  : "Mohamed Aziz",
              insurance_expiry_date: veh.insurance_expiry_date || null,
              vignette_expiry_date: veh.vignette_expiry_date || null,
              technical_inspection_expiry: veh.technical_inspection_expiry || null,
              documents: vehicleDocs,
            }
          : null,
        driver_name: t.driver_name || veh?.assigned_driver_name || "Chauffeur GoCab",
        driver_phone: t.driver_phone || veh?.assigned_driver_phone || "",
        ticket_type: t.ticket_type,
        service_label: serviceDisplayLabel(t.ticket_type),
        description: t.description,
        status: t.status,
        chat_status: t.chat_status || "START",
        initiated_by_email: t.initiated_by_email || "",
        initiated_by_name: t.initiated_by_name || "Fleet Manager",
        assigned_coordinator_email: t.assigned_coordinator_email || DEFAULT_COORDINATOR_EMAIL,
        participants: parseParticipants(t.participants_json),
        garage_id: t.garage_id || null,
        garage_name: t.garage_name || null,
        rdv_datetime: t.rdv_datetime || null,
        repair_cost: t.repair_cost ?? null,
        bon_de_commande: bonDeCommande,
        current_mileage: veh?.current_mileage ?? 0,
        last_vidange_km: veh?.lastVidangeOdoKM ?? 0,
        recent_tickets_30d: history30d.map((r) => ({
          id: r.id,
          ticket_type: r.ticket_type,
          status: r.status,
          created_at: r.created_at,
        })),
        message_count: t.chat_messages.length,
        last_message: lastMsg
          ? {
              id: lastMsg.id,
              message_type: lastMsg.message_type,
              sender_name: lastMsg.sender_name,
              body: lastMsg.body,
              created_at: lastMsg.created_at,
            }
          : null,
        messages: t.chat_messages.map((m) => {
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
        created_at: t.created_at,
        updated_at: t.updated_at,
        resolved_at: t.resolved_at,
      };
    });

    const openCount = threads.filter((t) => t.chat_status !== "COMPLETE").length;

    return NextResponse.json({
      success: true,
      openCount,
      threads,
    });
  } catch (error: any) {
    console.error("GET /api/ticket-chats error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des discussions tickets", details: error?.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ticket-chats
 * Initiates a new Messenger Ticket Chat from Encaissement (Aziz / Mehdi -> Salma).
 * Enforces duplicate guardrail on active (plate_number, ticket_type) threads.
 */
export async function POST(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const body = await request.json();

    // Mouad / Admin-only Direct Team Chat creation (1-on-1 with any team member)
    if (String(body.mode || "").toUpperCase() === "DIRECT_TEAM") {
      const callerEmail = (authResult.user.email || "").toLowerCase();
      const callerRole = (authResult.user.role || "").toUpperCase();
      if (callerEmail !== "mouad.koudia@gocab.io" && callerRole !== "ADMIN") {
        return NextResponse.json(
          { error: "Seul Mouad Koudia peut créer un chat direct avec l'équipe." },
          { status: 403 }
        );
      }

      const recipientEmail = String(body.recipient_email || "").trim().toLowerCase();
      const recipientName = String(body.recipient_name || "").trim() || recipientEmail;
      const initialText = String(body.initial_message || "").trim();

      if (!recipientEmail) {
        return NextResponse.json(
          { error: "Veuillez sélectionner un membre de l'équipe." },
          { status: 400 }
        );
      }

      const existingDirect = await prisma.maintenanceTicket.findFirst({
        where: {
          ticket_type: "TEAM_CHAT",
          assigned_coordinator_email: recipientEmail,
          chat_status: { in: ["START", "PENDING", "VALIDATE"] },
          is_archived: false,
        },
        orderBy: { updated_at: "desc" },
      });

      if (existingDirect) {
        return NextResponse.json({
          success: true,
          duplicateReused: true,
          ticketId: existingDirect.id,
          chat_status: existingDirect.chat_status,
        });
      }

      const adminEmail = (authResult.user.email || "").toLowerCase();
      const adminName = authResult.user.name || "Direction";

      const createdDirect = await prisma.maintenanceTicket.create({
        data: {
          vehicle_id: "TEAM_DIRECT",
          plate_number: "💬 ÉQUIPE",
          driver_name: recipientName,
          driver_phone: recipientEmail,
          ticket_type: "TEAM_CHAT",
          description: `Discussion directe ${adminName} ↔ ${recipientName}`,
          status: "OPEN",
          priority: "Normal",
          chat_status: "START",
          initiated_by_email: adminEmail,
          initiated_by_name: adminName,
          assigned_coordinator_email: recipientEmail,
          is_archived: false,
        },
      });

      const msgsToCreate: Prisma.TicketChatMessageCreateManyInput[] = [
        {
          ticket_id: createdDirect.id,
          sender_email: "system@gocab.io",
          sender_name: "Système GoCab",
          sender_role: "SYSTEM",
          message_type: "SYSTEM",
          body: `Discussion directe ouverte entre ${adminName} et ${recipientName}.`,
        },
      ];

      if (initialText) {
        msgsToCreate.push({
          ticket_id: createdDirect.id,
          sender_email: adminEmail,
          sender_name: adminName,
          sender_role: "ADMIN",
          message_type: "TEXT",
          body: initialText,
        });
      }

      await prisma.ticketChatMessage.createMany({ data: msgsToCreate });

      touchSyncState("tickets").catch(() => {});
      flushDatabaseSync().catch(() => {});

      return NextResponse.json({
        success: true,
        duplicateReused: false,
        ticketId: createdDirect.id,
        chat_status: "START",
      });
    }

    const rawPlate = String(body.plate_number || "").trim();
    const vehicleIdInput = String(body.vehicle_id || "").trim();
    const ticketType = normalizeTicketType(String(body.ticket_type || body.service || "Vidange"));
    const customNote = String(body.note || "").trim();

    if (!rawPlate && !vehicleIdInput) {
      return NextResponse.json(
        { error: "Immatriculation ou ID véhicule requis." },
        { status: 400 }
      );
    }

    // Run all 3 reads in a single parallel batch (1 round-trip instead of 3)
    const [vehicle, existingActive, activeUsers] = await Promise.all([
      prisma.vehicle.findFirst({
        where: vehicleIdInput ? { id: vehicleIdInput } : { plate_number: rawPlate },
        select: {
          id: true,
          plate_number: true,
          make_model: true,
          year: true,
          vin: true,
          status: true,
          hub_city: true,
          current_mileage: true,
          lastVidangeOdoKM: true,
          assigned_driver_name: true,
          assigned_driver_phone: true,
          assigned_supervisor: true,
          assigned_collector: true,
          insurance_expiry_date: true,
          vignette_expiry_date: true,
          technical_inspection_expiry: true,
          documents: true,
          driverProfile: {
            select: { fullName: true, phoneSanitized: true },
          },
        },
      }),
      prisma.maintenanceTicket.findFirst({
        where: {
          ...(rawPlate ? { plate_number: rawPlate } : { vehicle_id: vehicleIdInput }),
          ticket_type: ticketType,
          chat_status: { in: ["START", "PENDING", "VALIDATE"] },
          is_archived: false,
        },
        select: { id: true, chat_status: true },
        orderBy: { updated_at: "desc" },
      }),
      prisma.user.findMany({
        where: { isActive: true },
        select: { email: true, name: true, fullName: true, role: true },
      }),
    ]);

    if (existingActive) {
      return NextResponse.json({
        success: true,
        duplicateReused: true,
        ticketId: existingActive.id,
        chat_status: existingActive.chat_status,
      });
    }

    const resolvedPlate = vehicle?.plate_number || rawPlate;
    const resolvedVehicleId = vehicle?.id || vehicleIdInput || "UNASSIGNED";
    const resolvedDriverName =
      String(body.driver_name || "").trim() ||
      vehicle?.driverProfile?.fullName ||
      vehicle?.assigned_driver_name ||
      "Chauffeur GoCab";
    const resolvedDriverPhone =
      String(body.driver_phone || "").trim() ||
      vehicle?.driverProfile?.phoneSanitized ||
      vehicle?.assigned_driver_phone ||
      "";

    const initiatorEmail = (authResult.user.email || "").toLowerCase();
    const initiatorName = authResult.user.name || authResult.user.email || "Fleet Manager";
    const initiatorRole = authResult.user.role || "FLEET_PERF_MANAGER";
    const label = serviceDisplayLabel(ticketType);
    const slaDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // Compute auto-routed participants in memory from already-fetched activeUsers (0 extra DB queries)
    const byEmail = new Map(
      activeUsers.map((u) => [
        u.email.toLowerCase(),
        { email: u.email.toLowerCase(), name: u.fullName || u.name || u.email, role: u.role },
      ])
    );
    const isMehdi =
      resolveVehicleFleetManager({
        plate_number: resolvedPlate,
        assigned_collector: vehicle?.assigned_collector,
        assigned_supervisor: vehicle?.assigned_supervisor,
      }) === "mehdi elyattouti";
    const fleetMgrEmail = isMehdi
      ? "mehdi.elyattouti@gocab.io"
      : "mohamed.aziz@gocab.io";
    const fleetMgr: ChatParticipant = byEmail.get(fleetMgrEmail) || {
      email: fleetMgrEmail,
      name: isMehdi ? "Mehdi Elyattouti" : "Mohamed Aziz",
      role: "FLEET_PERF_MANAGER",
    };
    const salma: ChatParticipant = byEmail.get(DEFAULT_COORDINATOR_EMAIL) || {
      email: DEFAULT_COORDINATOR_EMAIL,
      name: "Salma Abouri",
      role: "FLEET_PERF_MANAGER",
    };
    const fieldSupervisors: ChatParticipant[] = activeUsers
      .filter((u) => u.role.toUpperCase() === "FIELD_SUPERVISOR")
      .map((u) => ({
        email: u.email.toLowerCase(),
        name: u.fullName || u.name || u.email,
        role: u.role,
      }));

    const autoParticipants: ChatParticipant[] = [];
    const addUnique = (p: ChatParticipant) => {
      const e = (p.email || "").toLowerCase();
      if (!e || autoParticipants.some((x) => x.email.toLowerCase() === e)) return;
      autoParticipants.push({ email: e, name: p.name, role: p.role });
    };
    addUnique({ email: initiatorEmail, name: initiatorName, role: initiatorRole });
    if (ticketType === "VEHICLE_RECOVERY") {
      addUnique(fleetMgr);
      fieldSupervisors.forEach(addUnique);
    } else if (ticketType === "GARAGE_RECOVERY") {
      addUnique(salma);
      fieldSupervisors.forEach(addUnique);
      addUnique(fleetMgr);
    } else {
      addUnique(fleetMgr);
      addUnique(salma);
    }

    const participantNames = autoParticipants.map((p) => p.name).join(", ");
    const kmInfo = vehicle?.current_mileage
      ? `, ${vehicle.current_mileage.toLocaleString("fr-FR")} km`
      : "";

    // Single nested write: creates ticket + both initial messages in 1 round-trip
    const createdTicket = await prisma.maintenanceTicket.create({
      data: {
        vehicle_id: resolvedVehicleId,
        plate_number: resolvedPlate,
        driver_name: resolvedDriverName,
        driver_phone: resolvedDriverPhone || null,
        ticket_type: ticketType,
        description:
          customNote ||
          `Demande ${label} initiée par ${initiatorName} pour ${resolvedDriverName} (${resolvedPlate}).`,
        status: "OPEN",
        priority:
          ticketType === "Accident" ||
          ticketType === "VEHICLE_RECOVERY" ||
          ticketType === "GARAGE_RECOVERY" ||
          ticketType === "Repair"
            ? "Urgent"
            : "Normal",
        sla_deadline: slaDeadline,
        chat_status: "START",
        initiated_by_email: initiatorEmail,
        initiated_by_name: initiatorName,
        assigned_coordinator_email: DEFAULT_COORDINATOR_EMAIL,
        participants_json: JSON.stringify(autoParticipants),
        is_archived: false,
        chat_messages: {
          create: [
            {
              sender_email: "system@gocab.io",
              sender_name: "Système GoCab",
              sender_role: "SYSTEM",
              message_type: "SYSTEM",
              body: `Ticket créé (${resolvedPlate} · ${label}) — 👥 Participants : ${participantNames}.`,
            },
            {
              sender_email: initiatorEmail,
              sender_name: initiatorName,
              sender_role: initiatorRole,
              message_type: "TEXT",
              body:
                customNote ||
                `Salam l'équipe, demande ${label} pour ${resolvedDriverName} (${resolvedPlate}${kmInfo}).`,
            },
          ],
        },
      },
      include: {
        chat_messages: {
          orderBy: { created_at: "asc" },
        },
      },
    });

    // Non-blocking sync so HTTP response returns immediately
    touchSyncState("tickets").catch(() => {});
    flushDatabaseSync().catch(() => {});

    let vehicleDocs: any[] = [];
    if (vehicle?.documents) {
      try {
        const parsed = JSON.parse(vehicle.documents);
        if (Array.isArray(parsed)) {
          vehicleDocs = parsed
            .filter((d: any) => d && (d.name || d.fileUrl || d.url))
            .map((d: any, idx: number) => ({
              id: d.id || `vdoc-${idx}`,
              name: d.name || d.label || d.category || `Document ${idx + 1}`,
              fileUrl: d.fileUrl || d.url || d.dataUrl || "",
              fileType: d.fileType || d.type || "",
              category: d.category || "Véhicule",
            }));
        }
      } catch {}
    }

    const lastMsg = createdTicket.chat_messages[createdTicket.chat_messages.length - 1] || null;
    const serializedThread = {
      id: createdTicket.id,
      vehicle_id: createdTicket.vehicle_id,
      plate_number: createdTicket.plate_number,
      make_model: vehicle?.make_model || "Dacia Logan",
      vehicle_info: vehicle
        ? {
            year: vehicle.year,
            vin: vehicle.vin || "",
            status: vehicle.status,
            hub_city: vehicle.hub_city || "Casablanca",
            fleet_manager_name: fleetMgr.name,
            insurance_expiry_date: vehicle.insurance_expiry_date || null,
            vignette_expiry_date: vehicle.vignette_expiry_date || null,
            technical_inspection_expiry: vehicle.technical_inspection_expiry || null,
            documents: vehicleDocs,
          }
        : null,
      driver_name: resolvedDriverName,
      driver_phone: resolvedDriverPhone,
      ticket_type: createdTicket.ticket_type,
      service_label: label,
      description: createdTicket.description,
      status: createdTicket.status,
      chat_status: "START",
      initiated_by_email: initiatorEmail,
      initiated_by_name: initiatorName,
      assigned_coordinator_email: DEFAULT_COORDINATOR_EMAIL,
      participants: autoParticipants,
      garage_id: null,
      garage_name: null,
      rdv_datetime: null,
      repair_cost: null,
      bon_de_commande: null,
      current_mileage: vehicle?.current_mileage ?? 0,
      last_vidange_km: vehicle?.lastVidangeOdoKM ?? 0,
      recent_tickets_30d: [],
      message_count: createdTicket.chat_messages.length,
      last_message: lastMsg
        ? {
            id: lastMsg.id,
            message_type: lastMsg.message_type,
            sender_name: lastMsg.sender_name,
            body: lastMsg.body,
            created_at: lastMsg.created_at,
          }
        : null,
      messages: createdTicket.chat_messages.map((m) => ({
        id: m.id,
        ticket_id: m.ticket_id,
        sender_email: m.sender_email,
        sender_name: m.sender_name,
        sender_role: m.sender_role,
        message_type: m.message_type,
        body: m.body,
        metadata: null,
        created_at: m.created_at,
      })),
      created_at: createdTicket.created_at,
      updated_at: createdTicket.updated_at,
      resolved_at: null,
    };

    return NextResponse.json({
      success: true,
      duplicateReused: false,
      ticketId: createdTicket.id,
      chat_status: "START",
      thread: serializedThread,
    });
  } catch (error: any) {
    console.error("POST /api/ticket-chats error:", error);
    return NextResponse.json(
      { error: "Erreur lors de l'initialisation du chat ticket", details: error?.message },
      { status: 500 }
    );
  }
}
