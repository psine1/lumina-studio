// Read-only diagnostics. Never creates, edits or retries a generation.
// node --env-file=.env.local scripts/diagnose-result-download.mjs [task-id] [--download]
import { mkdir, writeFile } from "node:fs/promises";
const origin = "https://api.magnific.com/v1/ai/text-to-image/nano-banana-pro";
const key = process.env.MAGNIFIC_API_KEY;
if (!key) throw new Error("MAGNIFIC_API_KEY_MISSING");
const requestedId = process.argv[2];
const saveDownload = process.argv.includes("--download");
const rangeProbe = process.argv.includes("--range");
if (requestedId && !/^[A-Za-z0-9_-]{1,150}$/.test(requestedId)) throw new Error("Invalid task ID");

async function readTask(path) {
  const response = await fetch(path, { method: "GET", headers: { "x-magnific-api-key": key, "Cache-Control": "no-cache, no-store" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error("Provider status query failed: " + response.status);
  return response.json();
}
const payload = await readTask(requestedId ? origin + "/" + requestedId : origin);
const data = payload.data;
const tasks = requestedId ? [data] : Array.isArray(data) ? data : Array.isArray(data?.tasks) ? data.tasks : Array.isArray(payload.tasks) ? payload.tasks : [];
if (!requestedId) {
  // Listing task metadata does not fetch their images or expose signed links.
  console.log(JSON.stringify({ totalTasks: tasks.length, recent: tasks.slice(0, 5).map(task => ({ id: task.task_id || task.id, status: task.status })) }));
} else {
  const task = tasks[0] || {}, asset = task.generated?.[0];
  const report = { id: task.task_id || task.id || requestedId, status: task.status, images: task.generated?.length ?? 0 };
  if (typeof asset === "string" && asset.startsWith("https://")) {
    const url = new URL(asset);
    const hosts = ["freepik.com", "magnific.com", "fal.media", "magnific.ai", "storage.googleapis.com", "cdn-magnific.com"];
    if (url.port || url.username || url.password || !hosts.some(host => url.hostname === host || url.hostname.endsWith("." + host))) throw new Error("Unsupported image host");
    report.assetHost = url.hostname;
    const expiry = (url.searchParams.get("token") || "").match(/(?:^|[~&])exp=(\d+)/)?.[1] || url.searchParams.get("Expires") || url.searchParams.get("expires");
    if (expiry && /^\d+$/.test(expiry)) report.expiresAt = new Date(Number(expiry) * 1000).toISOString();
    try {
      // Fetch only the exact signed URL returned for this task. Do not follow redirects.
      const started = Date.now();
      const response = await fetch(url, { method: "GET", headers: rangeProbe ? { Range: "bytes=0-65535" } : {}, redirect: "manual", signal: AbortSignal.timeout(saveDownload ? 180_000 : 25_000) });
      report.httpStatus = response.status; report.contentType = response.headers.get("content-type"); report.contentLength = response.headers.get("content-length");
      report.contentRange = response.headers.get("content-range"); report.acceptRanges = response.headers.get("accept-ranges");
      console.log(JSON.stringify({ id: report.id, ...report, headersMs: Date.now() - started }));
      const reader = response.body?.getReader();
      if (reader) {
        const chunks = []; let bytes = 0;
        const progress = setInterval(() => console.log(JSON.stringify({ id: report.id, bytes, elapsedMs: Date.now() - started })), 15_000);
        try {
          do {
            const part = await reader.read(); if (part.done) break;
            if (!bytes) report.signature = Array.from(part.value.subarray(0, 12)).map(value => value.toString(16).padStart(2, "0")).join("");
            bytes += part.value.length; if (bytes > 32_000_000) throw new Error("Image exceeds download limit");
            if (!saveDownload || !response.ok) break;
            chunks.push(part.value);
          } while (true);
          report.downloadBytes = bytes; report.elapsedMs = Date.now() - started;
          if (saveDownload && response.ok && bytes) {
            const path = "work/recovered-" + requestedId + ".image";
            await mkdir("work", { recursive: true }); await writeFile(path, Buffer.concat(chunks)); report.savedTo = path;
          }
        } finally { clearInterval(progress); await reader.cancel(); reader.releaseLock(); }
      }
    } catch (error) { report.downloadError = error.name; }
  }
  console.log(JSON.stringify(report));
}
