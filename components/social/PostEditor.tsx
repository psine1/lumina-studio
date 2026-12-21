"use client";

import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { ArrowLeft, Check, ChevronDown, CircleAlert, Columns2, Copy, Download, Eye, ImagePlus, LoaderCircle, LockKeyhole, Magnet, Plus, Redo2, Undo2, Upload } from "lucide-react";
import { formats, generationSettingsSchema, textStyleSchema, logoStyleSchema, overlayLayerSchema, type OverlayLayer, type Composition, type Project } from "@/lib/social/schema";
import { mediaUrl, hasSubjectMask } from "@/lib/social/composition";
import { ImageZoom } from "./ImageZoom";
import { CanvasViewport } from "./CanvasViewport";
import { CompositionPreview } from "./CompositionPreview";
import { compositionLayers, layerComposition, patchCompositionLayer, reorderLayer } from "@/lib/social/layers";
import { useEditorHistory } from "./useEditorHistory";
import { SubjectMaskEditor } from "./SubjectMaskEditor";
import { LayersPanel } from "./LayersPanel";
import { OverlayControls } from "./OverlayControls";
import { EditRegionPicker } from "./EditRegionPicker";
import { VersionRecovery } from "./VersionRecovery";

type Panel = "text" | "logo" | "layers" | "photo" | "download";
type Props = {
  backLabel: string;
  /** Estado del guardado automático de la campaña. Sin él, la pieza se guarda a mano. */
  autosave?: "saving" | "saved" | "error";
  onApplyDesign?: () => void;
  onUndoAppliedDesign?: () => void;
  brandControl?: ReactNode;
  project: Project; busy: boolean; generating: boolean; refinement: string; savedAt?: string;
  onRefinement: (value: string) => void;
  onComposition: (patch: Partial<Composition>) => void;
  onProject: (patch: Partial<Project>) => void;
  onGenerate: () => void; onBack: () => void; onSave: () => Promise<boolean>;
  onExport: (format: "png" | "jpeg") => Promise<void>; onProjectDownload: () => void;
  onBackgroundUpload: (file: File) => Promise<void>;
  onNotice: (message: string) => void; onError: (message: string) => void;
};
const panels = [{ id: "text", label: "Texto" }, { id: "logo", label: "Logo" }, { id: "layers", label: "Capas" }, { id: "photo", label: "Foto" }] as const;
const styles = [
  { layout: "editorial", title: "Foto protagonista", scale: 1 },
  { layout: "detail", title: "Fondo claro", scale: 1 },
  { layout: "minimal", title: "Más espacio libre", scale: .65 },
] as const;

