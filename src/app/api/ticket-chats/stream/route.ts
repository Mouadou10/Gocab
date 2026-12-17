import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/ticket-chats/stream
 * Real-time Server-Sent Events (SSE) push stream for sub-1-second chat delivery.
 * Works reliably even in background/minimized browser tabs (Chrome never throttles EventSource).
 */
export async function GET(request: Request) {
  const authResult = await requireAuth();
  if ("error" in authResult) return authResult.error;

  const viewerEmail = (authResult.user.email || "").toLowerCase();
  const viewerRole = (authResult.user.role || "").toUpperCase();
  const canViewFleetChats = [
    "ADMIN",
    "OPS_MANAGER",
    "FLEET_PERF_MANAGER",
    "FIELD_SUPERVISOR",
  ].includes(viewerRole);

  const { searchParams } = new URL(request.url);
  const sinceParam = searchParams.get("since");
  let cursorDate = sinceParam ? new Date(sinceParam) : new Date(Date.now() - 2000);
  if (isNaN(cursorDate.getTime())) {
    cursorDate = new Date(Date.now() - 2000);
  }
  const sentIds = new Set<string>();

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: any) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {}
      };

      // Tell browser to reconnect almost immediately (300ms) when the 50s Vercel stream rotates
      try {
        controller.enqueue(encoder.encode(`retry: 300\n\n`));
      } catch {}

      const startedAt = Date.now();
      const MAX_STREAM_MS = 48_000;
      const POLL_MS = 400;

      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

      while (!request.signal.aborted && Date.now() - startedAt < MAX_STREAM_MS) {
        try {
          const newMessages = await prisma.ticketChatMessage.findMany({
            where: {
              created_at: { gte: cursorDate },
            },
            include: {
              ticket: {
                select: {
                  id: true,
                  ticket_type: true,
                  plate_number: true,
                  driver_name: true,
                  chat_status: true,
                  initiated_by_email: true,
                  assigned_coordinator_email: true,
                  participants_json: true,
                },
              },
            },
            orderBy: { created_at: "asc" },
            take: 30,
          });

          for (const m of newMessages) {
            if (sentIds.has(m.id)) continue;
            sentIds.add(m.id);

            const t = m.ticket;
            if (!t) continue;

            // Enforce exact same privacy rules as GET /api/ticket-chats
            let isExplicitParticipant = false;
            if (t.participants_json) {
              try {
                const parsed = JSON.parse(t.participants_json);
                if (Array.isArray(parsed)) {
                  isExplicitParticipant = parsed.some(
                    (p: any) => String(p?.email || "").toLowerCase() === viewerEmail
                  );
                }
              } catch {}
            }

            if (!isExplicitParticipant) {
              if (t.ticket_type === "TEAM_CHAT") {
                const allowed =
                  viewerRole === "ADMIN" ||
                  viewerEmail === "mouad.koudia@gocab.io" ||
                  (t.assigned_coordinator_email || "").toLowerCase() === viewerEmail ||
                  (t.initiated_by_email || "").toLowerCase() === viewerEmail;
                if (!allowed) continue;
              } else if (!canViewFleetChats) {
                continue;
              }
            }

            let metadata: any = null;
            if (m.metadata_json) {
              try {
                metadata = JSON.parse(m.metadata_json);
              } catch {}
            }

            sendEvent("message", {
              ticketId: m.ticket_id,
              ticketType: t.ticket_type,
              plateNumber: t.plate_number,
              chatStatus: t.chat_status || "START",
              message: {
                id: m.id,
                ticket_id: m.ticket_id,
                sender_email: m.sender_email,
                sender_name: m.sender_name,
                sender_role: m.sender_role,
                message_type: m.message_type,
                body: m.body,
                metadata,
                created_at: m.created_at,
              },
            });

            const ts = new Date(m.created_at);
            if (ts.getTime() >= cursorDate.getTime()) {
              cursorDate = ts;
            }
          }
        } catch {
          // Keep stream alive across transient network blips
        }

        await sleep(POLL_MS);
      }

      // Cleanly rotate stream so EventSource seamlessly reconnects in 300ms
      try {
        controller.close();
      } catch {}
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform, must-revalidate",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
