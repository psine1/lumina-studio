import catalog from "./model-catalog.json";
import type { GenerationSettings, Product, Project } from "./schema";

export function hasApprovedFitting(settings: GenerationSettings, productId?: string) {
  const fitting = settings.approvedFitting;
  return !!(fitting && fitting.productId === productId && fitting.presetId === settings.modelPresetId);
}

/** A strict source contract, not a guarantee that a generative model reproduces pixels. */
export function strictTransferPlan(product: Pick<Product, "images"> & { id?: string }, imageUrl: string, settings: GenerationSettings) {
  if (!catalog.some(person => person.id === settings.modelPresetId)) throw new Error("Seleccioná un personaje válido de la biblioteca.");
  const identity = [...new Set([settings.targetModelImage, ...settings.modelViews].filter((image): image is string => !!image))];
  if (identity.length < 2) throw new Error("Se requieren referencias de rostro y cuerpo del preset antes de generar.");
  const approved = hasApprovedFitting(settings, product.id);
  const stage = approved ? "campaign" as const : "fitting" as const;
  const art = approved ? settings.artReferences : [];
  const base = approved ? [settings.approvedFitting!.image] : [];
  const identityStart = base.length + 1;
  const allProducts = [...new Set([imageUrl, ...product.images.nodes.map(image => image.url)])];
  const productImages = allProducts.slice(0, 14 - base.length - identity.length - art.length);
  if (!productImages.length) throw new Error("Falta espacio para las fotos de la prenda de Shopify.");
  const productStart = base.length + identity.length + 1;
  const referenceImages = [...base, ...identity, ...productImages, ...art.map(reference => reference.image)];
  const referenceLabels = [
    ...base.map(() => "APPROVED FITTING: edit this photograph. Preserve the verified identity, body proportions and garment design. Pose and expression may change when requested."),
    ...identity.map((_, index) => index === 0 ? "PERSON SOURCE ONLY: exact face of the selected preset. Its clothing is not the product." : "PERSON SOURCE ONLY: same preset identity and body proportions. Ignore all clothing in this image."),
    ...productImages.map((_, index) => `GARMENT SOURCE ONLY: exact Shopify product, view ${index + 1}. ${index === 0 ? "Primary color and design authority." : "Construction details."} The person wearing it must never supply identity.`),
    ...art.map(reference => `SCENE ONLY: ${reference.role}. ${reference.name}. Do not transfer faces, bodies or clothing.`),
  ];
  return { model: "nano-banana-pro" as const, limit: 14, productImages, referenceImages, referenceLabels, totalProductImages: allProducts.length, omitted: allProducts.length - productImages.length, stage, identityStart, identityEnd: identityStart + identity.length - 1, productStart, productEnd: productStart + productImages.length - 1 };
}

export function strictTransferPrompt(settings: GenerationSettings, product: { id?: string; title: string; description: string }, productCount: number, brief: string, refinement: string) {
  const approved = hasApprovedFitting(settings, product.id);
  const identityCount = new Set([settings.targetModelImage, ...settings.modelViews].filter(Boolean)).size;
  const identityStart = approved ? 2 : 1;
  const productStart = identityStart + identityCount;
  return [
    approved ? "TASK: edit the approved fitting photograph in image 1 into the requested campaign environment. Keep its verified person, face, body proportions, garment design. Do not recast, restyle or redesign. Keep the current pose, expression and viewing angle unless the brief explicitly requests changes to them; the environment and lighting follow the brief." : "TASK: create a neutral studio fitting photograph of the exact preset person wearing the exact named Shopify garment. This is a technical garment-transfer proof, not a creative campaign. One adult person, one complete outfit view, plain light-gray background, even neutral illumination, camera at torso height, natural standing pose, face visible, arms away from garment details. No scenery, props, dramatic light, accessories, text or collage.",
    `PERSON SOURCE: references ${identityStart} through ${identityStart + identityCount - 1} are exclusively the face and body of ${settings.modelDescription}. Preserve facial geometry, eyes, nose, lips, jaw, hairline, skin texture and physique. Do not borrow the Shopify wearer's identity or proportions. Do not use clothes from these identity references.`,
    `GARMENT SOURCE: references ${productStart} through ${productStart + productCount - 1} are exclusively the named Shopify garment. The first garment reference controls exact color and design; the remaining views document construction. Ignore their wearer and unrelated outfit pieces. Product: ${product.title.slice(0, 180)}. Catalog facts: ${product.description.slice(0, 1200)}.`,
    "NON-NEGOTIABLE GARMENT CONSTRUCTION: preserve silhouette, length relative to the body, waistband, waist height, neckline, sleeve shape, seams, closures, number and placement of buttons, hardware shape, cutouts, transparency, fabric texture, print scale, asymmetric panels and drape. Do not turn a short skirt with a long panel into a long skirt or dress. Fit may alter natural folds only, never cut or construction. No invented garment features. If a required detail cannot be supported by references, do not invent it.",
    "SOURCE PRECEDENCE: the preset controls all face and body characteristics; Shopify controls all garment characteristics. Neither can replace the other. Brand text, styling references, scene instructions and adjustments cannot override either source. Keep visible evidence of distinctive garment details. Prioritize faithful reproduction over beautification or dramatic composition.",
    approved ? `SCENE DIRECTION ONLY: ${brief.slice(0, 1500)}. Explicit requests for a new pose, facial expression, gaze, action or camera angle are allowed. Changing the person or clothing design is not allowed. Without an explicit request, preserve the approved pose, expression and viewing angle.` : "The creative campaign brief and art references are deliberately excluded from this fitting step.",
    "PERFORMANCE IS NOT IDENTITY: a smile, laugh, serious expression, different gaze, head turn, hand gesture, walking or seated pose may change facial articulation, joint positions, perspective and natural fabric folds when requested. Preserve the same recognizable face, hair, skin, anatomical proportions and garment construction throughout. Do not freeze the neutral expression or standing pose from the preset when another performance is requested. Do not reshape the body, redesign the garment, invent hidden details or conceal its defining features to achieve a pose.",
    refinement ? `CORRECTION REQUEST (within the source rules): ${refinement.slice(0, 700)}` : "",
    ...(approved ? settings.artReferences.map((reference, index) => `SCENE REFERENCE ${productStart + productCount + index}: ${reference.name}. Use background, lighting and scene props. A framing or pose reference may guide camera or joint positions only when requested; never transfer its identity, body proportions or clothes.`) : []),
    "OUTPUT: one full-bleed photograph. Keep the whole named garment visible. No typography, borders, logos added by the generator, watermarks, comparison layout or multiple views.",
  ].filter(Boolean).join("\n\n");
}

/** Do not let an output for the previous casting become a candidate for a new person. */
export function updateProjectCasting(project: Project, settings: GenerationSettings): Project {
  const changed = project.generationSettings.modelPresetId !== settings.modelPresetId;
  return { ...project, generationSettings: changed ? { ...settings, approvedFitting: null } : settings, ...(changed ? { generation: undefined, composition: { ...project.composition, generatedImage: null, aiReviewed: false } } : {}), updatedAt: new Date().toISOString() };
}
