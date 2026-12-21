"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, Check, ChevronDown, CircleAlert, Copy, Film, LoaderCircle, Play, Plus, RotateCcw, Search, Trash2, Upload, X } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import "./studio.css";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { APP_MODELS } from "@/lib/magnific/models";
import type { AppModel, GenerationRecord, StudioMode } from "@/types/generation";

type UiModel = Omit<AppModel, "endpoint" | "statusEndpoint">;
type UploadAsset = { name: string; data: string; preview: string };
type ApiTask = { data?: { task_id?: string; status?: string }; error?: string };

const MODEL_FALLBACKS = APP_MODELS.map(({ endpoint: _endpoint, statusEndpoint: _statusEndpoint, ...model }) => model);
const HISTORY_KEY = "luma-studio-history-v1";

const modeCopy: Record<Exclude<StudioMode, "history">, { title: string; description: string; placeholder: string; action: string }> = {
  image: { title: "Nueva imagen", description: "Escribí tu idea abajo. El resultado aparece acá.", placeholder: "Describí la escena, la luz y el estilo…", action: "Generar imagen" },
  edit: { title: "Editar una imagen", description: "", placeholder: "Describí qué querés cambiar y qué querés conservar…", action: "Aplicar cambios" },
  video: { title: "Nuevo video", description: "Escribí la acción abajo o partí de una imagen. El video aparece acá.", placeholder: "Describí la acción, el movimiento de cámara y el clima…", action: "Generar video" },
};

const ratioLabels: Record<string, string> = {
  auto: "Automática",
  square_1_1: "1:1",
  widescreen_16_9: "16:9",
  social_story_9_16: "9:16",
  traditional_3_4: "3:4",
  classic_4_3: "4:3",
  portrait_2_3: "2:3",
  standard_3_2: "3:2",
  cinematic_21_9: "21:9",
  horizontal_2_1: "2:1",
  vertical_1_2: "1:2",
  social_post_4_5: "4:5",
  "1:1": "1:1",
  "2:3": "2:3",
  "3:2": "3:2",
  "4:3": "4:3",
  "3:4": "3:4",
  "5:4": "5:4",
  "4:5": "4:5",
  "16:9": "16:9",
  "9:16": "9:16",
  "21:9": "21:9",
  "1280:720": "16:9",
  "720:1280": "9:16",
  "1104:832": "4:3",
  "960:960": "1:1",
  "832:1104": "3:4",
};

function readFile(file: File): Promise<UploadAsset> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("El archivo debe ser una imagen."));
    if (file.size > 10 * 1024 * 1024) return reject(new Error("La imagen supera el límite de 10 MB."));
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, data: String(reader.result), preview: String(reader.result) });
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

function loadHistory() {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as GenerationRecord[];
  } catch {
    return [];
  }
}

