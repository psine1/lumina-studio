// Recovery only for background-only tasks created by the previous workflow. New scenes use scene-generation.ts; this file is only for historical task recovery.
async function loadSceneImage(src: string) { const image = new Image(); image.src = src; await image.decode(); return image; }

/** Opaque subject pixels are copied byte for byte; only mask edges are blended. */
export function compositeSubjectPixels(source: Uint8ClampedArray, background: Uint8ClampedArray, mask: Uint8ClampedArray) {
  if (!source.length || source.length % 4 || background.length !== source.length || mask.length !== source.length) throw new Error("La base, el fondo y el recorte deben tener el mismo tamaño.");
  const output = new Uint8ClampedArray(background);
  let selected = 0;
  for (let offset = 0; offset < source.length; offset += 4) {
    const alpha = mask[offset + 3];
    if (!alpha) continue;
    selected++;
    if (alpha === 255) { output.set(source.subarray(offset, offset + 4), offset); continue; }
    for (let channel = 0; channel < 3; channel++) output[offset + channel] = Math.round((source[offset + channel] * alpha + background[offset + channel] * (255 - alpha)) / 255);
    output[offset + 3] = 255;
  }
  if (!selected) throw new Error("El recorte está vacío. Revisá la silueta antes de crear la escena.");
  return output;
}

export async function compositeProtectedScene(sourceImage: string, maskImage: string, backgroundImage: string) {
  const [source, mask, background] = await Promise.all([loadSceneImage(sourceImage), loadSceneImage(maskImage), loadSceneImage(backgroundImage)]);
  if (source.naturalWidth !== mask.naturalWidth || source.naturalHeight !== mask.naturalHeight) throw new Error("El recorte no corresponde al tamaño de la base aprobada. Preparalo de nuevo.");
  if (Math.abs(source.naturalWidth / source.naturalHeight - background.naturalWidth / background.naturalHeight) > .015) throw new Error("El fondo cambió el formato. La base aprobada se conserva; revisá el formato antes de reintentar.");
  const canvas = document.createElement("canvas"); canvas.width = source.naturalWidth; canvas.height = source.naturalHeight;
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("No se pudo componer la escena protegida.");
  const pixels = (image: HTMLImageElement) => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height); return ctx.getImageData(0, 0, canvas.width, canvas.height); };
  const original = pixels(source), environment = pixels(background), selection = pixels(mask);
  environment.data.set(compositeSubjectPixels(original.data, environment.data, selection.data));
  ctx.putImageData(environment, 0, 0);
  const result = canvas.toDataURL("image/png");
  if (result.length > 15_000_000) throw new Error("La composición supera el tamaño admitido. La base aprobada sigue guardada.");
  return result;
}
