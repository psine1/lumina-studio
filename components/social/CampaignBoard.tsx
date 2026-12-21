"use client";
import { useState } from "react";
import { BookmarkPlus, CircleAlert, Download, LoaderCircle } from "lucide-react";
import { campaignWorkflow, pieceWorkflow } from "@/lib/social/workflow";
import type { Project } from "@/lib/social/schema";
import { CompositionPreview } from "./CompositionPreview";
import { ImageZoom } from "./ImageZoom";
import { StudioDialog } from "./StudioDialog";
type Props = { lookName?: string; followLook: boolean; onFollowLook: (follow: boolean) => void; pieces: Project[]; activeId?: string; busy: boolean; generating: boolean; queued: number; sessionReady: boolean; directionName: string; onDirectionName: (name: string) => void; onOpen: (project: Project) => void; onGenerate: () => void; onStop: () => void; onDownload: (zip: boolean) => void; onDownloadPiece: (project: Project) => void; onSaveDirection: (name?: string) => void };
export function CampaignBoard(p: Props) {
  const flow = campaignWorkflow(p.pieces), running = p.generating || p.queued > 0, locked = p.busy || running;
  const [filter, setFilter] = useState("all"), [saveOpen, setSaveOpen] = useState(false), [name, setName] = useState("");
  const rows = p.pieces.map(piece => ({ piece, state: pieceWorkflow(piece) }));
  const isCreated = (phase: string) => phase === "approved" || phase === "scene-review";
  const created = rows.filter(row => isCreated(row.state.phase)).length;
  const shown = rows.filter(({ state }) => filter === "all" || (filter === "created") === isCreated(state.phase));
  return <section className="campaign-board">
    <header className="step-head"><div><h2>{running ? "Creando tus imágenes" : flow.title}</h2><p role="status" aria-live="polite">{running && <LoaderCircle size={14} className="spin" aria-hidden="true" />}{created} de {rows.length} {rows.length === 1 ? "imagen creada" : "imágenes creadas"}{p.queued > 0 ? ` · ${p.queued} en espera` : ""}</p></div>
      <div className="step-head-actions">
        <button type="button" className="btn" disabled={locked} onClick={() => { setName(p.directionName); setSaveOpen(true); }}><BookmarkPlus size={16} />Guardar estilo</button>
        {p.queued > 0 && <button type="button" className="btn" onClick={p.onStop}>Detener las que faltan</button>}
        {flow.kind === "generate" && !running && <button type="button" className="social-primary" disabled={locked || !p.sessionReady} onClick={p.onGenerate}>{flow.actionLabel}</button>}
        {flow.kind === "open" && !running && <button type="button" className="social-primary" disabled={locked} onClick={() => { const next = p.pieces.find(piece => piece.id === flow.pieceId); if (next) p.onOpen(next); }}>{flow.actionLabel}</button>}
        {flow.kind === "download" && <button type="button" className="social-primary" disabled={locked} onClick={() => p.onDownload(true)}><Download size={16} />{rows.length === 1 ? "Descargar" : "Descargar todas"}</button>}
      </div>
    </header>
    {p.lookName && created < rows.length && <p className="look-note">{p.followLook ? <>Las imágenes que faltan van a seguir la luz y el color de «{p.lookName}».</> : <>Cada imagen nueva define su propia luz y color.</>} <button type="button" disabled={locked} aria-pressed={p.followLook} onClick={() => p.onFollowLook(!p.followLook)}>{p.followLook ? "No seguirla" : "Seguir la de la campaña"}</button></p>}
    {created > 0 && created < rows.length && <div className="text-tabs" role="group" aria-label="Filtrar imágenes">{[["all", "Todas"], ["created", "Creadas"], ["missing", "Pendientes"]].map(([id, label]) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>}
    <div className="piece-grid">{shown.map(({ piece, state }) => { const preview = <CompositionPreview composition={piece.composition} brand={piece.brand} showTools={false} />; const ready = piece.composition.generatedImage && state.phase !== "pending"; return <article key={piece.id} data-ready={!!ready}>
      <div className="piece-image">{piece.composition.generatedImage ? <ImageZoom src={piece.composition.generatedImage} alt={piece.product.title}>{preview}</ImageZoom> : preview}{!ready && <span className={"piece-status " + state.phase}>{state.phase === "failed" ? <CircleAlert size={13} /> : state.phase === "pending" ? <LoaderCircle size={13} className="spin" /> : null}{state.label}</span>}</div>
      <h3>{piece.product.title}</h3>
      <div className="piece-actions"><button type="button" className="session-piece-open" disabled={locked} onClick={() => p.onOpen(piece)}>{state.actionLabel}</button>{ready && <button type="button" className="icon-btn" aria-label={`Descargar ${piece.product.title}`} title="Descargar" disabled={locked} onClick={() => p.onDownloadPiece(piece)}><Download size={16} /></button>}</div>
    </article>; })}</div>
    <StudioDialog open={saveOpen} onOpenChange={setSaveOpen} title="Guardar estilo" description="Vas a poder usar esta dirección de arte en otras campañas."><form className="studio-simple-form" onSubmit={event => { event.preventDefault(); if (!locked && name.trim()) { p.onDirectionName(name.trim()); p.onSaveDirection(name.trim()); setSaveOpen(false); } }}><label>Nombre<input autoFocus maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label><div className="studio-form-footer"><span>No usa créditos.</span><button type="submit" className="social-primary" disabled={locked || !name.trim()}>Guardar</button></div></form></StudioDialog>
  </section>;
}
