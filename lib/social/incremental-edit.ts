import type { GenerationSettings, Product, Project } from "./schema";

export type EditSource = { image: string; productId: string; presetId: string | null; stage: "fitting" | "campaign" };

/** The current result is the edit canvas. Original sources are constraints, not a new scene request. */
export function incrementalEditPlan(product: Pick<Product, "id" | "images">, imageUrl: string, settings: GenerationSettings, source: EditSource) {
  if (source.productId !== product.id || source.presetId !== (settings.modelPresetId ?? null)) throw new Error("La imagen a ajustar pertenece a otro producto o personaje.");
  const identity = settings.creativeMode === "new-model" || settings.modelPresetId ? [...new Set([settings.targetModelImage, ...settings.modelViews].filter((image): image is string => !!image))] : [];
  const allProducts = [...new Set([imageUrl, ...product.images.nodes.map(image => image.url)])];
  const productImages = allProducts.slice(0, 14 - 1 - identity.length);
  return {
    model: "nano-banana-pro" as const, limit: 14, stage: source.stage, productImages, totalProductImages: allProducts.length, omitted: allProducts.length - productImages.length,
    referenceImages: [source.image, ...identity, ...productImages],
    referenceLabels: ["EDIT CANVAS: latest existing result. Edit this photograph only; preserve every unrequested element.", ...identity.map(() => "IDENTITY CONSTRAINT ONLY: preserve the selected person's face and body in image 1. Do not copy clothing or scene."), ...productImages.map(() => "GARMENT CONSTRAINT ONLY: original Shopify construction and color. Do not copy the catalog wearer, scene or pose.")],
  };
}

export function incrementalEditPrompt(settings: GenerationSettings, source: EditSource, adjustment: string) {
  const identityCount = settings.creativeMode === "new-model" || settings.modelPresetId ? new Set([settings.targetModelImage, ...settings.modelViews].filter(Boolean)).size : 0;
  return [
    "TASK: make one minimal, localized edit to the EXISTING photograph in reference 1. Reference 1 is the current achieved result, not inspiration for a new image. Continue from it; do not recreate the scene from scratch.",
    `REQUESTED CHANGE ONLY: ${adjustment.trim().slice(0, 700)}`,
    "PRESERVE ALL UNREQUESTED CONTENT: keep the same person, recognizable facial identity, skin, hair, anatomical body proportions and exact garment design. Preserve the current pose, framing, camera angle, background, props, light and color everywhere not explicitly targeted by the requested change. Do not restyle or beautify. A lighting or background change must not change face, physique, fabric, cut, hem, closures, cutouts, texture or hardware. A garment-detail correction must leave the person and the rest of the image intact.",
    "REQUESTED PERFORMANCE CHANGES ARE ALLOWED: when explicitly requested, change facial expression, smile, gaze, head orientation, hand gesture, body pose, action or camera angle. Identity constraints preserve who the person is, not a frozen expression or joint positions. A pose change may alter perspective, garment placement, natural folds and contact shadows while preserving body proportions, garment fit, cut, hem length, seams, closures and hardware. Adapt only the affected regions and their physically necessary consequences. Keep all other achieved elements unchanged. Without an explicit request, preserve the existing expression, pose and camera angle.",
    identityCount ? `References 2 through ${identityCount + 1} constrain the selected person's identity (${settings.modelDescription}) only. Shopify references start at ${identityCount + 2} and constrain clothing only. Do not transfer their people, poses or backgrounds. Reference 1 remains the editing canvas.` : "References after image 1 constrain the original Shopify garment only. Reference 1 controls the existing person and scene.",
    "Apply garment corrections using Shopify construction evidence and identity corrections using the preset. These two sources cannot replace each other. Do not change person or redesign clothing to satisfy scene or style requests.",
    source.stage === "fitting" ? "This remains a fitting proof; keep its neutral background and lighting unless the request is a localized correction. Do not create a campaign scene." : "Keep the achieved campaign composition. The original campaign brief is deliberately not repeated: only the requested delta applies.",
    "OUTPUT: one edited photograph, same aspect ratio; preserve framing unless a framing or camera change is explicitly requested. No side-by-side, collage, explanatory text or borders.",
  ].join("\n\n");
}

export function snapshotVersions(project: Project): NonNullable<Project["previousVersions"]> {
  if (!project.composition.generatedImage) return project.previousVersions || [];
  return [{ composition: project.composition, generationSettings: project.generationSettings, generation: project.generation, updatedAt: project.updatedAt }, ...(project.previousVersions || [])].slice(0, 3);
}
export function restorePreviousVersion(project: Project): Project {
  const [previous, ...remaining] = project.previousVersions || [];
  return previous ? { ...project, ...previous, previousVersions: remaining, updatedAt: new Date().toISOString() } : project;
}
