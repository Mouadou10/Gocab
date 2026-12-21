/**
 * ticket-chat-access.ts
 *
 * Centralized visibility/access control for Ticket Chats across GET list,
 * SSE real-time stream, summary heartbeat, and single-thread fetch.
 *
 * Rules:
 * - Global oversight is exclusively reserved for mouad.koudia@gocab.io.
 * - If participants_json contains at least one participant, ONLY those participants
 *   (plus the initiator — and for TEAM_CHAT, the assigned coordinator/recipient)
 *   can see/receive the conversation.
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
  if (!email) return false;

  if (email === "mouad.koudia@gocab.io") {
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
    const isTeamCoordinator =
      params.ticket.ticket_type === "TEAM_CHAT" &&
      Boolean(coordinatorEmail) &&
      email === coordinatorEmail;
    return (
      isExplicitParticipant ||
      (Boolean(initiatorEmail) && email === initiatorEmail) ||
      isTeamCoordinator
    );
  }

  return (
    (Boolean(initiatorEmail) && email === initiatorEmail) ||
    (Boolean(coordinatorEmail) && email === coordinatorEmail)
  );
}
