import { CAMPAIGN_LOOK_ID } from "./scene-generation";
import type { GenerationSettings, Project } from "./schema";

const ready = (piece: Project) => !!piece.composition.generatedImage && piece.generation?.status !== "pending";

/**
 * The image the rest of a campaign follows for light, grade and grain.
 * An approved image wins; otherwise the first finished one in campaign order.
 */
export function campaignLookSource(pieces: Project[], currentId: string): Project | null {
  const others = pieces.filter(piece => piece.id !== currentId && ready(piece));
  return others.find(piece => piece.composition.aiReviewed) ?? others[0] ?? null;
}

/** A small copy is enough to carry light and color, and keeps the request light. */
export async function campaignLookImage(source: string, maxSide = 1024): Promise<string> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("No se pudo leer la imagen de referencia de la campaña.")); image.src = source; });
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", .85);
}

/** Adds the anchor for one request only. The saved settings of the piece are never touched. */
export function withCampaignLook(settings: GenerationSettings, image: string, name: string): GenerationSettings {
  const artReferences = settings.artReferences.filter(reference => reference.id !== CAMPAIGN_LOOK_ID);
  if (artReferences.length >= 6 || image.length > 2_000_000) return { ...settings, artReferences };
  return { ...settings, artReferences: [...artReferences, { id: CAMPAIGN_LOOK_ID, name: name.slice(0, 120), role: "style", image }] };
}
