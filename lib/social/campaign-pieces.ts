import { compose, editorialPresets } from "./presets";
import { generationSettingsSchema, type Brand, type Composition, type GenerationSettings, type Product, type Project } from "./schema";
import { sceneSettings, sceneReferencePlan } from "./scene-generation";

type CampaignInput = { products: Product[]; primaryProduct: Product; primaryImage: string; photos?: Record<string, string>; brand: Brand; format: Composition["format"]; settings: GenerationSettings; brief: string; directionName: string; contentType: string; approach: string; textMode: string; customText: string };
/** Single and batch campaigns freeze the same inputs, binding garment choices to their own product. */
export function createCampaignPieces(input: CampaignInput): Project[] {
  if (!input.products.length || !input.products.some(item => item.id === input.primaryProduct.id)) throw new Error("Elegí las prendas de la campaña antes de generar.");
  if (new Set(input.products.map(item => item.id)).size !== input.products.length) throw new Error("Hay prendas repetidas en la selección.");
  const now = new Date().toISOString(), sessionId = crypto.randomUUID(), brief = input.brief.trim().slice(0, 1500);
  return input.products.map(selected => {
    const product = structuredClone(selected.id === input.primaryProduct.id ? input.primaryProduct : selected);
    const image = product.id === input.primaryProduct.id ? input.primaryImage : input.photos?.[product.id] ?? product.images.nodes[0]?.url;
    if (!image || !product.images.nodes.some(asset => asset.url === image)) throw new Error(`Elegí una foto válida de ${product.title}. No se inició el lote.`);
    const ownSettings = structuredClone(input.settings);
    if (ownSettings.garmentReferences?.productId !== product.id) ownSettings.garmentReferences = undefined;
    const generationSettings = generationSettingsSchema.parse(sceneSettings({ ...ownSettings, editRegion: null }));
    sceneReferencePlan(product, image, generationSettings);
    const brand = { ...structuredClone(input.brand), direction: "", instructions: "", references: [] };
    const concepts = editorialPresets(product, brand, input.textMode === "custom" ? input.customText : "", input.textMode === "none", input.textMode === "custom");
    const layout = input.contentType === "Material y detalle" ? "detail" : input.contentType === "Composición mínima" || input.approach === "Minimalista" ? "minimal" : "editorial";
    const concept = { ...(concepts.find(candidate => candidate.layout === layout) || concepts[0]), name: input.directionName || "Dirección de la sesión", visualDirection: brief };
    return { id: crypto.randomUUID(), sessionId, product, brand, concept, creativeBrief: brief, generationSettings, composition: compose(concept, image, brand, input.format), createdAt: now, updatedAt: now };
  });
}
