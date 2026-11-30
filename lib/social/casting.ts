import type { GenerationSettings, Project } from "./schema";
import { snapshotVersions } from "./incremental-edit";
export function selectGarmentPhoto(project: Project, image: string): Project {
  if (!project.product.images.nodes.some(asset => asset.url === image)) throw new Error("La foto seleccionada no pertenece a esta prenda.");
  if (image === project.composition.productImage) return project;
  return { ...project, previousVersions: snapshotVersions(project), generation: undefined, generationSettings: { ...project.generationSettings, garmentReferences: undefined, approvedFitting: null }, composition: { ...project.composition, productImage: image, generatedImage: null, aiReviewed: false, subjectMask: null, subjectMaskKey: "" }, updatedAt: new Date().toISOString() };
}
export function updateProjectCasting(project: Project, settings: GenerationSettings): Project {
  const personChanged = project.generationSettings.modelPresetId !== settings.modelPresetId || project.generationSettings.creativeMode !== settings.creativeMode || project.generationSettings.presetFingerprint !== settings.presetFingerprint;
  const garmentChanged = JSON.stringify(project.generationSettings.garmentReferences) !== JSON.stringify(settings.garmentReferences);
  const changed = personChanged || garmentChanged;
  return { ...project, previousVersions: changed ? snapshotVersions(project) : project.previousVersions, generationSettings: { ...settings, nativeIdentity: null, approvedPerson: null, approvedFitting: null, ...(personChanged ? { editRegion: null } : {}) }, ...(changed ? { generation: undefined, composition: { ...project.composition, generatedImage: personChanged ? null : project.composition.generatedImage, aiReviewed: false } } : {}), updatedAt: new Date().toISOString() };
}
