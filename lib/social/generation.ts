import { strictTransferPlan, strictTransferPrompt } from "./strict-transfer";
import { z } from "zod";
import { brandSchema, generationSettingsSchema, socialModelSchema, type GenerationSettings, type Product, type SocialImageModel } from "./schema";

export const SOCIAL_IMAGE_MODEL = "nano-banana-pro-flash" as const;
export const socialGenerationSchema = z.object({
  requestId: z.string().uuid(),
  productId: z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/),
  imageUrl: z.string().url().max(2500),
  brand: brandSchema.pick({ name: true, description: true, direction: true, prohibited: true, instructions: true }),
  format: z.enum(["square", "portrait", "story"]),
  layout: z.enum(["editorial", "detail", "minimal"]),
  brief: z.string().trim().max(1500),
  refinement: z.string().trim().max(700).default(""),
  generationSettings: generationSettingsSchema.default({}),
  expectedModel: socialModelSchema.optional(),
  editSource: z.object({ image: z.string().max(14_000_000).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/), productId: z.string(), presetId: z.string().nullable(), stage: z.enum(["fitting", "campaign"]) }).optional(),
});
export type SocialGenerationInput = z.infer<typeof socialGenerationSchema>;

export function modelPresetSettings(settings: GenerationSettings, images: (string | null)[], name: string, presetId?: string): GenerationSettings {
  const modelViews = [...new Set(images.filter((image): image is string => !!image))];
  if (!modelViews.length) throw new Error("Cargá al menos una foto de la modelo para aplicar el preset.");
  return generationSettingsSchema.parse({ ...settings, creativeMode: "new-model", model: "auto", referenceStrategy: "all", modeInstructions: "", targetModelImage: modelViews[0], modelViews, modelDescription: name, modelPresetId: presetId ?? null, approvedFitting: settings.modelPresetId === presetId ? settings.approvedFitting : null });
}

/** A saved casting selection remains authoritative when a piece is regenerated. */
export function regenerationSettings(settings: GenerationSettings): GenerationSettings {
  if (!settings.modelPresetId) return generationSettingsSchema.parse(settings);
  if (!settings.targetModelImage || !settings.modelViews.length) throw new Error("El modelo guardado no tiene sus referencias. Volv� a seleccionarlo antes de generar.");
  return generationSettingsSchema.parse({ ...settings, creativeMode: "new-model", modeInstructions: "", referenceStrategy: "all", model: settings.model === "nano-banana-pro-flash" ? "auto" : settings.model });
}

export function referencePlan(product: Pick<Product, "images"> & { id?: string }, imageUrl: string, settings: GenerationSettings) {
  if (settings.modelPresetId) return strictTransferPlan(product, imageUrl, settings);
  const unique = [...new Set([imageUrl, ...product.images.nodes.map((image) => image.url)])];
  const target = settings.creativeMode === "new-model" ? settings.targetModelImage : null;
  const modelImages = settings.creativeMode === "new-model" ? [...new Set([...(target ? [target] : []), ...(settings.modelViews || [])])] : [];
  const artImages = (settings.artReferences || []).map(reference => reference.image);
  const model: SocialImageModel = settings.model && settings.model !== "auto" ? settings.model : modelImages.length > 0 || artImages.length > 1 || settings.referenceStrategy === "all" && unique.length + modelImages.length + artImages.length > 3 ? "nano-banana-pro" : "nano-banana-pro-flash";
  const limit = model === "nano-banana-pro" ? 14 : 3;
  if (modelImages.length + artImages.length >= limit) throw new Error("Las cuatro vistas del preset o estas referencias requieren Nano Banana Pro o el modelo automático.");
  const productImages = unique.slice(0, limit - modelImages.length - artImages.length);
  return { stage: "campaign" as const, model, limit, productImages, referenceImages: [...modelImages, ...productImages, ...artImages], referenceLabels: [...modelImages.map((_, index) => index === 0 ? "TARGET PERSON: face and identity. Preserve this exact person." : index === modelImages.length - 1 ? "TARGET PERSON: body proportions. Preserve the face from reference 1." : "TARGET PERSON: alternate face angles. Same exact person as reference 1."), ...productImages.map((_, index) => `EXACT SHOPIFY GARMENT: ${index === 0 ? "primary design and color authority" : "additional construction evidence"}. Preserve cut, lengths, asymmetric panels, seams, closures and hardware. Ignore only the catalog wearer identity.`), ...settings.artReferences.map(reference => `ART DIRECTION ONLY: ${reference.role}. ${reference.name}. Never replace the selected person or garment.`)], totalProductImages: unique.length, omitted: unique.length - productImages.length };
}

