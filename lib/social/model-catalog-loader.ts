import catalog from "./model-catalog.json";
import { modelPresetSettings } from "./generation";
import { sceneSettings } from "./scene-generation";
import type { GenerationSettings } from "./schema";

/** Loading a preset reads originals; no training, generated identities or approval state. */
export async function loadCatalogModel(settings: GenerationSettings, presetId: string, options: { reuseValidatedIdentity?: boolean } = {}): Promise<GenerationSettings> {
  const person = catalog.find(person => person.id === presetId);
  if (!person) throw new Error("El preset ya no existe en la biblioteca. Elegí otra persona.");
  if (options.reuseValidatedIdentity === false && settings.modelPresetId === presetId) return sceneSettings(settings);
  return sceneSettings(modelPresetSettings(settings, [person.faceDetail, person.face, person.body], person.name, person.id));
}
