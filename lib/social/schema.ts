import { z } from "zod";
import { sceneReferenceAuditSchema } from "./scene-references";
import { faceIsolationAuditSchema } from "./face-isolation";

const shopifyMedia = z.string().url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && url.hostname === "cdn.shopify.com" && !url.port && !url.username && !url.password && url.pathname.startsWith("/s/files/");
}, "La referencia debe ser una imagen original del CDN de Shopify.");
const localImage = z.string().regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/);

// Local preset references are resolved and verified by the server, never sent as relative URLs to Magnific.
const identityReference = z.union([localImage.max(14_000_000), z.string().regex(/^\/model-presets\/[A-Za-z0-9_-]+\/(?:original-face|original-body|face-detail)\.png$/)]);

export const shopifyImageSchema = z.object({
  id: z.string(), url: shopifyMedia, altText: z.string().nullable(),
  width: z.number().nullable(), height: z.number().nullable(),
});
export const productSchema = z.object({
  id: z.string(), title: z.string(), description: z.string(), productType: z.string(),
  status: z.string(), tags: z.array(z.string()), vendor: z.string(), handle: z.string(),
  images: z.object({ nodes: z.array(shopifyImageSchema), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable().optional() }) }),
  collections: z.object({ nodes: z.array(z.object({ id: z.string(), title: z.string() })), pageInfo: z.object({ hasNextPage: z.boolean() }) }),
  variants: z.object({ nodes: z.array(z.object({ id: z.string(), title: z.string(), price: z.string(), selectedOptions: z.array(z.object({ name: z.string(), value: z.string() })) })), pageInfo: z.object({ hasNextPage: z.boolean() }) }),
});
export type Product = z.infer<typeof productSchema>;
export const brandSchema = z.object({
  id: z.string().min(1), name: z.string().min(1).max(100), description: z.string().max(3000),
  colors: z.array(z.string().regex(/^#[a-fA-F0-9]{6}$/)).min(1).max(8),
  typography: z.enum(["Arial", "Georgia", "Times New Roman"]), tone: z.string().max(3000),
  direction: z.string().max(5000), prohibited: z.string().max(3000), instructions: z.string().max(8000),
  logo: localImage.max(2_000_000).nullable(), references: z.array(localImage.max(2_000_000)).max(6),
  shopifyConnection: z.string(),
});
export type Brand = z.infer<typeof brandSchema>;
export const formats = { square: { label: "Cuadrado · 1080 × 1080", width: 1080, height: 1080 }, portrait: { label: "Retrato · 1080 × 1350", width: 1080, height: 1350 }, story: { label: "Stories · 1080 × 1920", width: 1080, height: 1920 } } as const;
export const conceptSchema = z.object({
  name: z.string().min(1).max(120), rationale: z.string().max(1200), visualDirection: z.string().max(2000),
  composition: z.string().max(1200), caption: z.object({ es: z.string().max(2200), en: z.string().max(2200) }),
  onImageText: z.string().max(160).nullable(), layout: z.enum(["editorial", "detail", "minimal"]),
  requiresImageGeneration: z.boolean(), imagePrompt: z.string().max(4000).nullable(),
});
export type Concept = z.infer<typeof conceptSchema>;
export const blendModes = ["source-over", "multiply", "screen", "overlay", "darken", "lighten", "soft-light", "hard-light", "difference", "exclusion"] as const;
export const blendModeSchema = z.enum(blendModes).default("source-over");
export const textStyleSchema = z.object({
  behindSubject: z.boolean().default(false),
  blendMode: blendModeSchema,
  x: z.number().min(0).max(1).default(.09), y: z.number().min(0).max(1).default(.865),
  width: z.number().min(.1).max(1).default(.82), fontSize: z.number().min(12).max(180).default(43),
  align: z.enum(["left", "center", "right"]).default("left"),
  bold: z.boolean().default(false), italic: z.boolean().default(false),
  letterSpacing: z.number().min(-2).max(20).default(0), lineHeight: z.number().min(.9).max(2).default(1.2),
  opacity: z.number().min(0).max(1).default(1), shadow: z.boolean().default(false),
});
export const logoStyleSchema = z.object({
  behindSubject: z.boolean().default(false),
  blendMode: blendModeSchema,
  x: z.number().min(0).max(1).default(.78), y: z.number().min(0).max(1).default(.05),
  width: z.number().min(.03).max(.7).default(.15), opacity: z.number().min(0).max(1).default(1),
});
export const overlayLayerSchema = z.discriminatedUnion("type", [
  z.object({ id: z.string().min(1).max(100), name: z.string().min(1).max(100), type: z.literal("text"), locked: z.boolean().default(false), visible: z.boolean().default(true), text: z.string().max(160), color: z.string().regex(/^#[a-fA-F0-9]{6}$/), font: z.enum(["Arial", "Georgia", "Times New Roman"]), style: textStyleSchema }),
  z.object({ id: z.string().min(1).max(100), name: z.string().min(1).max(100), type: z.literal("image"), locked: z.boolean().default(false), visible: z.boolean().default(true), src: localImage.max(2_000_000), style: logoStyleSchema }),
]);
export type OverlayLayer = z.infer<typeof overlayLayerSchema>;
export const compositionSchema = z.object({
  layers: z.array(overlayLayerSchema).max(40).refine((layers) => new Set(layers.map((layer) => layer.id)).size === layers.length, "Las capas deben tener identificadores únicos.").optional(),
  subjectMask: localImage.max(15_000_000).nullable().default(null),
  subjectMaskKey: z.string().max(100).default(""),
  format: z.enum(["square", "portrait", "story"]), layout: z.enum(["editorial", "detail", "minimal"]),
  background: z.string().regex(/^#[a-fA-F0-9]{6}$/), backgroundImage: localImage.max(15_000_000).nullable(),
  productImage: shopifyMedia, text: z.string().max(160), textColor: z.string().regex(/^#[a-fA-F0-9]{6}$/),
  generatedImage: localImage.max(15_000_000).nullable().default(null),
  imageFit: z.enum(["cover", "contain"]).default("cover"),
  aiReviewed: z.boolean().default(false),
  font: z.enum(["Arial", "Georgia", "Times New Roman"]), imageScale: z.number().min(0.4).max(1.2),
  logoVisible: z.boolean(),
  textStyle: textStyleSchema.default({}), logoStyle: logoStyleSchema.default({}),
});
export type Composition = z.infer<typeof compositionSchema>;
export const creativeModeSchema = z.enum(["editorial", "garment", "new-model"]);
export type CreativeMode = z.infer<typeof creativeModeSchema>;
export const socialModelSchema = z.enum(["nano-banana-pro-flash", "nano-banana-pro"]);
export type SocialImageModel = z.infer<typeof socialModelSchema>;
export const editRegionSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), width: z.number().min(.005).max(1), height: z.number().min(.005).max(1) }).refine(region => region.x + region.width <= 1.00001 && region.y + region.height <= 1.00001, "La zona debe quedar dentro de la imagen.");
export type EditRegion = z.infer<typeof editRegionSchema>;
export const nativeIdentitySchema = z.object({
  presetId: z.string(), characterId: z.string(), image: localImage.max(14_000_000),
  sourceFingerprint: z.string().max(200).optional(), validatedAt: z.string().datetime().optional(),
});
export type NativeIdentity = z.infer<typeof nativeIdentitySchema>;
const approvedIdentityReference = z.union([identityReference, z.string().regex(/^\/model-presets\/[A-Za-z0-9_-]+\/training-(?:face|body)-[0-3]\.png$/)]);
export const approvedPersonSchema = z.object({
  presetId: z.string().min(1), name: z.string().max(700),
  targetModelImage: identityReference, modelViews: z.array(identityReference).min(1).max(4),
  nativeIdentity: nativeIdentitySchema.nullable().optional(),
  references: z.array(approvedIdentityReference).min(2).max(4),
  sourceFingerprint: z.string().max(200).optional(), approvedAt: z.string().datetime().optional(),
});
export type ApprovedPerson = z.infer<typeof approvedPersonSchema>;
export const generationSettingsSchema = z.object({
  creativeMode: creativeModeSchema.default("editorial"),
  referenceStrategy: z.enum(["economy", "all"]).default("economy"),
  garmentPlacement: z.enum(["brief", "table", "floor", "floating", "custom"]).default("brief"),
  garmentSurface: z.string().trim().max(500).default(""),
  model: z.enum(["auto", "nano-banana-pro-flash", "nano-banana-pro"]).default("auto"),
  targetModelImage: identityReference.nullable().default(null),
  modelViews: z.array(identityReference).max(4).default([]),
  modelDescription: z.string().max(700).default(""),
  modelPresetId: z.string().max(100).nullable().optional(),
  presetFingerprint: z.string().max(200).optional(),
  nativeIdentity: nativeIdentitySchema.nullable().optional(),
  approvedPerson: approvedPersonSchema.nullable().optional(),
  editRegion: editRegionSchema.nullable().optional(),
  garmentReferences: z.object({ productId: z.string(), urls: z.array(shopifyMedia).max(14) }).optional(),
  approvedFitting: z.object({ image: localImage.max(14_000_000), subjectMask: localImage.max(15_000_000).optional(), productId: z.string(), presetId: z.string() }).nullable().optional(),
  modeInstructions: z.string().max(1800).default(""),
  directionAdjustment: z.string().trim().max(700).default(""),
  artReferences: z.array(z.object({ id: z.string(), name: z.string().max(120), role: z.enum(["style", "shot", "object", "model"]), image: localImage.max(2_000_000) })).max(6).default([]),
}).refine(value => value.model !== "nano-banana-pro-flash" || (value.creativeMode === "new-model" ? new Set([...(value.targetModelImage ? [value.targetModelImage] : []), ...value.modelViews]).size : 0) + value.artReferences.length < 3, "Estas referencias requieren el modelo automático o Pro para reservar al menos una foto de la prenda.");
export type GenerationSettings = z.infer<typeof generationSettingsSchema>;
export const generationRequestPreviewSchema = z.object({ referencePreparation: sceneReferenceAuditSchema.optional(), faceIsolation: faceIsolationAuditSchema.optional(), purpose: z.enum(["preset-scene-v1", "preset-scene-edit-v1", "background-only", "performance-proof", "garment-correction", "fitting-source-edit", "campaign-scene", "campaign-scene-edit"]).optional(), endpoint: z.string(), body: z.object({ prompt: z.string().max(20000), aspect_ratio: z.string(), resolution: z.string(), reference_images: z.array(z.object({ image: z.string().url().max(10000), text: z.string().max(1000), mime_type: z.string().optional() })).max(14), use_google_search_tool: z.boolean().optional() }) });
export const sceneCompositeSchema = z.object({ sourceImage: localImage.max(14_000_000), subjectMask: localImage.max(15_000_000), backgroundImage: localImage.max(14_000_000).optional() });
const generationTaskSchema = z.object({ sceneComposite: sceneCompositeSchema.optional(), requestPreview: generationRequestPreviewSchema.optional(), localEdit: z.object({ sourceImage: localImage.max(14_000_000), region: editRegionSchema }).optional(), stage: z.enum(["fitting", "campaign"]).optional(), taskId: z.string(), model: socialModelSchema, status: z.enum(["pending", "completed", "failed"]), resultAvailable: z.boolean().optional(), downloadError: z.string().max(1200).optional(), failureReason: z.string().max(700).optional(), productReferenceCount: z.number().optional(), totalProductImages: z.number().optional() });
const versionInfoSchema = z.object({ id: z.string().min(1).max(200), number: z.number().int().positive(), parentId: z.string().max(200).optional(), label: z.string().max(120), instruction: z.string().max(700).optional(), createdAt: z.string() });
export const projectVersionSchema = z.object({ composition: compositionSchema, generationSettings: generationSettingsSchema, generation: generationTaskSchema.optional(), updatedAt: z.string(), version: versionInfoSchema.optional(), brand: brandSchema.optional(), concept: conceptSchema.optional(), creativeBrief: z.string().max(1500).optional() });
export type ProjectVersion = z.infer<typeof projectVersionSchema>;
export const projectSchema = z.object({
  sessionId: z.string().optional(),
  id: z.string(), brand: brandSchema, product: productSchema, concept: conceptSchema,
  composition: compositionSchema, createdAt: z.string(), updatedAt: z.string(),
  creativeBrief: z.string().max(1500).default(""),
  generationSettings: generationSettingsSchema.default({}),
  generation: generationTaskSchema.optional(),
  version: versionInfoSchema.optional(),
  previousVersions: z.array(projectVersionSchema).optional(),
});
export type Project = z.infer<typeof projectSchema>;
