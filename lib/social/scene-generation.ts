import catalog from "./model-catalog.json";
import { garmentSources } from "./garment-sources";
import type { GenerationSettings, Product } from "./schema";
import { SceneReferenceError, type ReferencePreparationPolicy, type SceneReferenceRole } from "./scene-references";

export const SCENE_PIPELINE_VERSION = "preset-scene-v1";
/** Art reference id of the campaign's own anchor image. It is added per request and never saved. */
export const CAMPAIGN_LOOK_ID = "campaign-look";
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

const ART_ROLE = { style: "light, atmosphere and photographic treatment", shot: "framing, camera and composition", object: "scene object and physical interaction", model: "pose, gesture and expression" };

/** Labels only name each image's role. The rules live once, in the prompt. */
export function sceneReferencePlan(product: Pick<Product, "images"> & { id?: string }, imageUrl: string, settings: GenerationSettings, edit?: SceneEditSource) {
  settings = sceneSettings(settings);
  if (edit && (edit.productId !== product.id || edit.presetId !== (settings.modelPresetId ?? null))) throw new SceneReferenceError("La imagen a ajustar pertenece a otra prenda o preset.");
  const identity = settings.modelPresetId ? presetIdentity(settings) : null;
  if (!identity && settings.creativeMode !== "garment") throw new SceneReferenceError("Elegí un preset o la opción «Solo la prenda». El rostro de Shopify no se usa como modelo.");
  const sources: string[] = [], labels: string[] = [], roles: SceneReferenceRole[] = [];
  const add = (source: string, role: SceneReferenceRole, label: string) => { sources.push(source); roles.push(role); labels.push(label); };
  if (edit) add(edit.image, "canvas", "CURRENT COMPOSITION to edit. Its face is not an identity source.");
  const faceMasterIndex = identity ? sources.length : null;
  if (identity) {
    add(identity.face, "face", `FACE of ${identity.person.name}: the only identity source.`);
    identity.bodies.forEach((body, index) => add(body, "body", `BODY ${index === 0 ? "front" : "views"}: build and proportions only. Ignore its clothes and pose.`));
  }
  // Art references are used for new compositions. A delta starts from the current image.
  const art = edit ? [] : settings.artReferences;
  const allProducts = garmentSources(product, imageUrl, settings);
  const productImages = allProducts.slice(0, 14 - sources.length - art.length);
  if (!productImages.length) throw new SceneReferenceError("Reducí las referencias de arte para incluir la prenda.");
  productImages.forEach((source, index) => add(source, "garment", `GARMENT ${index === 0 ? "primary: color and construction authority" : "detail of the same product"}. Clothing only.`));
  art.forEach(reference => add(reference.image, "art", reference.id === CAMPAIGN_LOOK_ID
    ? "CAMPAIGN LOOK: an earlier image of this same campaign. Light, color grade, grain and mood only."
    : `ART ONLY: ${reference.name}. ${ART_ROLE[reference.role][0].toUpperCase()}${ART_ROLE[reference.role].slice(1)}. Never its person or clothing.`));
  const lookIndex = art.findIndex(reference => reference.id === CAMPAIGN_LOOK_ID);
  const preparationPolicy: ReferencePreparationPolicy = { version: SCENE_PIPELINE_VERSION, presetId: identity?.person.id ?? null, faceMasterIndex, roles };
  return { model: "nano-banana-pro" as const, stage: "campaign" as const, limit: 14, referenceImages: sources, referenceLabels: labels, preparationPolicy, productImages, totalProductImages: allProducts.length, omitted: allProducts.length - productImages.length, personName: identity?.person.name ?? null, campaignLookReference: lookIndex < 0 ? null : sources.length - art.length + lookIndex + 1 };
}
export type SceneReferencePlan = ReturnType<typeof sceneReferencePlan>;

const RECIPE_LABELS = { "Escena": "scene", "Iluminación": "lighting", "Pose y actitud": "pose", "Cámara y encuadre": "camera", "Paleta del entorno": "palette", "Detalles": "details" } as const;
type RecipeKey = typeof RECIPE_LABELS[keyof typeof RECIPE_LABELS];

/** Reads the labelled lines that a structured art direction saves. Free text returns null and is sent as written. */
export function parseDirectionRecipe(brief: string): Partial<Record<RecipeKey, string>> | null {
  const recipe: Partial<Record<RecipeKey, string>> = {};
  for (const line of brief.split("\n").map(line => line.trim()).filter(Boolean)) {
    const separator = line.indexOf(": "), key = separator < 0 ? undefined : RECIPE_LABELS[line.slice(0, separator) as keyof typeof RECIPE_LABELS];
    if (!key || recipe[key] != null) return null;
    recipe[key] = line.slice(separator + 2).trim();
  }
  return recipe.scene ? recipe : null;
}

/** Options separated by "|" rotate by piece, so the app, not the model, decides what changes between images. */
function pieceOption(value: string | undefined, variation: number) {
  const options = (value ?? "").split("|").map(option => option.trim()).filter(Boolean);
  return options.length ? options[variation % options.length] : "";
}

