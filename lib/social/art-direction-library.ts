import { z } from "zod";
import { generationSettingsSchema } from "./schema";
import { BUILT_IN_DIRECTIONS, LEGACY_BUILT_IN_INSTRUCTIONS, type ArtDirection } from "./directions";
export const directionRecipeSchema = z.object({ scene: z.string().trim().min(10, "Describí la escena en al menos 10 caracteres.").max(300), lighting: z.string().trim().max(200).default(""), pose: z.string().trim().max(180).default(""), camera: z.string().trim().max(160).default(""), palette: z.string().trim().max(120).default(""), details: z.string().trim().max(280).default("") });
export const artDirectionSchema = z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(80), summary: z.string().max(240).optional(), recipe: directionRecipeSchema.optional(), instructions: z.string().trim().min(1).max(1500), approach: z.string().max(80), contentType: z.string().max(80), generationSettings: generationSettingsSchema.optional() });
export function createArtDirection(input: { name: string; recipe: z.input<typeof directionRecipeSchema> }): ArtDirection {
  const recipe = directionRecipeSchema.parse(input.recipe);
  const instructions = [["Escena", recipe.scene], ["Iluminación", recipe.lighting], ["Pose y actitud", recipe.pose], ["Cámara y encuadre", recipe.camera], ["Paleta del entorno", recipe.palette], ["Detalles", recipe.details]].filter(([, value]) => value).map(([label, value]) => label + ": " + value.replace(/\s*\n\s*/g, " ")).join("\n");
  return artDirectionSchema.parse({ id: crypto.randomUUID(), name: input.name, recipe, summary: recipe.scene.slice(0, 160) + (recipe.lighting ? " · " + recipe.lighting.slice(0, 65) : ""), instructions, approach: "Personalizado", contentType: "Campaña editorial" });
}
export function upsertArtDirection(directions: ArtDirection[], direction: ArtDirection) {
  const parsed = artDirectionSchema.parse(direction), nameKey = parsed.name.toLocaleLowerCase();
  if (directions.some(saved => saved.name.toLocaleLowerCase() === nameKey && (!parsed.id || saved.id !== parsed.id))) throw new Error("Ya existe una dirección con ese nombre. Elegí otro para guardarla.");
  return [...directions.filter(saved => !parsed.id || saved.id !== parsed.id), parsed];
}
export function loadArtDirections(saved: unknown): ArtDirection[] {
  if (saved == null) return [...BUILT_IN_DIRECTIONS];
  const entries = (Array.isArray(saved) ? saved : []).flatMap(value => { const parsed = artDirectionSchema.safeParse(value); return parsed.success && !(BUILT_IN_DIRECTIONS.some(builtin => builtin.name === parsed.data.name) && LEGACY_BUILT_IN_INSTRUCTIONS.includes(parsed.data.instructions)) ? [parsed.data] : []; });
  return [...BUILT_IN_DIRECTIONS.filter(builtin => !entries.some(entry => entry.name === builtin.name)), ...entries];
}
