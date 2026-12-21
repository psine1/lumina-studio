import { recordWebhookEvent, verifyWebhook } from "@/lib/magnific/webhook";

const MAX_BODY_BYTES = 1_000_000;
const noStore = { "Cache-Control": "no-store" };

/** Receives Magnific task updates. Only signed requests are accepted; the payload is never logged. */
export async function POST(request: Request) {
  const secret = process.env.MAGNIFIC_WEBHOOK_SECRET?.trim();
  if (!secret) return Response.json({ error: "Falta configurar MAGNIFIC_WEBHOOK_SECRET en el servidor." }, { status: 503, headers: noStore });
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return Response.json({ error: "Solicitud demasiado grande." }, { status: 413, headers: noStore });
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return Response.json({ error: "Solicitud demasiado grande." }, { status: 413, headers: noStore });
  const eventId = request.headers.get("webhook-id");
  const check = await verifyWebhook({ id: eventId, timestamp: request.headers.get("webhook-timestamp"), signature: request.headers.get("webhook-signature"), body }, secret);
  if (!check.ok) return Response.json({ error: "Firma inválida." }, { status: check.reason === "headers" ? 400 : 401, headers: noStore });
  let payload: unknown;
  try { payload = JSON.parse(body); } catch { return Response.json({ error: "Cuerpo inválido." }, { status: 400, headers: noStore }); }
  recordWebhookEvent(eventId!, payload);
  return new Response(null, { status: 204, headers: noStore });
}
