"use client";
import { useState } from "react";
import { CheckCircle2, LoaderCircle, Search, UserRound, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { type GenerationSettings } from "@/lib/social/schema";
import { loadCatalogModel } from "@/lib/social/model-catalog-loader";
import catalog from "@/lib/social/model-catalog.json";

export function ModelPresets({ settings, onChange, onError, onUploadingChange, disabled = false }: { settings: GenerationSettings; onChange: (value: GenerationSettings) => void; onError: (value: string) => void; onUploadingChange?: (value: boolean) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [gender, setGender] = useState("todos");
  const [loading, setLoading] = useState("");
  const active = settings.creativeMode === "new-model" && !!settings.targetModelImage;
  const current = active ? catalog.find(person => (settings.modelPresetId ? person.id === settings.modelPresetId : person.name === settings.modelDescription)) : undefined;
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const people = catalog.filter(person => (gender === "todos" || person.gender === gender) && normalize(person.name).includes(normalize(query)));
  async function apply(person: typeof catalog[number]) {
    setLoading(person.id); onUploadingChange?.(true);
    try {
      onChange(await loadCatalogModel(settings, person.id));
      setOpen(false);
    } catch (error) { onError(error instanceof Error ? error.message : "No se pudo seleccionar el modelo."); }
    finally { setLoading(""); onUploadingChange?.(false); }
  }
  return <section className="session-models">
    <h3>Seleccionar modelo</h3><p>Elegí un personaje para toda la campaña. Usamos su rostro y cuerpo; la prenda viene del catálogo.</p>
    <Dialog open={open} onOpenChange={value => { if (!loading) setOpen(value); }}>
      <DialogTrigger asChild><button type="button" disabled={disabled || !!loading} className="model-picker-trigger"><UserRound size={18} />{current ? `Cambiar modelo · ${current.name}` : "Elegir una o un modelo"}</button></DialogTrigger>
      <DialogContent className="model-picker-dialog" showCloseButton={false}>
        <div className="model-picker-heading"><div><DialogTitle>Elegí tu modelo</DialogTitle><DialogDescription>La misma identidad en todas tus prendas.</DialogDescription></div><button type="button" aria-label="Cerrar selector" disabled={!!loading} onClick={() => setOpen(false)}><X size={20} /></button></div>
        <label className="model-picker-search"><Search size={18} /><input aria-label="Buscar modelo por nombre" placeholder="Buscar por nombre…" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <div className="model-picker-filters" aria-label="Filtrar modelos">{[["todos", "Todos"], ["mujeres", "Mujeres"], ["hombres", "Hombres"]].map(([id, label]) => <button type="button" key={id} aria-pressed={gender === id} onClick={() => setGender(id)}>{label}</button>)}<span role="status">{people.length} personajes</span></div>
        <div className="model-picker-grid">{people.map(person => <button type="button" className="model-picker-card" key={person.id} disabled={!!loading || disabled} aria-pressed={current?.id === person.id} aria-label={`Seleccionar a ${person.name}`} onClick={() => void apply(person)}><div><img src={person.portrait} alt={`Retrato de ${person.name}`} loading="lazy" />{current?.id === person.id && <CheckCircle2 className="model-picker-check" size={22} />}</div><strong>{person.name}</strong><small>{loading === person.id ? <><LoaderCircle size={14} className="spin" /> Aplicando…</> : "Rostro y cuerpo"}</small></button>)}</div>
        {!people.length && <p>No encontramos personajes con ese nombre. Probá otro nombre o filtro.</p>}
        <p className="model-picker-note">Se aplican las dos referencias de identidad. Generás cuando vos lo indiques.</p>
      </DialogContent>
    </Dialog>
    {active && <div className="model-preset-applied" role="status"><img src={current?.portrait || settings.targetModelImage!} alt="Modelo seleccionado" /><div><strong><CheckCircle2 size={14} />{current?.name || settings.modelDescription || "Referencia de persona"}</strong><p>La misma persona para toda la campaña.</p><button type="button" disabled={disabled || !!loading} onClick={() => onChange({ ...settings, modelViews: [], targetModelImage: null, modelDescription: "", modelPresetId: null, approvedFitting: null, creativeMode: "editorial", modeInstructions: "" })}>Quitar selección</button></div></div>}
  </section>;
}
