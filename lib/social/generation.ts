import { z } from "zod";
import { brandSchema, generationSettingsSchema, socialModelSchema, type GenerationSettings, type Product } from "./schema";
import { preparedSceneReferencesSchema } from "./scene-references";
import { sceneSettings, sceneReferencePlan, scenePrompt } from "./scene-generation";

export const SOCIAL_IMAGE_MODEL = "nano-banana-pro" as const;
export const socialGenerationSchema = z.object({
  requestId: z.string().uuid(), previewOnly: z.boolean().optional(),
  performanceProof: z.boolean().optional(), garmentCorrection: z.boolean().optional(),
  preparedReferences: preparedSceneReferencesSchema.optional(),
  modelAssets: z.record(z.string(), z.string().max(16_000_100)).optional(),
  productId: z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/),
  imageUrl: z.string().url().max(2500),
  brand: brandSchema.pick({ name: true, description: true, direction: true, prohibited: true, instructions: true }),
  format: z.enum(["square", "portrait", "story"]), layout: z.enum(["editorial", "detail", "minimal"]),
  brief: z.string().trim().max(1500), variation: z.number().int().min(0).max(999).optional(), refinement: z.string().trim().max(700).default(""),
  generationSettings: generationSettingsSchema.default({}), expectedModel: socialModelSchema.optional(),
  editSource: z.object({ image: z.string().max(14_000_000).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/), backgroundImage: z.string().max(14_000_000).optional(), productId: z.string(), presetId: z.string().nullable(), stage: z.enum(["fitting", "campaign"]).optional() }).optional(),
});
export type SocialGenerationInput = z.infer<typeof socialGenerationSchema>;

export function modelPresetSettings(settings: GenerationSettings, images: (string | null)[], name: string, presetId?: string): GenerationSettings {
  const views = [...new Set(images.filter((image): image is string => !!image))];
  if (!views.length) throw new Error("Faltan los originales del preset.");
  return generationSettingsSchema.parse({ ...settings, creativeMode: "new-model", model: "nano-banana-pro", modelPresetId: presetId ?? null, targetModelImage: views[0], modelViews: views.slice(0, 4), modelDescription: name, presetFingerprint: undefined, nativeIdentity: null, approvedPerson: null, approvedFitting: null, modeInstructions: "" });
}
export function regenerationSettings(settings: GenerationSettings): GenerationSettings { return generationSettingsSchema.parse(sceneSettings(settings)); }
export const referencePlan = sceneReferencePlan;
export const CREATIVE_MODE_PROMPTS = { editorial: "Choose a preset before creating a person.", "new-model": "Use only original preset face and body.", garment: "Create only the named garment, without a person." };
export function socialImagePrompt(input: SocialGenerationInput, product: Product, _count = 1) {
  const plan = referencePlan(product, input.imageUrl, input.generationSettings, input.editSource);
  return scenePrompt(input.generationSettings, plan, { title: product.title, brief: input.brief, refinement: input.refinement, edit: input.editSource, brand: input.brand, layout: input.layout, variation: input.variation });
}
export function socialAspectRatio(format: SocialGenerationInput["format"]) { return { square: "1:1", portrait: "4:5", story: "9:16" }[format]; }
