import { z } from "zod";
import catalog from "@/lib/social/model-catalog.json";
import { prepareImages, requestJson } from "./client";

const characterSchema = z.object({ id: z.union([z.string(), z.number()]).transform(String), name: z.string(), type: z.string(), training: z.object({ status: z.string() }) });
export async function listNativeCharacters() {
  const payload = await requestJson<{ data: unknown }>("/v1/ai/loras");
  const groups = Array.isArray(payload.data) ? payload.data : payload.data && typeof payload.data === "object" ? Object.values(payload.data).flatMap(group => Array.isArray(group) ? group : []) : [];
  return groups.flatMap(entry => { const parsed = characterSchema.safeParse(entry); return parsed.success && parsed.data.type === "character" ? [parsed.data] : []; });
}
export function nativeCharacterName(presetId: string) { return `lumina_${presetId}`; }
export function nativeIdentityRequest(characterId: string) {
  return { prompt: "Neutral studio identity proof of the trained adult character. Natural recognizable face, unchanged facial structure, hair and skin details, no beautification. Single person in a plain opaque gray T-shirt and trousers, relaxed standing pose, frontal face clearly visible, neutral soft light, simple gray background. No fashion styling, accessories, text or collage.", styling: { characters: [{ id: characterId, strength: 100 }] }, resolution: "2k", aspect_ratio: "portrait_2_3", engine: "automatic", filter_nsfw: true };
}
export async function trainPresetCharacter(presetId: string, origin: string, modelAssets?: Record<string, string>) {
  const person = catalog.find(person => person.id === presetId);
  if (!person) throw new Error("Preset desconocido.");
  const existing = (await listNativeCharacters()).find(character => character.name === nativeCharacterName(presetId));
  if (existing && !["failed", "error"].includes(existing.training.status.toLowerCase())) throw new Error("Este personaje ya existe o está en entrenamiento. Consultá su estado antes de crear otro.");
  const images = await prepareImages(person.training.map(asset => asset.path), origin, modelAssets);
  return requestJson<{ data?: { task_id?: string } }>("/v1/ai/loras/characters", { method: "POST", body: JSON.stringify({ name: nativeCharacterName(presetId), description: `${person.name}: character trained only from the original face and body TURNAROUNDS.`, quality: "high", gender: person.gender === "mujeres" ? "female" : "male", images: images.map(image => image.url) }) });
}
export async function generateNativeIdentity(presetId: string, characterId: string) {
  const character = (await listNativeCharacters()).find(character => character.id === characterId && character.name === nativeCharacterName(presetId));
  if (!character || character.training.status.toLowerCase() !== "completed") throw new Error("El personaje de este preset no está listo para generar una prueba.");
  // Deliberately no model, structure_reference or style_reference: those can disable LoRA.
  return requestJson<{ data?: { task_id?: string } }>("/v1/ai/mystic", { method: "POST", body: JSON.stringify(nativeIdentityRequest(characterId)) });
}
