import { z } from "zod";
import { referenceSourceHash } from "./face-isolation";
import { paddedFaceBox, type FaceBox } from "./face-isolation";

export type SceneReferenceRole = "face" | "body" | "garment" | "art" | "canvas";
export type ReferencePreparationPolicy = { version: "preset-scene-v1"; presetId: string | null; faceMasterIndex: number | null; roles: SceneReferenceRole[] };
const roleSchema = z.enum(["face", "body", "garment", "art", "canvas"]);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const image = z.string().max(16_000_100).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/);
export const preparedSceneReferencesSchema = z.object({ version: z.literal("preset-scene-v1"), entries: z.array(z.object({ index: z.number().int().min(0).max(13), sourceHash: hash, image: image.optional(), facesDetected: z.number().int().min(0).max(32), facesRemaining: z.literal(0), garmentMode: z.enum(["segmented", "product-only"]).optional(), coverage: z.number().min(0).max(1).optional() })).min(1).max(14) });
export type PreparedSceneReferences = z.infer<typeof preparedSceneReferencesSchema>;
export const sceneReferenceAuditSchema = z.object({ version: z.literal("preset-scene-v1"), presetId: z.string().nullable(), faceMasterReference: z.number().int().min(1).max(14).nullable(), entries: z.array(z.object({ reference: z.number().int().min(1).max(14), role: roleSchema, sourceHash: hash, facesDetected: z.number().int().min(0).max(32), garmentMode: z.enum(["segmented", "product-only"]).optional(), coverage: z.number().min(0).max(1).optional() })).max(14) });
export type SceneReferenceAudit = z.infer<typeof sceneReferenceAuditSchema>;
export type ValidatedSceneReferences = { images: Record<number, string>; audit: SceneReferenceAudit };
export class SceneReferenceError extends Error {}

export async function validateSceneReferences(sources: string[], policy: ReferencePreparationPolicy, prepared?: PreparedSceneReferences): Promise<ValidatedSceneReferences> {
  if (!prepared || prepared.version !== policy.version || prepared.entries.length !== sources.length || policy.roles.length !== sources.length) throw new SceneReferenceError("Falta preparar la ropa y las referencias del preset. Actualizá la página y volvé a crear la escena; no se inició una generación.");
  const images: Record<number, string> = {}, entries: SceneReferenceAudit["entries"] = [], seen = new Set<number>();
  for (const entry of prepared.entries) {
    const role = policy.roles[entry.index];
    if (seen.has(entry.index) || !sources[entry.index] || entry.sourceHash !== await referenceSourceHash(sources[entry.index]) || entry.facesRemaining !== 0) throw new SceneReferenceError("Las referencias cambiaron durante la preparación. No se inició una generación.");
    seen.add(entry.index);
    if (role === "face" && (entry.index !== policy.faceMasterIndex || entry.image || entry.facesDetected !== 1 || entry.garmentMode)) throw new SceneReferenceError("El rostro del preset debe enviarse como original, sin reemplazos ni otras caras.");
    if (role !== "face" && entry.facesDetected > 0 && !entry.image || role === "body" && !entry.image || role === "garment" && (!entry.image || !entry.garmentMode || entry.coverage == null || entry.coverage <= 0)) throw new SceneReferenceError("No se pudo separar una referencia de la persona de Shopify. Elegí otra foto de la prenda; no se inició una generación.");
    if (entry.image) images[entry.index] = entry.image;
    entries.push({ reference: entry.index + 1, role, sourceHash: entry.sourceHash, facesDetected: entry.facesDetected, ...(role === "garment" ? { garmentMode: entry.garmentMode, coverage: entry.coverage } : {}) });
  }
  return { images, audit: { version: policy.version, presetId: policy.presetId, faceMasterReference: policy.faceMasterIndex == null ? null : policy.faceMasterIndex + 1, entries: entries.sort((a, b) => a.reference - b.reference) } };
}

