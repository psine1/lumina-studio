// Checks the Magnific webhook receiver against a running server. No call reaches Magnific and no credits are used.
// Usage: node scripts/verify-magnific-webhook.mjs [http://127.0.0.1:5173]
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const origin = process.argv[2] || "http://127.0.0.1:5173";
const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const secret = /^MAGNIFIC_WEBHOOK_SECRET=(.+)$/m.exec(env)?.[1].trim();
assert(secret, "MAGNIFIC_WEBHOOK_SECRET is empty in .env.local");

const sign = (id, timestamp, body, key = secret) => createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
const now = () => String(Math.floor(Date.now() / 1000));
async function deliver({ id = randomUUID(), timestamp = now(), body, signature, headers }) {
  const response = await fetch(`${origin}/api/magnific/webhook`, { method: "POST", body, headers: headers ?? { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": signature ?? `v1,${sign(id, timestamp, body)}` } });
  return response.status;
}
const status = async task => (await fetch(`${origin}/api/social/generations/${task}`)).json();

const task = `webhook-test-${randomUUID()}`;
const finished = JSON.stringify({ task_id: task, status: "COMPLETED", generated: ["https://example.com/result.png"] });
const running = JSON.stringify({ task_id: task, status: "IN_PROGRESS", generated: [] });

assert.equal(await deliver({ body: finished, headers: { "content-type": "application/json" } }), 400, "missing headers");
assert.equal(await deliver({ body: finished, signature: "v1," + sign("x", now(), finished, "wrong-secret") }), 401, "wrong secret");
{ const id = randomUUID(), timestamp = now(); assert.equal(await deliver({ id, timestamp, body: finished.replace("COMPLETED", "FAILED"), signature: `v1,${sign(id, timestamp, finished)}` }), 401, "tampered body"); }
{ const old = String(Math.floor(Date.now() / 1000) - 3600); assert.equal(await deliver({ timestamp: old, body: finished }), 401, "old request"); }
assert.equal(await deliver({ body: "not json" }), 400, "invalid body");

const eventId = randomUUID();
assert.equal(await deliver({ id: eventId, body: finished }), 204, "valid delivery");
assert.equal(await deliver({ id: eventId, body: finished }), 204, "retry of the same event");
{ const id = randomUUID(), timestamp = now(); assert.equal(await deliver({ id, timestamp, body: running, signature: `v0,AAAA v1,${sign(id, timestamp, running)}` }), 204, "late in-progress event, rotated signatures"); }

// The task id does not exist at Magnific, so this answer can only come from the receiver's store.
assert.deepEqual(await status(task), { status: "completed", hasImage: true, taskId: task });
console.log("Magnific webhook: missing headers, wrong secret, tampered body, old request and invalid body rejected; valid, repeated and out-of-order deliveries accepted; finished task served without a provider call.");
