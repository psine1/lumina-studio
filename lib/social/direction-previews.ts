import { loadSessionData, saveSessionData } from "./storage";

/** Small images that show what each art direction looks like, keyed by direction name. Kept apart from the directions so their saved format does not change. */
export type DirectionPreviews = Record<string, string>;

const KEY = "direction-previews";
const WIDTH = 360;

export async function loadDirectionPreviews(): Promise<DirectionPreviews> {
  const saved = await loadSessionData(KEY);
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].startsWith("data:image/")));
}

/** Shrinks an image to a light JPEG thumbnail. Returns null when the browser cannot read it. */
export async function previewThumbnail(src: string): Promise<string | null> {
  if (typeof document === "undefined" || !src) return null;
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = src;
    await image.decode();
    const scale = Math.min(1, WIDTH / image.naturalWidth), canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } catch { return null; }
}

/** Saves a preview for a direction. With `replace` false it keeps a preview that already exists. */
export async function saveDirectionPreview(previews: DirectionPreviews, name: string, src: string, replace = true): Promise<DirectionPreviews> {
  const key = name.trim();
  if (!key || (!replace && previews[key])) return previews;
  const thumbnail = await previewThumbnail(src);
  if (!thumbnail) return previews;
  const next = { ...previews, [key]: thumbnail };
  await saveSessionData(KEY, next);
  return next;
}
