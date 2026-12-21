"use client";

import { useState } from "react";
import { ArrowLeft, Check, CircleAlert, LoaderCircle, PencilLine } from "lucide-react";
import { StudioDialog } from "./StudioDialog";

type Props = {
  name: string; disabled: boolean; backLabel: string; onBack: () => void;
  /** Sin estado de guardado la campaña todavía no existe: el lápiz abre su configuración. */
  state?: "saving" | "saved" | "error"; onConfigure?: () => void; onRename?: (name: string) => void; onSave?: () => void;
};

export function CampaignIdentityBar(p: Props) {
  const [open, setOpen] = useState(false), [name, setName] = useState("");
  const editable = p.onConfigure || p.onRename;
  return <header className="campaign-bar" aria-label="Datos de la campaña">
    <button type="button" className="back-link" onClick={p.onBack}><ArrowLeft size={15} />{p.backLabel}</button>
    <div className="campaign-bar-name"><h1>{p.name}</h1>{editable && <button type="button" className="icon-btn" disabled={p.disabled} aria-label={p.onConfigure ? "Cambiar nombre y formato" : "Cambiar nombre de la campaña"} title={p.onConfigure ? "Nombre y formato" : "Cambiar nombre"} onClick={() => { if (p.onConfigure) { p.onConfigure(); return; } setName(p.name); setOpen(true); }}><PencilLine size={15} /></button>}</div>
    {p.state && <span className={`save-state ${p.state}`} role="status">{p.state === "saving" ? <><LoaderCircle size={14} className="spin" />Guardando</> : p.state === "error" ? <><CircleAlert size={14} />No se guardó<button type="button" className="text-link" disabled={p.disabled} onClick={p.onSave}>Reintentar</button></> : <><Check size={14} />Guardada</>}</span>}
    <StudioDialog open={open} onOpenChange={setOpen} title="Nombre de la campaña" description="Para encontrarla después.">
      <form className="studio-simple-form" onSubmit={event => { event.preventDefault(); if (!p.disabled && name.trim()) { p.onRename?.(name.trim()); setOpen(false); } }}>
        <label htmlFor="campaign-name">Nombre<input id="campaign-name" autoFocus maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
        <div className="studio-form-footer"><span /><div><button type="button" className="btn" onClick={() => setOpen(false)}>Cancelar</button><button type="submit" className="social-primary" disabled={p.disabled || !name.trim()}>Guardar</button></div></div>
      </form>
    </StudioDialog>
  </header>;
}
