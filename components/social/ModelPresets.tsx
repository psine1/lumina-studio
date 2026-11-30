"use client";
import { useState } from "react";
import { CheckCircle2, LoaderCircle, Search, UserRound, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { GenerationSettings } from "@/lib/social/schema";
import { loadCatalogModel } from "@/lib/social/model-catalog-loader";
import catalog from "@/lib/social/model-catalog.json";
import { ImageZoom } from "./ImageZoom";

export function ModelPresets({ settings, disabled, onChange, onUploadingChange, onError, compact, buttonOnly }: { settings: GenerationSettings; disabled?: boolean; onChange: (settings: GenerationSettings) => void; onUploadingChange?: (value: boolean) => void; onError: (message: string) => void; compact?: boolean; buttonOnly?: boolean }) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [gender, setGender] = useState("todos"), [loading, setLoading] = useState<string | null>(null);
  const current = catalog.find(person => person.id === settings.modelPresetId);
  const people = catalog.filter(person => (gender === "todos" || person.gender === gender) && person.name.toLowerCase().includes(query.trim().toLowerCase()));
  async function apply(person: typeof catalog[number]) {
    if (loading || disabled) return;
    setLoading(person.id); onUploadingChange?.(true);
    try { onChange(await loadCatalogModel(settings, person.id)); setOpen(false); }
    catch (error) { onError(error instanceof Error ? error.message : "No se pudo seleccionar el preset."); }
    finally { setLoading(null); onUploadingChange?.(false); }
  }
  return <section className={"model-presets " + (compact ? "model-presets-compact" : "")}>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><button type="button" className="model-picker-trigger" disabled={disabled || !!loading}><UserRound size={18} />{current ? "Cambiar preset · " + current.name : "Elegir preset de persona"}</button></DialogTrigger>
      {open && <DialogContent className="model-picker-dialog" showCloseButton={false}>
        <div className="model-picker-heading"><div><DialogTitle>Elegí el preset</DialogTitle><DialogDescription>Sus originales de rostro y cuerpo definen a la persona. La ropa se toma de Shopify.</DialogDescription></div><button type="button" aria-label="Cerrar selector" disabled={!!loading} onClick={() => setOpen(false)}><X size={20} /></button></div>
        <label className="model-picker-search"><Search size={18} /><input aria-label="Buscar preset por nombre" placeholder="Buscar por nombre…" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <div className="model-picker-filters" aria-label="Filtrar presets">{[["todos", "Todos"], ["mujeres", "Mujeres"], ["hombres", "Hombres"]].map(([id, label]) => <button type="button" key={id} aria-pressed={gender === id} onClick={() => setGender(id)}>{label}</button>)}<span role="status">{people.length} presets</span></div>
        <div className="model-picker-grid">{people.map(person => <button type="button" className="model-picker-card" key={person.id} disabled={!!loading || disabled} aria-pressed={current?.id === person.id} aria-label={"Usar a " + person.name} onClick={() => void apply(person)}><div><img src={person.faceDetail} alt={"Rostro original de " + person.name} loading="lazy" />{current?.id === person.id && <CheckCircle2 className="model-picker-check" size={22} />}</div><strong>{person.name}</strong><small>{loading === person.id ? <><LoaderCircle size={14} className="spin" /> Seleccionando…</> : "Rostro y cuerpo de TURNAROUNDS"}</small></button>)}</div>
        {!people.length && <p>No hay presets que coincidan con ese nombre.</p>}
        <p className="model-picker-note">La selección se usa directamente al generar. No requiere entrenamientos ni pruebas previas.</p>
      </DialogContent>}
    </Dialog>
    {current && !buttonOnly && <div className="model-preset-applied" role="status"><img src={current.faceDetail} alt={"Preset " + current.name} /><div><strong><CheckCircle2 size={14} />{current.name}</strong><p>Rostro y proporciones corporales del preset.</p><details><summary>Ver originales</summary><div className="fitting-sources"><ImageZoom src={current.faceDetail} alt={"Rostro original de " + current.name} /><ImageZoom src={current.body} alt={"Cuerpo original de " + current.name} /></div></details><button type="button" disabled={disabled || !!loading} onClick={() => onChange({ ...settings, creativeMode: "new-model", modelPresetId: null, presetFingerprint: undefined, targetModelImage: null, modelViews: [], modelDescription: "", nativeIdentity: null, approvedPerson: null, approvedFitting: null })}>Quitar preset</button></div></div>}
  </section>;
}
