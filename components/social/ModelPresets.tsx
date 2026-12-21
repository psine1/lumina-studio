"use client";
import { useState } from "react";
import { Check, LoaderCircle, Search, UserRound, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { GenerationSettings } from "@/lib/social/schema";
import { loadCatalogModel } from "@/lib/social/model-catalog-loader";
import catalog from "@/lib/social/model-catalog.json";
import { ImageZoom } from "./ImageZoom";

type Props = { settings: GenerationSettings; disabled?: boolean; onChange: (settings: GenerationSettings) => void; onUploadingChange?: (value: boolean) => void; onError: (message: string) => void; compact?: boolean; buttonOnly?: boolean; /** Elige para una prenda puntual: marca `pickedId` y avisa con `onPick` sin cambiar la persona general, salvo que todavía no haya una. */ pickedId?: string | null; onPick?: (presetId: string) => void; /** Muestra la grilla en la página, sin diálogo. */ inline?: boolean };

export function ModelPresets({ settings, disabled, onChange, onUploadingChange, onError, buttonOnly, inline, pickedId, onPick }: Props) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [gender, setGender] = useState("todos"), [loading, setLoading] = useState<string | null>(null);
  const current = catalog.find(person => person.id === (onPick ? pickedId ?? settings.modelPresetId : settings.modelPresetId));
  const people = catalog.filter(person => (gender === "todos" || person.gender === gender) && person.name.toLowerCase().includes(query.trim().toLowerCase()));
  async function apply(person: typeof catalog[number]) {
    if (loading || disabled) return;
    if (onPick) { onPick(person.id); if (settings.modelPresetId) return; }
    setLoading(person.id); onUploadingChange?.(true);
    try { onChange(await loadCatalogModel(settings, person.id)); setOpen(false); }
    catch (error) { onError(error instanceof Error ? error.message : "No se pudo elegir esta persona."); }
    finally { setLoading(null); onUploadingChange?.(false); }
  }
  const picker = <>
    <div className="person-tools"><div className="text-tabs" role="group" aria-label="Filtrar personas">{[["todos", "Todos"], ["mujeres", "Mujeres"], ["hombres", "Hombres"]].map(([id, label]) => <button type="button" key={id} aria-pressed={gender === id} onClick={() => setGender(id)}>{label}</button>)}</div><label className="field-search"><Search size={16} /><input aria-label="Buscar por nombre" placeholder="Buscar por nombre" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
    <div className="person-grid">{people.map(person => <button type="button" key={person.id} disabled={!!loading || disabled} aria-pressed={current?.id === person.id} aria-label={"Usar a " + person.name} onClick={() => void apply(person)}><span><img src={person.portrait} alt="" loading="lazy" />{loading === person.id ? <i><LoaderCircle size={16} className="spin" /></i> : current?.id === person.id && <i><Check size={16} /></i>}</span><strong>{person.name}</strong></button>)}</div>
    {!people.length && <p className="studio-muted">No hay personas con ese nombre.</p>}
  </>;
  if (inline) return <section className="model-presets">{picker}</section>;
  return <section className="model-presets">
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><button type="button" className={buttonOnly ? "source-row" : "btn"} disabled={disabled || !!loading}>{buttonOnly && current ? <img src={current.faceDetail} alt="" /> : <UserRound size={18} />}{buttonOnly ? <span><small>Persona</small><strong>{current?.name || "Solo la prenda"}</strong></span> : current ? "Cambiar persona" : "Elegir persona"}</button></DialogTrigger>
      {open && <DialogContent className="studio-dialog studio-dialog-wide" showCloseButton={false}>
        <header className="studio-dialog-header"><div><DialogTitle>Elegí la persona</DialogTitle><DialogDescription className="sr-only">Define el rostro y el cuerpo de las imágenes.</DialogDescription></div><button type="button" className="icon-btn" aria-label="Cerrar" disabled={!!loading} onClick={() => setOpen(false)}><X size={20} /></button></header>
        <div className="studio-dialog-body">{picker}</div>
      </DialogContent>}
    </Dialog>
    {current && !buttonOnly && <div className="person-current"><strong>{current.name}</strong><div className="fitting-sources"><ImageZoom src={current.faceDetail} alt={"Rostro de " + current.name} /><ImageZoom src={current.body} alt={"Cuerpo de " + current.name} /></div><button type="button" className="text-link" disabled={disabled || !!loading} onClick={() => onChange({ ...settings, creativeMode: "new-model", modelPresetId: null, presetFingerprint: undefined, targetModelImage: null, modelViews: [], modelDescription: "", nativeIdentity: null, approvedPerson: null, approvedFitting: null })}>Quitar persona</button></div>}
  </section>;
}
