"use client";
import { useState } from "react";
import { Columns2, History, Images, MessageSquarePlus, Palette, Shirt, X } from "lucide-react";
import { imageNotesInstruction, MAX_IMAGE_NOTES, MAX_NOTE_LENGTH, type ImageNote } from "@/lib/social/image-notes";
import type { GenerationSettings, Project } from "@/lib/social/schema";
import type { ReviewAction } from "@/lib/social/review-action";
import { pieceWorkflow } from "@/lib/social/workflow";
import { presetIdentity } from "@/lib/social/scene-generation";
import { updateProjectCasting } from "@/lib/social/casting";
import { mediaUrl } from "@/lib/social/composition";
import { generationFailureMessage } from "@/lib/social/generation-errors";
import { ImageZoom } from "./ImageZoom";
import { ImageGenerationLoading } from "./ImageGenerationLoading";
import { ModelPresets } from "./ModelPresets";
import { GarmentReferences } from "./GarmentReferences";
import { GenerationDiagnostics } from "./GenerationDiagnostics";
import { EditRegionPicker } from "./EditRegionPicker";
import { VersionRecovery } from "./VersionRecovery";
import { StudioDialog } from "./StudioDialog";
import { ChangeRequestForm } from "./ChangeRequestForm";
type Props = { project: Project; disabled: boolean; generating: boolean; preparing?: boolean; refinement: string; action: ReviewAction; approvalLabel?: string; onRefinement: (value: string) => void; onGenerate: (instruction?: string) => void; onRegenerateScene?: () => void; onApprove: () => void; onDirection: () => void; onProject: (project: Project) => void; onSettingsChange: (settings: GenerationSettings) => void; onUploading: (value: boolean) => void; onConsult: () => void; onError: (message: string) => void };
export function ReviewWorkspace(p: Props) {
  const project = p.project, settings = project.generationSettings, flow = pieceWorkflow(project);
  const [dialog, setDialog] = useState<"change" | "references" | "versions" | null>(null), [tab, setTab] = useState("preset"), [comparison, setComparison] = useState(false), [draft, setDraft] = useState("");
  // Comments pinned on the image. They live only until they are sent as one adjustment.
  const [annotating, setAnnotating] = useState(false), [notes, setNotes] = useState<ImageNote[]>([]);
  const noteRequest = imageNotesInstruction(notes);
  const pending = project.generation?.status === "pending", locked = p.disabled || pending, hasImage = !!project.composition.generatedImage;
  let original: ReturnType<typeof presetIdentity> | null = null; try { if (settings.modelPresetId) original = presetIdentity(settings); } catch {}
  const inspect = (value: string) => { setTab(value); setDialog("references"); };
  const close = (open: boolean) => { if (!open) setDialog(null); };
  const recoveringResult = pending && !!project.generation?.resultAvailable;
  const title = p.preparing ? "Separando ropa y preparando el preset" : p.generating ? recoveringResult ? "Trayendo la imagen" : "Estamos creando tu imagen" : flow.title;
  const description = p.preparing ? "Esto pasa en tu navegador: todavía no se envió la tarea ni se usaron créditos." : p.generating ? "Se actualiza sola. Dejá esta página abierta." : flow.description;
  return <section className="review" aria-label={project.product.title}>
    <div className="review-stage">
      <div className={"review-images " + (comparison ? "is-comparing" : "")}>
        {comparison && <figure><ImageZoom src={mediaUrl(project.composition.productImage)} alt={"Foto original: " + project.product.title} /><figcaption>Foto original</figcaption></figure>}
        <figure aria-busy={p.generating}>{p.generating ? <ImageGenerationLoading phase={recoveringResult && !p.preparing ? "download" : "generation"} /> : hasImage && annotating ? <div className="note-surface"><button type="button" className="note-target" disabled={locked || notes.length >= MAX_IMAGE_NOTES} aria-label="Marcar un punto de la imagen" onClick={event => { const bounds = event.currentTarget.getBoundingClientRect(), id = crypto.randomUUID(); setNotes(current => [...current, { id, x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)), y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)), text: "" }]); setTimeout(() => document.getElementById("note-" + id)?.focus(), 0); }}><img src={project.composition.generatedImage!} alt={project.product.title} /></button>{notes.map((note, index) => <i key={note.id} style={{ left: note.x * 100 + "%", top: note.y * 100 + "%" }} aria-hidden="true">{index + 1}</i>)}</div> : hasImage ? <ImageZoom src={project.composition.generatedImage!} alt={project.product.title} /> : <div className="image-loading"><strong>Tu imagen va a aparecer acá</strong></div>}{comparison && <figcaption>Resultado</figcaption>}</figure>
      </div>
      {!annotating && <button type="button" className="btn" aria-pressed={comparison} onClick={() => setComparison(value => !value)}><Columns2 size={16} />{comparison ? "Ver solo el resultado" : "Comparar con la prenda"}</button>}
    </div>
    <aside className="review-rail">
      <span className="eyebrow">{project.product.title}</span>
      <h2>{title}</h2><p>{description}</p>
      {annotating && hasImage && !p.generating && !pending ? <div className="note-panel">
        <p>{notes.length ? notes.length >= MAX_IMAGE_NOTES ? `Llegaste al máximo de ${MAX_IMAGE_NOTES} comentarios.` : "Tocá otro punto para sumar un comentario." : "Tocá la imagen en el lugar que querés cambiar."}</p>
        <ol>{notes.map((note, index) => <li key={note.id}><b>{index + 1}</b><input id={"note-" + note.id} aria-label={"Comentario " + (index + 1)} maxLength={MAX_NOTE_LENGTH} disabled={locked} value={note.text} placeholder="Qué cambiar acá" onChange={event => setNotes(current => current.map(item => item.id === note.id ? { ...item, text: event.target.value } : item))} /><button type="button" className="icon-btn" aria-label={"Quitar comentario " + (index + 1)} onClick={() => setNotes(current => current.filter(item => item.id !== note.id))}><X size={15} /></button></li>)}</ol>
        <div className="review-actions">
          <button type="button" className="social-primary" disabled={locked || !noteRequest} onClick={() => { p.onSettingsChange({ ...settings, editRegion: null }); p.onRefinement(""); setAnnotating(false); setNotes([]); p.onGenerate(noteRequest); }}>Aplicar {notes.filter(note => note.text.trim()).length || ""} {notes.filter(note => note.text.trim()).length === 1 ? "comentario" : "comentarios"} · usa créditos</button>
          <button type="button" className="btn" onClick={() => { setAnnotating(false); setNotes([]); }}>Cancelar</button>
          <small>Se crea una versión nueva. La persona y la prenda se conservan.</small>
        </div>
      </div> : <div className="review-actions">{!p.generating && (pending ? <>
        <button type="button" className="social-primary" disabled={p.disabled} onClick={p.onConsult}>{recoveringResult ? "Recuperar imagen · sin generar" : "Consultar resultado"}</button>
        {recoveringResult && project.generation?.downloadError && p.onRegenerateScene && <button type="button" className="btn" disabled={p.disabled} onClick={p.onRegenerateScene}>Crear otra versión · usa créditos</button>}
      </> : <>
        {(!hasImage || flow.phase === "scene-needed") && flow.phase !== "failed" && <button type="button" className="social-primary" disabled={p.action.disabled} onClick={() => p.onRegenerateScene ? p.onRegenerateScene() : p.onGenerate()}>Generar composición · usa créditos</button>}
        {flow.phase === "failed" && <><button type="button" className="social-primary" disabled={p.action.disabled} onClick={() => p.onGenerate()}>Volver a intentar · usa créditos</button><button type="button" className="btn" disabled={p.disabled} onClick={p.onConsult}>Consultar el estado</button></>}
        {hasImage && <>
          {flow.phase !== "failed" && <button type="button" className="social-primary" disabled={locked || !flow.canApprove} onClick={p.onApprove}>{p.approvalLabel || "Aprobar y continuar"}</button>}
          <button type="button" className="btn" disabled={locked} onClick={() => { setComparison(false); setAnnotating(true); }}><MessageSquarePlus size={16} />Comentar sobre la imagen</button>
          <button type="button" className="btn" disabled={locked} onClick={() => { setDraft(p.refinement); setDialog("change"); }}>Pedir un ajuste general</button>
          <button type="button" className="btn" disabled={p.action.disabled} onClick={p.onRegenerateScene}>Crear otra composición</button>
          <small>Ajustar o crear otra usa créditos.</small>
        </>}
      </>)}</div>}
      {project.generation?.failureReason && <p className="alert-line" role="alert">{generationFailureMessage(project.generation.failureReason)}</p>}
      <div className="review-sources">
        <ModelPresets buttonOnly settings={settings} disabled={locked} onUploadingChange={p.onUploading} onError={p.onError} onChange={p.onSettingsChange} />
        <button type="button" className="source-row" onClick={() => inspect("garment")}>{project.composition.productImage ? <img src={mediaUrl(project.composition.productImage)} alt="" /> : <Shirt size={18} />}<span><small>Prenda</small><strong>{project.product.title}</strong></span></button>
        <button type="button" className="source-row" disabled={locked} onClick={p.onDirection}><Palette size={18} /><span><small>Dirección de arte</small><strong>{project.concept.name || "Elegir"}</strong></span></button>
      </div>
      <div className="review-links"><button type="button" className="text-link" onClick={() => setDialog("versions")}><History size={15} />Versiones y variaciones</button><button type="button" className="text-link" onClick={() => inspect("preset")}><Images size={15} />Fuentes y referencias</button></div>
      {project.generation && (pending || flow.phase === "failed") && <small className="task-id">Tarea: {project.generation.taskId}</small>}
    </aside>
    <StudioDialog open={dialog === "change"} onOpenChange={close} title="Pedir un ajuste" description="Escribí los cambios como se los dirías a alguien."><ChangeRequestForm presetName={original?.person.name} onPresetCorrection={() => p.onSettingsChange({ ...settings, editRegion: null })} value={draft} onChange={setDraft} onSubmit={instruction => { p.onRefinement(""); setDialog(null); p.onGenerate(instruction); }} onCancel={() => setDialog(null)} disabled={locked} stage="campaign" hasImage={hasImage} /><EditRegionPicker image={project.composition.generatedImage} settings={settings} disabled={locked} onChange={p.onSettingsChange} /></StudioDialog>
    <StudioDialog open={dialog === "versions"} onOpenChange={close} title="Versiones" description="Todas las imágenes que creaste para esta prenda." wide><VersionRecovery project={project} disabled={p.disabled || (pending && !(project.generation?.resultAvailable && project.generation.downloadError))} onChange={next => { p.onProject(next); p.onRefinement(""); setDialog(null); }} /></StudioDialog>
    <StudioDialog open={dialog === "references"} onOpenChange={close} title="Fuentes y referencias" description="Lo que se usa para crear esta imagen." wide><div className="text-tabs" role="group" aria-label="Tipo de referencia">{[["preset", "Persona"], ["garment", "Prenda"], ["diagnostics", "Fotos enviadas"]].map(([id, name]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>)}</div><div className="source-panel">{tab === "preset" && <ModelPresets settings={settings} disabled={locked} onChange={p.onSettingsChange} onUploadingChange={p.onUploading} onError={p.onError} />}{tab === "garment" && <GarmentReferences product={project.product} image={project.composition.productImage} settings={settings} disabled={locked} onChange={next => p.onProject(updateProjectCasting(project, next))} />}{tab === "diagnostics" && <GenerationDiagnostics project={project} refinement={p.refinement} disabled={locked} onError={p.onError} />}</div></StudioDialog>
  </section>;
}
