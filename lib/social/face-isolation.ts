import { z } from "zod";
export type FaceBox = { x: number; y: number; width: number; height: number };
export const FACE_ISOLATION_VERSION = "sole-preset-face-v1";
// Historical request audits remain readable. New generations use scene-references.ts.
export const faceIsolationAuditSchema = z.object({ version: z.literal(FACE_ISOLATION_VERSION), masterReference: z.number().int().min(1).max(14), reviewedAt: z.string().datetime().optional(), reviewHash: z.string().regex(/^[a-f0-9]{64}$/).optional(), references: z.array(z.object({ reference: z.number().int().min(1).max(14), facesRemoved: z.number().int().min(0).max(32), manualCovers: z.number().int().min(0).max(32).optional(), sourceHash: z.string().regex(/^[a-f0-9]{64}$/) })).max(13) });
export type FaceIsolationAudit = z.infer<typeof faceIsolationAuditSchema>;
export class FaceIsolationError extends Error {}
export async function referenceSourceHash(source: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}

/** Opaque, padded covers remove facial evidence; pixels outside each box are retained. */
export function paddedFaceBox(box: FaceBox): FaceBox {
  const left = Math.max(0, box.x - box.width * .22), top = Math.max(0, box.y - box.height * .28);
  const right = Math.min(1, box.x + box.width * 1.22), bottom = Math.min(1, box.y + box.height * 1.2);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
export function redactFacePixels(pixels: Uint8ClampedArray, width: number, height: number, boxes: FaceBox[]) {
  if (pixels.length !== width * height * 4) throw new FaceIsolationError("No se pudo preparar la imagen de referencia.");
  const output = new Uint8ClampedArray(pixels);
  for (const box of boxes) {
    const left = Math.max(0, Math.floor(box.x * width)), right = Math.min(width, Math.ceil((box.x + box.width) * width));
    const top = Math.max(0, Math.floor(box.y * height)), bottom = Math.min(height, Math.ceil((box.y + box.height) * height));
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) { const i = (y * width + x) * 4; output[i] = output[i + 1] = output[i + 2] = 128; output[i + 3] = 255; }
  }
  return output;
}

export function mergeFaceBoxes(boxes: FaceBox[]): FaceBox[] {
  const output: FaceBox[] = [];
  for (const box of boxes) {
    const same = output.findIndex(other => {
      const overlap = Math.max(0, Math.min(box.x + box.width, other.x + other.width) - Math.max(box.x, other.x)) * Math.max(0, Math.min(box.y + box.height, other.y + other.height) - Math.max(box.y, other.y));
      return overlap / Math.max(.000001, Math.min(box.width * box.height, other.width * other.height)) > .35;
    });
    if (same < 0) output.push({ ...box });
    else { const other = output[same], x = Math.min(box.x, other.x), y = Math.min(box.y, other.y); output[same] = { x, y, width: Math.max(box.x + box.width, other.x + other.width) - x, height: Math.max(box.y + box.height, other.y + other.height) - y }; }
  }
  return output;
}
