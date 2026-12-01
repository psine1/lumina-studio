import type { Project } from "./schema";
export type ReviewAction = { disabled: boolean; label: string; reason?: string; nextStep?: "review-fitting" };
export function presetIdentityCorrection(name: string) {
  return `Corregir la identidad de la persona para que el rostro, cabello, tono y detalles de piel coincidan con los originales del preset ${name.slice(0, 100)}. Usar las proporciones corporales de ese preset. Conservar exactamente la prenda de Shopify, su color y diseño, y mantener pose, encuadre, fondo, objetos e iluminación. Cambiar solo lo necesario para corregir la persona.`;
}
export function reviewGenerationAction(project: Project, refinement: string, flags: { busy?: boolean; generating?: boolean; uploading?: boolean } = {}): ReviewAction {
  if (flags.busy || flags.generating || flags.uploading) return { disabled: true, label: "Preparando composición…", reason: "Esperá a que termine la operación en curso." };
  if (project.generation?.status === "pending") return { disabled: false, label: "Consultar resultado · sin generar otra" };
  const edit = !!refinement.trim() && !!project.composition.generatedImage;
  return { disabled: false, label: edit ? "Aplicar ajuste · usa créditos" : project.composition.generatedImage ? "Crear otra composición · usa créditos" : "Generar composición · usa créditos" };
}
