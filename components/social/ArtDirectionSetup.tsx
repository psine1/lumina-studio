"use client";

import { useEffect, useState } from "react";
import { Check, Images, Moon, Plus, SlidersHorizontal, Sun, Upload, X } from "lucide-react";
import { formats, generationSettingsSchema, type Brand, type Composition, type Product, type GenerationSettings } from "@/lib/social/schema";
import { personLabel } from "@/lib/social/workflow";
import { artDirectionSummary } from "@/lib/social/art-direction";
import type { ArtDirection } from "@/lib/social/directions";
import { loadSessionData, saveSessionData } from "@/lib/social/storage";
import { mediaUrl } from "@/lib/social/composition";
import { StudioDialog } from "./StudioDialog";
import { NewArtDirectionForm } from "./NewArtDirectionForm";

type Props = { products?: Product[]; photos?: Record<string, string>; onProduct?: (product: Product) => void; brand: Brand; product: Product; productCount: number; image: string; format: Composition["format"]; instructions: string; directionName: string; directions: ArtDirection[]; settings: GenerationSettings; disabled: boolean; editing: boolean; onDirection: (direction: ArtDirection) => void; onChange: (settings: GenerationSettings) => void; onError: (message: string) => void; onImage: (image: string) => void; onBack: () => void; onPrepare: () => void; onCreateDirection: (direction: ArtDirection) => Promise<void> };

export function DirectionAdjustmentForm({ value, disabled, onChange, onSave, onCancel }: { value: string; disabled: boolean; onChange: (value: string) => void; onSave: () => void; onCancel: () => void }) {
  return <form className="studio-simple-form" onSubmit={event => { event.preventDefault(); if (!disabled) onSave(); }}><label>¿Qué querés cambiar de esta dirección?<textarea autoFocus rows={5} maxLength={700} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} placeholder="Por ejemplo: cambiar el rojo del entorno a verde, manteniendo el clima y la iluminación." /></label><p className="studio-muted">Se conserva el resto de la dirección, la identidad de la persona y el diseño y color de la prenda.</p><div className="studio-form-footer"><span>Guardar este comentario no usa créditos.</span><div><button type="button" onClick={onCancel}>Cancelar</button><button type="submit" className="social-primary" disabled={disabled}>Guardar cambio</button></div></div></form>;
}

