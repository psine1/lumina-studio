import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import ts from "typescript";

// Run the real TypeScript services with Node's test facilities, without another dependency.
const moduleCache = new Map();
async function moduleUrl(path) {
  if (moduleCache.has(path.href)) return moduleCache.get(path.href);
  if (path.pathname.endsWith(".json")) return `data:text/javascript;base64,${Buffer.from(`export default ${await readFile(path, "utf8")}`).toString("base64")}`;
  let code = ts.transpileModule(await readFile(path, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  const imports = [...code.matchAll(/from\s+["']([^"']+)["']/g)];
  for (const match of imports) {
    const specifier = match[1];
    const resolved = specifier.startsWith("@/") ? await moduleUrl(new URL(`../${specifier.slice(2)}${specifier.endsWith(".json") ? "" : ".ts"}`, import.meta.url)) : specifier.startsWith(".") ? await moduleUrl(new URL(specifier.endsWith(".json") ? specifier : `${specifier}.ts`, path)) : import.meta.resolve(specifier === "next/server" ? "next/server.js" : specifier);
    code = code.replace(match[0], `from ${JSON.stringify(resolved)}`);
  }
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  moduleCache.set(path.href, url);
  return url;
}

const download = await import(await moduleUrl(new URL("../lib/magnific/result-download.ts", import.meta.url)));
const recovery = await import(await moduleUrl(new URL("../lib/social/recover-result.ts", import.meta.url)));
const limits = await import(await moduleUrl(new URL("../lib/social/result-limits.ts", import.meta.url)));
const fixture = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const png = new Uint8Array(Buffer.from(fixture, "base64")), jpeg = Uint8Array.from([255, 216, 255, 224, 0, 16, 255, 217]);
const webp = new Uint8Array(Buffer.from("RIFF0000WEBPVP8 ")), avif = new Uint8Array(Buffer.from("0000ftypavif0000"));
const imageUrl = "https://cdn-magnific.freepik.com/owned-result.png?token=not-real&size=stable";
let unexpected = 0;
globalThis.fetch = async () => { unexpected++; throw new Error("No live network in recovery tests"); };
assert.equal(download.resultImageType(png), "image/png");
assert.equal(download.resultImageType(jpeg), "image/jpeg");
assert.equal(download.resultImageType(webp), "image/webp");
assert.equal(download.resultImageType(avif), "image/avif");
assert.throws(() => download.resultImageType(new Uint8Array(Buffer.from("<html>denied</html>"))), download.ResultDownloadError);
for (const url of ["http://cdn-magnific.freepik.com/file", "https://127.0.0.1/file", "https://cdn-magnific.freepik.com.evil.test/file", "https://user:password@cdn-magnific.freepik.com/file"]) assert.throws(() => download.providerResultUrl(url));
const genericMime = await download.downloadProviderResult(imageUrl, async (_url, init) => { assert.equal(init.method, "GET"); assert.equal(init.redirect, "manual"); assert.equal(new Headers(init.headers).has("x-magnific-api-key"), false); return new Response(png, { headers: { "Content-Type": "application/octet-stream" } }); });
assert.equal(genericMime.contentType, "image/png"); assert.deepEqual(genericMime.bytes, png);
const base64 = await download.downloadProviderResult("data:image/png;base64," + Buffer.from(jpeg).toString("base64"));
assert.equal(base64.contentType, "image/jpeg", "Actual bytes determine the format, including raw JPEG returned as base64");
let redirects = 0;
const redirected = await download.downloadProviderResult(imageUrl, async (_url, init) => { assert.equal(init.method, "GET"); redirects++; return redirects === 1 ? new Response(null, { status: 302, headers: { Location: "/real-result.png" } }) : new Response(png); });
assert.equal(redirects, 2); assert.deepEqual(redirected.bytes, png);
let outsideCalls = 0;
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => { outsideCalls++; return new Response(null, { status: 302, headers: { Location: "https://127.0.0.1/private" } }); }), download.ResultDownloadError);
assert.equal(outsideCalls, 1, "Redirect destinations are validated before fetching them");
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => new Response(null, { status: 302, headers: { Location: imageUrl } })), error => error.code === "RESULT_REDIRECT_LOOP");
const expiredUrl = new URL(imageUrl); expiredUrl.searchParams.set("token", "exp=" + (Math.floor(Date.now() / 1000) - 60) + "~acl=/*~hmac=not-real");
await assert.rejects(() => download.downloadProviderResult(expiredUrl.href, async () => new Response("denied", { status: 403 })), error => error.code === "RESULT_LINK_EXPIRED" && !error.retryable && !error.message.includes("not-real"));
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => new Response("denied", { status: 403 })), error => error.code === "RESULT_HTTP" && error.retryable && error.upstreamStatus === 403);
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => { throw new TypeError("Network"); }), error => error.code === "RESULT_NETWORK" && error.retryable);
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => new Response("")), error => error.code === "RESULT_EMPTY");
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => new Response("<html>blocked</html>", { headers: { "Content-Type": "image/png" } })), error => error.code === "RESULT_NOT_IMAGE");
const aboveOldLimit = new Uint8Array(limits.MAX_STORED_RESULT_BYTES + 100); aboveOldLimit.set(png);
const large = await download.downloadProviderResult(imageUrl, async () => new Response(aboveOldLimit));
assert.equal(large.bytes.length, aboveOldLimit.length, "Provider PNGs above the old 10 MB transfer limit can be recovered");
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => new Response(png, { headers: { "Content-Length": String(limits.MAX_PROVIDER_RESULT_BYTES + 1) } })), error => error.code === "RESULT_TOO_LARGE");
let brokenRequests = 0;
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => { brokenRequests++; let first = true; return new Response(new ReadableStream({ pull(controller) { if (first) { first = false; controller.enqueue(png.subarray(0, 10)); } else controller.error(new Error("Disconnected")); } })); }), error => error.code === "RESULT_INTERRUPTED");
assert.equal(brokenRequests, 3, "An interrupted source has a bounded number of GET attempts");
let slowPart = 0;
const slowImage = await download.downloadProviderResult(imageUrl, async (_url, init) => new Response(new ReadableStream({ async pull(controller) { await new Promise(resolve => setTimeout(resolve, 8)); assert.equal(init.signal.aborted, false, "The header deadline must stop once the headers arrive"); if (slowPart >= png.length) controller.close(); else { controller.enqueue(png.slice(slowPart, slowPart + 15)); slowPart += 15; } } }), { headers: { "Content-Length": String(png.length) } }), { headerTimeoutMs: 5, idleTimeoutMs: 100, totalTimeoutMs: 1000 });
assert.deepEqual(slowImage.bytes, png, "An active download can outlive the header deadline");
const ranges = [];
const resumed = await download.downloadProviderResult(imageUrl, async (_url, init) => {
  const match = /^bytes=(\d+)-(\d+)$/.exec(new Headers(init.headers).get("range")); const start = Number(match[1]), end = Math.min(Number(match[2]), png.length - 1); ranges.push(start);
  assert.equal(init.method, "GET"); if (start) assert.equal(new Headers(init.headers).get("if-range"), '"same-image"');
  let sent = false;
  const body = ranges.length === 1 ? new ReadableStream({ pull(controller) { if (!sent) { sent = true; controller.enqueue(png.slice(0, 10)); } else controller.error(new Error("Connection reset after 10 bytes")); } }) : png.slice(start, end + 1);
  return new Response(body, { status: 206, headers: { "Content-Range": `bytes ${start}-${end}/${png.length}`, ETag: '"same-image"' } });
}, { segmentBytes: 24 });
assert.deepEqual(resumed.bytes, png); assert.deepEqual(ranges, [0, 10, 34, 58], "Resume at the next missing byte without dropping the downloaded data");
let ignoredRanges = 0;
const wholeAfterReset = await download.downloadProviderResult(imageUrl, async () => { ignoredRanges++; if (ignoredRanges > 1) return new Response(png); let sent = false; return new Response(new ReadableStream({ pull(controller) { if (!sent) { sent = true; controller.enqueue(png.slice(0, 10)); } else controller.error(new Error("Connection reset")); } })); });
assert.deepEqual(wholeAfterReset.bytes, png, "A server returning 200 replaces partial bytes instead of duplicating them");
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => new Response(png, { status: 206, headers: { "Content-Range": `bytes 1-${png.length}/${png.length + 1}` } })), error => error.code === "RESULT_RANGE_INVALID");
let rejectedRanges = 0;
const withoutRange = await download.downloadProviderResult(imageUrl, async (_url, init) => { rejectedRanges++; return new Headers(init.headers).has("range") ? new Response("Range unsupported", { status: 403 }) : new Response(png); });
assert.deepEqual(withoutRange.bytes, png); assert.equal(rejectedRanges, 2, "Signed CDNs that reject ranges still support an ordinary GET");
let stalledRequests = 0;
await assert.rejects(() => download.downloadProviderResult(imageUrl, async () => { stalledRequests++; return new Response(new ReadableStream({ pull() {} })); }, { idleTimeoutMs: 5, totalTimeoutMs: 1000 }), error => error.code === "RESULT_NETWORK");
assert.equal(stalledRequests, 3, "A stalled transfer is bounded and canceled");
let encodes = 0;
const smallBlob = new Blob([png], { type: "image/png" });
assert.equal(await recovery.prepareRecoveredImage(smallBlob, async () => { encodes++; throw new Error("Must not re-encode small files"); }), smallBlob);
assert.equal(encodes, 0, "Normal-size images remain byte-for-byte unchanged");
const largeBlob = new Blob([aboveOldLimit], { type: "image/png" });
const stored = await recovery.prepareRecoveredImage(largeBlob, async blob => { encodes++; assert.equal(blob, largeBlob); return new Blob([jpeg], { type: "image/jpeg" }); });
assert.equal(encodes, 1); assert.equal(stored.type, "image/jpeg"); assert(stored.size <= limits.MAX_STORED_RESULT_BYTES);
const convertedAvif = await recovery.prepareRecoveredImage(new Blob([avif], { type: "image/avif" }), async () => new Blob([jpeg], { type: "image/jpeg" }));
assert.equal(convertedAvif.type, "image/jpeg");
await assert.rejects(() => recovery.prepareRecoveredImage(largeBlob, async () => new Blob(["bad"], { type: "text/html" })), recovery.ResultRecoveryError);

