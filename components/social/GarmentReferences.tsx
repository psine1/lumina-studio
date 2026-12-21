"use client";
import type { GenerationSettings, Product } from "@/lib/social/schema";
import { mediaUrl } from "@/lib/social/composition";

export function GarmentReferences({ product, image, settings, disabled, onChange }: { product: Product; image: string; settings: GenerationSettings; disabled?: boolean; onChange: (settings: GenerationSettings) => void }) {
  const selected = settings.garmentReferences?.productId === product.id ? settings.garmentReferences.urls : [];
  return <details className="garment-source-picker"><summary>Fotos de la prenda · {new Set([image, ...selected]).size}</summary><p>Sumá otras vistas solo si muestran la misma prenda en el mismo color.</p><div className="garment-source-grid">{product.images.nodes.map((asset, index) => <label key={asset.id}><img src={mediaUrl(asset.url)} alt={asset.altText || `Prenda: vista ${index + 1}`} loading="lazy" /><span><input type="checkbox" disabled={disabled || asset.url === image || selected.length >= 13 && !selected.includes(asset.url)} checked={asset.url === image || selected.includes(asset.url)} onChange={event => onChange({ ...settings, approvedFitting: null, garmentReferences: { productId: product.id, urls: event.target.checked ? [...new Set([...selected, asset.url])] : selected.filter(url => url !== asset.url) } })} />{asset.url === image ? "Principal" : `Sumar vista ${index + 1}`}</span></label>)}</div></details>;
}
