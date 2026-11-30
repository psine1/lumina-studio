"use client";
import { useState } from "react";
import { createArtDirection } from "@/lib/social/art-direction-library";
import type { ArtDirection } from "@/lib/social/directions";
import { z } from "zod";
const fields = [
  { key: "scene", label: "Lugar y escena", max: 300, placeholder: "Una calle nocturna mojada, con un auto antiguo y espacio abierto…" },
  { key: "lighting", label: "Luz y clima", max: 200, placeholder: "Flash directo, ambiente oscuro y reflejos en el suelo…" },
  { key: "pose", label: "Pose, expresión y actitud", max: 180, placeholder: "Caminando, mirada hacia un costado, gesto espontáneo…" },
  { key: "camera", label: "Plano y encuadre", max: 160, placeholder: "Cuerpo entero, cámara baja y composición asimétrica…" },
  { key: "palette", label: "Colores del entorno", max: 120, placeholder: "Verdes oscuros y acentos rojos en los objetos…" },
  { key: "details", label: "Objetos y otros detalles", max: 280, placeholder: "Grano analógico fino, un objeto escultórico al fondo…" },
] as const;
export function NewArtDirectionForm({ disabled, onSave, onCancel }: { disabled: boolean; onSave: (direction: ArtDirection) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [recipe, setRecipe] = useState({ scene: "", lighting: "", pose: "", camera: "", palette: "", details: "" });
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  async function save() {
    if (disabled || saving) return; setSaving(true); setError("");
    try { await onSave(createArtDirection({ name, recipe })); }
    catch (failure) { setError(failure instanceof z.ZodError ? failure.issues[0]?.message || "Revisá los campos." : failure instanceof Error ? failure.message : "No se pudo guardar la dirección."); }
    finally { setSaving(false); }
  }
  return <form className="studio-simple-form" onSubmit={event => { event.preventDefault(); void save(); }}>
    <label>Nombre de la dirección<input autoFocus required minLength={2} maxLength={80} value={name} disabled={disabled || saving} onChange={event => setName(event.target.value)} placeholder="Ej. Noche de verano" /></label>
    {fields.map(field => <label key={field.key}>{field.label}{field.key !== "scene" && <small>Opcional</small>}<textarea rows={field.key === "scene" ? 3 : 2} maxLength={field.max} minLength={field.key === "scene" ? 10 : undefined} required={field.key === "scene"} disabled={disabled || saving} value={recipe[field.key]} onChange={event => setRecipe(current => ({ ...current, [field.key]: event.target.value }))} placeholder={field.placeholder} /></label>)}
    <p className="studio-muted">Definís la composición. El rostro y cuerpo vienen del preset; la prenda conserva sus referencias de Shopify.</p>
    {error && <p className="studio-dialog-error" role="alert">{error}</p>}
    <div className="studio-form-footer"><span>Se guarda en tu biblioteca. No genera imágenes ni usa créditos.</span><div><button type="button" disabled={saving} onClick={onCancel}>Cancelar</button><button type="submit" className="social-primary" disabled={disabled || saving || name.trim().length < 2 || recipe.scene.trim().length < 10}>{saving ? "Guardando…" : "Guardar y usar dirección"}</button></div></div>
  </form>;
}
