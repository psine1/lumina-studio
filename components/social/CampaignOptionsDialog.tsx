"use client";

import type { ReactNode } from "react";
import { formats, type Composition } from "@/lib/social/schema";
import { StudioDialog } from "./StudioDialog";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; name: string; onName: (value: string) => void; format: Composition["format"]; onFormat: (format: Composition["format"]) => void; brandControl: ReactNode; disabled: boolean };

export function CampaignOptionsDialog(p: Props) {
  return <StudioDialog open={p.open} onOpenChange={p.onOpenChange} title="Configurar campaña" description="Definí el nombre, el formato y la marca. Podés seguir eligiendo prendas después." footer={<button type="button" className="social-primary" onClick={() => p.onOpenChange(false)}>Listo</button>}>
    <div className="studio-simple-form"><label>Nombre de la campaña<input maxLength={100} disabled={p.disabled} value={p.name} placeholder="Ej. Colección de verano" onChange={event => p.onName(event.target.value)} /></label>
      <fieldset disabled={p.disabled}><legend>Formato de las imágenes</legend><div className="studio-format-options">{Object.entries(formats).map(([key, value]) => <button type="button" key={key} aria-pressed={p.format === key} onClick={() => p.onFormat(key as Composition["format"])}><i style={{ aspectRatio: `${value.width} / ${value.height}` }} aria-hidden="true" /><strong>{value.label.split(" · ")[0]}</strong><span>{value.width} × {value.height}</span></button>)}</div></fieldset>
      {p.brandControl}<p className="studio-muted">Preparar la campaña no consume créditos.</p>
    </div>
  </StudioDialog>;
}