/** Keep original RGB for clothing pixels; remove source skin, face, hair and background. */
export function garmentPixels(pixels: Uint8ClampedArray, width: number, height: number, categories: Uint8Array, maskWidth: number, maskHeight: number, clothingClasses: number[], faceBoxes: { x: number; y: number; width: number; height: number }[] = []) {
  if (pixels.length !== width * height * 4 || categories.length !== maskWidth * maskHeight || !clothingClasses.length) throw new SceneReferenceError("No se pudo interpretar la máscara de la ropa.");
  const output = new Uint8ClampedArray(pixels.length); let retained = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const category = categories[Math.min(maskHeight - 1, Math.floor(y / height * maskHeight)) * maskWidth + Math.min(maskWidth - 1, Math.floor(x / width * maskWidth))];
    if (!clothingClasses.includes(category) || faceBoxes.some(box => x / width >= box.x && x / width <= box.x + box.width && y / height >= box.y && y / height <= box.y + box.height)) continue;
    const offset = (y * width + x) * 4; output.set(pixels.subarray(offset, offset + 4), offset); if (pixels[offset + 3]) retained++;
  }
  return { pixels: output, coverage: retained / (width * height) };
}

export type SceneReferenceRuntime<Frame> = {
  load: (source: string) => Promise<Frame>; faces: (frame: Frame) => FaceBox[];
  hideFaces: (frame: Frame, boxes: FaceBox[]) => void;
  isolateGarment: (frame: Frame, faces: FaceBox[]) => { mode: "segmented" | "product-only"; coverage: number };
  encode: (frame: Frame) => string; release: (frame: Frame) => void; yieldControl?: () => Promise<void>;
};

/** Automatic input preparation. There are no fitting generations or approval callbacks. */
export async function collectSceneReferences<Frame>(sources: string[], policy: ReferencePreparationPolicy, runtime: SceneReferenceRuntime<Frame>): Promise<PreparedSceneReferences> {
  const entries: PreparedSceneReferences["entries"] = [];
  for (let index = 0; index < sources.length; index++) {
    const frame = await runtime.load(sources[index]);
    try {
      const role = policy.roles[index], detected = runtime.faces(frame);
      if (role === "face") {
        if (index !== policy.faceMasterIndex || detected.length !== 1) throw new SceneReferenceError("El original facial del preset debe mostrar una sola cara. Revisá su archivo en TURNAROUNDS.");
        entries.push({ index, sourceHash: await referenceSourceHash(sources[index]), facesDetected: 1, facesRemaining: 0 });
        continue;
      }
      let garment: { mode: "segmented" | "product-only"; coverage: number } | undefined;
      if (role === "garment") garment = runtime.isolateGarment(frame, detected.map(paddedFaceBox));
      else {
        if (role === "body" && !detected.length) throw new SceneReferenceError("No se pudo preparar el cuerpo del preset sin su cabeza. Revisá el original de cuerpo.");
        let remaining = detected;
        for (let attempt = 0; remaining.length && attempt < 3; attempt++) { runtime.hideFaces(frame, remaining.map(paddedFaceBox)); remaining = runtime.faces(frame); }
      }
      if (runtime.faces(frame).length) throw new SceneReferenceError("Todavía se detecta una cara ajena al maestro. No se inició una generación.");
      const image = role === "garment" || role === "body" || detected.length ? runtime.encode(frame) : undefined;
      if (image && image.length > 16_000_100) throw new SceneReferenceError("La referencia preparada es demasiado grande. Elegí una foto de menor tamaño.");
      entries.push({ index, sourceHash: await referenceSourceHash(sources[index]), facesDetected: detected.length, facesRemaining: 0, ...(image ? { image } : {}), ...(garment ? { garmentMode: garment.mode, coverage: garment.coverage } : {}) });
    } finally { runtime.release(frame); }
    await runtime.yieldControl?.();
  }
  return preparedSceneReferencesSchema.parse({ version: policy.version, entries });
}
