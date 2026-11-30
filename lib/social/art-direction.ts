import { generationSettingsSchema, type GenerationSettings, type Project } from "./schema";
import type { ArtDirection } from "./directions";

/** Applying an art preset never adopts another campaign's casting or product approval. */
export function artDirectionSettings(current: GenerationSettings, direction: ArtDirection): GenerationSettings {
  const artReferences = direction.generationSettings?.artReferences ?? [];
  return generationSettingsSchema.parse({
    ...current,
    artReferences,
    directionAdjustment: direction.generationSettings?.directionAdjustment ?? "",
    model: artReferences.length ? "auto" : current.model,
  });
}

/** A short human description for selection; the full saved instructions stay private to generation. */
export function artDirectionSummary(direction: Pick<ArtDirection, "name" | "instructions" | "summary">) {
  if (direction.summary) return direction.summary;
  if (direction.name === "Surrealism fashion") return "Moda nocturna, flash editorial y una escena surrealista. Contrastes intensos y gestos expresivos.";
  if (direction.name === "Solar poetry") return "Luz de tarde, arquitectura mediterránea y sombras largas. Una campaña cálida y cinematográfica.";
  return "Tu dirección guardada, con su estilo, iluminación y composición.";
}

/** Share art direction while retaining each piece's own approved casting and garment snapshot. */
export function projectWithArtDirection(project: Project, master: string, source: GenerationSettings, name?: string): Project {
  return {
    ...project,
    creativeBrief: master,
    concept: name ? { ...project.concept, name } : project.concept,
    generationSettings: generationSettingsSchema.parse({ ...project.generationSettings, artReferences: source.artReferences, directionAdjustment: source.directionAdjustment, model: source.artReferences.length ? "auto" : project.generationSettings.model }),
    updatedAt: new Date().toISOString(),
  };
}

export function campaignWithArtDirection(pieces: Project[], source: Project, master: string, settings: GenerationSettings, name?: string) {
  const inCampaign = pieces.some(piece => piece.id === source.id);
  if (!inCampaign) return { pieces, active: projectWithArtDirection(source, master, settings, name), inCampaign };
  const updated = pieces.map(saved => {
    const piece = saved.id === source.id ? source : saved;
    return piece.composition.aiReviewed ? piece : projectWithArtDirection(piece, master, settings, name);
  });
  return { pieces: updated, active: updated.find(piece => piece.id === source.id)!, inCampaign };
}

export function directionAdjustmentInstruction(settings: GenerationSettings) {
  return settings.directionAdjustment?.trim()
    ? `ART DIRECTION CHANGE: ${settings.directionAdjustment.trim()}. Apply this specific change to the master art direction while retaining all unrequested creative choices. Color changes refer to the environment and art-direction palette unless explicitly identified otherwise; the selected person's identity and the Shopify garment's actual color and design remain fixed.`
    : "";
}
