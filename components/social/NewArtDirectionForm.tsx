"use client";
import { useState } from "react";
import { Sparkles, Upload, X } from "lucide-react";
import { createArtDirection } from "@/lib/social/art-direction-library";
import type { ArtDirection } from "@/lib/social/directions";
import { generationSettingsSchema } from "@/lib/social/schema";
import { z } from "zod";
const fields = [
  { key: "scene", label: "Lugar y escena", max: 300, placeholder: "Una calle nocturna mojada, con un auto antiguo y espacio abierto…" },
  { key: "lighting", label: "Luz y clima", max: 200, placeholder: "Flash directo, ambiente oscuro y reflejos en el suelo…" },
  { key: "pose", label: "Pose, expresión y actitud", max: 180, placeholder: "Caminando, mirada hacia un costado, gesto espontáneo…" },
  { key: "camera", label: "Plano y encuadre", max: 160, placeholder: "Cuerpo entero, cámara baja y composición asimétrica…" },
  { key: "palette", label: "Colores del entorno", max: 120, placeholder: "Verdes oscuros y acentos rojos en los objetos…" },
  { key: "details", label: "Objetos y otros detalles", max: 280, placeholder: "Grano analógico fino, un objeto escultórico al fondo…" },
] as const;
type Recipe = Record<(typeof fields)[number]["key"], string>;
type Reference = { id: string; name: string; image: string };
const MAX_IMAGES = 4;

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
}

/** Without the text assistant the description still becomes a usable direction: it all goes into the scene. */
function plainRecipe(description: string): Recipe {
  return { scene: description.replace(/\s+/g, " ").trim().slice(0, 300), lighting: "", pose: "", camera: "", palette: "", details: "" };
}

export function NewArtDirectionForm({ disabled, onSave, onCancel }: { disabled: boolean; onSave: (direction: ArtDirection) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [references, setReferences] = useState<Reference[]>([]);
  const [recipe, setRecipe] = useState<Recipe>({ scene: "", lighting: "", pose: "", camera: "", palette: "", details: "" });
  const [drafted, setDrafted] = useState(false), [drafting, setDrafting] = useState(false), [note, setNote] = useState("");
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const busy = disabled || saving || drafting;
  const canDraft = description.trim().length >= 10 || references.length > 0;

  async function addImages(files: FileList | null) {
    if (!files) return; setError("");
    try {
      const next = [...references];
      for (const file of Array.from(files)) {
        if (next.length >= MAX_IMAGES) break;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1_000_000) throw new Error("Usá PNG, JPG o WebP de hasta 1 MB por imagen.");
        next.push({ id: crypto.randomUUID(), name: file.name.slice(0, 120), image: await readImage(file) });
      }
      setReferences(next);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo cargar la imagen."); }
  }

  async function draft() {
    if (busy || !canDraft) return; setDrafting(true); setError(""); setNote("");
    try {
      const response = await fetch("/api/social/directions/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, description, images: references.map(reference => reference.image) }) });
      const body = (await response.json().catch(() => ({}))) as { error?: string; unavailable?: boolean; name?: string; recipe?: Recipe };
      if (!response.ok) {
        if (body.unavailable && description.trim().length >= 10) { setRecipe(plainRecipe(description)); setDrafted(true); setNote("El asistente de texto no está configurado: pasamos tu descripción tal cual. Podés repartirla en los campos."); return; }
        throw new Error(body.error || "No se pudo convertir la descripción.");
      }
      if (!body.recipe) throw new Error("No se pudo convertir la descripción.");
      setRecipe(body.recipe); if (!name.trim() && body.name) setName(body.name); setDrafted(true);
      setNote("Revisá la propuesta. Podés editar cualquier campo antes de guardar.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo convertir la descripción."); }
    finally { setDrafting(false); }
  }

  async function save() {
    if (busy) return; setSaving(true); setError("");
    try {
      const direction = createArtDirection({ name, recipe });
      await onSave(references.length ? { ...direction, generationSettings: generationSettingsSchema.parse({ creativeMode: "garment", artReferences: references.map(reference => ({ ...reference, role: "style" })) }) } : direction);
    }
    catch (failure) { setError(failure instanceof z.ZodError ? failure.issues[0]?.message || "Revisá los campos." : failure instanceof Error ? failure.message : "No se pudo guardar la dirección."); }
    finally { setSaving(false); }
  }

  return <form className="studio-simple-form own-direction" onSubmit={event => { event.preventDefault(); void save(); }}>
    <label>Nombre de la dirección<input autoFocus maxLength={80} value={name} disabled={busy} onChange={event => setName(event.target.value)} placeholder="Ej. Noche de verano" /></label>
    <section className="own-direction-source" aria-label="Referencias y descripción">
      <span className="own-direction-step">01 · Mostrala y contala</span>
      <div className="own-direction-refs">
        {references.map(reference => <figure key={reference.id}><img src={reference.image} alt={reference.name} /><button type="button" className="icon-btn" aria-label={`Quitar ${reference.name}`} disabled={busy} onClick={() => setReferences(current => current.filter(item => item.id !== reference.id))}><X size={14} /></button></figure>)}
        {references.length < MAX_IMAGES && <label className="own-direction-upload"><Upload size={20} /><strong>Subir imágenes</strong><small>Hasta {MAX_IMAGES} · PNG, JPG o WebP · 1 MB</small><input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => { void addImages(event.target.files); event.target.value = ""; }} /></label>}
      </div>
      <label>Describila con tus palabras<textarea rows={4} maxLength={1500} disabled={busy} value={description} onChange={event => setDescription(event.target.value)} placeholder="Ej. Verano en la costa, luz dura de mediodía, arquitectura blanca, poses relajadas pero elegantes, colores lavados con un acento azul…" /></label>
      <button type="button" className="btn" disabled={busy || !canDraft} onClick={() => void draft()}><Sparkles size={16} />{drafting ? "Convirtiendo…" : drafted ? "Volver a convertir" : "Convertir en dirección"}</button>
      <small className="form-hint">No genera imágenes ni usa créditos de imagen. Las imágenes también quedan como referencia de estilo y vista previa.</small>
    </section>
    <section className="own-direction-recipe" aria-label="Dirección optimizada">
      <span className="own-direction-step">02 · {drafted ? "Revisá la propuesta" : "O completala a mano"}</span>
      {note && <p className="form-hint" role="status">{note}</p>}
      <p className="form-hint">Luz, paleta y detalles se repiten igual en todas las imágenes. En lugar, pose y plano podés separar opciones con | y cada imagen usa una distinta.</p>
      {fields.map(field => <label key={field.key}>{field.label}{field.key !== "scene" && <small>Opcional</small>}<textarea rows={field.key === "scene" ? 3 : 2} maxLength={field.max} disabled={busy} value={recipe[field.key]} onChange={event => setRecipe(current => ({ ...current, [field.key]: event.target.value }))} placeholder={field.placeholder} /></label>)}
    </section>
    {error && <p className="studio-dialog-error" role="alert">{error}</p>}
    <div className="studio-form-footer"><span>{references.length ? `${references.length} ${references.length === 1 ? "imagen" : "imágenes"} de referencia` : "Sin imágenes de referencia"}</span><div><button type="button" className="btn" disabled={saving} onClick={onCancel}>Cancelar</button><button type="submit" className="social-primary" disabled={busy || name.trim().length < 2 || recipe.scene.trim().length < 10}>{saving ? "Guardando…" : "Guardar y usar dirección"}</button></div></div>
  </form>;
}
