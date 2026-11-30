import { MAX_PROVIDER_RESULT_BYTES } from "@/lib/social/result-limits";

const hosts = ["freepik.com", "magnific.com", "fal.media", "magnific.ai", "storage.googleapis.com", "cdn-magnific.com"];
export class ResultDownloadError extends Error {
  constructor(message: string, public code: string, public retryable = false, public upstreamStatus?: number, public assetUrl?: string) { super(message); }
}
export function providerResultUrl(value: string) {
  let url: URL; try { url = new URL(value); } catch { throw new ResultDownloadError("Magnific devolvió un enlace de imagen inválido.", "RESULT_URL_INVALID"); }
  if (url.protocol !== "https:" || url.port || url.username || url.password || !hosts.some(host => url.hostname === host || url.hostname.endsWith("." + host))) throw new ResultDownloadError("El archivo usa un servidor de imágenes no admitido.", "RESULT_HOST_UNSUPPORTED");
  return url;
}
export function resultUrlExpiry(url: URL) {
  const token = url.searchParams.get("token") || "";
  const expiry = token.match(/(?:^|[~&])exp=(\d+)/)?.[1] || url.searchParams.get("Expires") || url.searchParams.get("expires");
  return expiry && /^\d+$/.test(expiry) ? Number(expiry) * 1000 : null;
}
export function resultImageType(bytes: Uint8Array) {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes.length >= 16 && ascii(4, 8) === "ftyp" && /avif|avis/.test(ascii(8, Math.min(bytes.length, 40)))) return "image/avif";
  throw new ResultDownloadError("El proveedor no devolvió un archivo de imagen válido. Conservamos la tarea para volver a consultarla.", "RESULT_NOT_IMAGE");
}
type TransferOptions = { signal?: AbortSignal; headerTimeoutMs?: number; idleTimeoutMs?: number; totalTimeoutMs?: number; segmentBytes?: number };
async function timed<T>(operation: Promise<T>, milliseconds: number, controller: AbortController) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => { timer = setTimeout(() => { const error = new DOMException("Image transfer timed out", "TimeoutError"); controller.abort(error); reject(error); }, milliseconds); })]);
  } finally { clearTimeout(timer); }
}
/** Each GET has a header deadline and an idle deadline. Progress never expires after 25 seconds. */
export async function downloadProviderResult(value: string, fetcher: typeof fetch = fetch, options: TransferOptions = {}) {
  let bytes: Uint8Array<ArrayBuffer>;
  if (/^data:image\/(?:png|jpeg|webp|avif);base64,/.test(value)) {
    const encoded = value.slice(value.indexOf(",") + 1);
    if (encoded.length > Math.ceil(MAX_PROVIDER_RESULT_BYTES / 3) * 4) throw new ResultDownloadError("El archivo del proveedor supera el tamaño de descarga admitido.", "RESULT_TOO_LARGE");
    try { bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0)); } catch { throw new ResultDownloadError("Magnific devolvió una imagen incompleta.", "RESULT_DATA_INVALID", true); }
  } else {
    let url = providerResultUrl(value);
    const overall = AbortSignal.timeout(options.totalTimeoutMs ?? 180_000);
    const signal = options.signal ? AbortSignal.any([options.signal, overall]) : overall;
    const segmentBytes = Math.max(1, Math.min(options.segmentBytes ?? 1_048_576, MAX_PROVIDER_RESULT_BYTES));
    const maxRequests = Math.ceil(MAX_PROVIDER_RESULT_BYTES / segmentBytes) + 3;
    const chunks: Uint8Array[] = []; let size = 0, total: number | undefined, validator: string | null = null, failures = 0, finished = false, rangeEnabled = true;
    for (let requestNumber = 0; requestNumber < maxRequests && !finished; requestNumber++) {
      options.signal?.throwIfAborted();
      const controller = new AbortController();
      const requestSignal = AbortSignal.any([signal, controller.signal]);
      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      try {
        signal.throwIfAborted();
        const start = size, end = Math.min(start + segmentBytes, total ?? MAX_PROVIDER_RESULT_BYTES) - 1;
        const headers: Record<string, string> = { Accept: "image/png,image/jpeg,image/webp,image/avif,*/*;q=0.8" };
        if (rangeEnabled) headers.Range = `bytes=${start}-${end}`;
        if (rangeEnabled && start && validator) headers["If-Range"] = validator;
        const visited = new Set<string>(); let response: Response | undefined;
        for (let hop = 0; hop <= 3; hop++) {
          if (visited.has(url.href)) throw new ResultDownloadError("El servidor de imágenes devolvió una redirección circular.", "RESULT_REDIRECT_LOOP");
          visited.add(url.href);
          response = await timed(fetcher(url, { method: "GET", headers, redirect: "manual", cache: "no-store", signal: requestSignal }), options.headerTimeoutMs ?? 25_000, controller);
          if (![301, 302, 303, 307, 308].includes(response.status)) break;
          const location = response.headers.get("location"); await response.body?.cancel();
          if (!location || hop === 3) throw new ResultDownloadError("El proveedor no entregó el archivo después de redirigir la descarga.", "RESULT_REDIRECT_LIMIT");
          url = providerResultUrl(new URL(location, url).href);
        }
        if (response && [400, 403, 416].includes(response.status) && rangeEnabled && (resultUrlExpiry(url) ?? Infinity) > Date.now()) {
          // Some signed CDNs reject Range. Try the identical URL once as a normal GET.
          await response.body?.cancel(); rangeEnabled = false; chunks.length = 0; size = 0; total = undefined; validator = null; continue;
        }
        if (!response?.ok) {
          const status = response?.status; await response?.body?.cancel();
          if (status === 403 && (resultUrlExpiry(url) ?? Infinity) <= Date.now()) throw new ResultDownloadError("La imagen está creada, pero Magnific devolvió un enlace vencido. La tarea se conserva para consultar el archivo de nuevo, sin generar otra imagen.", "RESULT_LINK_EXPIRED", false, status);
          throw new ResultDownloadError(status === 403 ? "Magnific terminó la imagen, pero su servidor rechazó la descarga (403). La tarea sigue disponible para volver a consultarla." : "El archivo de Magnific todavía no se pudo recuperar. No hace falta generar otra imagen.", "RESULT_HTTP", status === 403 || status === 404 || status === 409 || status === 429 || !!status && status >= 500, status, status === 403 ? url.href : undefined);
        }
        const length = Number(response.headers.get("content-length")), range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("content-range") || "");
        const currentValidator = response.headers.get("etag") || response.headers.get("last-modified");
        let responseEnd: number | undefined;
        if (response.status === 206) {
          if (!range || Number(range[1]) !== start || Number(range[2]) < start || Number(range[2]) >= Number(range[3]) || total !== undefined && total !== Number(range[3]) || start && validator && currentValidator !== validator) { await response.body?.cancel(); throw new ResultDownloadError("El servidor devolvió partes incompatibles de la imagen. La tarea se conserva.", "RESULT_RANGE_INVALID", true); }
          total = Number(range[3]); responseEnd = Number(range[2]) + 1;
        } else {
          // A server may ignore Range or If-Range. Its complete response replaces partial bytes.
          chunks.length = 0; size = 0; total = length > 0 && !response.headers.get("content-encoding") ? length : undefined;
          responseEnd = total;
        }
        validator = currentValidator;
        if (length > MAX_PROVIDER_RESULT_BYTES || (total ?? 0) > MAX_PROVIDER_RESULT_BYTES) { await response.body?.cancel(); throw new ResultDownloadError("El archivo del proveedor supera el tamaño de descarga admitido.", "RESULT_TOO_LARGE"); }
        reader = response.body?.getReader(); if (!reader) throw new ResultDownloadError("El proveedor devolvió una descarga vacía.", "RESULT_EMPTY", true);
        while (true) {
          const chunk = await timed(reader.read(), options.idleTimeoutMs ?? 30_000, controller); if (chunk.done) break;
          if (size + chunk.value.byteLength > MAX_PROVIDER_RESULT_BYTES) throw new ResultDownloadError("El archivo del proveedor supera el tamaño de descarga admitido.", "RESULT_TOO_LARGE");
          if (responseEnd !== undefined && size + chunk.value.byteLength > responseEnd) throw new ResultDownloadError("La transferencia no coincide con el tamaño de la imagen.", "RESULT_RANGE_INVALID", true);
          chunks.push(chunk.value); size += chunk.value.byteLength;
        }
        if (responseEnd !== undefined && size !== responseEnd) throw new TypeError("Incomplete image body");
        if (!size) throw new ResultDownloadError("El proveedor devolvió una imagen vacía.", "RESULT_EMPTY", true);
        finished = response.status !== 206 || size === total;
      } catch (error) {
        options.signal?.throwIfAborted();
        if (error instanceof ResultDownloadError) throw error;
        failures++;
        if (signal.aborted || failures >= 3) throw new ResultDownloadError(size ? "La transferencia de la imagen quedó incompleta. Podés consultar la misma tarea otra vez." : "La descarga de la imagen se interrumpió. Podés recuperar la misma tarea sin generar otra.", size ? "RESULT_INTERRUPTED" : "RESULT_NETWORK", true);
        // Resume this exact signed file from the next missing byte, without starting a generation.
      } finally { if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); } controller.abort(); }
    }
    if (!finished) throw new ResultDownloadError("La transferencia de la imagen quedó incompleta. Podés consultar la misma tarea otra vez.", "RESULT_INTERRUPTED", true);
    bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  }
  if (!bytes.length) throw new ResultDownloadError("El proveedor devolvió una imagen vacía.", "RESULT_EMPTY", true);
  return { bytes, contentType: resultImageType(bytes) };
}
