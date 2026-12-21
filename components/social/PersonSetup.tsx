"use client";

import { useState } from "react";
import { personLabel } from "@/lib/social/workflow";
import { mediaUrl } from "@/lib/social/composition";
import catalog from "@/lib/social/model-catalog.json";
import { ModelPresets } from "./ModelPresets";
import { StepBar } from "./StepBar";
import { formats, type Composition, type GenerationSettings, type Product } from "@/lib/social/schema";

/** `assignments` guarda, por id de prenda, la persona elegida solo para esa prenda. Las demás usan la persona general. */
type Props = { assignments?: Record<string, string>; onAssignments?: (value: Record<string, string>) => void; products: Product[]; format: Composition["format"]; settings: GenerationSettings; disabled: boolean; uploading: boolean; onChange: (settings: GenerationSettings) => void; onUploading: (value: boolean) => void; onError: (message: string) => void; onBack: () => void; onContinue: () => void };

export function PersonSetup({ assignments = {}, onAssignments = () => undefined, products, format, settings, disabled, uploading, onChange, onUploading, onError, onBack, onContinue }: Props) {
  const missingPerson = settings.creativeMode !== "garment" && !settings.modelPresetId;
  const locked = disabled || uploading;
  const canSplit = products.length > 1 && settings.creativeMode !== "garment";
  const [split, setSplit] = useState(() => products.some(product => assignments[product.id])), [activeId, setActiveId] = useState(products[0]?.id);
  const perGarment = canSplit && split, active = products.find(product => product.id === activeId) ?? products[0];
  const personOf = (product: Product) => catalog.find(person => person.id === (assignments[product.id] ?? settings.modelPresetId));
  const people = new Set(products.map(product => personOf(product)?.id).filter(Boolean)).size;
  function pick(presetId: string) {
    onAssignments({ ...assignments, [active.id]: presetId });
    const next = products.find(product => product.id !== active.id && !assignments[product.id]);
    if (next) setActiveId(next.id);
  }
  return <div className="person-setup">
    <div className="step-head"><h2>¿Quién viste las prendas?</h2>
      <div className="segmented" role="group" aria-label="Persona o solo la prenda">{[{ id: "new-model", title: "Usar un preset" }, { id: "garment", title: "Solo la prenda" }].map(({ id, title }) => <button type="button" key={id} disabled={locked} aria-pressed={settings.creativeMode === id} onClick={() => onChange({ ...settings, creativeMode: id as GenerationSettings["creativeMode"], modelPresetId: id === "new-model" ? settings.modelPresetId : null, approvedPerson: id === "new-model" ? settings.approvedPerson : null, approvedFitting: id === "new-model" ? settings.approvedFitting : null, modeInstructions: "" })}>{title}</button>)}</div>
    </div>
    {canSplit && <div className="casting-split">
      <div className="text-tabs" role="group" aria-label="Cómo repartir las personas">{[[false, "Misma persona"], [true, "Una por prenda"]].map(([value, label]) => <button type="button" key={String(value)} disabled={locked} aria-pressed={split === value} onClick={() => { setSplit(value as boolean); if (!value) onAssignments({}); }}>{label}</button>)}</div>
      {perGarment && <><p className="studio-muted">Tocá una prenda y después elegí quién la viste.</p><div className="casting-garments" role="group" aria-label="Prendas">{products.map(product => { const photo = product.images.nodes[0]?.url, person = personOf(product); return <button type="button" key={product.id} disabled={locked} aria-pressed={product.id === active.id} onClick={() => setActiveId(product.id)}>{photo ? <img src={mediaUrl(photo)} alt="" /> : <i />}<span><strong>{product.title}</strong><small>{person?.name || "Sin persona"}</small></span></button>; })}</div></>}
    </div>}
    {settings.creativeMode === "garment" ? <div className="empty"><h2>Sin personas</h2><p>Las imágenes van a mostrar solo el producto.</p></div> : <ModelPresets inline pickedId={perGarment ? assignments[active.id] ?? null : undefined} onPick={perGarment ? pick : undefined} settings={settings} disabled={locked} onChange={onChange} onUploadingChange={onUploading} onError={onError} />}
    <StepBar summary={<><strong role="status">{uploading ? "Preparando a la persona…" : missingPerson ? "Elegí una persona para seguir" : perGarment && people > 1 ? `${people} personas` : personLabel(settings)}</strong><span>{products.length} {products.length === 1 ? "prenda" : "prendas"} · {formats[format].label.split(" · ")[0]}</span></>}>
      <button type="button" className="btn" disabled={locked} onClick={onBack}>Volver</button>
      <button type="button" className="social-primary" disabled={locked || missingPerson} onClick={onContinue}>Continuar</button>
    </StepBar>
  </div>;
}