export function PostEditor({ backLabel, autosave, onApplyDesign, onUndoAppliedDesign, brandControl, project, busy, generating, refinement, savedAt, onRefinement, onComposition: _onComposition, onProject: rawOnProject, onGenerate, onBack, onSave, onExport, onProjectDownload, onBackgroundUpload, onNotice, onError }: Props) {
  void _onComposition;
  const history = useEditorHistory(project, rawOnProject);
  const onComposition = history.updateComposition, onProject = history.updateProject;
  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || busy || generating || maskOpen) return;
      if ((event.target as Element).closest?.("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      const key = event.key.toLowerCase();
      if (key === "z" || key === "y") { event.preventDefault(); if (key === "y" || event.shiftKey) history.redo(); else history.undo(); }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [maskOpen, setMaskOpen] = useState(false);
  const [assetBusy, setAssetBusy] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const layers = compositionLayers(project.composition, project.brand);
  const latestLayers = useRef(layers), activeEditor = useRef(true);
  useEffect(() => { latestLayers.current = layers; }, [layers]);
  useEffect(() => { activeEditor.current = true; return () => { activeEditor.current = false; }; }, []);
  const selectedLayer = layers.find((layer) => layer.id === selectedLayerId);
  const [guides, setGuides] = useState(true);
  const inspectorContent = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel>(project.composition.aiReviewed ? "download" : "photo");
  const [comparison, setComparison] = useState(false), [clean, setClean] = useState(false);
  const [language, setLanguage] = useState<"es" | "en">("es"), [fileFormat, setFileFormat] = useState<"png" | "jpeg">("png");
  const generated = Boolean(project.composition.generatedImage);
  const pending = project.generation?.status === "pending";
  const dirty = !savedAt || savedAt !== project.updatedAt;
  const dimensions = formats[project.composition.format];
  const settings = generationSettingsSchema.parse(project.generationSettings || {});
  const missingModel = settings.creativeMode !== "garment" && !settings.modelPresetId;
  function selectPanel(value: Panel) {
    if (value === "text" || value === "logo") {
      const type = value === "text" ? "text" : "image";
      if (selectedLayer?.type !== type) setSelectedLayerId(layers.findLast((layer) => layer.type === type)?.id ?? null);
    }
    setPanel(value); inspectorContent.current?.scrollTo({ top: 0 });
  }
  /** Elegir un elemento abre sus opciones. */
  function selectLayer(id: string) {
    const layer = latestLayers.current.find((item) => item.id === id);
    setSelectedLayerId(id); setPanel(layer?.type === "image" ? "logo" : "text"); setComparison(false); setClean(false);
  }
  function commitLayers(next: OverlayLayer[]) { latestLayers.current = next; onComposition({ layers: next }); }
  function addLayer(layer: OverlayLayer) {
    if (!activeEditor.current) return;
    if (latestLayers.current.length >= 40) { onError("Podés agregar hasta 40 capas por imagen."); return; }
    commitLayers([...latestLayers.current, layer]); selectLayer(layer.id);
  }
  function addText() {
    addLayer({ id: crypto.randomUUID(), name: `Texto ${layers.filter((layer) => layer.type === "text").length + 1}`, type: "text", locked: false, visible: true, text: "Nuevo texto", color: project.composition.textColor, font: project.composition.font, style: textStyleSchema.parse({ x: .15, y: Math.min(.7, .3 + layers.length * .03), width: .7, fontSize: 60 }) });
  }
  async function addImage(file: File) {
    if (layers.length >= 40 || assetBusy) return;
    setAssetBusy(true);
    try {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1_000_000) throw new Error("Usá PNG, JPG o WebP de hasta 1 MB.");
      const src = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("No se pudo leer la imagen.")); reader.readAsDataURL(file); });
      if (!activeEditor.current) return;
      addLayer({ id: crypto.randomUUID(), name: file.name.slice(0, 100) || "Imagen", type: "image", locked: false, visible: true, src, style: logoStyleSchema.parse({ x: .3, y: .3, width: .35 }) });
    } catch (error) { onError(error instanceof Error ? error.message : "No se pudo agregar la imagen."); }
    finally { if (activeEditor.current) setAssetBusy(false); }
  }
  function removeLayer(id: string) {
    if (layers.find((layer) => layer.id === id)?.locked) return;
    const next = layers.filter((layer) => layer.id !== id); commitLayers(next);
    if (id === selectedLayerId) setSelectedLayerId(null);
  }
  function duplicateLayer(id: string) {
    const original = layers.find((layer) => layer.id === id); if (!original || original.locked) return;
    addLayer(overlayLayerSchema.parse({ ...original, id: crypto.randomUUID(), name: `${original.name.slice(0, 85)} (copia)`, style: { ...original.style, x: Math.min(1 - original.style.width, original.style.x + .025), y: Math.min(.95, original.style.y + .025) } }));
  }
  function updateLayer(patch: Partial<Composition>) {
    if (selectedLayer && !selectedLayer.locked) onComposition(patchCompositionLayer(project.composition, project.brand, selectedLayer.id, patch));
  }
  function changeLayerImage(src: string | null) {
    if (!selectedLayer || selectedLayer.locked || selectedLayer.type !== "image") return;
    if (!src) { removeLayer(selectedLayer.id); return; }
    commitLayers(layers.map((layer) => layer.id === selectedLayer.id && layer.type === "image" ? { ...layer, src, visible: true } : layer));
  }
  const locked = busy || generating;
  const addLogo = () => addLayer({ id: crypto.randomUUID(), name: "Logo de marca", type: "image", locked: false, visible: true, src: project.brand.logo!, style: logoStyleSchema.parse({}) });
  const kind = panel === "text" ? "text" : "image";
  const editable = selectedLayer?.type === kind ? selectedLayer : undefined;
  async function copyCaption() {
    try { await navigator.clipboard.writeText(`${project.concept.caption.es}\n\n${project.concept.caption.en}`); onNotice("Texto copiado en español e inglés."); }
    catch { onError("No se pudo copiar. Seleccioná el texto y copialo a mano."); }
  }
  return <section className="post-editor-fullscreen" aria-label="Editor de la imagen" onPointerDownCapture={(event) => { if ((event.target as Element).matches("input[type=range]")) history.begin(); }} onPointerUpCapture={history.end} onPointerCancelCapture={history.end}>
    <input ref={imageInput} type="file" className="canvas-asset-input" tabIndex={-1} accept="image/png,image/jpeg,image/webp" aria-label="Agregar imagen al lienzo" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void addImage(file); }} />
    <header className="post-toolbar">
      <button className="back-link" type="button" disabled={locked} onClick={onBack}><ArrowLeft size={15} />{backLabel}</button>
      <h1>{project.product.title}</h1>
      <div className="post-toolbar-actions">
        <div role="group" aria-label="Historial de edición"><button type="button" className="icon-btn" aria-label="Deshacer" title="Deshacer · Ctrl + Z" disabled={!history.canUndo || locked || maskOpen} onClick={history.undo}><Undo2 size={17} /></button><button type="button" className="icon-btn" aria-label="Rehacer" title="Rehacer · Ctrl + Shift + Z" disabled={!history.canRedo || locked || maskOpen} onClick={history.redo}><Redo2 size={17} /></button></div>
        <VersionRecovery compact project={project} disabled={locked || (pending && !(project.generation?.resultAvailable && project.generation.downloadError))} onChange={next => { onProject(next); onRefinement(""); }} />
        {generated && <button type="button" className="btn" disabled={locked} onClick={() => onComposition({ aiReviewed: false })}>Editar fotografía</button>}
        {autosave ? <span className={`save-state ${autosave}`} role="status">{autosave === "error" ? <><CircleAlert size={14} />No se guardó</> : autosave === "saving" ? "Guardando" : <><Check size={14} />Guardado</>}</span> : <button type="button" className="btn" disabled={locked || !dirty} onClick={() => void onSave()}>{dirty ? "Guardar" : "Guardado"}</button>}
        <button type="button" className={panel === "download" ? "btn" : "social-primary"} aria-pressed={panel === "download"} onClick={() => selectPanel("download")}><Download size={15} />Descargar</button>
      </div>
    </header>
    <div className="post-workspace">
      <div className="post-stage" style={{ "--canvas-ratio": dimensions.width / dimensions.height } as CSSProperties}>
        <CanvasViewport key={comparison ? "compare" : "canvas"} width={comparison ? dimensions.width * 2 + 48 : dimensions.width} height={dimensions.height + (comparison ? 120 : 0)} toolbarActions={<>
          {generated && <button type="button" aria-pressed={comparison} onClick={() => setComparison(!comparison)}><Columns2 size={15} /><span>Comparar</span></button>}
          {!comparison && <><button type="button" aria-pressed={guides} title="Mostrar guías y alinear al arrastrar. Alt lo desactiva por un momento." onClick={() => setGuides(!guides)}><Magnet size={15} /><span>Guías</span></button>
          <button type="button" aria-pressed={clean} title="Ver la imagen sin controles" onClick={() => setClean(!clean)}><Eye size={15} /><span>Vista previa</span></button></>}
        </>}>
          {comparison && generated ? <div className="post-compare"><figure><div><ImageZoom src={mediaUrl(project.composition.productImage)} alt={"Foto original: " + project.product.title} /></div><figcaption>Foto original</figcaption></figure><figure><div><ImageZoom src={project.composition.generatedImage!} alt={project.product.title} /></div><figcaption>Resultado</figcaption></figure></div> : <CompositionPreview snapping={guides} onGestureStart={history.begin} onGestureEnd={history.end} selectedLayerId={selectedLayerId} onSelectBackground={() => setSelectedLayerId(null)} showTools={false} guidesVisible={guides} composition={project.composition} brand={project.brand} onChange={clean ? undefined : onComposition} onSelectLayer={selectLayer} />}
        </CanvasViewport>
        {generating && <div className="post-generation-status" role="status"><LoaderCircle size={16} className="spin" />Creando tu imagen. Podés seguir con el texto y el logo.</div>}
      </div>
      <aside className="post-inspector">
        <div className="text-tabs" role="tablist" aria-label="Herramientas">{panels.map(({ id, label }, index) => <button type="button" key={id} role="tab" id={`post-tab-${id}`} aria-controls="post-panel" aria-selected={panel === id} tabIndex={panel === id || (panel === "download" && index === 0) ? 0 : -1} onClick={() => selectPanel(id)} onKeyDown={(event) => { if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return; event.preventDefault(); const next = panels[(index + (event.key === "ArrowRight" ? 1 : -1) + panels.length) % panels.length]; selectPanel(next.id); document.getElementById(`post-tab-${next.id}`)?.focus(); }}>{label}</button>)}</div>
        <div ref={inspectorContent} className="post-inspector-content" role="tabpanel" id="post-panel" aria-label={panel === "download" ? "Descargar" : undefined} aria-labelledby={panel === "download" ? undefined : `post-tab-${panel}`}>
          {(panel === "text" || panel === "logo") && <>
            <div className="layer-add">{panel === "text" ? <button type="button" className="btn" disabled={layers.length >= 40} onClick={addText}><Plus size={15} />Agregar texto</button> : <>{project.brand.logo && <button type="button" className="btn" disabled={layers.length >= 40} onClick={addLogo}><Plus size={15} />Logo de marca</button>}<button type="button" className="btn" disabled={assetBusy || layers.length >= 40} onClick={() => imageInput.current?.click()}><ImagePlus size={15} />{assetBusy ? "Cargando…" : "Subir imagen"}</button></>}</div>
            {editable ? <>
              {editable.locked && <div className="layer-locked"><span><LockKeyhole size={14} />Esta capa está bloqueada.</span><button type="button" className="text-link" onClick={() => commitLayers(layers.map((layer) => layer.id === editable.id ? { ...layer, locked: false } : layer))}>Desbloquear</button></div>}
              <fieldset className="locked-layer-fields" disabled={editable.locked}><legend className="sr-only">{editable.name}</legend><OverlayControls layerVisible={editable.visible} onRemove={() => removeLayer(editable.id)} onVisibility={() => commitLayers(layers.map((layer) => layer.id === editable.id ? { ...layer, visible: !layer.visible } : layer))} key={editable.id} imageLayer={editable.type === "image"} mode={editable.type === "text" ? "text" : "logo"} composition={layerComposition(project.composition, editable)} brand={{ ...project.brand, logo: editable.type === "image" ? editable.src : null }} onChange={updateLayer} onLogoChange={changeLayerImage} onError={onError} /></fieldset>
            </> : <p className="studio-muted">{layers.some(layer => layer.type === kind) ? "Tocá un elemento de la imagen para editarlo." : panel === "text" ? "Sumá una frase y ubicala arrastrándola sobre la imagen." : "Sumá tu logo u otra imagen y ubicala arrastrándola."}</p>}
          </>}
          {panel === "layers" && <>
            <LayersPanel onLock={(id) => commitLayers(layers.map((layer) => layer.id === id ? { ...layer, locked: !layer.locked } : layer))} onEditMask={() => setMaskOpen(true)} maskReady={hasSubjectMask(project.composition)} maskStale={Boolean(project.composition.subjectMask) && !hasSubjectMask(project.composition)} layers={layers} selectedId={selectedLayerId} onSelect={setSelectedLayerId} onEdit={selectLayer} onRename={(id, name) => commitLayers(layers.map((layer) => layer.id === id ? { ...layer, name } : layer))} onToggle={(id) => commitLayers(layers.map((layer) => layer.id === id && !layer.locked ? { ...layer, visible: !layer.visible } : layer))} onDuplicate={duplicateLayer} onRemove={removeLayer} onReorder={(id, direction) => commitLayers(reorderLayer(layers, id, direction, hasSubjectMask(project.composition)))} />
            {(onApplyDesign || onUndoAppliedDesign) && <section className="property-section"><h4>Resto de la campaña</h4>{onApplyDesign && <button type="button" className="btn" disabled={locked || maskOpen || assetBusy} onClick={onApplyDesign}><Copy size={14} />Aplicar diseño a otras piezas</button>}{onUndoAppliedDesign && <button type="button" className="text-link" disabled={locked || maskOpen || assetBusy} onClick={onUndoAppliedDesign}>Deshacer la última aplicación</button>}</section>}
          </>}
          {panel === "photo" && <>
            <label>Formato<select value={project.composition.format} onChange={(event) => onComposition({ format: event.target.value as Composition["format"] })}>{Object.entries(formats).map(([key, value]) => <option value={key} key={key}>{value.label}</option>)}</select></label>
            {generated && <label>Encuadre<select value={project.composition.imageFit || "cover"} onChange={(event) => onComposition({ imageFit: event.target.value as Composition["imageFit"] })}><option value="cover">Llenar el formato</option><option value="contain">Mostrar la foto completa</option></select></label>}
            {brandControl}
            {!generated && <details className="property-section"><summary>Fondo y escala<ChevronDown size={14} /></summary><div className="property-section-body"><label>Color del marco<input type="color" value={project.composition.background} onChange={(event) => onComposition({ background: event.target.value })} /></label><label>Escala de la foto<input type="range" min={.4} max={1.2} step={.02} value={project.composition.imageScale} onChange={(event) => onComposition({ imageScale: Number(event.target.value) })} /></label><label className="btn file-btn"><Upload size={15} />Cargar fondo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void onBackgroundUpload(file); }} /></label>{project.composition.backgroundImage && <button type="button" className="text-link" onClick={() => onComposition({ backgroundImage: null })}>Quitar fondo</button>}</div></details>}
            <section className="property-section photo-version"><h4>{generated ? "Crear otra versión" : "Crear la imagen"}</h4>
              <label>¿Qué querés cambiar?<textarea rows={3} maxLength={700} disabled={locked || pending} value={generated ? refinement : settings.directionAdjustment} onChange={event => generated ? onRefinement(event.target.value) : onProject({ generationSettings: { ...settings, directionAdjustment: event.target.value } })} placeholder="Por ejemplo: suavizar la luz." /></label>
              <EditRegionPicker image={project.composition.generatedImage} settings={settings} disabled={locked || pending} onChange={next => onProject({ generationSettings: next })} />
              <details><summary>Más opciones<ChevronDown size={14} /></summary><div className="property-section-body">
                <label>Estilo de la composición<select disabled={locked || pending} value={project.composition.layout} onChange={(event) => { const style = styles.find(item => item.layout === event.target.value)!; onComposition({ layout: style.layout, ...(!generated ? { background: style.layout === "detail" ? project.brand.colors[2] || "#eee9df" : project.brand.colors[0], textColor: style.layout === "detail" ? project.brand.colors[0] : project.brand.colors[2] || "#eee9df", imageScale: style.scale } : {}) }); }}>{styles.map(style => <option key={style.layout} value={style.layout}>{style.title}</option>)}</select></label>
                <label>Modelo de IA<select disabled={locked || pending} value={settings.model} onChange={(event) => onProject({ generationSettings: { ...settings, model: event.target.value as typeof settings.model } })}><option value="auto">Automático</option><option disabled={settings.creativeMode === "new-model" && settings.modelViews.length > 2} value="nano-banana-pro-flash">Nano Banana Pro Flash · hasta 3 fotos</option><option value="nano-banana-pro">Nano Banana Pro · hasta 14 fotos</option></select></label>
              </div></details>
              <button type="button" className="btn" disabled={locked || (!pending && missingModel)} onClick={onGenerate}>{locked && <LoaderCircle size={16} className="spin" />}{generating ? "Creando imagen…" : pending ? "Consultar resultado" : "Generar · usa créditos"}</button>
              {missingModel && !pending && <p className="studio-muted">Primero elegí una persona en Editar fotografía.</p>}
            </section>
          </>}
          {panel === "download" && <>
            <h2>Tu imagen está lista</h2>
            <p className="studio-muted">{dimensions.width} × {dimensions.height} px, con el texto y el logo que sumes.</p>
            <div className="segmented" role="group" aria-label="Tipo de archivo">{(["png", "jpeg"] as const).map((id) => <button type="button" key={id} aria-pressed={fileFormat === id} onClick={() => setFileFormat(id)}>{id === "png" ? "PNG" : "JPG"}</button>)}</div>
            <button type="button" className="social-primary" disabled={locked || pending} onClick={() => void onExport(fileFormat)}>{busy ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}Descargar {fileFormat === "png" ? "PNG" : "JPG"}</button>
            <section className="property-section"><div className="caption-heading"><h4>Texto para redes</h4><div className="segmented" role="group" aria-label="Idioma">{(["es", "en"] as const).map(id => <button type="button" key={id} aria-pressed={language === id} onClick={() => setLanguage(id)}>{id.toUpperCase()}</button>)}</div></div><textarea aria-label={language === "es" ? "Texto para redes en español" : "Texto para redes en inglés"} maxLength={2200} rows={4} value={project.concept.caption[language]} onChange={(event) => onProject({ concept: { ...project.concept, caption: { ...project.concept.caption, [language]: event.target.value } } })} /><button type="button" className="btn" onClick={() => void copyCaption()}><Copy size={14} />Copiar en los dos idiomas</button></section>
            <section className="property-section"><h4>Copia editable</h4><div className="layer-add"><button type="button" className="btn" disabled={locked} onClick={() => void onSave()}>Guardar en Creaciones</button><button type="button" className="text-link" onClick={onProjectDownload}>Descargar proyecto</button></div></section>
          </>}
        </div>
      </aside>
    </div>
    <SubjectMaskEditor open={maskOpen} onOpenChange={setMaskOpen} controls={false} composition={project.composition} brand={project.brand} onChange={onComposition} onError={onError} />
  </section>;
}
