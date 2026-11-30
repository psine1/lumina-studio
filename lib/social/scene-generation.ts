import catalog from "./model-catalog.json";
import { garmentSources } from "./garment-sources";
import type { GenerationSettings, Product } from "./schema";
import { SceneReferenceError, type ReferencePreparationPolicy, type SceneReferenceRole } from "./scene-references";

export const SCENE_PIPELINE_VERSION = "preset-scene-v1";
export type SceneEditSource = { image: string; productId: string; presetId: string | null; stage?: "fitting" | "campaign"; backgroundImage?: string };

export function presetIdentity(settings: GenerationSettings) {
  const person = catalog.find(person => person.id === settings.modelPresetId);
  if (!person) throw new SceneReferenceError("Elegí un preset de la biblioteca para definir el rostro y el cuerpo.");
  const fingerprint = `${person.assetHashes.face}:${person.assetHashes.body}`;
  if (settings.presetFingerprint && settings.presetFingerprint !== fingerprint) throw new SceneReferenceError("Los originales del preset cambiaron. Volvé a elegirlo antes de crear otra imagen.");
  const frontBody = person.training.find(asset => asset.path.endsWith("/training-body-0.png"));
  if (!frontBody) throw new SceneReferenceError("Falta el original frontal de cuerpo de este preset.");
  return { person, fingerprint, face: person.faceDetail, bodies: [frontBody.path, person.body] };
}

/** Presets describe the person. They never adopt a generated proof or a Shopify wearer. */
export function sceneSettings(settings: GenerationSettings): GenerationSettings {
  if (!settings.modelPresetId) return { ...settings, nativeIdentity: null, approvedPerson: null, approvedFitting: null };
  const identity = presetIdentity(settings);
  return { ...settings, creativeMode: "new-model", model: "nano-banana-pro", modelDescription: identity.person.name, targetModelImage: identity.face, modelViews: [identity.person.face, identity.person.body], presetFingerprint: identity.fingerprint, nativeIdentity: null, approvedPerson: null, approvedFitting: null, modeInstructions: "" };
}

export function sceneReferencePlan(product: Pick<Product, "images"> & { id?: string }, imageUrl: string, settings: GenerationSettings, edit?: SceneEditSource) {
  settings = sceneSettings(settings);
  if (edit && (edit.productId !== product.id || edit.presetId !== (settings.modelPresetId ?? null))) throw new SceneReferenceError("La imagen a ajustar pertenece a otra prenda o preset.");
  const identity = settings.modelPresetId ? presetIdentity(settings) : null;
  if (!identity && settings.creativeMode !== "garment") throw new SceneReferenceError("Elegí un preset o la opción «Solo la prenda». El rostro de Shopify no se usa como modelo.");
  const sources: string[] = [], labels: string[] = [], roles: SceneReferenceRole[] = [];
  const add = (source: string, role: SceneReferenceRole, label: string) => { sources.push(source); roles.push(role); labels.push(label); };
  if (edit) add(edit.image, "canvas", "CURRENT COMPOSITION: edit this photograph, preserving every element not explicitly requested. Its face is not an identity source.");
  const faceMasterIndex = identity ? sources.length : null;
  if (identity) {
    add(identity.face, "face", `ONLY FACIAL IDENTITY: original frontal face of ${identity.person.name}. Reproduce this exact face, hair and natural skin details; never average it with another person.`);
    identity.bodies.forEach((body, index) => add(body, "body", `PRESET BODY ${index === 0 ? "FRONT" : "MULTIPLE VIEWS"}: anatomical proportions and physical build only. Ignore reference clothes and pose. The head is hidden; the separate original face defines identity.`));
  }
  // Art references are used for new compositions. A delta starts from the current image.
  const art = edit ? [] : settings.artReferences;
  const allProducts = garmentSources(product, imageUrl, settings);
  const productImages = allProducts.slice(0, 14 - sources.length - art.length);
  if (!productImages.length) throw new SceneReferenceError("Reducí las referencias de arte para incluir la prenda.");
  productImages.forEach((source, index) => add(source, "garment", `SHOPIFY CLOTHING ONLY: ${index === 0 ? "primary color and construction authority" : "selected detail of the same product"}. The source wearer is removed before sending. Transfer only the named product, preserving its cut, color, fabric, lengths, seams, openings, folds and hardware.`));
  art.forEach(reference => add(reference.image, "art", `ART ONLY: ${reference.name}. ${reference.role === "style" ? "Lighting, atmosphere and photographic treatment." : reference.role === "shot" ? "Framing, camera and composition." : reference.role === "object" ? "Scene object and physical interaction." : "Pose, gesture and expression."} Never use its person or clothing.`));
  const preparationPolicy: ReferencePreparationPolicy = { version: SCENE_PIPELINE_VERSION, presetId: identity?.person.id ?? null, faceMasterIndex, roles };
  return { model: "nano-banana-pro" as const, stage: "campaign" as const, limit: 14, referenceImages: sources, referenceLabels: labels, preparationPolicy, productImages, totalProductImages: allProducts.length, omitted: allProducts.length - productImages.length, personName: identity?.person.name ?? null };
}
export type SceneReferencePlan = ReturnType<typeof sceneReferencePlan>;