const toData = async blob => "data:" + blob.type + ";base64," + Buffer.from(await blob.arrayBuffer()).toString("base64");
let gets = [], retries = [], delays = [];
const result = await recovery.recoverResultImage("existing-task", "nano-banana-pro", { fetcher: async (url, init) => { gets.push([String(url), init.method]); return gets.length === 1 ? Response.json({ error: "Transient CDN error", retryable: true }, { status: 502 }) : new Response(png, { headers: { "Content-Type": "image/png" } }); }, onRetry: attempt => retries.push(attempt), wait: async ms => { delays.push(ms); }, store: toData });
assert.equal(result, "data:image/png;base64," + fixture); assert.equal(gets.length, 2); assert.equal(gets[0][0], gets[1][0]); assert(gets.every(([, method]) => method === "GET")); assert.deepEqual(retries, [2]); assert.deepEqual(delays, [1200]);
const directCalls = [];
const fromBrowser = await recovery.recoverResultImage("same-paid-task", "nano-banana-pro", { fetcher: async (url, init) => { directCalls.push(String(url)); assert.equal(init.method, "GET"); if (String(url).startsWith("/api/")) return Response.json({ error: "CDN blocked server", retryable: true, code: "RESULT_HTTP", directAssetUrl: imageUrl }, { status: 502 }); assert.equal(init.mode, "cors"); assert.equal(init.credentials, "omit"); assert.equal(init.redirect, "error"); assert.equal(new Headers(init.headers).has("x-magnific-api-key"), false); return new Response(png, { headers: { "Content-Type": "application/octet-stream" } }); }, wait: async () => {}, store: toData });
assert.equal(fromBrowser, "data:image/png;base64," + fixture); assert.equal(directCalls.length, 2);
let invalidFallbackCalls = 0;
await assert.rejects(() => recovery.recoverResultImage("same-paid-task", "nano-banana-pro", { fetcher: async (url, init) => { invalidFallbackCalls++; assert(String(url).startsWith("/api/"), "No fetch may reach an untrusted fallback host"); assert.equal(init.method, "GET"); return Response.json({ error: "Blocked", retryable: false, directAssetUrl: "https://evil.test/private" }, { status: 502 }); }, wait: async () => {}, store: toData }));
assert.equal(invalidFallbackCalls, 1);
let deniedGets = 0;
await assert.rejects(() => recovery.recoverResultImage("same-paid-task", "nano-banana-pro", { fetcher: async (_url, init) => { assert.equal(init.method, "GET"); deniedGets++; return Response.json({ error: "Expired file", code: "RESULT_LINK_EXPIRED", retryable: false }, { status: 502 }); }, wait: async () => {}, store: toData }), error => error.code === "RESULT_LINK_EXPIRED");
assert.equal(deniedGets, 1, "A permanent download error does not retry generation or hammer a known expired URL");
let transientGets = 0;
await assert.rejects(() => recovery.recoverResultImage("same-paid-task", "nano-banana-pro", { fetcher: async (_url, init) => { assert.equal(init.method, "GET"); transientGets++; return Response.json({ error: "Still unavailable", retryable: true }, { status: 503 }); }, wait: async () => {}, store: toData }));
assert.equal(transientGets, 3, "Read-only retries are bounded");
const abort = new AbortController(); abort.abort();
await assert.rejects(() => recovery.recoverResultImage("same-paid-task", "nano-banana-pro", { signal: abort.signal, fetcher: async () => { throw new Error("Must not fetch after abort"); } }), error => error.name === "AbortError");

