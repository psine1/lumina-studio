import { referencePlan, type SocialGenerationInput } from "./generation";
import type { GenerationSettings, Project } from "./schema";

/** No UI/global state participates: a queued piece is submitted exactly like that same piece alone. */
export function projectGenerationRequest(project: Project, settings: GenerationSettings, options: { newScene?: boolean; refinement?: string } = {}) {
  if (settings.garmentReferences && settings.garmentReferences.productId !== project.product.id) throw new Error("Las referencias guardadas corresponden a otra prenda. Revisá las fotos de esta pieza antes de generar.");
  const adjustment = options.newScene ? "" : options.refinement?.trim() || "";
  const editSource = adjustment && project.composition.generatedImage ? { image: project.composition.generatedImage, productId: project.product.id, presetId: settings.modelPresetId ?? null, stage: "campaign" as const } : undefined;
  const plan = referencePlan(project.product, project.composition.productImage, settings, editSource);
  const input: Omit<SocialGenerationInput, "requestId"> = { productId: project.product.id, imageUrl: project.composition.productImage, brand: { name: project.brand.name, description: project.brand.description, direction: "", prohibited: project.brand.prohibited, instructions: "" }, format: project.composition.format, layout: project.composition.layout, brief: project.creativeBrief, refinement: adjustment, editSource, generationSettings: settings, expectedModel: plan.model };
  return { plan, input, editSource, adjustment };
}
