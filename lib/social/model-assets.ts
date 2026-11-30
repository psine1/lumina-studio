import catalog from "./model-catalog.json";

export class ModelAssetError extends Error {}

export async function readVerifiedModelAsset(path: string, baseUrl: string, supplied?: Record<string, string>): Promise<{ bytes: ArrayBuffer; mimeType: string }> {
  const person = catalog.find(person => [person.face, person.body, person.faceDetail].includes(path) || person.training.some(asset => asset.path === path));
  if (!person) throw new ModelAssetError("La referencia no pertenece a un preset de la biblioteca.");
  const role = person.face === path ? "face" : person.body === path ? "body" : "faceDetail";
  const origin = new URL(baseUrl);
  if (!["http:", "https:"].includes(origin.protocol)) throw new ModelAssetError("Origen de referencias inválido.");
  let bytes: ArrayBuffer;
  if (supplied?.[path]) {
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(supplied[path]);
    if (!match || match[1].length > 16_000_000) throw new ModelAssetError("El original del preset no tiene un formato válido.");
    const binary = atob(match[1]); const decoded = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) decoded[index] = binary.charCodeAt(index);
    bytes = decoded.buffer;
  } else {
    let response: Response;
    try { response = await fetch(new URL(path, origin.origin), { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(25_000) }); }
    catch { throw new ModelAssetError(`No se recibió el archivo original del preset y el servidor no puede leerlo desde ${origin.host}. Actualizá la página y volvé a comprobar las referencias.`); }
    if (!response.ok) throw new ModelAssetError(`No se pudo leer el original del preset (HTTP ${response.status}). No se inició una generación.`);
    bytes = await response.arrayBuffer();
  }
  if (bytes.byteLength > 12_000_000 || bytes.byteLength < 8) throw new ModelAssetError("Tamaño de referencia original inválido.");
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), value => value.toString(16).padStart(2, "0")).join("");
  if (hash !== (person.training.find(asset => asset.path === path)?.sha256 ?? person.assetHashes[role])) throw new ModelAssetError("La referencia del preset no coincide con su original. Actualizá la biblioteca antes de generar.");
  return { bytes, mimeType: "image/png" };
}
