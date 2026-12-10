import { json, originAllowed } from "./_admin.js";
import { readKioskTicketProof, zendeskBase } from "./_oauth.js";
import { allowRequest } from "./_traffic.js";

export async function onRequestPost({ request, env }) {
  if (!originAllowed(request)) return json({ error: "forbidden" }, 403);
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return json({ error: "invalid_request" }, 415);
  if (Number(request.headers.get("Content-Length") || 0) > 1024) return json({ error: "invalid_request" }, 413);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (typeof body?.conversationId !== "string" || !/^[a-z0-9-]{8,64}$/i.test(body.conversationId)) return json({ error: "invalid_request" }, 400);
  const requesterId = await readKioskTicketProof(body.proof, env);
  if (!requesterId) return json({ error: "unauthorized" }, 401);
  if (!allowRequest(request, `kiosk-ticket:${requesterId}`, 12)) return json({ error: "rate_limited" }, 429);
  const base = zendeskBase(env);
  const token = env.ZENDESK_KIOSK_TICKETS_TOKEN;
  if (!base || !token) return json({ error: "ticket_lookup_unavailable" }, 503);
  try {
    const response = await fetch(`${base}/api/v2/tickets/messaging/conversations/${body.conversationId}/ticket`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(6000)
    });
    if (response.status === 404) return json({ ticket: null });
    if (!response.ok) return json({ error: "ticket_lookup_unavailable" }, 503);
    const { ticket } = await response.json();
    if (ticket?.requester_id !== requesterId || !Number.isSafeInteger(ticket?.id) || ticket.id < 1) return json({ ticket: null });
    return json({ ticket: ticket.id });
  } catch { return json({ error: "ticket_lookup_unavailable" }, 503); }
}