export function ArtDirectionSetup(p: Props) {
  const { onError } = p;
  const [uploading, setUploading] = useState(false), [libraryReady, setLibraryReady] = useState(false);
  const [library, setLibrary] = useState<GenerationSettings["artReferences"]>([]);
  const [draftAdjustment, setDraftAdjustment] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [dialog, setDialog] = useState<"styles" | "idea" | "adjustment" | "references" | "photo" | null>(null);
  const refs = p.settings.artReferences;
  const selected = p.directions.find(direction => direction.name === p.directionName);
  const selectedSummary = selected ? artDirectionSummary(selected) : "El estilo guardado para esta campaña. Podés pedir un cambio puntual.";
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
  function choose(direction: ArtDirection) { p.onDirection(direction); setDialog(null); }
  function directionCards(directions: ArtDirection[]) {
    return <div className="art-direction-choices">{directions.map(direction => <button type="button" key={direction.name} className="art-direction-choice" data-mood={direction.name === "Solar poetry" ? "solar" : "night"} aria-pressed={p.directionName === direction.name} disabled={p.disabled || uploading} onClick={() => choose(direction)}><span className="art-choice-icon">{direction.name === "Solar poetry" ? <Sun size={24} /> : <Moon size={24} />}</span><strong>{direction.name}</strong><span>{artDirectionSummary(direction)}</span>{p.directionName === direction.name && <Check className="art-choice-check" size={19} />}</button>)}</div>;
  }
  return <>
    <header className="flow-title"><div><span className="eyebrow">DIRECCIÓN DE ARTE</span><h2>Elegí el estilo de tu campaña.</h2><p>La luz, la pose y el ambiente van a seguir esta dirección.</p></div><button type="button" disabled={p.disabled || uploading} onClick={p.onBack}>{p.editing ? "Volver a la imagen" : "Cambiar persona"}</button></header>
    <div className="art-setup-layout art-setup-focused">
      <section className="flow-panel art-direction-main">
        {p.instructions.trim() ? <section className="chosen-art-direction" data-mood={p.directionName === "Solar poetry" ? "solar" : "night"}><div className="chosen-art-label"><span><Check size={16} />ESTILO ELEGIDO</span><button type="button" disabled={p.disabled || uploading} onClick={() => setDialog("styles")}>Cambiar estilo</button></div><span className="chosen-art-symbol">{p.directionName === "Solar poetry" ? <Sun size={36} /> : <Moon size={36} />}</span><h3>{p.directionName || "Dirección de esta campaña"}</h3><p>{selectedSummary}</p></section> : <><h3>¿Qué clima buscás?</h3>{directionCards(p.directions.slice(0, 2))}{p.directions.length > 2 && <button type="button" className="art-see-library" disabled={p.disabled} onClick={() => setDialog("styles")}>Ver todos los estilos · {p.directions.length}</button>}<p className="setup-requirement" role="status">Elegí un estilo para habilitar el siguiente paso.</p></>}
        <div className="art-optional-tools" aria-label="Personalizar el estilo">
          <button type="button" disabled={p.disabled || uploading || !p.instructions.trim()} onClick={() => { setDraftAdjustment(p.settings.directionAdjustment); setDialog("adjustment"); }}><SlidersHorizontal size={19} /><span><strong>{p.settings.directionAdjustment ? "Editar cambio puntual" : "Ajustar el estilo"}</strong><small>Por ejemplo, otro color en el entorno.</small></span></button>
          <button type="button" disabled={p.disabled || uploading} onClick={() => { setReferenceError(""); setDialog("references"); }}><Images size={19} /><span><strong>Referencias visuales{refs.length ? ` · ${refs.length}` : ""}</strong><small>Fotos de luz, pose o ambiente.</small></span></button>
          <button type="button" disabled={p.disabled || uploading} onClick={() => {  setDialog("idea"); }}><Plus size={19} /><span><strong>Nueva dirección de arte</strong><small>Empezá a partir de tu idea.</small></span></button>
        </div>
        {p.settings.directionAdjustment && <div className="art-change-saved"><span>Cambio que se aplicará a la escena</span><p>{p.settings.directionAdjustment}</p></div>}
        <p className="flow-hint">Estos ajustes son opcionales. La persona y la ropa se conservan como referencias.</p>
      </section>
      <aside className="art-setup-summary flow-panel"><span className="eyebrow">RESUMEN DE TU CAMPAÑA</span><h3>{p.productCount} {p.productCount === 1 ? "imagen" : "imágenes"}, un mismo estilo.</h3><dl><div><dt>Prendas</dt><dd>{p.productCount} de Shopify</dd></div><div><dt>Persona</dt><dd>{personLabel(p.settings)}</dd></div><div><dt>Formato</dt><dd>{formats[p.format].label}</dd></div><div><dt>Marca</dt><dd>{p.brand.name}</dd></div></dl><div className="direction-product"><img src={mediaUrl(p.image)} alt={p.product.title} /><div><span>Prenda seleccionada</span><strong>{p.product.title}</strong></div></div>{!p.editing && (p.products?.length || 0) > 1 && <section className="batch-garment-photos" aria-label="Fotos de cada prenda"><h4>Fotos de cada prenda</h4><p>Revisá el color y el diseño de cada producto antes de generar el lote.</p>{p.products!.map(item => <button type="button" key={item.id} disabled={p.disabled || uploading || !p.onProduct} aria-label={"Elegir foto de " + item.title} aria-pressed={item.id === p.product.id} onClick={() => { p.onProduct?.(item); setDialog("photo"); }}><img src={mediaUrl(item.id === p.product.id ? p.image : p.photos?.[item.id] || item.images.nodes[0]?.url || "")} alt={item.title} /><span><strong>{item.title}</strong><small>Elegir foto de referencia</small></span>{item.id === p.product.id && <Check size={16} />}</button>)}</section>}{p.product.images.nodes.length > 1 && <button type="button" className="art-photo-choice" disabled={p.disabled} onClick={() => setDialog("photo")}>Elegir otra foto de esta prenda</button>}<button type="button" className="social-primary" disabled={!p.instructions.trim() || !p.image || p.disabled || uploading} onClick={p.onPrepare}>{p.editing ? "Generar nueva composición · usa créditos" : p.productCount > 1 ? `Generar ${p.productCount} composiciones · usa créditos` : "Generar composición · usa créditos"}</button><p className="flow-hint">{p.editing ? "La nueva versión usa la dirección de arte elegida." : p.productCount > 1 ? "Una imagen por prenda, una detrás de otra, con el mismo preset y dirección de arte. Cada imagen usa créditos." : "Generamos la escena completa, sin pruebas ni aprobaciones previas."}</p></aside>
    </div>

    <StudioDialog open={dialog === "styles"} onOpenChange={open => { if (!open) setDialog(null); }} title="Elegir dirección de arte" description="Elegí un estilo. La persona y el vestuario guardados se mantienen." wide>{directionCards(p.directions)}</StudioDialog>
    <StudioDialog open={dialog === "adjustment"} onOpenChange={open => { if (!open) setDialog(null); }} title="Ajustar la dirección de arte" description="Comentá solo el cambio que necesitás."><DirectionAdjustmentForm value={draftAdjustment} disabled={p.disabled || uploading} onChange={setDraftAdjustment} onCancel={() => setDialog(null)} onSave={() => { p.onChange({ ...p.settings, directionAdjustment: draftAdjustment }); setDialog(null); }} /></StudioDialog>
    <StudioDialog open={dialog === "idea"} onOpenChange={open => { if (!open) setDialog(null); }} title="Crear dirección de arte" description="Definí la escena y guardala para usarla en esta y otras campañas." wide><NewArtDirectionForm disabled={p.disabled || uploading} onCancel={() => setDialog(null)} onSave={async direction => { await p.onCreateDirection(direction); setDialog(null); }} /></StudioDialog>
    <StudioDialog open={dialog === "references"} onOpenChange={open => { if (!open) setDialog(null); }} title={`Referencias visuales · ${refs.length}/6`} description="Indicá qué tomar de cada foto. La identidad y la ropa siguen sus propias referencias." wide footer={<button type="button" onClick={() => setDialog(null)}>Listo</button>}>
      {referenceError && <p className="studio-dialog-error" role="alert">{referenceError}</p>}
      <div className="art-reference-grid">{refs.map(reference => <article key={reference.id}><img src={reference.image} alt={reference.name} /><button type="button" aria-label={`Quitar ${reference.name}`} disabled={p.disabled || uploading} onClick={() => changeRefs(refs.filter(item => item.id !== reference.id))}><X size={14} /></button><select aria-label={`Usar ${reference.name} para`} disabled={p.disabled || uploading} value={reference.role} onChange={event => changeRefs(refs.map(item => item.id === reference.id ? { ...item, role: event.target.value as typeof item.role } : item))}><option value="style">Estilo y luz</option><option value="shot">Plano y encuadre</option><option value="object">Objeto y escena</option><option value="model">Pose y expresión</option></select><small>{reference.name}</small></article>)}<label className="art-reference-upload"><Upload size={22} /><strong>{uploading ? "Cargando…" : "Subir referencia"}</strong><span>PNG, JPG o WebP · hasta 1 MB</span><input aria-label="Subir referencias visuales" disabled={p.disabled || uploading || !libraryReady || refs.length >= 6} type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={event => { void upload(event.target.files); event.target.value = ""; }} /></label></div>
      {library.length > 0 && <section className="studio-saved-references"><h3>Referencias guardadas</h3><div className="creative-reference-thumbs">{library.map(reference => <button type="button" key={reference.id} disabled={p.disabled || uploading || refs.length >= 6 || refs.some(item => item.id === reference.id)} aria-label={`Reutilizar ${reference.name}`} onClick={() => changeRefs([...refs, reference])}><img src={reference.image} alt={reference.name} /></button>)}</div></section>}
    </StudioDialog>
    <StudioDialog open={dialog === "photo"} onOpenChange={open => { if (!open) setDialog(null); }} title="Foto principal de la prenda" description="Elegí la foto que muestre el color y el diseño que querés usar." wide><div className="studio-garment-photos">{p.product.images.nodes.map((asset, index) => <button type="button" key={asset.id} disabled={p.disabled} aria-pressed={p.image === asset.url} onClick={() => { p.onImage(asset.url); setDialog(null); }}><img src={mediaUrl(asset.url)} alt={asset.altText || `Foto ${index + 1} de ${p.product.title}`} /><span>{p.image === asset.url ? <Check size={16} /> : null}Foto {index + 1}</span></button>)}</div></StudioDialog>
  </>;
}