export function scenePrompt(settings: GenerationSettings, plan: SceneReferencePlan, input: { title: string; brief: string; refinement?: string; edit?: SceneEditSource; brand?: { name: string; description: string; prohibited: string }; layout?: string }) {
  const face = plan.preparationPolicy.faceMasterIndex;
  const indices = (role: SceneReferenceRole) => plan.preparationPolicy.roles.flatMap((value, index) => value === role ? [index + 1] : []).join(", ");
  const identity = face == null ? "PRODUCT-ONLY PHOTOGRAPH: no person, face, body, mannequin or human silhouette. Arrange the named product naturally in the requested scene." : [
    `PERSON: ${plan.personName}. Image ${face + 1} is the sole facial authority; images ${indices("body")} define the body. Shopify and art supply no identity.`,
    "Match the original face: facial geometry, asymmetry, eyes and spacing, brows, nose, lips, jaw/chin, ears, hairline, hair color/texture, apparent age, intrinsic skin tone, pores, freckles and moles. No beautification, smoothing, feature averaging or lookalike replacement.",
    "Match the preset's physical body: build, neck, shoulder width, chest/waist/hip proportions, torso and limb lengths, natural volume and head-to-body scale. Fit the garment to this physique. Never borrow the Shopify wearer's body or idealize proportions.",
    "The same person can change pose, expression, gaze, gesture and camera angle. Identity defines who they are, not a frozen frontal stance or studio lighting."
  ].join("\n");
  return [
    `PIPELINE ${SCENE_PIPELINE_VERSION}. ${input.edit ? "Edit the existing complete photograph in image 1. Apply only the requested change and its physically necessary consequences." : "Create one complete fashion campaign photograph in a single integrated scene. Generate the person, garment, pose, light and environment together; no pasted subject, fitting sheet or neutral test stage."}`,
    identity,
    `NAMED GARMENT: ${input.title.slice(0, 180)}. Images ${indices("garment")} supply only its clothing. Match the primary source's exact base color, neckline, sleeves/straps, waist, silhouette, asymmetric panels, relative lengths, slit position, seams, draping, texture, sheen, transparency, print, closures and hardware. Preserve photographed construction. Transfer only the named product, not the other items in the source outfit.`,
    "SOURCE PRIORITY: original preset face and body define the person; isolated Shopify clothing defines the product; art defines the composition. Never transfer a Shopify face, hair, skin, anatomy or pose. Never copy the white training clothes of the preset. Missing source pixels are not a license to redesign the garment. Reference backgrounds, transparent areas and hidden heads are preparation aids and must not appear in the output.",
    input.edit ? `REQUESTED CHANGE: ${input.refinement?.trim() || "Preserve the composition and correct fidelity to the selected sources."}\nKeep all unrequested content: identity, physique, garment, pose, background, props, light and framing. Pose, expression, crop, environment, objects or light may change when explicitly requested. The original creative brief is deliberately not replayed.` : `ART DIRECTION: ${input.brief.trim() || "Coherent editorial photography with natural anatomy and a readable product."}${settings.directionAdjustment ? `\nSpecific art-direction change: ${settings.directionAdjustment}` : ""}${input.refinement?.trim() ? `\nAdditional request: ${input.refinement.trim()}` : ""}`,
    !input.edit && plan.preparationPolicy.roles.includes("art") ? `Art references ${indices("art")} guide their labeled visual roles. They do not override person or product.` : "",
    "LIGHT: illuminate skin, fabric, ground and props with the same physically coherent sources, directions, color temperature and exposure. Use contact shadows, reflected light and realistic falloff. Follow the requested flash/daylight/ambient character. Keep natural skin and garment texture; do not paste neutral studio illumination onto a dark scene or let art palettes recolor the garment.",
    settings.editRegion && input.edit ? `LOCAL EDIT: normalized rectangle x=${settings.editRegion.x}, y=${settings.editRegion.y}, width=${settings.editRegion.width}, height=${settings.editRegion.height}. Keep registration and framing; pixels outside it will be retained.` : "",
    !input.edit && settings.creativeMode === "garment" ? `PRODUCT PRESENTATION: ${settings.garmentPlacement}. ${settings.garmentSurface}. Use plausible gravity, fabric volume and contact with the support, without a standing human-shaped cutout.` : "",
    input.brand ? `BRAND CONTEXT: ${input.brand.name}. ${input.brand.description.slice(0, 250)}\nAvoid: ${input.brand.prohibited.slice(0, 250)}` : "",
    "OUTPUT: one full-bleed photograph, no comparison panel, collage, added text, borders or invented logos. Show the complete characteristic garment unless a closer framing is explicitly requested."
  ].filter(Boolean).join("\n\n");
}
