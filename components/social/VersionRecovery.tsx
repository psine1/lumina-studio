"use client";
import { useState } from "react";
import { Check, History } from "lucide-react";
import type { Project } from "@/lib/social/schema";
import { canSwitchVersion, projectVersions, restoreVersion } from "@/lib/social/incremental-edit";
import { ImageZoom } from "./ImageZoom";
import { StudioDialog } from "./StudioDialog";
import "./version-history.css";

export function VersionRecovery({ project, disabled, onChange, compact = false }: { project: Project; disabled: boolean; onChange: (project: Project) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const versions = projectVersions(project), locked = disabled || !canSwitchVersion(project);
  if (!versions.length) return <p className="version-history-empty">Las composiciones y sus variaciones aparecerán acá cuando se creen.</p>;
  const gallery = <section className="version-history" aria-label="Historial de versiones">
    <header><h3>Versiones y variaciones</h3><p>Elegí una versión como base para seguir trabajando. Las demás se conservan.</p></header>
    <p className="version-history-note">Cambiar de versión no usa créditos. Generar un nuevo ajuste sí. Las versiones se guardan en este navegador.</p>
    {locked && <p className="version-history-note" role="status">Podés revisar las imágenes mientras termina la operación en curso.</p>}
    <div className="version-history-grid">{versions.map(item => <article key={item.version.id} data-current={item.current}>
      <div className="version-history-preview">{item.composition.generatedImage ? <ImageZoom src={item.composition.generatedImage} alt={`Versión ${item.version.number} de ${project.product.title}`} /> : <div className="version-history-unavailable"><History size={28} /><span>{item.generation?.resultAvailable ? "Imagen pendiente de descarga" : "Tarea sin imagen descargada"}</span></div>}</div>
      <div className="version-history-details"><div className="version-history-title"><strong>Versión {item.version.number}</strong>{item.current && <span><Check size={14} />En uso</span>}</div>
        <span>{item.version.label}</span>{item.parentNumber && <small>Basada en versión {item.parentNumber}</small>}
        {item.version.instruction && <p className="version-history-instruction" title={item.version.instruction}>{item.version.instruction}</p>}
        <time dateTime={item.version.createdAt}>{new Date(item.version.createdAt).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</time>
        <button type="button" className={item.current ? "" : "social-primary"} disabled={locked || item.current} onClick={() => { onChange(restoreVersion(project, item.version.id)); setOpen(false); }}>{item.current ? "Versión actual" : item.composition.generatedImage ? "Trabajar desde esta versión" : "Ver tarea guardada"}</button>
      </div>
    </article>)}</div>
    {versions.length === 1 && <p className="version-history-note">Esta es tu primera versión. Pedí un ajuste para crear otra a partir de ella.</p>}
  </section>;
  return compact ? <><button type="button" onClick={() => setOpen(true)}><History size={16} />Versiones · {versions.length}</button><StudioDialog open={open} onOpenChange={setOpen} title="Versiones y variaciones" description="Retomá cualquier versión y explorá otra variante conservando las anteriores." wide>{gallery}</StudioDialog></> : gallery;
}
