"use client";

import { LockKeyhole, Sparkles } from "lucide-react";
import { presetIdentityCorrection } from "@/lib/social/review-action";

type Props = { value: string; onChange: (value: string) => void; onSubmit: (value: string) => void; onCancel: () => void; disabled: boolean; submitDisabled?: boolean; stage: "fitting" | "campaign"; hasImage: boolean; presetName?: string; onPresetCorrection?: () => void };

export function ChangeRequestForm(p: Props) {
  const suggestions = p.stage === "fitting" ? ["Respetar el color original de la prenda", "Corregir el largo de la prenda"] : ["Suavizar la luz del rostro", "Cambiar la pose de la persona", "Ajustar el fondo"];
  return <form className="change-request-form" onSubmit={event => { event.preventDefault(); if (!p.disabled && !p.submitDisabled && p.value.trim()) p.onSubmit(p.value.trim()); }}>
    <label htmlFor="image-change-request">¿Qué querés cambiar en esta imagen?</label>
    <textarea id="image-change-request" autoFocus rows={5} maxLength={700} disabled={p.disabled} value={p.value} onChange={event => p.onChange(event.target.value)} placeholder={p.stage === "fitting" ? "Por ejemplo: conservar el largo asimétrico y el verde oliva de Shopify." : "Por ejemplo: una pose más relajada y luz suave en el rostro."} />
    <div className="change-request-suggestions" aria-label="Ideas para tu ajuste">{p.hasImage && p.presetName && <button type="button" disabled={p.disabled} onClick={() => { p.onPresetCorrection?.(); p.onChange(presetIdentityCorrection(p.presetName!)); }}>Corregir persona del preset</button>}{suggestions.map(text => <button type="button" key={text} disabled={p.disabled} onClick={() => p.onChange(p.value.trim() ? `${p.value.trim()}\n${text}`.slice(0, 700) : text)}>{text}</button>)}</div>
    <p className="studio-preserved-note"><LockKeyhole size={17} />El rostro y cuerpo del preset y la prenda de Shopify se conservan como referencias. Podés ajustar el resto de la composición.</p>
    <div className="studio-form-footer"><span>Se crea una nueva versión y se usan créditos.</span><div><button type="button" onClick={p.onCancel}>Cancelar</button><button type="submit" className="social-primary" disabled={p.disabled || p.submitDisabled || !p.value.trim()}><Sparkles size={16} />{p.hasImage ? "Aplicar cambio · usa créditos" : "Crear imagen · usa créditos"}</button></div></div>
  </form>;
}
