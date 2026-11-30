"use client";

import { Shirt, UserRound, UsersRound } from "lucide-react";
import { personLabel } from "@/lib/social/workflow";
import { ModelPresets } from "./ModelPresets";
import { formats, type Composition, type GenerationSettings, type Product } from "@/lib/social/schema";
import { mediaUrl } from "@/lib/social/composition";

type Props = { products: Product[]; format: Composition["format"]; settings: GenerationSettings; disabled: boolean; uploading: boolean; onChange: (settings: GenerationSettings) => void; onUploading: (value: boolean) => void; onError: (message: string) => void; onBack: () => void; onContinue: () => void };

export function PersonSetup({ products, format, settings, disabled, uploading, onChange, onUploading, onError, onBack, onContinue }: Props) {
  const missingPerson = settings.creativeMode !== "garment" && !settings.modelPresetId;
  return <div className="person-setup">
    <header className="flow-title"><div><span className="eyebrow">PERSONA DE LA CAMPAÑA</span><h2>Elegí quién va a vestir las prendas.</h2><p>Las prendas ya están seleccionadas. Ahora definimos la persona.</p></div><button type="button" disabled={disabled || uploading} onClick={onBack}>Cambiar prendas</button></header>
    <div className="person-setup-layout">
      <section className="flow-panel person-choice-panel">
        <h3>¿A quién querés mostrar?</h3>
        <div className="person-mode-options" role="group" aria-label="Persona o presentación del producto">
          {[{ id: "new-model", title: "Usar un preset", text: "Usamos el rostro y el cuerpo del personaje que elijas.", icon: UsersRound }, { id: "garment", title: "Solo la prenda", text: "Una imagen de producto, sin personas.", icon: Shirt }].map(({ id, title, text, icon: Icon }) => <button type="button" key={id} disabled={disabled || uploading} aria-pressed={settings.creativeMode === id} onClick={() => onChange({ ...settings, creativeMode: id as GenerationSettings["creativeMode"], modelPresetId: id === "new-model" ? settings.modelPresetId : null, approvedPerson: id === "new-model" ? settings.approvedPerson : null, approvedFitting: id === "new-model" ? settings.approvedFitting : null, modeInstructions: "" })}><Icon size={22} /><span><strong>{title}</strong><small>{text}</small></span><i aria-hidden="true" /></button>)}
        </div>
        {settings.creativeMode === "new-model" && <ModelPresets compact settings={settings} disabled={disabled || uploading} onChange={onChange} onUploadingChange={onUploading} onError={onError} />}
        <p className="setup-requirement" role="status">{uploading ? "Preparando las referencias de la persona…" : missingPerson ? "Elegí un preset para continuar." : "Selección lista: " + personLabel(settings) + ". La ropa se toma de Shopify."}</p><footer className="setup-step-actions"><span>La elección se aplica a toda la campaña.</span><button type="button" className="social-primary" disabled={disabled || uploading || missingPerson} onClick={onContinue}>Continuar a dirección de arte</button></footer>
      </section>
      <aside className="flow-panel chosen-garments-summary"><span className="eyebrow">PRENDAS ELEGIDAS</span><h3>{products.length} {products.length === 1 ? "prenda" : "prendas"} de Shopify</h3><p>{formats[format].label}</p><div className="chosen-garments-list">{products.slice(0, 6).map(product => <div key={product.id}><img src={mediaUrl(product.images.nodes[0]?.url || "")} alt={product.title} /><strong>{product.title}</strong></div>)}</div>{products.length > 6 && <p>Y {products.length - 6} prendas más.</p>}<p className="flow-hint">Solo la prenda se toma de Shopify; su modelo se excluye de las referencias.</p></aside>
    </div>
  </div>;
}