process.env.MAGNIFIC_API_KEY = "test-only-key";
const { GET } = await import(await moduleUrl(new URL("../app/api/social/generations/[id]/route.ts", import.meta.url)));
let apiReads = [], downloads = 0, posts = 0, upstreamMode = "ok";
globalThis.fetch = async (url, init = {}) => {
  url = String(url); if (init.method === "POST") { posts++; throw new Error("Recovery must never POST"); }
  if (url.startsWith("https://api.magnific.com/")) { apiReads.push(url); assert.equal(new Headers(init.headers).get("x-magnific-api-key"), "test-only-key"); return Response.json({ data: { task_id: "existing-task", status: "COMPLETED", generated: [upstreamMode === "expired" ? expiredUrl.href : imageUrl] } }); }
  downloads++; assert.equal(new Headers(init.headers).has("x-magnific-api-key"), false);
  return upstreamMode !== "ok" ? new Response("denied", { status: 403 }) : new Response(png, { headers: { "Content-Type": "application/octet-stream" } });
};
const context = { params: Promise.resolve({ id: "existing-task" }) };
const metadata = await GET(new Request("http://localhost/api/social/generations/existing-task?model=nano-banana-pro"), context);
assert.equal(metadata.status, 200); assert.equal((await metadata.json()).hasImage, true); assert.equal(downloads, 0);
const recovered = await GET(new Request("http://localhost/api/social/generations/existing-task?asset=1&model=nano-banana-pro"), context);
assert.equal(recovered.status, 200); assert.equal(recovered.headers.get("content-type"), "image/png"); assert.deepEqual(new Uint8Array(await recovered.arrayBuffer()), png); assert(apiReads.at(-1).includes("_result=")); assert.equal(posts, 0);
const logs = [], originalError = console.error;
try {
  console.error = (...args) => logs.push(args);
  upstreamMode = "expired";
  const expired = await GET(new Request("http://localhost/api/social/generations/existing-task?asset=1&model=nano-banana-pro"), context);
  assert.equal(expired.status, 502); const detail = await expired.json();
  assert.equal(detail.taskId, "existing-task"); assert.equal(detail.code, "RESULT_LINK_EXPIRED"); assert.equal(detail.retryable, false); assert.equal(detail.stage, "result-download"); assert.equal(posts, 0);
  assert.equal(detail.directAssetUrl, undefined, "Expired links never offer a browser fallback");
  upstreamMode = "server-blocked";
  const blocked = await GET(new Request("http://localhost/api/social/generations/existing-task?asset=1&model=nano-banana-pro"), context);
  const fallback = await blocked.json(); assert.equal(blocked.status, 502); assert.equal(fallback.code, "RESULT_HTTP"); assert.equal(fallback.retryable, true); assert.equal(fallback.directAssetUrl, imageUrl); assert.equal(posts, 0);
} finally { console.error = originalError; }
assert(!JSON.stringify(logs).includes("not-real")); assert(!JSON.stringify(logs).includes("test-only-key")); assert(!JSON.stringify(logs).includes("https://"));
assert.equal(unexpected, 0);
console.log("Result recovery: verified image signatures, binary CDN MIME, bounded safe redirects, 10+ MB transfers, unchanged small images, storage normalization, expired-link errors, bounded GET-only retries, cancellation, fresh task lookup and credential-safe logging passed. No live calls or paid generations; browser image encoding uses a test adapter.");
