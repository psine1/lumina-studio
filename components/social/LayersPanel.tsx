"use client";

import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, ImageIcon, LockKeyhole, LockKeyholeOpen, PencilLine, Scissors, Trash2, Type } from "lucide-react";
import type { OverlayLayer } from "@/lib/social/schema";
import { compositionStack } from "@/lib/social/layers";

type Props = {
  layers: OverlayLayer[]; selectedId: string | null;
  maskReady?: boolean; maskStale?: boolean;
  onLock: (id: string) => void;
  onEditMask?: () => void;
  onSelect: (id: string | null) => void; onEdit: (id: string) => void; onRename: (id: string, name: string) => void; onToggle: (id: string) => void;
  onDuplicate: (id: string) => void; onRemove: (id: string) => void;
  onReorder: (id: string, direction: "up" | "down") => void;
};

export function LayersPanel({ layers, selectedId, maskReady = false, maskStale = false, onLock, onEditMask, onSelect, onEdit, onRename, onToggle, onDuplicate, onRemove, onReorder }: Props) {
  const stack = compositionStack(layers, maskReady);
  const selected = layers.find((layer) => layer.id === selectedId), selectedLocked = selected?.locked;
  const selectedIndex = stack.findIndex((entry) => entry.type === "layer" && entry.layer.id === selectedId);
  return <div className="canvas-layers-panel">
      <div className="canvas-layers-list" role="group" aria-label="Capas, de arriba hacia abajo">
        {[...stack].reverse().map((entry) => {
          if (entry.type === "subject") return <div key="subject-mask" className="canvas-subject-layer"><span className="canvas-layer-thumbnail"><Scissors size={16} /></span><span><strong>Persona recortada</strong><small>Lo de abajo queda detrás</small></span><LockKeyhole size={12} aria-hidden="true" /></div>;
          const layer = entry.layer;
          return <div className={`canvas-layer-row ${selectedId === layer.id ? "selected" : ""} ${!layer.visible ? "hidden-layer" : ""}`} key={`layer-${layer.id}`}>
          <button type="button" className="canvas-layer-select" aria-pressed={selectedId === layer.id} onClick={() => onSelect(layer.id)}>
            <span className="canvas-layer-thumbnail">{layer.type === "text" ? <Type size={17} /> : <img src={layer.src} alt="" />}</span>
            <span><strong>{layer.name}</strong><small>{layer.type === "text" ? layer.text || "Texto vacío" : "Imagen"}{maskReady ? layer.style.behindSubject ? " · detrás" : " · delante" : ""}</small></span>
          </button>
          <button type="button" className="icon-btn" aria-label={`${layer.locked ? "Desbloquear" : "Bloquear"} ${layer.name}`} title={layer.locked ? "Desbloquear capa" : "Bloquear capa"} aria-pressed={layer.locked} onClick={() => onLock(layer.id)}>{layer.locked ? <LockKeyhole size={14} /> : <LockKeyholeOpen size={14} />}</button>
          <button type="button" className="icon-btn" aria-label={`${layer.visible ? "Ocultar" : "Mostrar"} ${layer.name}`} title={layer.visible ? "Ocultar capa" : "Mostrar capa"} disabled={layer.locked} onClick={() => onToggle(layer.id)}>{layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button>
        </div>; })}
        <button type="button" className={`canvas-background-layer ${selectedId === null ? "selected" : ""}`} onClick={() => onSelect(null)}><ImageIcon size={16} /><span>Foto</span><LockKeyhole size={12} /></button>
      </div>
      {maskStale && <p className="canvas-mask-notice">La foto o el formato cambió. Actualizá el recorte para volver a poner capas detrás de la persona.</p>}
      <div className="canvas-layer-actions" role="toolbar" aria-label="Acciones de la capa seleccionada">
        <button type="button" className="icon-btn" aria-label="Editar capa" title="Editar" disabled={selectedIndex < 0} onClick={() => selectedId && onEdit(selectedId)}><PencilLine size={15} /></button>
        <button type="button" className="icon-btn" aria-label="Subir capa" title="Subir capa" disabled={selectedLocked || selectedIndex < 0 || selectedIndex === stack.length - 1} onClick={() => selectedId && onReorder(selectedId, "up")}><ArrowUp size={15} /></button>
        <button type="button" className="icon-btn" aria-label="Bajar capa" title="Bajar capa" disabled={selectedLocked || selectedIndex <= 0} onClick={() => selectedId && onReorder(selectedId, "down")}><ArrowDown size={15} /></button>
        <button type="button" className="icon-btn" aria-label="Duplicar capa" title="Duplicar capa" disabled={selectedLocked || selectedIndex < 0 || layers.length >= 40} onClick={() => selectedId && onDuplicate(selectedId)}><Copy size={14} /></button>
        <button type="button" className="icon-btn" aria-label="Eliminar capa" title="Eliminar capa" disabled={selectedLocked || selectedIndex < 0} onClick={() => selectedId && onRemove(selectedId)}><Trash2 size={14} /></button>
      </div>
      {selected && <label>Nombre de la capa<input maxLength={100} disabled={selected.locked} value={selected.name} onChange={(event) => onRename(selected.id, event.target.value || (selected.type === "text" ? "Texto" : "Imagen"))} /></label>}
      {onEditMask && <button type="button" className="btn" onClick={onEditMask}><Scissors size={15} />{maskReady ? "Ajustar recorte" : maskStale ? "Actualizar recorte" : "Recortar a la persona"}</button>}
  </div>;
}
