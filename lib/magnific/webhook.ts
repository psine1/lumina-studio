import type { MagnificTask } from "@/types/generation";

/**
 * Magnific calls the receiver each time a task changes state. The request is signed with the
 * account's webhook secret: HMAC-SHA256 over `${webhook-id}.${webhook-timestamp}.${body}`, base64,
 * sent as space-separated `version,signature` pairs. See https://docs.magnific.com/webhooks
 */
const MAX_AGE_SECONDS = 300;
const KEEP_MS = 60 * 60 * 1000;
const MAX_TASKS = 500;
const TERMINAL = new Set(["COMPLETED", "SUCCEEDED", "FAILED", "ERROR"]);

type Delivery = { id: string | null; timestamp: string | null; signature: string | null; body: string };
export type WebhookCheck = { ok: true } | { ok: false; reason: "headers" | "stale" | "signature" };
type StoredTask = { task: MagnificTask; at: number };
type Store = { tasks: Map<string, StoredTask>; seen: Map<string, number> };

// One store per server process: kept on globalThis so dev reloads and route bundles share it.
const store: Store = ((globalThis as { __luminaMagnificWebhooks?: Store }).__luminaMagnificWebhooks ??= { tasks: new Map(), seen: new Map() });

function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

function fromBase64(value: string) {
  try { return Uint8Array.from(atob(value), character => character.charCodeAt(0)); } catch { return null; }
}

export async function verifyWebhook(delivery: Delivery, secret: string, now = Date.now()): Promise<WebhookCheck> {
  const { id, timestamp, signature, body } = delivery;
  if (!id || !timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "headers" };
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) return { ok: false, reason: "stale" };
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`${id}.${timestamp}.${body}`)));
  const matches = signature.split(/\s+/).some(entry => {
    const candidate = fromBase64(entry.slice(entry.indexOf(",") + 1));
    return !!candidate && sameBytes(candidate, expected);
  });
  return matches ? { ok: true } : { ok: false, reason: "signature" };
}

function prune(now: number) {
  for (const [key, at] of store.seen) if (now - at > KEEP_MS) store.seen.delete(key);
  for (const [key, value] of store.tasks) if (now - value.at > KEEP_MS) store.tasks.delete(key);
  while (store.tasks.size > MAX_TASKS) store.tasks.delete(store.tasks.keys().next().value!);
  while (store.seen.size > MAX_TASKS * 4) store.seen.delete(store.seen.keys().next().value!);
}

/** Stores one verified event. Returns what happened so the route can log it without the payload. */
export function recordWebhookEvent(eventId: string, payload: unknown, now = Date.now()): "stored" | "duplicate" | "ignored" {
  prune(now);
  if (store.seen.has(eventId)) return "duplicate";
  const record = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const data = (record.data && typeof record.data === "object" ? record.data : record) as Record<string, unknown>;
  const taskId = typeof data.task_id === "string" ? data.task_id : "", status = typeof data.status === "string" ? data.status : "";
  if (!/^[a-zA-Z0-9_-]{1,150}$/.test(taskId) || !status) return "ignored";
  store.seen.set(eventId, now);
  const previous = store.tasks.get(taskId)?.task.data?.status;
  // Events can arrive out of order: a finished task never goes back to in progress.
  if (previous && TERMINAL.has(previous.toUpperCase()) && !TERMINAL.has(status.toUpperCase())) return "ignored";
  const generated = Array.isArray(data.generated) ? data.generated.filter((item): item is string => typeof item === "string") : [];
  store.tasks.delete(taskId);
  store.tasks.set(taskId, { at: now, task: { data: { ...(data as NonNullable<MagnificTask["data"]>), task_id: taskId, status, generated } } });
  return "stored";
}

/** The task as last reported by a webhook, only once it has finished. */
export function finishedWebhookTask(taskId: string, now = Date.now()): MagnificTask | undefined {
  const entry = store.tasks.get(taskId);
  if (!entry || now - entry.at > KEEP_MS || !TERMINAL.has((entry.task.data?.status || "").toUpperCase())) return undefined;
  return entry.task;
}

/** Public address Magnific should call. Only sent when both the address and the secret are configured. */
export function webhookUrl() {
  const value = process.env.MAGNIFIC_WEBHOOK_URL?.trim();
  if (!value || !process.env.MAGNIFIC_WEBHOOK_SECRET?.trim()) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch { return undefined; }
}

export function clearWebhookStore() { store.tasks.clear(); store.seen.clear(); }
