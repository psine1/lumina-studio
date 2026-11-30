import type { EditRegion } from "./schema";

export function regionPixels(region: EditRegion, width: number, height: number) {
  const x = Math.max(0, Math.floor(region.x * width)), y = Math.max(0, Math.floor(region.y * height));
  return { x, y, width: Math.min(width - x, Math.ceil((region.x + region.width) * width) - x), height: Math.min(height - y, Math.ceil((region.y + region.height) * height) - y) };
}

/** Copy only the selected patch: decoded pixels outside it are never regenerated. */
export function replaceRegionPixels(original: Uint8ClampedArray, edited: Uint8ClampedArray, width: number, height: number, region: EditRegion): Uint8ClampedArray {
  if (original.length !== width * height * 4 || edited.length !== original.length) throw new Error("Las imágenes no tienen el mismo tamaño.");
  const output = new Uint8ClampedArray(original), rect = regionPixels(region, width, height);
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    const offset = (y * width + rect.x) * 4;
    output.set(edited.subarray(offset, offset + rect.width * 4), offset);
  }
  return output;
}
export async function compositeEditRegion(original: string, edited: string, region: EditRegion): Promise<string> {
  const load = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image; };
  const [base, change] = await Promise.all([load(original), load(edited)]);
  if (Math.abs(base.naturalWidth / base.naturalHeight - change.naturalWidth / change.naturalHeight) > .01) throw new Error("Magnific cambió el encuadre. Se conserva la versión anterior; revisá el resultado antes de aplicar la zona.");
  const canvas = document.createElement("canvas"); canvas.width = base.naturalWidth; canvas.height = base.naturalHeight;
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("No se pudo aplicar la zona de edición.");
  ctx.drawImage(base, 0, 0); const basePixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(change, 0, 0, canvas.width, canvas.height);
  const changed = ctx.getImageData(0, 0, canvas.width, canvas.height);
  basePixels.data.set(replaceRegionPixels(basePixels.data, changed.data, canvas.width, canvas.height, region));
  ctx.putImageData(basePixels, 0, 0);
  return canvas.toDataURL("image/png");
}
