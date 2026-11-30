import type { Project } from "./schema";
export type ReviewAction = { disabled: boolean; label: string; reason?: string; nextStep?: "review-fitting" };
export function reviewGenerationAction(project: Project, refinement: string, flags: { busy?: boolean; generating?: boolean; uploading?: boolean } = {}): ReviewAction {
  if (flags.busy || flags.generating || flags.uploading) return { disabled: true, label: "Preparando composición…", reason: "Esperá a que termine la operación en curso." };
  if (project.generation?.status === "pending") return { disabled: false, label: "Consultar resultado · sin generar otra" };
  const edit = !!refinement.trim() && !!project.composition.generatedImage;
  return { disabled: false, label: edit ? "Aplicar ajuste · usa créditos" : project.composition.generatedImage ? "Crear otra composición · usa créditos" : "Generar composición · usa créditos" };
}
