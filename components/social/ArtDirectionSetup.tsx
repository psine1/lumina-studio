"use client";

import { useEffect, useState } from "react";
import { Check, Images, Plus, SlidersHorizontal, Sparkles, Upload, X } from "lucide-react";
import { formats, generationSettingsSchema, type Brand, type Composition, type Product, type GenerationSettings } from "@/lib/social/schema";
import { personLabel } from "@/lib/social/workflow";
import { artDirectionSummary } from "@/lib/social/art-direction";
import type { ArtDirection } from "@/lib/social/directions";
import { loadSessionData, saveSessionData } from "@/lib/social/storage";
import { mediaUrl } from "@/lib/social/composition";
import { StepBar } from "./StepBar";
import { StudioDialog } from "./StudioDialog";
import { NewArtDirectionForm } from "./NewArtDirectionForm";

type Props = { products?: Product[]; photos?: Record<string, string>; onProduct?: (product: Product) => void; brand: Brand; product: Product; productCount: number; image: string; format: Composition["format"]; instructions: string; directionName: string; directions: ArtDirection[]; settings: GenerationSettings; disabled: boolean; editing: boolean; onDirection: (direction: ArtDirection) => void; onChange: (settings: GenerationSettings) => void; onError: (message: string) => void; onImage: (image: string) => void; onBack: () => void; onPrepare: () => void; onCreateDirection: (direction: ArtDirection) => Promise<void>; previews?: Record<string, string> };

export function DirectionAdjustmentForm({ value, disabled, onChange, onSave, onCancel }: { value: string; disabled: boolean; onChange: (value: string) => void; onSave: () => void; onCancel: () => void }) {
  return <form className="studio-simple-form" onSubmit={event => { event.preventDefault(); if (!disabled) onSave(); }}><label>¿Qué querés cambiar de esta dirección?<textarea autoFocus rows={5} maxLength={700} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} placeholder="Por ejemplo: cambiar el rojo del entorno a verde, manteniendo el clima y la iluminación." /></label><div className="studio-form-footer"><span>No usa créditos.</span><div><button type="button" className="btn" onClick={onCancel}>Cancelar</button><button type="submit" className="social-primary" disabled={disabled}>Guardar cambio</button></div></div></form>;
}

/** The look of a direction: its preview, or an empty frame until it has one. */
function directionThumb(src?: string) {
  return <i className={"direction-thumb" + (src ? "" : " is-empty")} aria-hidden="true">{src ? <img src={src} alt="" /> : <small>Sin vista previa</small>}</i>;
}

