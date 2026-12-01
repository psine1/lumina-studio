import { referencePlan } from "./generation";
import { sameComposition } from "./history";
import { scenePrompt, type SceneEditSource, type SceneReferencePlan } from "./scene-generation";
import type { GenerationSettings, Product, Project, ProjectVersion } from "./schema";
export type EditSource = SceneEditSource;
export function incrementalEditPlan(product: Pick<Product, "id" | "images">, imageUrl: string, settings: GenerationSettings, source: EditSource) {
  return referencePlan(product, imageUrl, settings, source);
}
export function incrementalEditPrompt(settings: GenerationSettings, source: EditSource, adjustment: string, plan: SceneReferencePlan) {
  return scenePrompt(settings, plan, { title: "Selected Shopify product", brief: "", refinement: adjustment, edit: source });
}
type SavedVersion = ProjectVersion & { version: NonNullable<Project["version"]> };
function historyVersions(project: Project): SavedVersion[] {
  const versions = project.previousVersions || [];
  return versions.map((item, index) => ({ ...item, version: item.version ?? { id: `legacy-${index}-${(item.generation?.taskId || item.updatedAt).slice(0, 160)}`, number: versions.length - index, label: "Composición guardada", createdAt: item.updatedAt } }));
}
function nextNumber(history: SavedVersion[]) { return Math.max(0, ...history.map(item => item.version.number)) + 1; }
function sameVersion(left: ProjectVersion, right: ProjectVersion, project: Project) {
  return sameComposition({ ...left.composition, aiReviewed: false }, { ...right.composition, aiReviewed: false })
    && JSON.stringify(left.generationSettings) === JSON.stringify(right.generationSettings)
    && JSON.stringify(left.generation) === JSON.stringify(right.generation)
    && JSON.stringify(left.brand ?? project.brand) === JSON.stringify(right.brand ?? project.brand)
    && JSON.stringify(left.concept ?? project.concept) === JSON.stringify(right.concept ?? project.concept)
    && (left.creativeBrief ?? project.creativeBrief) === (right.creativeBrief ?? project.creativeBrief);
}
function currentVersion(project: Project, history: SavedVersion[], persist = false): SavedVersion | null {
  if (!project.composition.generatedImage && !project.generation?.taskId) return null;
  // While a task is pending/failed, the visible image may still be its parent's canvas.
  const composition = project.generation && project.generation.status !== "completed" ? { ...project.composition, generatedImage: null } : project.composition;
  const value: ProjectVersion = { composition, generationSettings: project.generationSettings, generation: project.generation, brand: project.brand, concept: project.concept, creativeBrief: project.creativeBrief, updatedAt: project.updatedAt };
  const identical = history.find(item => sameVersion(value, item, project));
  if (identical) return { ...value, version: identical.version };
  let version = project.version ?? { id: `current-${(project.generation?.taskId || project.id).slice(0, 170)}`, number: nextNumber(history), label: "Composición", createdAt: project.updatedAt };
  const archived = history.find(item => item.version.id === version.id);
  // Recovering a paid result fills its existing node. Local edits create a new node.
  const recoveredTask = archived && !archived.composition.generatedImage && archived.generation?.taskId === project.generation?.taskId;
  if (archived && !recoveredTask) version = { id: persist ? crypto.randomUUID() : `working-${project.id.slice(0, 170)}`, number: nextNumber(history), parentId: archived.version.id, label: "Ajustes de edición", createdAt: project.updatedAt };
  return { ...value, version };
}
/** Save an immutable working state, retaining all branches and legacy snapshots. */
export function checkpointProject(project: Project): Project {
  const history = historyVersions(project), current = currentVersion(project, history, true);
  return current ? { ...project, version: current.version, previousVersions: [current, ...history.filter(item => item.version.id !== current.version.id)] } : { ...project, previousVersions: history };
}
export function snapshotVersions(project: Project): NonNullable<Project["previousVersions"]> { return checkpointProject(project).previousVersions || []; }
export function startGenerationVersion(project: Project, generation: NonNullable<Project["generation"]>, options: { instruction?: string; newScene?: boolean } = {}): Project {
  const saved = checkpointProject(project), now = new Date().toISOString();
  return { ...saved, updatedAt: now, version: { id: generation.taskId, number: nextNumber(historyVersions(saved)), parentId: saved.version?.id, label: options.instruction?.trim() ? "Variación" : options.newScene ? "Nueva composición" : "Composición", instruction: options.instruction?.trim().slice(0, 700) || undefined, createdAt: now }, generation, composition: { ...project.composition, aiReviewed: false } };
}
export function projectVersions(project: Project) {
  const history = historyVersions(project), current = currentVersion(project, history);
  const entries = current ? [current, ...history.filter(item => item.version.id !== current.version.id)] : history;
  return entries.sort((a, b) => b.version.number - a.version.number).map(item => ({ ...item, current: item.version.id === current?.version.id, parentNumber: entries.find(parent => parent.version.id === item.version.parentId)?.version.number }));
}
export function canSwitchVersion(project: Project) { return project.generation?.status !== "pending" || !!(project.generation.resultAvailable && project.generation.downloadError); }
/** Selecting a base never generates and never consumes the version being left. */
export function restoreVersion(project: Project, id: string): Project {
  if (!canSwitchVersion(project)) throw new Error("Esperá a que termine la tarea para cambiar de versión.");
  const target = historyVersions(project).find(item => item.version.id === id);
  if (!target) throw new Error("Esta versión ya no está disponible en la pieza.");
  const saved = checkpointProject(project);
  return { ...saved, composition: { ...target.composition, aiReviewed: false }, generationSettings: target.generationSettings, generation: target.generation, brand: target.brand ?? project.brand, concept: target.concept ?? project.concept, creativeBrief: target.creativeBrief ?? project.creativeBrief, version: target.version, updatedAt: new Date().toISOString() };
}
export function restorePreviousVersion(project: Project): Project {
  const previous = projectVersions(project).find(item => !item.current);
  return previous ? restoreVersion(project, previous.version.id) : project;
}