/**
 * The look (light, palette, details) is repeated word for word in every image of a campaign.
 * Scene, pose and camera are the only parts that change, and each piece gets one fixed option.
 */
export function artDirectionBlock(brief: string, variation = 0) {
  const recipe = parseDirectionRecipe(brief);
  if (!recipe) return `ART DIRECTION: ${brief.trim() || "Coherent editorial photography with natural anatomy and a readable product."}`;
  const lines = (entries: [string, string | undefined][]) => entries.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("\n");
  const look = lines([["Lighting", recipe.lighting], ["Environment palette", recipe.palette], ["Details", recipe.details]]);
  const image = lines([["Scene", pieceOption(recipe.scene, variation)], ["Pose", pieceOption(recipe.pose, variation)], ["Camera", pieceOption(recipe.camera, variation)]]);
  return [look ? `CAMPAIGN LOOK, identical in every image of this campaign:\n${look}` : "", `THIS IMAGE:\n${image}`].filter(Boolean).join("\n\n");
}

export function scenePrompt(settings: GenerationSettings, plan: SceneReferencePlan, input: { title: string; brief: string; refinement?: string; edit?: SceneEditSource; brand?: { name: string; description: string; prohibited: string }; layout?: string; variation?: number }) {
  const face = plan.preparationPolicy.faceMasterIndex;
  const indices = (role: SceneReferenceRole, skip?: number | null) => plan.preparationPolicy.roles.flatMap((value, index) => value === role && index + 1 !== skip ? [index + 1] : []).join(", ");
  const artIndices = indices("art", plan.campaignLookReference);
  const identity = face == null ? "PRODUCT-ONLY PHOTOGRAPH: no person, face, body, mannequin or human silhouette. Arrange the named product naturally in the requested scene." : [
    `PERSON: ${plan.personName}. Image ${face + 1} is the sole facial authority; images ${indices("body")} define the physical body. No other image supplies identity, hair, skin, anatomy or pose.`,
    "Keep the exact face: geometry, asymmetry, hairline, hair color and texture, apparent age, skin tone, pores, freckles and moles. No beautification, smoothing or lookalike.",
    "Keep the preset's build and proportions and fit the garment to that physique, without idealizing it. Pose, expression, gaze and camera angle are free."
  ].join("\n");
  return [
    input.edit ? "Edit the existing complete photograph in image 1. Apply only the requested change and its physically necessary consequences." : "Create one complete fashion campaign photograph in a single integrated scene. Generate the person, garment, pose, light and environment together; no pasted subject, fitting sheet or neutral test stage.",
    identity,
    `GARMENT: ${input.title.slice(0, 180)}. Images ${indices("garment")} show only this product. Match the primary image's exact color, cut, neckline, sleeves or straps, lengths, seams, draping, texture, sheen, transparency, print, closures and hardware. Transfer only this product, not other items worn with it, and do not redesign what the photos don't show.`,
    "Reference backgrounds, transparent areas, hidden heads and the preset's white training clothes are preparation aids and must not appear.",
    input.edit ? `REQUESTED CHANGE: ${input.refinement?.trim() || "Preserve the composition and correct fidelity to the selected sources."}\nKeep everything not requested: identity, physique, garment, pose, background, props, light and framing.` : `${artDirectionBlock(input.brief, input.variation)}${settings.directionAdjustment ? `\nSpecific art-direction change: ${settings.directionAdjustment}` : ""}${input.refinement?.trim() ? `\nAdditional request: ${input.refinement.trim()}` : ""}`,
    !input.edit && plan.campaignLookReference ? `Image ${plan.campaignLookReference} is an earlier image of this campaign. Match its lighting character, color grade, contrast, grain and mood so both belong to one shoot. Do not copy its scene, pose, framing, person or clothing.` : "",
    !input.edit && artIndices ? `Art references ${artIndices} guide only their labeled roles. They do not override person or product.` : "",
    "LIGHT: one physically coherent set of sources on skin, fabric, ground and props, with contact shadows and realistic falloff. Keep natural skin and fabric texture. The environment's palette never recolors the garment.",
    settings.editRegion && input.edit ? `LOCAL EDIT: normalized rectangle x=${settings.editRegion.x}, y=${settings.editRegion.y}, width=${settings.editRegion.width}, height=${settings.editRegion.height}. Keep registration and framing; pixels outside it will be retained.` : "",
    !input.edit && settings.creativeMode === "garment" ? `PRODUCT PRESENTATION: ${settings.garmentPlacement}. ${settings.garmentSurface}. Use plausible gravity, fabric volume and contact with the support, without a standing human-shaped cutout.` : "",
    input.brand ? `BRAND CONTEXT: ${input.brand.name}. ${input.brand.description.slice(0, 250)}\nAvoid: ${input.brand.prohibited.slice(0, 250)}` : "",
    "OUTPUT: one full-bleed photograph, no collage, comparison panel, added text, borders or invented logos. Show the complete garment unless a closer framing is requested."
  ].filter(Boolean).join("\n\n");
}