export function ArtDirectionSetup(p: Props) {
  const { onError } = p;
  const [uploading, setUploading] = useState(false), [libraryReady, setLibraryReady] = useState(false);
  const [library, setLibrary] = useState<GenerationSettings["artReferences"]>([]);
  const [draftAdjustment, setDraftAdjustment] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [dialog, setDialog] = useState<"idea" | "adjustment" | "references" | "photo" | null>(null);
  const refs = p.settings.artReferences;
  const locked = p.disabled || uploading;
  // Una campaña guardada puede usar un estilo que ya no está en la biblioteca.
  const unlisted = !!p.instructions.trim() && !p.directions.some(direction => direction.name === p.directionName);
  const garments = p.editing || (p.products?.length || 0) < 2 ? [] : p.products!;
  useEffect(() => { let cancelled = false; void loadSessionData("art-library").then(value => { if (cancelled) return; if (Array.isArray(value)) setLibrary(value.map(reference => generationSettingsSchema.parse({ artReferences: [reference] }).artReferences[0])); setLibraryReady(true); }).catch(() => onError("No se pudo abrir la biblioteca de referencias.")); return () => { cancelled = true; }; }, [onError]);
  function changeRefs(artReferences: typeof refs) { p.onChange({ ...p.settings, model: "auto", artReferences }); }
  async function upload(files: FileList | null) {
    if (!files) return;
    setUploading(true); setReferenceError("");
    try {
      const next = [...refs];
      for (const file of Array.from(files)) {
        if (next.length >= 6) break;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1_000_000) throw new Error("Usá PNG, JPG o WebP de hasta 1 MB por referencia.");
        const image = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
        next.push({ id: crypto.randomUUID(), name: file.name.slice(0, 120), role: "style", image });
      }
      const saved = [...library, ...next.filter(reference => !library.some(item => item.id === reference.id))].slice(-30);
      await saveSessionData("art-library", saved); setLibrary(saved); changeRefs(next);
    } catch (error) { const message = error instanceof Error ? error.message : "No se pudo cargar la referencia."; setReferenceError(message); p.onError(message); }
    finally { setUploading(false); }
  }
  return <div className="direction-setup">
    <div className="step-head"><h2>¿Qué estilo tiene la campaña?</h2><button type="button" className="btn" disabled={locked} onClick={() => setDialog("idea")}><Plus size={16} />Crear la tuya</button></div>
    <div className="direction-grid">
      {unlisted && <button type="button" aria-pressed="true" disabled={locked}>{directionThumb(p.previews?.[p.directionName] || refs[0]?.image)}<strong>{p.directionName || "Estilo de esta campaña"}</strong><span>El estilo guardado con esta campaña.</span><Check size={18} aria-hidden="true" /></button>}
      {p.directions.map(direction => <button type="button" key={direction.name} aria-pressed={p.directionName === direction.name} disabled={locked} onClick={() => p.onDirection(direction)}>{directionThumb(p.previews?.[direction.name] || direction.generationSettings?.artReferences[0]?.image)}<strong>{direction.name}</strong><span>{artDirectionSummary(direction)}</span>{p.directionName === direction.name && <Check size={18} aria-hidden="true" />}</button>)}
      <button type="button" className="direction-create" disabled={locked} onClick={() => setDialog("idea")}><i className="direction-thumb is-empty" aria-hidden="true"><Sparkles size={20} /></i><strong>Crear tu propia dirección</strong><span>Subí imágenes que te inspiren, describí el estilo con tus palabras y lo convertimos en una dirección lista para usar.</span><Plus size={18} aria-hidden="true" /></button>
    </div>
    <div className="direction-extras">
      <button type="button" className="btn" disabled={locked || !p.instructions.trim()} onClick={() => { setDraftAdjustment(p.settings.directionAdjustment); setDialog("adjustment"); }}><SlidersHorizontal size={16} />{p.settings.directionAdjustment ? "Editar ajuste" : "Ajustar el estilo"}</button>
      <button type="button" className="btn" disabled={locked} onClick={() => { setReferenceError(""); setDialog("references"); }}><Images size={16} />Referencias visuales{refs.length ? ` · ${refs.length}` : ""}</button>
      {p.settings.directionAdjustment && <p className="direction-note"><span className="eyebrow">Ajuste</span>{p.settings.directionAdjustment}</p>}
    </div>
    {garments.length > 0 ? <section className="garment-photos" aria-label="Fotos de cada prenda"><h3>Fotos de cada prenda</h3><p className="studio-muted">Tocá una prenda para elegir qué foto se usa de referencia.</p><div>{garments.map(item => <button type="button" key={item.id} disabled={locked || !p.onProduct} aria-label={"Elegir foto de " + item.title} onClick={() => { p.onProduct?.(item); setDialog("photo"); }}><img src={mediaUrl(item.id === p.product.id ? p.image : p.photos?.[item.id] || item.images.nodes[0]?.url || "")} alt="" /><span>{item.title}</span></button>)}</div></section>
      : p.product.images.nodes.length > 1 && <section className="garment-photos"><h3>Foto de la prenda</h3><div><button type="button" disabled={locked} aria-label={"Elegir foto de " + p.product.title} onClick={() => setDialog("photo")}><img src={mediaUrl(p.image)} alt="" /><span>Cambiar foto</span></button></div></section>}
    <StepBar summary={<><strong>{p.instructions.trim() ? p.directionName || "Estilo de esta campaña" : "Elegí un estilo para generar"}</strong><span>{p.productCount} {p.productCount === 1 ? "imagen" : "imágenes"} · {personLabel(p.settings)} · {formats[p.format].label.split(" · ")[0]}{p.productCount > 1 && !p.editing ? " · Cada imagen usa créditos" : ""}</span></>}>
      <button type="button" className="btn" disabled={locked} onClick={p.onBack}>{p.editing ? "Cancelar" : "Volver"}</button>
      <button type="button" className="social-primary" disabled={!p.instructions.trim() || !p.image || locked} onClick={p.onPrepare}>{p.editing ? "Generar nueva composición · usa créditos" : p.productCount > 1 ? `Generar ${p.productCount} composiciones` : "Generar composición · usa créditos"}</button>
    </StepBar>

    <StudioDialog open={dialog === "adjustment"} onOpenChange={open => { if (!open) setDialog(null); }} title="Ajustar el estilo" description="Contanos solo el cambio. El resto se mantiene."><DirectionAdjustmentForm value={draftAdjustment} disabled={p.disabled || uploading} onChange={setDraftAdjustment} onCancel={() => setDialog(null)} onSave={() => { p.onChange({ ...p.settings, directionAdjustment: draftAdjustment }); setDialog(null); }} /></StudioDialog>
    <StudioDialog open={dialog === "idea"} onOpenChange={open => { if (!open) setDialog(null); }} title="Crear tu propia dirección" description="Mostrá y contá el estilo. Queda guardada para otras campañas." wide><NewArtDirectionForm disabled={p.disabled || uploading} onCancel={() => setDialog(null)} onSave={async direction => { await p.onCreateDirection(direction); setDialog(null); }} /></StudioDialog>
    <StudioDialog open={dialog === "references"} onOpenChange={open => { if (!open) setDialog(null); }} title={`Referencias visuales · ${refs.length}/6`} description="Indicá qué tomar de cada foto: la luz, el encuadre, un objeto o la pose." wide footer={<button type="button" className="social-primary" onClick={() => setDialog(null)}>Listo</button>}>
      {referenceError && <p className="studio-dialog-error" role="alert">{referenceError}</p>}
      <div className="art-reference-grid">{refs.map(reference => <article key={reference.id}><img src={reference.image} alt={reference.name} /><button type="button" aria-label={`Quitar ${reference.name}`} disabled={p.disabled || uploading} onClick={() => changeRefs(refs.filter(item => item.id !== reference.id))}><X size={14} /></button><select aria-label={`Usar ${reference.name} para`} disabled={p.disabled || uploading} value={reference.role} onChange={event => changeRefs(refs.map(item => item.id === reference.id ? { ...item, role: event.target.value as typeof item.role } : item))}><option value="style">Estilo y luz</option><option value="shot">Plano y encuadre</option><option value="object">Objeto y escena</option><option value="model">Pose y expresión</option></select><small>{reference.name}</small></article>)}<label className="art-reference-upload"><Upload size={22} /><strong>{uploading ? "Cargando…" : "Subir referencia"}</strong><span>PNG, JPG o WebP · hasta 1 MB</span><input aria-label="Subir referencias visuales" disabled={locked || !libraryReady || refs.length >= 6} type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={event => { void upload(event.target.files); event.target.value = ""; }} /></label></div>
      {library.length > 0 && <section className="studio-saved-references"><h3>Referencias guardadas</h3><div className="creative-reference-thumbs">{library.map(reference => <button type="button" key={reference.id} disabled={locked || refs.length >= 6 || refs.some(item => item.id === reference.id)} aria-label={`Reutilizar ${reference.name}`} onClick={() => changeRefs([...refs, reference])}><img src={reference.image} alt={reference.name} /></button>)}</div></section>}
    </StudioDialog>
    <StudioDialog open={dialog === "photo"} onOpenChange={open => { if (!open) setDialog(null); }} title={p.product.title} description="Elegí la foto que mejor muestre el color y el diseño." wide><div className="studio-garment-photos">{p.product.images.nodes.map((asset, index) => <button type="button" key={asset.id} disabled={p.disabled} aria-pressed={p.image === asset.url} onClick={() => { p.onImage(asset.url); setDialog(null); }}><img src={mediaUrl(asset.url)} alt={asset.altText || `Foto ${index + 1} de ${p.product.title}`} /><span>{p.image === asset.url ? <Check size={16} /> : null}Foto {index + 1}</span></button>)}</div></StudioDialog>
  </div>;
}
