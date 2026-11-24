import catalog from "./model-catalog.json";
import { prepareModelPhoto } from "./model-photo";
import { modelPresetSettings } from "./generation";
import type { GenerationSettings } from "./schema";

/** Refresh saved presets too, so existing pieces receive the current identity assets. */
export async function loadCatalogModel(settings: GenerationSettings, presetId: string): Promise<GenerationSettings> {
  const person = catalog.find(entry => entry.id === presetId);
  if (!person) throw new Error("El personaje guardado ya no existe en la biblioteca. Seleccioná otro modelo.");
  const images = await Promise.all([person.faceDetail, person.face, person.body].map(async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error("No se pudieron cargar las referencias del modelo. No se inició la generación.");
    return prepareModelPhoto(new File([await response.blob()], "turnaround.jpg", { type: "image/jpeg" }));
  }));
  return modelPresetSettings(settings, images, person.name, person.id);
}