function saveRecord(record: GenerationRecord) {
  const history = loadHistory();
  const next = [record, ...history.filter((item) => item.id !== record.id)].slice(0, 48);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

function deleteRecord(id: string) {
  const next = loadHistory().filter((item) => item.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

function friendlyStatus(status: GenerationRecord["status"]) {
  return { pending: "En espera", processing: "Generando", completed: "Listo", failed: "Error" }[status];
}

export function StudioShell({ mode }: { mode: StudioMode }) {
  const [models, setModels] = useState<UiModel[]>(MODEL_FALLBACKS);
  const [modelId, setModelId] = useState(mode === "video" ? "runway-4-5" : mode === "edit" ? "flux-2-pro" : "mystic");
  const [modelSearch, setModelSearch] = useState("");
  const [modelOpen, setModelOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState("square_1_1");
  const [resolution, setResolution] = useState("2k");
  const [duration, setDuration] = useState("5");
  const [promptEnhancement, setPromptEnhancement] = useState(false);
  const [seed, setSeed] = useState("");
  const [references, setReferences] = useState<UploadAsset[]>([]);
  const [baseImage, setBaseImage] = useState<UploadAsset | null>(null);
  const [startImage, setStartImage] = useState<UploadAsset | null>(null);
  const [endImage, setEndImage] = useState<UploadAsset | null>(null);
  const [active, setActive] = useState<GenerationRecord | null>(null);
  const [history, setHistory] = useState<GenerationRecord[]>([]);
  const [historyFilter, setHistoryFilter] = useState<"all" | "image" | "edit" | "video">("all");
  const [error, setError] = useState("");
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const availableModels = useMemo(() => models.filter((model) => model.modes.includes(mode as Exclude<StudioMode, "history">)), [models, mode]);
  const selectedModel = availableModels.find((model) => model.id === modelId) ?? availableModels[0];
  const filteredModels = availableModels.filter((model) => `${model.label} ${model.provider} ${model.badges.join(" ")}`.toLowerCase().includes(modelSearch.toLowerCase()));

  useEffect(() => {
    // The persisted browser history is an external store synchronized after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistory(loadHistory());
    fetch("/api/models")
      .then((response) => response.ok ? response.json() as Promise<{ models: UiModel[] }> : Promise.reject(new Error("Models unavailable")))
      .then((payload) => setModels(payload.models))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const initial = mode === "video" ? "runway-4-5" : mode === "edit" ? "flux-2-pro" : "mystic";
    // Route transitions reuse this shell, so reset the controls for the new mode.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setModelId(initial);
    setRatio(mode === "video" ? "1280:720" : mode === "edit" ? "1:1" : "square_1_1");
    setError("");
  }, [mode]);

  useEffect(() => {
    const modelContext = (document as Document & { modelContext?: { registerTool?: (tool: unknown, options?: { signal: AbortSignal }) => void | Promise<void> } }).modelContext;
    if (!modelContext?.registerTool || mode === "history") return;
    const lifecycle = new AbortController();
    Promise.resolve(modelContext.registerTool({
      name: "stage_generation",
      title: "Preparar generación",
      description: "Prepara un prompt en el estudio visible sin iniciar una generación ni consumir créditos.",
      inputSchema: { type: "object", properties: { prompt: { type: "string" } }, required: ["prompt"], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input: unknown) {
        const value = input as { prompt?: unknown };
        if (typeof value.prompt !== "string" || value.prompt.trim().length < 3) throw new Error("El prompt debe tener al menos 3 caracteres.");
        setPrompt(value.prompt.trim());
        promptRef.current?.focus();
        return { staged: true, mode };
      },
    }, { signal: lifecycle.signal })).catch(() => undefined);
    return () => lifecycle.abort();
  }, [mode]);

  const chooseModel = (model: UiModel) => {
    setModelId(model.id);
    const ratios = model.supportedAspectRatios ?? [];
    setRatio(mode === "edit" && ratios.includes("auto") ? "auto" : ratios.find((value) => value !== "auto") ?? "1:1");
    setResolution(model.supportedResolutions?.find((value) => value.toLowerCase() === "2k") ?? model.supportedResolutions?.[0] ?? "1440");
    setDuration(model.supportedDurations?.[0] ?? "5");
    setReferences([]);
    setStartImage(null);
    setEndImage(null);
    setModelOpen(false);
  };

  const addReference = async (file?: File) => {
    if (!file || !selectedModel) return;
    try {
      const asset = await readFile(file);
      const limit = selectedModel.capabilities.maxReferences ?? 0;
      setReferences((items) => [...items, asset].slice(0, limit));
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo agregar la referencia.");
    }
  };

  const replaceUpload = async (file: File | undefined, setter: (asset: UploadAsset | null) => void) => {
    if (!file) return;
    try {
      setter(await readFile(file));
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo agregar la imagen.");
    }
  };

  const updateActive = (patch: Partial<GenerationRecord>) => {
    setActive((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      setHistory(saveRecord(next));
      return next;
    });
  };

  const poll = async (taskId: string, model: string, attempt = 0) => {
    if (attempt > 100) {
      updateActive({ status: "failed", error: "La generación superó el tiempo de espera. Podés reintentarla." });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
    try {
      const response = await fetch(`/api/generations/${encodeURIComponent(taskId)}?model=${encodeURIComponent(model)}`);
      const payload = await response.json() as { status?: GenerationRecord["status"]; generated?: string[]; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "No se pudo consultar el estado.");
      if (payload.status === "completed") {
        updateActive({ status: "completed", resultUrl: payload.generated?.[0] });
        return;
      }
      if (payload.status === "failed") {
        updateActive({ status: "failed", error: "Magnific no pudo completar esta generación." });
        return;
      }
      updateActive({ status: "processing" });
      void poll(taskId, model, attempt + 1);
    } catch (problem) {
      updateActive({ status: "failed", error: problem instanceof Error ? problem.message : "No se pudo consultar el estado." });
    }
  };

  const submit = async () => {
    if (!selectedModel || mode === "history") return;
    if (prompt.trim().length < 3) {
      setError("Primero describí lo que querés crear.");
      promptRef.current?.focus();
      return;
    }
    if (mode === "edit" && !baseImage) {
      setError("Elegí la imagen que querés editar.");
      return;
    }
    if (mode === "video" && selectedModel.id === "kling-1-6" && !startImage) {
      setError("Kling necesita una imagen inicial.");
      return;
    }
    setError("");
    const localId = crypto.randomUUID();
    const record: GenerationRecord = {
      id: localId,
      type: mode,
      provider: selectedModel.provider,
      model: selectedModel.id,
      modelLabel: selectedModel.label,
      prompt: prompt.trim(),
      status: "pending",
      createdAt: new Date().toISOString(),
      aspectRatio: ratio,
      summary: [ratioLabels[ratio] ?? ratio, mode !== "video" && selectedModel.capabilities.resolution ? resolution : "", mode === "video" ? `${duration}s` : ""].filter(Boolean),
    };
    setActive(record);
    setSubmittedId(localId);
    setHistory(saveRecord(record));

    const route = `/api/generations/${mode}`;
    const body = mode === "image" ? {
      model: selectedModel.id,
      prompt: prompt.trim(),
      aspectRatio: ratio,
      resolution,
      ...(seed ? { seed: Number(seed) } : {}),
      promptEnhancement,
      referenceImages: references.map((reference) => reference.data),
    } : mode === "edit" ? {
      model: selectedModel.id,
      prompt: prompt.trim(),
      image: baseImage?.data,
      aspectRatio: ratio,
      resolution,
      ...(seed ? { seed: Number(seed) } : {}),
      promptEnhancement,
    } : {
      model: selectedModel.id,
      prompt: prompt.trim(),
      aspectRatio: ratio,
      duration,
      startImage: startImage?.data,
      endImage: endImage?.data,
    };

    try {
      const response = await fetch(route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json() as ApiTask;
      if (!response.ok) throw new Error(payload.error ?? "No se pudo iniciar la generación.");
      const taskId = payload.data?.task_id;
      if (!taskId) throw new Error("Magnific no devolvió un identificador de tarea.");
      updateActive({ taskId, status: "processing" });
      void poll(taskId, selectedModel.id);
    } catch (problem) {
      const message = problem instanceof Error ? problem.message : "No se pudo iniciar la generación.";
      updateActive({ status: "failed", error: message });
      setError(message);
    }
  };

  if (mode === "history") {
    const filtered = historyFilter === "all" ? history : history.filter((item) => item.type === historyFilter);
    return <HistoryView history={filtered} total={history.length} filter={historyFilter} setFilter={setHistoryFilter} onDelete={(id) => setHistory(deleteRecord(id))} />;
  }

  const copy = modeCopy[mode];
  const working = active?.status === "pending" || active?.status === "processing";
  const maxReferences = selectedModel?.capabilities.maxReferences ?? 0;
  const frames = mode === "video" && selectedModel?.capabilities.startImage;
  const canReference = mode === "image" && selectedModel?.capabilities.references;
  const recent = history.filter((item) => item.status === "completed" && item.type === mode).slice(0, 12);
  const reuse = (record: GenerationRecord) => {
    setPrompt(record.prompt);
    const model = availableModels.find((item) => item.id === record.model);
    if (model) chooseModel(model);
    promptRef.current?.focus();
  };

  return (
    <div className="studio">
      <AppNav current={mode} />
      <main className={`create ${recent.length ? "has-recent" : ""}`}>
        <section className="create-canvas" aria-live="polite">
          <h1 className={active || (mode === "edit" && baseImage) ? "sr-only" : "create-title"}>{copy.title}</h1>
          {active ? <ActiveResult active={active} original={mode === "edit" && submittedId === active.id ? baseImage : null} onReuse={reuse} onClose={working ? undefined : () => setActive(null)} /> : mode === "edit" ? (
            <label className={`base-drop ${baseImage ? "has-image" : ""}`}>
              <input type="file" aria-label={baseImage ? "Cambiar la imagen base" : "Elegir la imagen base"} accept="image/jpeg,image/png,image/webp" onChange={(event) => { void replaceUpload(event.target.files?.[0], setBaseImage); event.target.value = ""; }} />
              {baseImage ? <img src={baseImage.preview} alt="Imagen base" /> : <><Upload size={22} strokeWidth={1.5} /><strong>Soltá una imagen o elegila</strong><small>PNG, JPG o WebP, hasta 10 MB</small></>}
            </label>
          ) : <p className="create-hint">{copy.description}</p>}
        </section>

        <section className="composer" aria-label={copy.title}>
          {error && <div className="alert-line" role="alert"><CircleAlert size={16} /><span>{error}</span></div>}
          <div className="composer-box">
            <label className="sr-only" htmlFor="prompt">Descripción</label>
            <textarea ref={promptRef} id="prompt" rows={3} value={prompt} maxLength={2500} onChange={(event) => setPrompt(event.target.value)} placeholder={copy.placeholder} />
            {(mode === "edit" || frames || canReference) && <div className="composer-images">
              {mode === "edit" && (baseImage || active) && <UploadTile label="Imagen base" asset={baseImage} onChange={(file) => replaceUpload(file, setBaseImage)} onClear={() => setBaseImage(null)} />}
              {frames && <><UploadTile label="Inicio" asset={startImage} onChange={(file) => replaceUpload(file, setStartImage)} onClear={() => setStartImage(null)} />{selectedModel?.capabilities.endImage && <UploadTile label="Final" asset={endImage} onChange={(file) => replaceUpload(file, setEndImage)} onClear={() => setEndImage(null)} />}</>}
              {canReference && <>{references.map((asset, index) => <UploadTile key={`${asset.name}-${index}`} label={selectedModel?.id === "mystic" ? (index === 0 ? "Estilo" : "Estructura") : `Referencia ${index + 1}`} asset={asset} onClear={() => setReferences((items) => items.filter((_, itemIndex) => itemIndex !== index))} />)}{references.length < maxReferences && <UploadTile label="Referencia" onChange={addReference} />}</>}
            </div>}
            <div className="composer-tools">
              <Dialog open={modelOpen} onOpenChange={setModelOpen}>
                <DialogTrigger asChild><button className="tool-pill" type="button" aria-label={`Modelo: ${selectedModel?.label}. Cambiar`}>{selectedModel?.label}<ChevronDown size={14} /></button></DialogTrigger>
                <DialogContent className="model-dialog">
                  <DialogHeader><DialogTitle>Elegí el modelo</DialogTitle><DialogDescription className="sr-only">Modelos disponibles para {copy.title.toLowerCase()}.</DialogDescription></DialogHeader>
                  <div className="search-field"><Search size={16} /><input value={modelSearch} onChange={(event) => setModelSearch(event.target.value)} placeholder="Buscar modelo" aria-label="Buscar modelo" /></div>
                  <div className="model-list">
                    {filteredModels.map((model) => (
                      <button type="button" key={model.id} onClick={() => chooseModel(model)} aria-pressed={model.id === selectedModel?.id}>
                        <span><strong>{model.label}</strong><small>{model.provider}</small></span>
                        <p>{model.description}</p>
                        {model.id === selectedModel?.id && <Check size={18} aria-hidden="true" />}
                      </button>
                    ))}
                    {!filteredModels.length && <p className="model-none">No hay modelos con ese nombre.</p>}
                  </div>
                </DialogContent>
              </Dialog>
              {selectedModel?.capabilities.aspectRatio && <OptionSelect label="Formato" value={ratio} setValue={setRatio} options={selectedModel.supportedAspectRatios ?? []} format={(value) => ratioLabels[value] ?? value} />}
              {mode !== "video" && selectedModel?.capabilities.resolution && <OptionSelect label="Resolución" value={resolution} setValue={setResolution} options={selectedModel.supportedResolutions ?? []} format={(value) => value.toUpperCase()} />}
              {selectedModel?.capabilities.duration && <OptionSelect label="Duración" value={duration} setValue={setDuration} options={selectedModel.supportedDurations ?? []} format={(value) => `${value} s`} />}
              {selectedModel?.capabilities.promptEnhancement && <label className="tool-switch"><Switch size="sm" checked={promptEnhancement} onCheckedChange={setPromptEnhancement} />Mejorar texto</label>}
              {selectedModel?.capabilities.seed && <input className="tool-seed" value={seed} onChange={(event) => setSeed(event.target.value.replace(/\D/g, ""))} placeholder="Semilla" aria-label="Semilla, opcional: repetí el mismo número para resultados parecidos" title="Opcional. Con el mismo número salen resultados parecidos." inputMode="numeric" />}
              <button className="btn btn-primary composer-go" type="button" onClick={submit} disabled={working}>
                {working && <LoaderCircle className="spin" size={16} />}{working ? "Generando…" : copy.action}
              </button>
            </div>
          </div>
          <p className="composer-cost">Cada generación usa créditos de Magnific.</p>
        </section>

        {recent.length > 0 && <aside className="recent" aria-label="Recientes">
          <span className="eyebrow">Recientes</span>
          <div>{recent.map((item) => <button key={item.id} type="button" disabled={working} aria-label={`Ver: ${item.prompt}`} title={item.prompt} aria-pressed={active?.id === item.id} onClick={() => setActive(item)}>{item.resultUrl && item.type !== "video" ? <img src={item.resultUrl} alt="" loading="lazy" /> : <Play size={18} />}</button>)}</div>
        </aside>}
      </main>
    </div>
  );
}

function UploadTile({ label, asset, onChange, onClear }: { label: string; asset?: UploadAsset | null; onChange?: (file?: File) => void; onClear?: () => void }) {
  return (
    <div className="upload-tile">
      <label className={asset ? "has-asset" : ""} style={asset ? { backgroundImage: `url(${asset.preview})` } : undefined}>
        {onChange && <input type="file" aria-label={asset ? `Cambiar ${label.toLowerCase()}` : `Agregar ${label.toLowerCase()}`} accept="image/jpeg,image/png,image/webp" onChange={(event) => { onChange(event.target.files?.[0]); event.target.value = ""; }} />}
        {!asset && <Plus size={18} />}
      </label>
      <span>{label}</span>
      {asset && onClear && <button type="button" aria-label={`Quitar ${label.toLowerCase()}`} onClick={onClear}><X size={12} /></button>}
    </div>
  );
}

function OptionSelect({ label, value, setValue, options, format }: { label: string; value: string; setValue: (value: string) => void; options: string[]; format: (value: string) => string }) {
  return <label className="tool-pill tool-select"><select aria-label={label} title={label} value={value} onChange={(event) => setValue(event.target.value)}>{options.map((option) => <option value={option} key={option}>{format(option)}</option>)}</select><ChevronDown size={14} /></label>;
}

function ActiveResult({ active, original, onReuse, onClose }: { active: GenerationRecord; original: UploadAsset | null; onReuse: (record: GenerationRecord) => void; onClose?: () => void }) {
  const working = active.status === "pending" || active.status === "processing";
  return (
    <div className="result">
      <div className="result-stage">
        {active.status === "completed" && active.resultUrl ? (
          active.type === "video" ? <video controls autoPlay muted loop src={active.resultUrl} /> : original ? <div className="compare"><figure><img src={original.preview} alt="Imagen original" /><figcaption>Original</figcaption></figure><figure><img src={active.resultUrl} alt="Resultado editado" /><figcaption>Resultado</figcaption></figure></div> : <img src={active.resultUrl} alt={active.prompt} />
        ) : active.status === "failed" ? (
          <div className="result-message"><CircleAlert size={24} /><strong>No se pudo generar</strong><p>{active.error}</p></div>
        ) : working ? (
          <div className="result-message" role="status"><strong>{active.type === "video" ? "Creando tu video" : "Creando tu imagen"}</strong><p>Puede tardar unos minutos. Dejá esta página abierta.</p><div className="progress-line"><span /></div></div>
        ) : <div className="result-message"><strong>Este resultado ya no está disponible</strong></div>}
      </div>
      <div className="result-bar">
        <p title={active.prompt}>{active.prompt}<span>{[active.modelLabel, ...active.summary].join(" · ")}</span></p>
        <div>
          {!working && <button className="btn" type="button" onClick={() => onReuse(active)}><RotateCcw size={15} />Reutilizar</button>}
          {active.resultUrl && <a className="btn" href={active.resultUrl} download><ArrowDownToLine size={15} />Descargar</a>}
          {onClose && <button className="icon-btn" type="button" aria-label="Cerrar resultado" title="Cerrar" onClick={onClose}><X size={18} /></button>}
        </div>
      </div>
    </div>
  );
}

function HistoryView({ history, total, filter, setFilter, onDelete }: { history: GenerationRecord[]; total: number; filter: "all" | "image" | "edit" | "video"; setFilter: (value: "all" | "image" | "edit" | "video") => void; onDelete: (id: string) => void }) {
  const [selected, setSelected] = useState<GenerationRecord | null>(null);
  const filters = [{ id: "all", label: "Todo" }, { id: "image", label: "Imágenes" }, { id: "edit", label: "Ediciones" }, { id: "video", label: "Videos" }] as const;
  const remove = (record: GenerationRecord) => {
    if (!window.confirm(`¿Eliminar ${record.type === "video" ? "este video" : "esta imagen"} del historial? Esta acción no se puede deshacer.`)) return;
    onDelete(record.id);
    setSelected((current) => current?.id === record.id ? null : current);
  };
  return (
    <div className="studio">
      <AppNav current="history" />
      <main className="page">
        <header className="page-head"><div><span className="eyebrow">{total} {total === 1 ? "creación" : "creaciones"} en este navegador</span><h1>Historial</h1></div></header>
        {total > 0 && <div className="text-tabs" role="group" aria-label="Filtrar historial">{filters.map((item) => <button type="button" key={item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}</div>}
        {history.length ? <div className="history-grid">{history.map((item) => <article key={item.id}>
          <button type="button" className="history-open" onClick={() => setSelected(item)}>
            <span className="history-thumb">{item.resultUrl && item.type !== "video" ? <img src={item.resultUrl} alt="" loading="lazy" /> : item.type === "video" ? <Film size={24} strokeWidth={1.5} /> : item.status === "failed" ? <CircleAlert size={24} strokeWidth={1.5} /> : <LoaderCircle size={24} strokeWidth={1.5} />}</span>
            <strong>{item.prompt}</strong>
            <small>{item.status !== "completed" && <em className={item.status}>{friendlyStatus(item.status)}</em>}{item.modelLabel} · {new Date(item.createdAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</small>
          </button>
          <button className="icon-btn history-delete" type="button" aria-label={`Eliminar: ${item.prompt}`} title="Eliminar" onClick={() => remove(item)}><Trash2 size={15} /></button>
        </article>)}</div> : <div className="empty"><h2>{total ? "Nada en esta categoría" : "Todavía no hay creaciones"}</h2><p>{total ? "Probá con otro filtro." : "Lo que generes en Imagen, Editar y Video queda acá."}</p>{!total && <Link className="btn btn-primary" href="/image">Crear una imagen</Link>}</div>}
        <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
          <DialogContent className="history-dialog">
            <DialogHeader><DialogTitle>{selected?.type === "video" ? "Video" : selected?.type === "edit" ? "Edición" : "Imagen"}</DialogTitle><DialogDescription>{selected ? [selected.modelLabel, new Date(selected.createdAt).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })].join(" · ") : ""}</DialogDescription></DialogHeader>
            {selected?.resultUrl ? selected.type === "video" ? <video controls src={selected.resultUrl} /> : <img src={selected.resultUrl} alt={selected.prompt} /> : <div className="alert-line"><CircleAlert size={16} /><span>{selected?.error ?? "Este resultado todavía no está disponible."}</span></div>}
            <p className="history-prompt">{selected?.prompt}</p>
            <div className="history-actions">{selected && <button className="btn" type="button" onClick={() => remove(selected)}><Trash2 size={15} />Eliminar</button>}{selected && <button className="btn" type="button" onClick={() => void navigator.clipboard.writeText(selected.prompt)}><Copy size={15} />Copiar texto</button>}{selected?.resultUrl && <a className="btn btn-primary" href={selected.resultUrl} download><ArrowDownToLine size={15} />Descargar</a>}</div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
