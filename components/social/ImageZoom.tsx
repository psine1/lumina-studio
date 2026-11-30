"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Maximize2, Minus, Plus, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import "./image-zoom.css";

type Props = { src: string; alt: string; children?: ReactNode; variant?: "image" | "action" };

/** Read-only inspection of the original asset; no generation or composition changes. */
export function ImageZoom({ src, alt, children, variant = "image" }: Props) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" data-viewport-ui className={variant === "image" ? "image-zoom-trigger" : "image-zoom-action"} aria-label={`Ampliar imagen: ${alt}`} title="Ampliar imagen" onClick={event => event.stopPropagation()}>
      {variant === "action" && <Maximize2 size={16} aria-hidden="true" />}
      {children || <img src={src} alt={alt} loading="lazy" />}
      {variant === "image" && <span className="image-zoom-hint" aria-hidden="true"><Maximize2 size={14} />Ampliar</span>}
    </button></DialogTrigger>
    {open && <ImageViewer key={src} src={src} alt={alt} onClose={() => setOpen(false)} />}
  </Dialog>;
}

function ImageViewer({ src, alt, onClose }: Pick<Props, "src" | "alt"> & { onClose: () => void }) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const panned = useRef(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = viewport;
    if (!element) return;
    const resize = () => setBox({ width: element.clientWidth, height: element.clientHeight });
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    return () => observer.disconnect();
  }, [viewport]);
  const fit = natural && box.width && box.height ? Math.min(1, Math.max(.01, (box.width - 32) / natural.width), Math.max(.01, (box.height - 32) / natural.height)) : 1;
  const scale = zoom ?? fit;
  const ready = !!natural && !failed;
  const pannable = !!natural && (natural.width * scale > box.width || natural.height * scale > box.height);
  function changeZoom(factor: number) { setZoom(Math.min(4, Math.max(Math.min(.1, fit), scale * factor))); }
  function finishDrag() { drag.current = null; setDragging(false); }
  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    panned.current = false;
    if (!pannable || event.pointerType === "touch" || event.button !== 0) return;
    event.preventDefault();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
    event.currentTarget.setPointerCapture(event.pointerId); setDragging(true);
  }
  return <DialogContent className="social-image-viewer" data-viewport-ui showCloseButton={false} onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()} onPointerMove={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()} onWheel={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()} onKeyDown={event => {
    event.stopPropagation();
    if (!ready || event.ctrlKey || event.metaKey || event.altKey) return;
    if (["+", "=", "-", "0"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "0") setZoom(null); else changeZoom(event.key === "-" ? .8 : 1.25);
    }
  }}>
    <header className="image-viewer-header">
      <div><DialogTitle>{alt}</DialogTitle><DialogDescription>Foto original · ampliá para revisar los detalles.</DialogDescription></div>
      <div className="image-viewer-tools" role="group" aria-label="Zoom de imagen">
        <button type="button" aria-label="Reducir zoom" title="Reducir · −" disabled={!ready || scale <= Math.min(.1, fit)} onClick={() => changeZoom(.8)}><Minus size={18} /></button>
        <output aria-live="polite" aria-label="Nivel de zoom">{ready ? `${Math.round(scale * 100)}%` : "—"}</output>
        <button type="button" aria-label="Aumentar zoom" title="Aumentar · +" disabled={!ready || scale >= 4} onClick={() => changeZoom(1.25)}><Plus size={18} /></button>
        <button type="button" disabled={!ready} aria-pressed={zoom === 1} onClick={() => setZoom(1)}>100%</button>
        <button type="button" disabled={!ready} aria-pressed={zoom === null} onClick={() => { setZoom(null); viewport?.scrollTo(0, 0); }}>Ajustar</button>
        <DialogClose asChild><button type="button" aria-label="Cerrar imagen ampliada" title="Cerrar · Escape"><X size={20} /></button></DialogClose>
      </div>
    </header>
    <div ref={setViewport} className={`image-viewer-viewport ${pannable ? "can-pan" : ""} ${dragging ? "is-dragging" : ""}`} tabIndex={0} aria-label="Imagen ampliada. Arrastrá o desplazate para recorrerla." onClick={event => { if (!panned.current && ((event.target === event.currentTarget) || (event.target instanceof HTMLElement && event.target.classList.contains("image-viewer-stage")))) onClose(); }} onPointerDown={beginDrag} onPointerMove={event => {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      if (Math.abs(event.clientX - current.x) + Math.abs(event.clientY - current.y) > 4) panned.current = true;
      event.currentTarget.scrollLeft = current.left - (event.clientX - current.x);
      event.currentTarget.scrollTop = current.top - (event.clientY - current.y);
    }} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag} onDoubleClick={() => { if (ready) setZoom(scale > fit + .01 ? null : fit < 1 ? 1 : 2); }}>
      {failed ? <p className="image-viewer-error" role="alert">No se pudo cargar la imagen. Cerrá esta vista y volvé a intentar.</p> : <div className="image-viewer-stage" style={{ width: natural ? Math.max(box.width, natural.width * scale + 32) : "100%", height: natural ? Math.max(box.height, natural.height * scale + 32) : "100%" }}>
        {!natural && <span className="image-viewer-loading" role="status">Cargando imagen…</span>}
        <img src={src} alt={alt} draggable={false} onLoad={event => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} onError={() => setFailed(true)} style={natural ? { width: natural.width * scale, height: natural.height * scale } : { maxWidth: "100%", maxHeight: "100%", opacity: 0 }} />
      </div>}
    </div>
    <footer className="image-viewer-footer"><span>{natural ? `${natural.width} × ${natural.height} px` : "Imagen original"}</span><span>+ / − para zoom · 0 para ajustar · Escape para cerrar</span></footer>
  </DialogContent>;
}