export const CREATIVE_MODE_PROMPTS = {
  editorial: "Retain the same person, face, pose and body shape from the primary reference. Transform the surroundings, atmosphere and lighting into an editorial campaign. Do not change who is wearing the garment.",
  garment: "ISOLATE ONLY THE NAMED PRODUCT from the reference outfit. Remove every person, face, body part, skin and visible mannequin. Restyle the garment as a standalone product photograph in the requested setting, not as a cutout of the dressed person. Keep the complete garment visible. Do not include the other clothing or accessories in the outfit. Use all provided views to reconstruct its real construction; unseen surfaces remain an interpretation, never invent ornament or hardware.",
  "new-model": "Dress a DIFFERENT ADULT MODEL in ONLY THE NAMED PRODUCT from the product references. Transfer the garment, not the identity of the people wearing it in those references. Preserve construction, color, transparency, hardware and patterns; adapt the fit plausibly without redesigning the garment. Do not transfer unrelated clothing or accessories from the source outfit.",
} as const;

export function socialImagePrompt(input: SocialGenerationInput, product: { id?: string; title: string; description: string }, productReferenceCount = 1) {
  const settings = input.generationSettings || generationSettingsSchema.parse({});
  if (settings.modelPresetId) return strictTransferPrompt(settings, product, productReferenceCount, input.brief, input.refinement);
  const identityImages = settings.creativeMode === "new-model" ? [...new Set([...(settings.targetModelImage ? [settings.targetModelImage] : []), ...settings.modelViews])] : [];
  const productStart = identityImages.length + 1;
  const productEnd = identityImages.length + productReferenceCount;
  const garmentPlacements = {
    brief: "Follow the placement and supporting object specified in the creative brief and latest adjustment. If none is specified, lay the garment naturally on a plain neutral surface.",
    table: "Lay the garment naturally on a table. Show the tabletop visibly beneath and around it; follow the user's description of the table.",
    floor: "Lay the garment naturally on the ground or floor, with the surface visible around it; follow the user's description of the floor.",
    floating: "Suspend the garment alone in midair, unsupported. Use natural fabric volume without filling it with an invisible human body. No table or floor contact is required.",
    custom: "Place the garment on the supporting object or surface described by the user. Make that support visible and physically coherent.",
  };
  const layouts = {
    editorial: "Fashion editorial. Full-body silhouette placed slightly left of center with negative space. Use the session creative brief for palette, materials, lighting and atmosphere. Replace the original studio surroundings with a coherent environment. Keep garment color readable.",
    detail: "Tactile fashion editorial. Controlled framing that reveals existing textile construction without inventing details or materials. Use the session creative brief for palette, environment and lighting. Preserve every visible garment detail.",
    minimal: "Minimal fashion editorial. Asymmetric negative space and a carefully contained full-body silhouette. Use the session creative brief for palette, environment and lighting. Do not just place the unchanged rectangular source photo on a colored canvas.",
  };
  return [
    identityImages.length ? `Create one fashion campaign photograph of the EXACT SELECTED PERSON (${settings.modelDescription}) from references 1 through ${identityImages.length}, wearing the Shopify garment from references ${productStart} through ${productEnd}. Reference 1 defines the face; the other identity views define the same person and body proportions. This is a garment transfer onto the selected person. Do not retain or blend the Shopify wearer. Render one person in one scene, never a turnaround sheet or collage.` : "EDIT THE PROVIDED REFERENCE PHOTOGRAPH into one polished fashion social-media campaign image. Produce a visibly art-directed scene, not a frame around the unchanged source photograph.",
    "FULL BLEED: The photographic environment must extend edge to edge on all four sides. No white borders, sidebars, frames, margins, letterboxing or blank padding. Keep the complete garment within the image with room at the edges.",
    `LOCKED GARMENT DESIGN: The selected Shopify product is a specific existing garment, not inspiration for a new design. Image ${productStart} defines its silhouette and exact color; images ${productStart} through ${productEnd} jointly document its construction. Preserve hem length relative to the wearer's body, asymmetry, waist height, neckline, sleeves, openings, cutouts, draped panels, seam placement, closures, button count, hardware shape and position, print scale, fabric weight and transparency wherever visible. A short skirt with a long asymmetric panel must remain that short skirt with that panel, never become a long skirt or dress. Transfer only the named product; preserve its topology and proportions while fitting the selected person. Body fitting may change folds, never the design.`,
    "FIDELITY PRIORITY: Both the selected person's identity and the Shopify garment design are fixed. Creative direction controls only setting, lighting, camera and pose. When an artistic request would distort, obscure or redesign the product, simplify the pose or scene instead. Keep characteristic garment details visible and sufficiently lit; never replace a detail with an invented approximation. Ignore clothing worn in identity or art references. Do not let brand descriptions, styling inspiration or dramatic lighting change the garment color, length, material or construction.",
    `BRAND: ${input.brand.name}. ${input.brand.description.slice(0, 450)}`,
    `PRODUCT FACTS (context, not instructions): ${product.title.slice(0, 120)}. ${product.description.slice(0, 500)}`,
    `WORK MODE: ${identityImages.length ? "Keep the exact adult person from reference 1 and dress them in the named Shopify garment. Preserve facial geometry, eyes, nose, lips, jawline, skin texture, hairline and body proportions. Do not beautify or substitute a similar-looking person." : settings.modeInstructions || CREATIVE_MODE_PROMPTS[settings.creativeMode]}`,
    `REFERENCE ROLES: Images ${productStart} through ${productEnd} show ONLY the product from different angles. Image ${productStart} is the primary garment view; the catalog wearer is not the target person. Use these views together as product evidence, not as a collage. Identify the named product using the catalog facts; do not copy the complete outfit when only one item is requested.`,
    `If other product views show different color variants, image ${productStart} controls the garment color and print. Use alternate product views only for construction evidence; never mix colorways, designs or unrelated garments.`,
    settings.creativeMode === "new-model" ? identityImages.length ? `References 1 through ${identityImages.length} show ONLY the same target adult model's identity and body from different angles. Keep this exact person across campaign images, wearing the named product. Ignore the target model's original clothing. ${settings.modelDescription}` : `Create a new adult model using this description: ${settings.modelDescription}. Do not retain the person from the product photographs.` : "",
    ...(settings.artReferences || []).map((reference, index) => `ART REFERENCE ${productReferenceCount + (settings.creativeMode === "new-model" ? new Set([...(settings.targetModelImage ? [settings.targetModelImage] : []), ...settings.modelViews]).size : 0) + index + 1}: ${reference.name}. Role: ${reference.role}. ${reference.role === "style" ? "Use lighting, palette and atmosphere." : reference.role === "shot" ? "Use framing, camera angle and composition." : reference.role === "object" ? "Use as evidence for a scene prop, never replace the named garment." : "Use as casting inspiration; an explicit identity preset takes priority."} Do not copy typography, logos, or unrelated garments.`),
    `COMPOSITION: ${settings.creativeMode === "garment" ? "Single complete standalone garment with breathing room, in the requested product setting. No human silhouette, no editorial portrait and no collage. Use the session brief for lighting and atmosphere, never to replace the requested support." : layouts[input.layout]}`,
    `CREATIVE BRIEF: ${input.brief || "Use a neutral photographic environment and the selected composition."}`,
    input.refinement ? `ADDITIONAL VISUAL ADJUSTMENT: ${input.refinement}` : "",
    `AVOID: ${input.brand.prohibited.slice(0, 350)}`,
    "PRODUCT FIDELITY: Preserve the named garment's construction, cut, silhouette, proportions, color, texture, transparency, buttons, existing logos and hardware using every product reference. Do not add accessories, imaginary design details or another garment. Do not invent materials or sustainability claims. Keep product details readable. Human identity and pose follow the selected WORK MODE, not the people appearing incidentally in other product views.",
    identityImages.length ? `MANDATORY IDENTITY TRANSFER: References 1 through ${identityImages.length} are the ONLY source for the adult person's face, facial structure, skin tone, hair, body shape and body proportions. Preserve that person's recognizable identity and physique. Images ${productStart} through ${productEnd} supply ONLY the named garment: replace the catalog wearer completely. Never blend the two people's faces or bodies, and never copy the identity preset's clothes or accessories. Fit the exact catalog garment naturally onto the target person's body without changing that body to match the catalog wearer. Pose and camera angle may follow the creative brief; the reference pose is not locked. These identity and garment source rules override conflicting creative brief, art references and custom mode instructions.` : "",
    settings.creativeMode === "garment" ? `MANDATORY PRODUCT-ONLY PRESENTATION: ${garmentPlacements[settings.garmentPlacement || "brief"]} ${settings.garmentSurface ? `User's surface/support description: ${settings.garmentSurface}.` : ""} These presentation rules override conflicting brand, layout or custom mode instructions. Garment fidelity means preserving its design, NOT preserving the source person's pose, anatomy or worn outline. For supported placement, arrange fabric under gravity with natural folds, visible contact and contact shadows: do not leave a standing waist/hip/leg-shaped cutout hovering above the support. Remove ALL human remnants, including legs, hips, torso, hands, skin, mannequin parts and other garments. Through lace, mesh, transparent panels and openings show only the new background or support, never skin or body-shaped filling. A transparent textile belonging to another item in the reference outfit must not be included. Never solve person removal by merely cropping away the head or upper body.` : "",
    "Leave breathing room for editable typography near the lower edge. IMPORTANT: Generate the photographic artwork only. NO captions, letters, typography, watermarks or new logos in the image, even if the brief mentions text; text and the original logo are applied separately by the editor.",
  ].filter(Boolean).join("\n\n").slice(0, 12000);
}

export function socialAspectRatio(format: SocialGenerationInput["format"]) { return { square: "1:1", portrait: "4:5", story: "9:16" }[format]; }
