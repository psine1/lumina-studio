import type { GenerationSettings, Product } from "./schema";

/** Never infer that every Shopify product image is the same color/variant. */
export function garmentSources(product: Pick<Product, "images"> & { id?: string }, primary: string, settings: GenerationSettings) {
  const available = new Set(product.images.nodes.map(image => image.url));
  if (!available.has(primary)) throw new Error("La foto principal no pertenece a este producto de Shopify.");
  const selection = settings.garmentReferences;
  const extra = selection && selection.productId === product.id ? selection.urls : [];
  if (extra.some(url => !available.has(url))) throw new Error("Una referencia de prenda no pertenece al producto seleccionado.");
  return [...new Set([primary, ...extra])];
}
