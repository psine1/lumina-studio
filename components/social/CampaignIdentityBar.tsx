"use client";

import { useState } from "react";
import { Check, LoaderCircle, PencilLine } from "lucide-react";
import { StudioDialog } from "./StudioDialog";

type Props = { name: string; state: "saving" | "saved" | "error"; disabled: boolean; onRename: (name: string) => void; onSave: () => void };

export function CampaignIdentityBar(p: Props) {
  const [open, setOpen] = useState(false), [name, setName] = useState("");
  return <section className="campaign-identity campaign-identity-compact" aria-label="Datos de la campaña">
    <div><span className="campaign-name-label">CAMPAÑA</span><strong>{p.name}</strong><button type="button" disabled={p.disabled} aria-label="Cambiar nombre de la campaña" onClick={() => { setName(p.name); setOpen(true); }}><PencilLine size={15} /></button></div>
    <div className="campaign-save-actions"><span role="status">{p.state === "saving" ? <><LoaderCircle size={14} className="spin" />Guardando…</> : p.state === "error" ? "No se pudo guardar" : <><Check size={14} />Guardada en este navegador</>}</span><button type="button" disabled={p.disabled} onClick={p.onSave}>{p.state === "error" ? "Reintentar guardado" : "Guardar"}</button></div>
    <StudioDialog open={open} onOpenChange={setOpen} title="Nombre de la campaña" description="Usá un nombre que te ayude a encontrarla después.">
      <form className="studio-simple-form" onSubmit={event => { event.preventDefault(); if (!p.disabled && name.trim()) { p.onRename(name.trim()); setOpen(false); } }}>
        <label htmlFor="campaign-name">Nombre<input id="campaign-name" autoFocus maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
        <div className="studio-form-footer"><span>Se guarda en este navegador.</span><div><button type="button" onClick={() => setOpen(false)}>Cancelar</button><button type="submit" className="social-primary" disabled={p.disabled || !name.trim()}>Guardar nombre</button></div></div>
      </form>
    </StudioDialog>
  </section>;
}
