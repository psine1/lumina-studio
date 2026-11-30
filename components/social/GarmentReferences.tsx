"use client";
import type { GenerationSettings, Product } from "@/lib/social/schema";
import { mediaUrl } from "@/lib/social/composition";

export function GarmentReferences({ product, image, settings, disabled, onChange }: { product: Product; image: string; settings: GenerationSettings; disabled?: boolean; onChange: (settings: GenerationSettings) => void }) {
  const selected = settings.garmentReferences?.productId === product.id ? settings.garmentReferences.urls : [];
  return <details className="garment-source-picker"><summary>Fotos exactas de la prenda · {new Set([image, ...selected]).size} seleccionadas</summary><p>Por defecto enviamos solo la foto principal. Sumá otras vistas únicamente si muestran la misma prenda y el mismo color. Separamos la ropa antes de enviarla; el rostro y el cuerpo de Shopify no definen a la persona.</p><div className="garment-source-grid">{product.images.nodes.map((asset, index) => <label key={asset.id}><img src={mediaUrl(asset.url)} alt={asset.altText || `Prenda: vista ${index + 1}`} loading="lazy" /><span><input type="checkbox" disabled={disabled || asset.url === image || selected.length >= 13 && !selected.includes(asset.url)} checked={asset.url === image || selected.includes(asset.url)} onChange={event => onChange({ ...settings, approvedFitting: null, garmentReferences: { productId: product.id, urls: event.target.checked ? [...new Set([...selected, asset.url])] : selected.filter(url => url !== asset.url) } })} />{asset.url === image ? "Principal · color y diseño" : `Sumar vista ${index + 1}`}</span></label>)}</div></details>;
}
