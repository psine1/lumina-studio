import { MAX_STORED_RESULT_BYTES } from "./result-limits";
import { downloadProviderResult } from "@/lib/magnific/result-download";

export class ResultRecoveryError extends Error {
  constructor(message: string, public retryable = false, public code = "RESULT_DOWNLOAD") { super(message); }
}
function throwIfAborted(signal?: AbortSignal) { signal?.throwIfAborted(); }
async function encodeLargeImage(blob: Blob, signal?: AbortSignal) {
  const source = URL.createObjectURL(blob), image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = source; await image.decode(); throwIfAborted(signal);
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 36_000_000) throw new ResultRecoveryError("La imagen supera las dimensiones que se pueden guardar en esta app. La tarea permanece disponible.");
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d"); if (!context) throw new ResultRecoveryError("El navegador no pudo preparar la imagen para guardarla.");
    context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0);
    for (const quality of [.98, .95, .92, .88]) {
      throwIfAborted(signal);
      const encoded = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new ResultRecoveryError("No se pudo guardar la imagen descargada.")), "image/jpeg", quality));
      if (encoded.size <= MAX_STORED_RESULT_BYTES) return encoded;
    }
    throw new ResultRecoveryError("La imagen es demasiado grande para guardarla. La tarea se conserva y no se genera otra.");
  } finally { URL.revokeObjectURL(source); canvas.width = canvas.height = 0; }
}
export async function prepareRecoveredImage(blob: Blob, encode: (blob: Blob, signal?: AbortSignal) => Promise<Blob> = encodeLargeImage, signal?: AbortSignal) {
  throwIfAborted(signal);
  if (!["image/png", "image/jpeg", "image/webp", "image/avif"].includes(blob.type) || !blob.size) throw new ResultRecoveryError("El archivo recuperado no tiene un formato de imagen compatible.");
  if (blob.size <= MAX_STORED_RESULT_BYTES && blob.type !== "image/avif") return blob;
  const stored = await encode(blob, signal); throwIfAborted(signal);
  if (!stored.size || stored.size > MAX_STORED_RESULT_BYTES || !["image/png", "image/jpeg", "image/webp"].includes(stored.type)) throw new ResultRecoveryError("No se pudo preparar el archivo dentro del tamaño de guardado admitido.");
  return stored;
}
function readDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new ResultRecoveryError("No se pudo guardar la imagen descargada. Podés recuperar la misma tarea.")); reader.readAsDataURL(blob); });
}
function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    throwIfAborted(signal);
    const done = () => { signal?.removeEventListener("abort", abort); resolve(); };
    const timer = setTimeout(done, ms);
    const abort = () => { clearTimeout(timer); signal?.removeEventListener("abort", abort); reject(signal?.reason ?? new DOMException("Aborted", "AbortError")); };
    signal?.addEventListener("abort", abort, { once: true });
  });
}
type RecoveryOptions = {
  signal?: AbortSignal; fetcher?: typeof fetch; onRetry?: (attempt: number) => void;
  wait?: (ms: number, signal?: AbortSignal) => Promise<void>;
  encode?: (blob: Blob, signal?: AbortSignal) => Promise<Blob>;
  store?: (blob: Blob) => Promise<string>;
};
/** Retries only GET downloads of this exact task. It can never create a generation. */
export async function recoverResultImage(taskId: string, model: string, options: RecoveryOptions = {}) {
  let triedDirect = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    throwIfAborted(options.signal);
    try {
      const response = await (options.fetcher ?? fetch)(`/api/social/generations/${encodeURIComponent(taskId)}?asset=1&model=${encodeURIComponent(model)}`, { method: "GET", signal: options.signal, cache: "no-store" });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({})) as { error?: string; retryable?: boolean; code?: string; directAssetUrl?: string };
        if (detail.directAssetUrl && !triedDirect) {
          triedDirect = true;
          try {
            // Some CDNs reject server egress. Read the same authorized image in the browser,
            // with CORS, no cookies/API credentials and no unchecked redirects.
            const direct = await downloadProviderResult(detail.directAssetUrl, (url, init = {}) => (options.fetcher ?? fetch)(url, { ...init, mode: "cors", credentials: "omit", redirect: "error", signal: options.signal && init.signal ? AbortSignal.any([options.signal, init.signal]) : options.signal ?? init.signal }));
            const image = await prepareRecoveredImage(new Blob([direct.bytes], { type: direct.contentType }), options.encode, options.signal);
            const data = await (options.store ?? readDataUrl)(image); throwIfAborted(options.signal); return data;
          } catch { throwIfAborted(options.signal); /* Keep the safe same-task recovery path. */ }
        }
        throw new ResultRecoveryError(detail.error || "No se pudo recuperar el archivo. Conservamos esta tarea para consultar el resultado sin generar otra imagen.", detail.retryable ?? (response.status === 409 || response.status >= 500), detail.code);
      }
      const image = await prepareRecoveredImage(await response.blob(), options.encode, options.signal);
      const data = await (options.store ?? readDataUrl)(image); throwIfAborted(options.signal); return data;
    } catch (failure) {
      throwIfAborted(options.signal);
      const error = failure instanceof ResultRecoveryError ? failure : new ResultRecoveryError("Se interrumpió la descarga del resultado. La tarea se conserva para recuperarla sin generar otra imagen.", true);
      if (attempt === 3 || !error.retryable) throw error;
      options.onRetry?.(attempt + 1);
      await (options.wait ?? pause)(1200 * attempt, options.signal);
    }
  }
  throw new ResultRecoveryError("No se pudo recuperar la imagen de la tarea existente.");
}
