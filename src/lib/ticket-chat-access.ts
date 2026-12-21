/**
 * ticket-chat-access.ts
 *
 * Centralized visibility/access control for Ticket Chats across GET list,
 * SSE real-time stream, summary heartbeat, and single-thread fetch.
 *
 * Rules:
 * - Oversight roles (ADMIN, OPS_MANAGER, mouad.koudia@gocab.io) can view all threads.
 * - If participants_json contains at least one participant, ONLY those participants
 *   (plus the initiator) can see/receive the conversation.
 * - Otherwise (e.g. TEAM_CHAT or legacy tickets without participants_json), ONLY
 *   the initiator and assigned coordinator can see/receive the conversation.
 */
export function canUserAccessTicketChat(params: {
  viewerEmail: string;
  viewerRole: string;
  ticket: {
    ticket_type?: string | null;
    participants_json?: string | null;
    initiated_by_email?: string | null;
    assigned_coordinator_email?: string | null;
  };
}): boolean {
  const email = (params.viewerEmail || "").trim().toLowerCase();
  const role = (params.viewerRole || "").trim().toUpperCase();
  if (!email) return false;

  if (
    role === "ADMIN" ||
    role === "OPS_MANAGER" ||
    email === "mouad.koudia@gocab.io"
  ) {
    return true;
  }

  const initiatorEmail = (params.ticket.initiated_by_email || "").trim().toLowerCase();
  const coordinatorEmail = (params.ticket.assigned_coordinator_email || "").trim().toLowerCase();

  let participants: Array<{ email?: string }> = [];
  if (params.ticket.participants_json) {
    try {
      const parsed = JSON.parse(params.ticket.participants_json);
      if (Array.isArray(parsed)) {
        participants = parsed;
      }
    } catch {
      participants = [];
    }
  }

  if (participants.length > 0) {
    const isExplicitParticipant = participants.some(
      (p) => String(p?.email || "").trim().toLowerCase() === email
    );
    return isExplicitParticipant || (Boolean(initiatorEmail) && email === initiatorEmail);
  }

  return (
    (Boolean(initiatorEmail) && email === initiatorEmail) ||
    (Boolean(coordinatorEmail) && email === coordinatorEmail)
  );
}
