import { referencePlan } from "./generation";
import { scenePrompt, type SceneEditSource, type SceneReferencePlan } from "./scene-generation";
import type { GenerationSettings, Product, Project } from "./schema";
export type EditSource = SceneEditSource;
export function incrementalEditPlan(product: Pick<Product, "id" | "images">, imageUrl: string, settings: GenerationSettings, source: EditSource) {
  return referencePlan(product, imageUrl, settings, source);
}
export function incrementalEditPrompt(settings: GenerationSettings, source: EditSource, adjustment: string, plan: SceneReferencePlan) {
  return scenePrompt(settings, plan, { title: "Selected Shopify product", brief: "", refinement: adjustment, edit: source });
}
export function snapshotVersions(project: Project): NonNullable<Project["previousVersions"]> {
  if (!project.composition.generatedImage && !project.generation?.taskId) return project.previousVersions || [];
  return [{ composition: project.composition, generationSettings: project.generationSettings, generation: project.generation, updatedAt: project.updatedAt }, ...(project.previousVersions || [])].slice(0, 3);
}
export function restorePreviousVersion(project: Project): Project {
  const [previous, ...remaining] = project.previousVersions || [];
  return previous ? { ...project, ...previous, previousVersions: remaining, updatedAt: new Date().toISOString() } : project;
}
