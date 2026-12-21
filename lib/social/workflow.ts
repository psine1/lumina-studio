import type { GenerationSettings, Project } from "./schema";
import catalog from "./model-catalog.json";
export function personLabel(settings: GenerationSettings) {
  if (settings.modelPresetId) return catalog.find(person => person.id === settings.modelPresetId)?.name || settings.modelDescription || "Preset seleccionado";
  return settings.creativeMode === "garment" ? "Solo la prenda" : "Elegir preset";
}
export type FlowStep = "garments" | "person" | "direction" | "fitting" | "scene" | "delivery";
export type PiecePhase = "proof-needed" | "proof-review" | "scene-needed" | "scene-review" | "approved" | "pending" | "failed";
export type PieceWorkflow = { phase: PiecePhase; stage: "campaign"; step: FlowStep; title: string; description: string; label: string; actionLabel: string; canApprove: boolean };
export function pieceWorkflow(project: Project): PieceWorkflow {
  const base = { stage: "campaign" as const, step: "scene" as FlowStep, canApprove: false };
  if (project.generation?.status === "pending" && project.generation.resultAvailable) return { ...base, phase: "pending", title: "La imagen está creada. Falta recuperarla.", description: "Recuperala sin gastar créditos.", label: "Descarga pendiente", actionLabel: "Recuperar imagen", canApprove: false };
  if (project.generation?.status === "pending") return { ...base, phase: "pending", title: "Estamos creando tu imagen", description: "Consultar el resultado no gasta créditos.", label: "En proceso", actionLabel: "Ver progreso" };
  if (project.generation?.status === "failed") return { ...base, phase: "failed", title: "No se pudo crear la imagen", description: "Consultá el estado o probá de nuevo.", label: "Revisar tarea", actionLabel: "Abrir" };
  if (!project.composition.generatedImage || project.generation?.stage === "fitting") return { ...base, phase: "scene-needed", title: "Todo listo para crear la imagen", description: "Usa la persona, la prenda y el estilo que elegiste.", label: "Por crear", actionLabel: "Crear imagen" };
  if (project.composition.aiReviewed) return { ...base, phase: "approved", step: "delivery", title: "Tu imagen está lista", description: "Descargala o sumale texto y logo.", label: "Lista", actionLabel: "Abrir imagen" };
  return { ...base, phase: "scene-review", canApprove: true, title: "¿Te gusta cómo quedó?", description: "Fijate en la persona y la prenda. Si está bien, aprobala para sumar texto y descargar.", label: "Creada", actionLabel: "Revisar" };
}
export type CampaignWorkflow = { kind: "empty" | "open" | "generate" | "download"; total: number; approved: number; proofsToReview: number; scenesToReview: number; missingProofs: number; title: string; description: string; actionLabel: string; step: FlowStep; pieceId?: string; generateIds: string[]; usesCredits: boolean };
export function campaignWorkflow(pieces: Project[]): CampaignWorkflow {
  const rows = pieces.map(project => ({ project, flow: pieceWorkflow(project) }));
  const complete = rows.filter(row => row.flow.phase === "approved" || row.flow.phase === "scene-review");
  const base = { total: rows.length, approved: complete.length, proofsToReview: 0, scenesToReview: 0, missingProofs: 0, generateIds: [] as string[], usesCredits: false };
  if (!rows.length) return { ...base, kind: "empty", title: "Elegí prendas, persona y dirección", description: "Creá una composición completa para cada prenda.", actionLabel: "Elegir prendas", step: "garments" };
  const pending = rows.find(row => row.flow.phase === "pending");
  if (pending) return { ...base, kind: "open", title: "Hay una imagen en proceso", description: "Podés consultar la tarea existente sin crear otra.", actionLabel: "Ver progreso", step: "scene", pieceId: pending.project.id };
  const failed = rows.find(row => row.flow.phase === "failed");
  if (failed) return { ...base, kind: "open", title: "Una imagen no se pudo crear", description: "La campaña conserva sus referencias y las imágenes creadas.", actionLabel: "Revisar", step: "scene", pieceId: failed.project.id };
  const missing = rows.filter(row => row.flow.phase === "scene-needed");
  if (missing.length) return { ...base, kind: "generate", title: "Faltan imágenes por crear", description: "Cada prenda usa el preset y la dirección de arte elegidos. No necesitás aprobar una imagen para crear las demás.", actionLabel: "Generar " + missing.length + (missing.length === 1 ? " composición" : " composiciones") + " · usa créditos", generateIds: missing.map(row => row.project.id), usesCredits: true, step: "scene" };
  return { ...base, kind: "download", title: "Tu campaña está lista", description: "Descargá las imágenes o abrí cualquiera para seguir ajustándola.", actionLabel: "Descargar todas", step: "delivery" };
}
